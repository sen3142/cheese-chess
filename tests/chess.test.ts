import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  initial,
  apply,
  legal,
  inCheck,
  square,
  key,
  adjudicate,
  notation,
  type Position,
  type Side,
} from '../src/game.ts'
import { forms, kinds, roll, type Kind, type Skill } from '../src/rules.ts'
import { advance, start, format } from '../src/match.ts'

const idx = (s: string) => 'abcdefgh'.indexOf(s[0]) + (8 - Number(s[1])) * 8
function find(p: Position, src: string, dest: string) {
  return legal(p, idx(src)).find((m) => m.to === idx(dest))
}
function play(p: Position, ...moves: string[]) {
  for (const move of moves) {
    const m = find(p, move.slice(0, 2), move.slice(2))
    assert(m, move)
    p = apply(p, m)
  }
  return p
}

function custom(setup: string, skill?: Skill) {
  const loadout = skill ? roll() : null
  if (loadout)
    for (const kind of kinds) {
      const form = forms[kind].find((f) => f.id === skill)
      if (form) loadout[kind] = form
    }
  const p = initial(loadout)
  p.cells.fill(null)
  for (const token of setup.split(' ')) {
    const [side, kind, file, rank] = token
    p.cells[idx(file + rank)] = { side: side as Side, kind: kind as Kind }
  }
  return p
}

