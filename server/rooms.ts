import { randomBytes, randomInt } from 'node:crypto'
import type { IncomingMessage, Server } from 'node:http'
import type { Duplex } from 'node:stream'
import { WebSocket, WebSocketServer } from 'ws'
import { legal, opposite, type Side } from '../src/game.ts'
import { advance, start, type Clock, type Match } from '../src/match.ts'
import { pack } from '../src/storage.ts'
import { roomCode, roomPath, roomTimes, type Reply } from '../src/protocol.ts'

type Seat = { ticket: string; socket?: WebSocket; lost?: number }
type Room = {
  code: string
  seats: Partial<Record<Side, Seat>>
  match: Match
  round: number
  again: Side | null
  since: number
  clock: Clock
}
const sides = ['w', 'b'] as const
const minute = 60_000
const grace = 3 * minute
const makeSeat = (): Seat => ({ ticket: randomBytes(24).toString('base64url') })
const ready = (r: Room) => !!(r.seats.w && r.seats.b)
const live = (seat?: Seat) => seat?.socket?.readyState === WebSocket.OPEN
const last = (r: Room) => r.match.frames.at(-1)!
function remaining(room: Room, now: number): Clock {
  const { clock, match } = room
  if (!match.minutes || match.result || match.frames.length === 1) return clock
  const side = last(room).pos.turn
  return { ...clock, [side]: Math.max(0, clock[side] - Math.max(0, now - room.since)) }
}
function send(socket: WebSocket, packet: Reply) {
  if (socket.readyState !== WebSocket.OPEN) return
  if (socket.bufferedAmount > 512 * 1024) {
    socket.terminate()
    return
  }
  socket.send(JSON.stringify(packet))
}
function close(socket: WebSocket, message: string) {
  send(socket, { type: 'closed', message })
  socket.close(1000)
}

