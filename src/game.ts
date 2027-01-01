import { names, roll, type Kind, type Loadout, type Skill } from './rules.ts'

export type Side = 'w' | 'b'
export type Unit = { side: Side; kind: Kind; moved?: boolean; spent?: boolean }
export type Position = {
  cells: (Unit | null)[]
  turn: Side
  loadout: Loadout
  ep: number | null
  halfmoves: number
  taken: Unit[]
}
export type Move = {
  from: number
  to: number
  skill?: Skill
  capture?: number
  promotion?: Kind
  castle?: 'short' | 'long'
}
export type Result = { winner?: Side; reason: string }

export const opposite = (s: Side): Side => (s === 'w' ? 'b' : 'w')
export const sideName = (s: Side) => (s === 'w' ? 'White' : 'Black')
export const square = (i: number) => 'abcdefgh'[i % 8] + (8 - Math.floor(i / 8))
const row = (i: number) => Math.floor(i / 8)
const home = (s: Side) => (s === 'w' ? 7 : 0)
const forward = (s: Side) => (s === 'w' ? -1 : 1)
const straight = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
]
const diagonal = [
  [1, 1],
  [-1, 1],
  [1, -1],
  [-1, -1],
]
const rays = [...straight, ...diagonal]
const jumps = (n: number) =>
  diagonal.flatMap(([x, y]) => [
    [n * x, y],
    [x, n * y],
  ])
const knights = jumps(2)
const longJumps = jumps(3)
const backRow: Kind[] = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r']
export const promotions: Kind[] = ['q', 'r', 'b', 'n']

export function initial(loadout: Loadout = roll()): Position {
  const cells = Array.from({ length: 64 }, (_, i): Unit | null => {
    const r = row(i)
    if (r > 1 && r < 6) return null
    return { side: r < 2 ? 'b' : 'w', kind: r === 0 || r === 7 ? backRow[i % 8] : 'p' }
  })
  return { cells, turn: 'w', ep: null, halfmoves: 0, taken: [], loadout }
}

function offset(from: number, x: number, y: number) {
  const col = (from % 8) + x,
    r = row(from) + y
  return col < 0 || col >= 8 || r < 0 || r >= 8 ? -1 : r * 8 + col
}

