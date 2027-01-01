import { apply, inCheck, insufficient, key, legal, type Move, type Position } from './game.ts'
import type { Kind } from './rules.ts'
import type { Level } from './match.ts'

const value: Record<Kind, number> = { k: 0, q: 930, r: 510, b: 335, n: 325, p: 100 }
const mate = 100000

// Evaluate from the side to move. Permanent jumping powers make a knight
// stronger than its classical counterpart. Keep a small premium for unused skills.
function score(p: Position) {
  let total = 0
  for (let i = 0; i < 64; i++) {
    const u = p.cells[i]
    if (!u) continue
    const x = i % 8,
      y = Math.floor(i / 8)
    const center = 7 - Math.abs(3.5 - x) - Math.abs(3.5 - y)
    const rank = u.side === 'w' ? 7 - y : y
    const form = p.loadout?.[u.kind]
    let v = value[u.kind]
    if (form && !u.spent) v += form.once ? 24 : u.kind === 'n' ? 85 : 18
    switch (u.kind) {
      case 'p':
        v += rank * 7 + center * 4 + (rank >= 5 ? 35 * (rank - 4) : 0)
        break
      case 'n':
        v += center * 11 - (rank === 0 ? 15 : 0)
        break
      case 'b':
        v += center * 6 - (rank === 0 ? 12 : 0)
        break
      case 'r':
        v += rank === 6 ? 24 : 0
        break
      case 'q':
        v += center * 2
        break
      case 'k':
        v += p.taken.length >= 22 ? center * 6 : rank === 0 && (x === 2 || x === 6) ? 48 : -rank * 16
        break
    }
    total += u.side === p.turn ? v : -v
  }
  return total
}

function priority(p: Position, m: Move) {
  const taken =
    m.capture !== undefined ? value[p.cells[m.capture]!.kind] * 10 - value[p.cells[m.from]!.kind] : 0
  return (
    taken + (m.promotion ? value[m.promotion] * 10 : 0) + (m.skill === 'revive' ? 950 : m.castle ? 60 : 0)
  )
}
export type Search = { pos: Position; level: Level; previous: string[] }

// Iterative deepening retains the last fully searched root if the time budget expires.
export function chooseMove(
  { pos, level, previous }: Search,
  budget = [45, 290, 850][level],
): Move | undefined {
  const candidates = legal(pos)
  if (candidates.length < 2) return candidates[0]
  const until = performance.now() + budget
  const stop = Symbol()
  let nodes = 0
  const repeated = new Map<string, number>()
  for (const id of previous) repeated.set(id, (repeated.get(id) ?? 0) + 1)
  function search(p: Position, depth: number, ply: number, alpha: number, beta: number): number {
    if (++nodes % 64 === 0 && performance.now() > until) throw stop
    // At quiet leaves avoid enumerating the full response tree.
    const checked = inCheck(p)
    if (depth === 0 && !checked && ply > 1 && !insufficient(p) && p.halfmoves < 100) return score(p)
    const moves = legal(p)
    if (!moves.length) return checked ? -mate + ply : 0
    const id = key(p, moves)
    const count = repeated.get(id) ?? 0
    if (count >= 2 || insufficient(p) || p.halfmoves >= 100) return 0
    if (depth === 0) return score(p) - (checked ? 36 : 0)
    repeated.set(id, count + 1)
    moves.sort((a, b) => priority(p, b) - priority(p, a))
    let best = -Infinity
    for (const m of moves) {
      const v = -search(apply(p, m), depth - 1, ply + 1, -beta, -alpha)
      if (v > best) best = v
      if (v > alpha) alpha = v
      if (alpha >= beta) break
    }
    if (count) repeated.set(id, count)
    else repeated.delete(id)
    return best
  }
  const root = candidates.map((move) => ({ move, pos: apply(pos, move), estimate: priority(pos, move) }))
  let best = root[0].move
  try {
    for (let depth = 1; depth <= [1, 3, 5][level]; depth++) {
      root.sort((a, b) => b.estimate - a.estimate)
      let high = -Infinity,
        leader = best
      for (const candidate of root) {
        const noise = depth === 1 ? (Math.random() - 0.5) * [145, 22, 10][level] : 0
        const v = -search(candidate.pos, depth - 1, 1, -Infinity, depth === 1 ? Infinity : -high)
        if (v === mate - 1) return candidate.move
        candidate.estimate = v + noise
        if (candidate.estimate > high) {
          leader = candidate.move
          high = candidate.estimate
        }
      }
      best = leader
      if (high > mate - 100 || performance.now() >= until) break
    }
  } catch (error) {
    if (error !== stop) throw error
  }
  return best
}
