import {
  apply,
  initial,
  key,
  legal,
  notation,
  adjudicate,
  type Position,
  type Move,
  type Result,
  type Side,
} from './game.ts'
import { roll, type Loadout } from './rules.ts'

export type Clock = { w: number; b: number }
export type Frame = { pos: Position; move?: Move; label?: string; key: string; time: Clock }
export const levels = ['Easy', 'Standard', 'Hard'] as const
export type Level = 0 | 1 | 2
export type Computer = { side: Side; level: Level }
export type Match = {
  computer?: Computer
  frames: Frame[]
  minutes: number
  result: Result | null
}
export const defaults = {
  sound: true,
  markers: true,
  coords: true,
  autoFlip: false,
  volume: 65,
  board: 'sage',
  animation: true,
}
export type Switch = 'sound' | 'markers' | 'coords' | 'autoFlip' | 'animation'
export type Preferences = typeof defaults

export function start(minutes = 10, magic = true, previous?: Match, computer?: Computer): Match {
  return createMatch(minutes, magic ? roll(previous?.frames[0].pos.loadout) : null, computer)
}
export function createMatch(minutes: number, loadout: Loadout, computer?: Computer): Match {
  const pos = initial(loadout)
  const time = { w: minutes * 60_000, b: minutes * 60_000 }
  return { minutes, computer, frames: [{ pos, time, key: key(pos, legal(pos)) }], result: null }
}
export function advance(match: Match, move: Move, time: Clock): Match {
  const pos = apply(match.frames.at(-1)!.pos, move)
  const moves = legal(pos)
  const result = adjudicate(
    pos,
    moves,
    match.frames.map((f) => f.key),
  )
  const label = notation(pos, move).replace(/\+$/, result?.winner ? '#' : '+')
  const frame = { pos, move, time, label, key: key(pos, moves) }
  return { ...match, result, frames: [...match.frames, frame] }
}

// Undo through the human's most recent turn, including a pending or completed reply.
export function undoCount(match: Match) {
  const last = match.frames.length - 1
  if (!last) return 0
  if (!match.computer) return 1
  if (match.frames[last].pos.turn === match.computer.side) return 1
  return last >= 2 ? 2 : 0
}

export function format(ms: number) {
  const secs = Math.ceil(Math.max(0, ms) / 1000)
  return [Math.floor(secs / 60), secs % 60].map((v) => String(v).padStart(2, '0')).join(':')
}

export const moveCount = (count: number) => count + (count === 1 ? ' move' : ' moves')