// Attack probes only need targets occupied by the opposing king. They never
// test whose turn it is or recurse through castling / self-check.
function candidates(p: Position, from: number, probe = false): Move[] {
  const { cells: c } = p
  const unit = c[from]!
  const { kind, side } = unit
  const skill = !unit.spent ? p.loadout?.[kind].id : undefined
  const moves: Move[] = []
  function add(to: number, extra?: Skill, mode: 'both' | 'empty' | 'eat' = 'both') {
    if (to < 0) return
    const target = c[to]
    if (probe && target?.kind !== 'k') return
    if (target?.side === side || (!probe && target?.kind === 'k')) return
    if (target ? mode === 'empty' : mode === 'eat' || probe) return
    const move: Move = { from, to }
    if (target) move.capture = to
    if (extra) move.skill = extra
    if (kind === 'p' && row(to) === home(opposite(side))) {
      for (const promotion of promotions) moves.push({ ...move, promotion })
    } else moves.push(move)
  }
  function leap(dirs: number[][], scale = 1, extra?: Skill, empty = false) {
    for (const [x, y] of dirs) add(offset(from, x * scale, y * scale), extra, empty ? 'empty' : 'both')
  }
  if (kind === 'p') {
    const dy = forward(side),
      next = from + 8 * dy
    if (!c[next]) {
      add(next, undefined, 'empty')
      const fresh = !unit.moved && row(from) === home(side) + dy
      if (fresh || skill === 'charge') add(offset(from, 0, 2 * dy), fresh ? undefined : skill, 'empty')
    } else if (skill === 'lance') add(next, skill, 'eat')
    for (const dx of [-1, 1]) {
      const to = offset(from, dx, dy)
      add(to, undefined, 'eat')
      if (!probe && to === p.ep && c[to - 8 * dy]?.kind === 'p' && c[to - 8 * dy]?.side !== side) {
        moves.push({ from, to, capture: to - 8 * dy })
      }
      if (skill === 'scout') add(offset(from, dx, 0), skill, 'empty')
    }
  }
  if (kind === 'n') {
    leap(knights)
    if (skill === 'thunder') leap(straight, 2, skill)
    if (skill === 'wind') leap(longJumps, 1, skill)
    if (skill === 'shadow') leap(diagonal, 2, skill)
  }
  if (kind === 'k') {
    leap(rays)
    if (skill === 'astral') leap(knights, 1, skill, true)
    if (skill === 'blink') leap(diagonal, 2, skill, true)
    if (!probe && skill === 'guardian') {
      for (const [x, y] of rays) {
        const to = offset(from, x, y),
          u = c[to]
        if (u?.side === side && ['r', 'n', 'b'].includes(u.kind)) moves.push({ from, to, skill })
      }
    }
    if (!probe && !unit.moved && from === home(side) * 8 + 4 && !inCheck(p, side)) {
      for (const sign of [-1, 1]) {
        const rook = c[from + (sign === 1 ? 3 : -4)]
        if (rook?.side !== side || rook.kind !== 'r' || rook.moved) continue
        if (c[from + sign] || c[from + 2 * sign] || (sign < 0 && c[from - 3])) continue
        if (inCheck(apply(p, { from, to: from + sign }), side)) continue
        moves.push({ from, to: from + 2 * sign, castle: sign === 1 ? 'short' : 'long' })
      }
    }
  }
  if (kind === 'r' || kind === 'b' || kind === 'q') {
    const dirs = kind === 'r' ? straight : kind === 'b' ? diagonal : rays
    for (const [x, y] of dirs) {
      let over = false
      for (let d = 1; d < 8; d++) {
        const to = offset(from, x * d, y * d)
        if (to < 0) break
        if (!over) add(to)
        else if (skill === 'rift') {
          add(to, skill)
          break
        } else if (skill === 'cannon') add(to, skill, 'eat')
        else add(to, skill, skill === 'castle' ? 'empty' : 'both')
        if (!c[to]) continue
        if (over) break
        if (
          skill === 'cannon' ||
          (skill === 'rift' && d === 1) ||
          ((skill === 'castle' || skill === 'prism') && c[to]?.side === side)
        )
          over = true
        else break
      }
    }
    if (skill === 'bastion') leap(diagonal, 1, skill)
    if (skill === 'mist') leap(straight, 1, skill, true)
    if (skill === 'storm') leap(knights, 1, skill)
    if (!probe && skill === 'switch') {
      c.forEach((u, to) => {
        if (u?.side === side && (u.kind === 'n' || u.kind === 'b')) moves.push({ from, to, skill })
      })
    }
    if (!probe && skill === 'revive' && p.taken.some((u) => u.side === side && u.kind === 'p')) {
      for (const [x, y] of straight) {
        const to = offset(from, x, y)
        if (to >= 8 && to < 56 && !c[to]) moves.push({ from, to, skill })
      }
    }
  }
  return moves
}

export function inCheck(p: Position, side: Side = p.turn) {
  const king = p.cells.findIndex((u) => u?.side === side && u.kind === 'k')
  return p.cells.some((u, i) => u && u.side !== side && candidates(p, i, true).some((m) => m.to === king))
}

export function legal(p: Position, from?: number) {
  const moves: Move[] = []
  p.cells.forEach((u, i) => {
    if (u?.side !== p.turn || (from !== undefined && from !== i)) return
    for (const m of candidates(p, i)) {
      if (!inCheck(apply(p, m), p.turn)) moves.push(m)
    }
  })
  return moves
}

