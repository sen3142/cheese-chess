import assert from 'node:assert/strict'
import { test } from 'node:test'
import { apply, initial, legal } from '../src/game.ts'
import { chooseMove } from '../src/computer.ts'
import { start, undoCount, advance } from '../src/match.ts'
import { pack, unpack } from '../src/storage.ts'
import { forms } from '../src/rules.ts'

test('三档电脑都能识别一步将死，终局停止计算', () => {
  let pos = initial(null)
  for (const [from, to] of [
    [53, 45],
    [12, 28],
    [54, 38],
  ]) {
    pos = apply(
      pos,
      legal(pos, from).find((m) => m.to === to)!,
    )
  }
  for (const level of [0, 1, 2] as const) {
    const move = chooseMove({ pos, level, previous: [] }, 2000)
    assert.deepEqual(move, { from: 3, to: 39 })
    assert.equal(chooseMove({ pos: apply(pos, move!), level, previous: [] }), undefined)
  }
})

test('电脑用技能吃子，遵守每枚棋子各自的技能次数', () => {
  const pos = initial()
  pos.loadout!.r = forms.r[0]
  pos.cells.fill(null)
  pos.cells[60] = { kind: 'k', side: 'w' }
  pos.cells[4] = { kind: 'k', side: 'b' }
  pos.cells[56] = { kind: 'r', side: 'w' }
  pos.cells[48] = { kind: 'p', side: 'w' }
  pos.cells[24] = { kind: 'q', side: 'b' }
  const move = chooseMove({ pos, level: 1, previous: [] }, 180)!
  assert.equal(move.skill, 'cannon')
  assert.equal(move.capture, 24)
  const next = apply(pos, move)
  assert.equal(next.cells[24]?.spent, true)
  assert.equal(pos.cells[56]?.spent, undefined)
})

test('人机悔棋退回上一个玩家回合，不能撤掉电脑首步', () => {
  for (const side of ['b', 'w'] as const) {
    let match = start(10, true, undefined, { side, level: 1 })
    assert.equal(undoCount(match), 0)
    for (const count of side === 'w' ? [0, 1, 2] : [1, 2, 1]) {
      const last = match.frames.at(-1)!
      match = advance(match, legal(last.pos)[0], last.time)
      assert.equal(undoCount(match), count)
    }
  }
})

test('紧凑存档还原棋谱、时钟、技能消耗和电脑设定', () => {
  let match = start(5, true, undefined, { side: 'b', level: 2 })
  for (let i = 0; i < 16 && !match.result; i++) {
    const pos = match.frames.at(-1)!.pos
    const moves = legal(pos)
    match = advance(match, moves.find((m) => m.skill) ?? moves[0], {
      w: 300000 - 200 * i,
      b: 300000 - 100 * i,
    })
  }
  const saved = { at: Date.now(), match, time: { w: 290000, b: 280000 } }
  const json = JSON.stringify(pack(saved))
  assert(json.length < JSON.stringify(saved).length / 10)
  assert.deepEqual(unpack(JSON.parse(json)), saved)
})

test('拒绝伪造走法、未知技能和无效时钟', () => {
  const match = start()
  const data = pack({ match, time: match.frames[0].time, at: 123 })
  assert.throws(() => unpack({ ...data, moves: [[60, 4, null, 0, 0]] }))
  assert.throws(() => unpack({ ...data, skills: ['unknown', ...data.skills!.slice(1)] }))
  assert.throws(() => unpack({ ...data, time: { w: -1, b: NaN } }))
})
