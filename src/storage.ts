import { legal, type Result } from './game.ts'
import { forms, kinds, type Loadout, type Skill, type Kind } from './rules.ts'
import {
  advance,
  createMatch,
  defaults,
  start,
  type Clock,
  type Match,
  type Preferences,
  type Computer,
} from './match.ts'

export const activeKey = 'cheese.2.active'
const recentKey = 'cheese.2.recent'
const limit = 8
export type SavedGame = { match: Match; time: Clock; at: number }
type Ply = [number, number, Kind | null, number, number]
type RecordV2 = {
  at: number
  minutes: number
  computer?: Computer
  skills: Skill[] | null
  moves: Ply[]
  time: Clock
  result: Result | null
}

// Persist only the setup, moves and clocks. Never trust stored boards, skill
// descriptions or move annotations, even when migrating an older save.
export function pack({ match, time, at }: SavedGame): RecordV2 {
  const { minutes, computer, frames, result } = match
  const setup = frames[0].pos.loadout
  return {
    at,
    minutes,
    computer,
    skills: setup ? kinds.map((k) => setup[k].id) : null,
    time,
    result,
    moves: frames
      .slice(1)
      .map(({ move, time }) => [move!.from, move!.to, move!.promotion ?? null, time.w, time.b]),
  }
}
function valid(ok: unknown): asserts ok {
  if (!ok) throw new Error('Could not restore the game')
}

// Earlier saves stored these three results as Chinese display strings.
const manualResults = [
  ['Resignation', '认输'],
  ['Time expired', '超时'],
  ['Disconnect timeout', '断线超时'],
] as const
function loadout(ids: Skill[] | null): Loadout {
  if (ids === null) return null
  valid(Array.isArray(ids) && ids.length === kinds.length)
  return Object.fromEntries(
    kinds.map((kind, i) => {
      const form = forms[kind].find((f) => f.id === ids[i])
      valid(form)
      return [kind, form]
    }),
  ) as Loadout
}
function checkTime(time: Clock, minutes: number) {
  valid([time.w, time.b].every((t) => Number.isFinite(t) && t >= 0 && t <= minutes * 60000))
  return { w: time.w, b: time.b }
}
export function unpack(input: unknown): SavedGame {
  const { minutes, computer, skills, time, moves, result, at } = input as RecordV2
  valid(Number.isSafeInteger(at) && at >= 0 && at <= 8.64e15)
  valid([0, 5, 10, 15, 30].includes(minutes))
  valid(!computer || (['w', 'b'].includes(computer.side) && [0, 1, 2].includes(computer.level)))
  valid(Array.isArray(moves) && moves.length <= 4096)
  let match = createMatch(
    minutes,
    loadout(skills),
    computer ? { side: computer.side, level: computer.level } : undefined,
  )
  for (const [from, to, promotion, w, b] of moves) {
    valid(Number.isInteger(from) && from >= 0 && from < 64)
    const move = legal(match.frames.at(-1)!.pos, from).find(
      (m) => m.from === from && m.to === to && (m.promotion ?? null) === promotion,
    )
    valid(move && !match.result)
    match = advance(match, move, checkTime({ w, b }, minutes))
  }
  if (!match.result && result) {
    const reason = manualResults.find(
      ([label, legacy]) => result.reason === label || result.reason === legacy,
    )?.[0]
    valid((result.winner === 'w' || result.winner === 'b') && reason)
    match.result = { winner: result.winner, reason }
  }
  return { at, match, time: checkTime(time, minutes) }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch {
    return false
  }
}
function read(key: string) {
  const raw = localStorage.getItem(key)
  return raw === null ? undefined : JSON.parse(raw)
}

export function readPreferences(): { prefs: Preferences; flipped: boolean } {
  const prefs = { ...defaults }
  try {
    const data = read('cheese.2.prefs') ?? read('arcane.1.prefs')
    if (data) {
      for (const k of ['sound', 'markers', 'coords', 'autoFlip', 'animation'] as const)
        if (typeof data[k] === 'boolean') prefs[k] = data[k]
      if (Number.isInteger(data.volume) && data.volume >= 0 && data.volume <= 100)
        prefs.volume = data.volume
      if (['sage', 'wood', 'ocean', 'olive'].includes(data.board)) prefs.board = data.board
      if (!prefs.volume) prefs.sound = false
    }
    const flipped = data?.flipped ?? read('arcane.1.flipped')
    return { prefs, flipped: flipped === true }
  } catch {
    return { prefs, flipped: false }
  }
}
export const writePreferences = (prefs: Preferences, flipped: boolean) =>
  write('cheese.2.prefs', { ...prefs, flipped })
export const saveGame = (game: SavedGame) => write(activeKey, pack(game))

export function loadGame(): SavedGame & { issue?: string } {
  const fresh = () => {
    const match = start()
    return { match, time: match.frames[0].time, at: Date.now() }
  }
  try {
    const data = read(activeKey)
    if (data !== undefined) return unpack(data)
    const old = read('arcane.1.match') as Match | undefined
    if (!old) return fresh()
    const time = read('arcane.1.time') ?? old.frames.at(-1)!.time
    return unpack(pack({ match: old, time, at: Date.now() }))
  } catch (e) {
    return {
      ...fresh(),
      issue:
        e instanceof DOMException
          ? 'This browser could not save your game.'
          : 'Could not load the last saved game. A new game is ready.',
    }
  }
}

export function recentGames(): SavedGame[] {
  try {
    const records: unknown = read(recentKey)
    if (!Array.isArray(records)) return []
    return records.slice(0, limit).flatMap((record) => {
      try {
        return [unpack(record)]
      } catch {
        return []
      }
    })
  } catch {
    return []
  }
}
export function storeRecent(games: SavedGame[]) {
  return write(recentKey, games.slice(0, limit).map(pack))
}
export function archive(game: SavedGame, rest = recentGames()) {
  return storeRecent(game.match.frames.length > 1 || game.match.result ? [game, ...rest] : rest)
}