// Only apply moves returned by legal(). Each result owns its changed state,
// so undo restores en passant, castling rights and skill charges together.
export function apply(p: Position, move: Move): Position {
  const { from, to, skill, capture, promotion, castle } = move
  const cells = p.cells.slice(),
    unit = cells[from]!,
    side = unit.side
  let taken = p.taken
  if (capture !== undefined) {
    taken = [...taken, cells[capture]!]
    cells[capture] = null
  }
  const spent = unit.spent || (!!skill && p.loadout?.[unit.kind].once)
  if (skill === 'revive') {
    const index = taken.findIndex((u) => u.side === side && u.kind === 'p')
    taken = taken.filter((_, i) => i !== index)
    cells[from] = { ...unit, spent: true }
    cells[to] = { side, kind: 'p', moved: true, spent: p.loadout?.p.once }
  } else {
    cells[from] = cells[to] ? { ...cells[to]!, moved: true } : null
    cells[to] = promotion ? { side, kind: promotion, moved: true } : { ...unit, moved: true, spent }
  }
  if (castle) {
    const rook = castle === 'short' ? from + 3 : from - 4
    cells[(from + to) / 2] = { ...cells[rook]!, moved: true }
    cells[rook] = null
  }
  const ep = unit.kind === 'p' && !promotion && Math.abs(to - from) === 16 ? (to + from) / 2 : null
  const reset = unit.kind === 'p' || capture !== undefined || skill === 'revive'
  return {
    cells,
    turn: opposite(side),
    ep,
    halfmoves: reset ? 0 : p.halfmoves + 1,
    taken,
    loadout: p.loadout,
  }
}

function hasRights(p: Position, i: number, u: Unit) {
  if (u.moved) return false
  if (u.kind === 'p') return row(i) === home(u.side) + forward(u.side)
  if (u.kind !== 'r' && u.kind !== 'k') return false
  const base = home(u.side) * 8
  const fresh = (sq: number, kind: Kind) => {
    const t = p.cells[base + sq]
    return t?.side === u.side && t.kind === kind && !t.moved
  }
  return fresh(4, 'k') && (u.kind === 'r' || fresh(0, 'r') || fresh(7, 'r'))
}

export function key(p: Position, moves: Move[]) {
  const board = p.cells
    .map((u, i) => (!u ? '-' : u.side + u.kind + (u.spent ? '!' : '') + (hasRights(p, i, u) ? '+' : '')))
    .join('')
  const ep =
    p.ep !== null && moves.some((m) => m.to === p.ep && m.capture !== undefined && m.capture !== m.to)
      ? p.ep
      : '-'
  const dead =
    p.loadout?.b.id === 'revive'
      ? p.taken
          .filter((u) => u.kind === 'p')
          .map((u) => u.side)
          .sort()
          .join('')
      : ''
  return board + '/' + p.turn + '/' + ep + '/' + dead
}

export function insufficient(p: Position) {
  const rest = p.cells.flatMap((u, i) => (u && u.kind !== 'k' ? [i] : []))
  if (!rest.length) return true
  if (p.loadout) return false
  if (rest.length === 1 && p.cells[rest[0]]?.kind === 'n') return true
  const color = (i: number) => (row(i) + i) % 2
  return rest.every((i) => p.cells[i]?.kind === 'b' && color(i) === color(rest[0]))
}

export function adjudicate(p: Position, moves: Move[], previousKeys: string[]): Result | null {
  if (!moves.length) return inCheck(p) ? { winner: opposite(p.turn), reason: 'Checkmate' } : { reason: 'Stalemate' }
  if (insufficient(p)) return { reason: 'Insufficient material' }
  if (p.halfmoves >= 100) return { reason: 'Fifty-move rule' }
  const current = key(p, moves)
  if (previousKeys.filter((k) => k === current).length >= 2) return { reason: 'Threefold repetition' }
  return null
}

export function notation(p: Position, m: Move) {
  if (m.castle) return (m.castle === 'short' ? 'O-O' : 'O-O-O') + (inCheck(p) ? '+' : '')
  const separator =
    m.skill === 'revive'
      ? '＋'
      : m.skill === 'guardian' || m.skill === 'switch'
        ? '⇄'
        : m.capture !== undefined
          ? '×'
          : '–'
  return (
    square(m.from) +
    separator +
    square(m.to) +
    (m.promotion ? '=' + names[m.promotion] : '') +
    (inCheck(p) ? '+' : '')
  )
}