// The server owns identities, move legality, skill charges, time and results.
// Only a seat's private ticket can reconnect it, never the six-digit invitation.
export function attachRooms(server: Server, now = () => Math.floor(performance.now())) {
  const rooms = new Map<string, Room>()
  const wss = new WebSocketServer({ noServer: true, maxPayload: 1024, perMessageDeflate: false })
  const limits = new Map<string, { at: number; attempts: number }>()
  const alive = new WeakSet<WebSocket>()
  function notify(r: Room, only?: Side, warning?: string) {
    const game = pack({ match: r.match, time: remaining(r, now()), at: Date.now() })
    for (const side of sides) {
      if (only && side !== only) continue
      const me = r.seats[side]
      if (!me?.socket) continue
      send(me.socket, {
        type: 'state',
        code: r.code,
        round: r.round,
        ticket: me.ticket,
        side,
        game,
        peer: live(r.seats[opposite(side)]),
        ready: ready(r),
        again: r.again,
        warning,
      })
    }
  }
  function remove(r: Room, message: string) {
    rooms.delete(r.code)
    for (const seat of Object.values(r.seats)) {
      if (seat.socket) close(seat.socket, message)
    }
  }
  function finish(r: Room, loser: Side, reason: string, t: number) {
    r.clock = remaining(r, t)
    r.since = t
    r.match = { ...r.match, result: { winner: opposite(loser), reason } }
    notify(r)
  }
  function expire(r: Room, t: number) {
    if (r.match.result) {
      if (t - r.since >= 15 * minute) remove(r, 'The game ended and the room is closed.')
      return
    }
    const disconnected = sides.filter((s) => r.seats[s]?.lost !== undefined)
    if (!ready(r)) {
      if (
        t - r.since >= 30 * minute ||
        (disconnected.length && t - r.seats[disconnected[0]]!.lost! >= grace)
      )
        remove(r, 'This room expired. Create a new room.')
      return
    }
    const turn = last(r).pos.turn
    const timeout = r.match.minutes && r.match.frames.length > 1 ? r.since + r.clock[turn] : Infinity
    const lost = disconnected.sort((a, b) => r.seats[a]!.lost! - r.seats[b]!.lost!)[0]
    const forfeit = lost ? r.seats[lost]!.lost! + grace : Infinity
    if (t >= timeout && timeout <= forfeit) finish(r, turn, 'Time expired', timeout)
    else if (t >= forfeit) finish(r, lost, 'Disconnect timeout', forfeit)
  }
  function connect(socket: WebSocket) {
    socket.on('error', () => socket.terminate())
    alive.add(socket)
    socket.on('pong', () => alive.add(socket))
    const deadline = setTimeout(() => {
      if (!room) socket.terminate()
    }, 10000)
    let room: Room | undefined, seat: Seat | undefined
    let started = now(),
      messages = 0
    socket.on('close', () => {
      clearTimeout(deadline)
      if (!room || seat?.socket !== socket || rooms.get(room.code) !== room) return
      seat.socket = undefined
      seat.lost = now()
      notify(room)
    })
    socket.on('message', (data, binary) => {
      if (socket.readyState !== WebSocket.OPEN) return
      const t = now()
      if (t - started >= 1000) {
        started = t
        messages = 0
      }
      if (binary || ++messages > 24) return socket.close(1008)
      let req: Record<string, unknown>
      try {
        req = JSON.parse(data.toString())
      } catch {
        return socket.close(1007)
      }
      if (!req || typeof req !== 'object' || Array.isArray(req)) return socket.close(1008)
      if (req.type === 'ping') return send(socket, { type: 'pong' })
      if (!room) {
        if (req.type === 'create') {
          if ((req.side !== 'w' && req.side !== 'b') || !roomTimes.includes(req.minutes as number))
            return close(socket, 'Invalid room settings.')
          if (rooms.size >= 300) return close(socket, 'The server is full. Try again shortly.')
          let code: string
          do {
            code = String(randomInt(100000, 1000000))
          } while (rooms.has(code))
          const match = start(req.minutes as number, true)
          seat = makeSeat()
          room = {
            code,
            round: 1,
            again: null,
            match,
            seats: { [req.side]: seat },
            since: t,
            clock: match.frames[0].time,
          }
          rooms.set(code, room)
        } else {
          const r =
            typeof req.code === 'string' && roomCode.test(req.code) ? rooms.get(req.code) : undefined
          if (r) expire(r, t)
          if (!r || rooms.get(r.code) !== r)
            return close(socket, 'Room not found or expired. Check the room code.')
          if (req.type === 'join') {
            if (ready(r) || r.match.result)
              return close(socket, 'This room is full. Ask your friend to create a new room.')
            const side = r.seats.w ? 'b' : 'w'
            if (!live(r.seats[opposite(side)]))
              return close(socket, 'The host is offline. Try again shortly.')
            seat = makeSeat()
            r.seats[side] = seat
            r.since = t
          } else if (req.type === 'resume') {
            seat = Object.values(r.seats).find((s) => !!s.ticket && s.ticket === req.ticket)
            if (!seat) return close(socket, 'Your seat expired. Join again.')
            if (seat.socket) close(seat.socket, 'Your seat is open in another tab.')
          } else return close(socket, 'Create or join a room first.')
          room = r
        }
        clearTimeout(deadline)
        seat.socket = socket
        seat.lost = undefined
        return notify(room)
      }
      const r = room
      if (!seat || seat.socket !== socket || rooms.get(r.code) !== r) return
      const side = r.seats.w === seat ? 'w' : 'b'
      expire(r, t)
      if (!rooms.has(r.code)) return
      if (req.type === 'leave') {
        if (!ready(r)) return remove(r, 'The room is closed.')
        if (!r.match.result) finish(r, side, 'Resignation', t)
        seat.ticket = ''
        seat.socket = undefined
        r.again = null
        notify(r)
        return socket.close(1000)
      }
      const reject = (reason: string) => notify(r, side, reason)
      if (!ready(r)) return reject('Wait for your friend to join before moving.')
      if (req.round !== r.round) return reject('The game has changed.')
      if (req.type === 'again' && r.match.result) {
        if (!live(r.seats[opposite(side)])) return reject('Your friend is offline.')
        if (!r.again || r.again === side) r.again = r.again === side ? null : side
        else {
          r.match = start(r.match.minutes, true, r.match)
          r.seats = { w: r.seats.b, b: r.seats.w }
          r.clock = r.match.frames[0].time
          r.since = t
          r.round++
          r.again = null
        }
        return notify(r)
      }
      if (r.match.result) return reject('This game has ended.')
      if (req.type === 'resign') return finish(r, side, 'Resignation', t)
      if (req.type !== 'move' || req.ply !== r.match.frames.length - 1 || last(r).pos.turn !== side)
        return reject('Wait for your turn.')
      const move = legal(last(r).pos).find(
        (m) => m.from === req.from && m.to === req.to && m.promotion === req.promotion,
      )
      if (!move) return reject('Illegal move. The board has been restored.')
      r.clock = remaining(r, t)
      r.since = t
      r.match = advance(r.match, move, r.clock)
      notify(r)
    })
  }
  function upgrade(req: IncomingMessage, socket: Duplex, head: Buffer) {
    if (req.url !== roomPath) return
    const { origin, host } = req.headers
    if (!host || !origin || !(origin === 'http://' + host || origin === 'https://' + host))
      return socket.destroy()
    const ip = req.socket.remoteAddress ?? ''
    const t = now()
    const rate = limits.get(ip) ?? { at: t, attempts: 0 }
    if (t - rate.at >= minute) {
      rate.at = t
      rate.attempts = 0
    }
    limits.set(ip, rate)
    if (++rate.attempts > 60 || wss.clients.size >= 620) return socket.destroy()
    wss.handleUpgrade(req, socket, head, connect)
  }
  server.on('upgrade', upgrade)
  const tick = () => {
    const t = now()
    for (const r of rooms.values()) expire(r, t)
  }
  const timer = setInterval(tick, 250).unref()
  const pulse = setInterval(() => {
    for (const [ip, limit] of limits) if (now() - limit.at >= minute) limits.delete(ip)
    for (const ws of wss.clients) {
      if (!alive.has(ws)) ws.terminate()
      else {
        alive.delete(ws)
        ws.ping()
      }
    }
  }, 15000).unref()
  function stop() {
    server.off('close', stop)
    clearInterval(timer)
    clearInterval(pulse)
    server.off('upgrade', upgrade)
    for (const socket of wss.clients) socket.terminate()
    rooms.clear()
    wss.close()
  }
  server.once('close', stop)
  return { tick, stop }
}
