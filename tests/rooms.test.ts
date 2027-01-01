import test, { type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { WebSocket } from 'ws'
import { attachRooms } from '../server/rooms.ts'
import { roomPath, type Reply, type Hello } from '../src/protocol.ts'
import { unpack } from '../src/storage.ts'
import { legal } from '../src/game.ts'

async function fixture(t: TestContext) {
  let ms = 0
  const server = createServer()
  const rooms = attachRooms(server, () => ms)
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const addr = server.address()
  assert(addr && typeof addr === 'object')
  const host = '127.0.0.1:' + addr.port
  t.after(() => {
    rooms.stop()
    server.close()
  })
  async function client(hello: Hello) {
    const socket = new WebSocket('ws://' + host + roomPath, { origin: 'http://' + host })
    const queue: Reply[] = []
    let waiter: ((p: Reply) => void) | undefined
    socket.on('message', (data) => {
      const message: Reply = JSON.parse(data.toString())
      if (waiter) {
        const cb = waiter
        waiter = undefined
        cb(message)
      } else queue.push(message)
    })
    await once(socket, 'open')
    const send = (data: unknown) => socket.send(JSON.stringify(data))
    const read = async () =>
      queue.shift() ??
      new Promise<Reply>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('Timed out waiting for room response')), 2500)
        waiter = (p) => {
          clearTimeout(timer)
          resolve(p)
        }
      })
    const state = async () => {
      const packet = await read()
      assert.equal(packet.type, 'state')
      return packet
    }
    send(hello)
    return { socket, read, send, state }
  }
  const start = async (minutes = 0) => {
    const w = await client({ type: 'create', minutes, side: 'w' })
    const host = await w.state()
    const b = await client({ type: 'join', code: host.code })
    const joined = await b.state()
    assert.notEqual(joined.ticket, host.ticket)
    assert.deepEqual(joined.game.skills, host.game.skills)
    assert.equal((await w.state()).peer, true)
    return { w, b, host, joined }
  }
  return {
    client,
    start,
    advance: (delta: number) => {
      ms += delta
      rooms.tick()
    },
  }
}

test('好友房仅允许两名玩家，等待期间不能走棋，房间与凭证分别校验', async (t) => {
  const { client, advance } = await fixture(t)
  const owner = await client({ type: 'create', minutes: 0, side: 'b' })
  const waiting = await owner.state()
  assert.match(waiting.code, /^\d{6}$/)
  assert.equal(waiting.ready, false)
  owner.send({ type: 'move', ply: 0, round: 1, from: 52, to: 36 })
  assert.match((await owner.state()).warning!, /等待/)
  const fake = await client({ type: 'resume', code: waiting.code, ticket: 'bad' })
  assert.equal((await fake.read()).type, 'closed')
  advance(30 * 60_000)
  assert.equal((await owner.read()).type, 'closed')
  const old = await client({ type: 'join', code: waiting.code })
  assert.equal((await old.read()).type, 'closed')
  const second = await client({ type: 'create', minutes: 0, side: 'w' })
  const host = await second.state()
  const guest = await client({ type: 'join', code: host.code })
  await guest.state()
  const extra = await client({ type: 'join', code: host.code })
  assert.equal((await extra.read()).type, 'closed')
})

test('服务器拒绝越权、非法和过期走法，双方重放同一个技能与计时', async (t) => {
  const { start, advance } = await fixture(t)
  const { w, b, host } = await start(5)
  const pos = unpack(host.game).match.frames[0].pos
  const skill = legal(pos, 57).find((m) => m.skill)
  assert(skill)
  const move = {
    type: 'move',
    ply: 0,
    round: 1,
    from: 57,
    to: skill.to,
    time: { w: 0, b: 0 },
    skill: 'revive',
  }
  b.send(move)
  assert.equal((await b.state()).game.moves.length, 0)
  for (const bad of [
    { ...move, round: 0 },
    { ...move, to: 57 },
    { ...move, promotion: 'q' },
    { ...move, ply: 1 },
  ]) {
    w.send(bad)
    const response = await w.state()
    assert(response.warning)
    assert.equal(response.game.moves.length, 0)
  }
  advance(310_000)
  w.send(move)
  const first = await w.state()
  assert.deepEqual((await b.state()).game.moves, first.game.moves)
  assert.equal(unpack(first.game).match.frames[1].move!.skill, skill.skill)
  assert.deepEqual(first.game.time, { w: 300000, b: 300000 })
  advance(1200)
  b.send({ type: 'move', ply: 1, round: 1, from: 12, to: 28 })
  assert.equal((await b.state()).game.time.b, 298800)
  await w.state()
  w.send(move)
  assert.equal((await w.state()).game.moves.length, 2)
  advance(300001)
  assert.deepEqual((await w.state()).game.result, { winner: 'b', reason: '超时' })
  assert.equal((await b.state()).game.time.w, 0)
})

test('掉线保留座位，重连后可继续对局，超时由服务端判定', async (t) => {
  const { start, advance, client } = await fixture(t)
  const { w, b, host } = await start()
  w.socket.terminate()
  assert.equal((await b.state()).peer, false)
  advance(120000)
  const third = await client({ type: 'join', code: host.code })
  assert.equal((await third.read()).type, 'closed')
  const rejoined = await client({ type: 'resume', code: host.code, ticket: host.ticket })
  assert.equal((await rejoined.state()).side, 'w')
  assert.equal((await b.state()).peer, true)
  rejoined.send({ type: 'move', round: 1, ply: 0, from: 52, to: 36 })
  assert.equal((await b.state()).game.moves.length, 1)
  rejoined.socket.terminate()
  await b.state()
  advance(180001)
  const result = await b.state()
  assert.deepEqual(unpack(result.game).match.result, { winner: 'b', reason: '断线超时' })
})