test('初始局面 perft，包含所有合法应将', () => {
  function perft(p: Position, d: number): number {
    return d ? legal(p).reduce((sum, m) => sum + perft(apply(p, m), d - 1), 0) : 1
  }
  assert.deepEqual(
    [1, 2, 3, 4].map((d) => perft(initial(null), d)),
    [20, 400, 8902, 197281],
  )
})
test('易位移动车、不能穿越攻击格、移回原位也不能易位', () => {
  const p = custom('wke1 wrh1 wra1 bke8 brd5')
  assert(!find(p, 'e1', 'c1'))
  const q = play(p, 'e1g1')
  assert.equal(q.cells[idx('f1')]?.kind, 'r')
  assert(!find(play(p, 'h1h2', 'e8f8', 'h2h1', 'f8e8'), 'e1', 'g1'))
})
test('吃过路兵只在下一手有效，不能使己方王被将', () => {
  const p = play(initial(null), 'e2e4', 'a7a6', 'e4e5', 'd7d5')
  assert.equal(play(p, 'e5d6').cells[idx('d5')], null)
  assert(!find(play(p, 'h2h3', 'h7h6'), 'e5', 'd6'))
  const q = custom('wkh5 wpg5 bpf5 bra5 bka8')
  q.ep = idx('f6')
  assert(!find(q, 'g5', 'f6'))
})
test('升变四选一、将死、逼和、子力不足', () => {
  const p = custom('wka1 wpe7 bka8')
  assert.equal(legal(p, idx('e7')).length, 4)
  assert.equal(play(p, 'e7e8').cells[idx('e8')]?.kind, 'q')
  const end = (q: Position) => adjudicate(q, legal(q), [])
  assert.deepEqual(end(play(initial(null), 'f2f3', 'e7e5', 'g2g4', 'd8h4')), {
    winner: 'b',
    reason: '将死',
  })
  assert.equal(end(custom('wka1 bqb3 bkc2'))?.reason, '逼和')
  assert.equal(end(custom('wka1 bkd4 bne7'))?.reason, '子力不足')
})
test('重复局面看棋子权利，忽略无关移动', () => {
  const p = initial(null),
    q = play(p, 'g1f3', 'b8c6', 'f3g1', 'c6b8')
  const k = key(p, legal(p))
  assert.equal(key(q, legal(q)), k)
  assert.equal(adjudicate(q, legal(q), [k, k])?.reason, '三次重复局面')
})
test('技能与基础规则共存，18 种形态都能使用', () => {
  const cases: [Skill, string, string, string][] = [
    ['astral', '', 'e1', 'd3'],
    ['blink', '', 'e1', 'g3'],
    ['guardian', 'wbf1', 'e1', 'f1'],
    ['storm', 'wqd1', 'd1', 'c3'],
    ['switch', 'wqd1 wnb1', 'd1', 'b1'],
    ['rift', 'wqd1 wpd2', 'd1', 'd3'],
    ['cannon', 'wra1 wpa2 bpa6', 'a1', 'a6'],
    ['castle', 'wra1 wpa2', 'a1', 'a6'],
    ['bastion', 'wra1', 'a1', 'b2'],
    ['mist', 'wbc1', 'c1', 'c2'],
    ['revive', 'wbc1', 'c1', 'c2'],
    ['prism', 'wbc1 wpd2', 'c1', 'e3'],
    ['thunder', 'wnb1', 'b1', 'b3'],
    ['wind', 'wnb1', 'b1', 'c4'],
    ['shadow', 'wnb1', 'b1', 'd3'],
    ['scout', 'wpa2', 'a2', 'b2'],
    ['lance', 'wpa2 bpa3', 'a2', 'a3'],
    ['charge', 'wpa3', 'a3', 'a5'],
  ]
  for (const [s, extra, from, to] of cases) {
    const p = custom(('wke1 bke8 ' + extra).trim(), s)
    if (s === 'revive') p.taken = [{ kind: 'p', side: 'w' }]
    const m = find(p, from, to)
    assert.equal(m?.skill, s)
    const q = apply(p, m!)
    const u = q.cells[idx(s === 'revive' ? from : to)]!
    assert.equal(!!u.spent, p.loadout![u.kind].once, s)
    assert.equal(q.turn, 'b')
    if (s === 'revive') {
      assert.equal(q.taken.length, 0)
      assert.equal(q.cells[idx(to)]?.kind, 'p')
    }
    if (s === 'guardian' || s === 'switch') assert.equal(q.cells[idx(from)]?.kind, p.cells[idx(to)]?.kind)
  }
})
test('技能威胁参与将军判定，不能忽视炮架或长枪兵', () => {
  const p = custom('wke1 bke8 bre7 bpe5', 'cannon')
  assert(inCheck(p))
  assert(!find(p, 'e1', 'e2'))
  assert(!inCheck({ ...p, cells: p.cells.map((u) => (u ? { ...u, spent: true } : null)) }))
  assert(inCheck(custom('wke1 bke8 bpe2', 'lance')))
})
test('随机镜像开局合法，重新抽取改变形态', () => {
  let last = roll()
  for (let i = 0; i < 100; i++) {
    const p = initial(roll(last))
    assert.notDeepEqual(p.loadout, last)
    assert(!inCheck(p, 'w') && !inCheck(p, 'b'))
    assert(legal(p).length >= 20)
    last = p.loadout!
    for (let j = 0; j < 64; j++) assert.equal(j, idx(square(j)))
  }
})
test('充能和换位只影响相关棋子，旧棋局可完整恢复', () => {
  const p = custom('wke1 bke8 wra1 wrh1 wpa2 wph2 bpa6 bph6', 'cannon')
  const q = play(p, 'a1a6')
  assert(q.cells[idx('a6')]?.spent)
  assert(!q.cells[idx('h1')]?.spent)
  assert(!p.cells[idx('a1')]?.spent)
  assert.equal(p.taken.length, 0)
  assert.equal(q.taken.length, 1)
  const m = custom('wke1 bke8 wbf1 wrh1', 'guardian')
  const swapped = play(m, 'e1f1')
  assert.equal(swapped.cells[idx('e1')]?.kind, 'b')
  assert.equal(swapped.cells[idx('f1')]?.moved, true)
  assert(!find({ ...swapped, turn: 'w' }, 'f1', 'e1'))
})
test('棱镜主教可威胁易位经过的格子，冲锋步兵允许吃过路兵', () => {
  const p = custom('wke1 wrh1 bbc4 brd3 bke8', 'prism')
  assert(!inCheck(p))
  assert(!find(p, 'e1', 'g1'))
  p.cells[idx('c4')]!.spent = true
  assert(find(p, 'e1', 'g1'))
  const charged = custom('wke1 bke8 wpa4 bpb6', 'charge')
  const next = play(charged, 'a4a6', 'b6a5')
  assert.equal(next.cells[idx('a6')], null)
  assert.equal(next.taken.length, 1)
})
test('棋谱和计时跟随对应局面，将死后结束', () => {
  let match = start(10, false)
  for (const text of ['f2f3', 'e7e5', 'g2g4', 'd8h4']) {
    const pos = match.frames.at(-1)!.pos
    match = advance(match, find(pos, text.slice(0, 2), text.slice(2))!, { w: 599999, b: 583090 })
  }
  assert.equal(match.frames[4].label, 'd8–h4#')
  assert.equal(match.result?.winner, 'b')
  assert.equal(format(match.frames[0].time.b), '10:00')
  assert.equal(format(match.frames[4].time.b), '09:44')
})

test('易位后战车将军，棋谱保留将军标记', () => {
  const pos = custom('wke1 wrh1 bkf8')
  const castle = find(pos, 'e1', 'g1')!
  const after = apply(pos, castle)
  assert(inCheck(after))
  assert.equal(notation(after, castle), 'O-O+')
})
