import { useEffect, useEffectEvent } from 'react'
import type { Match } from './match'
import type { Move } from './game'
import type { Search } from './computer'
import Think from './computer.worker?worker&inline'

// A job belongs to exactly one live position. Pausing, undoing, replacing
// the game or reviewing history discards both the job and its delayed reply.
export function useComputer(
  match: Match,
  moves: Move[],
  enabled: boolean,
  play: (options: Move[]) => void,
) {
  const commit = useEffectEvent((request: Match, move: Move) => {
    if (match === request && enabled && !document.hidden) play([move])
  })
  useEffect(() => {
    const { computer, frames } = match
    const pos = frames.at(-1)!.pos
    if (!enabled || !computer || computer.side !== pos.turn || !moves.length) return
    let worker: Worker | undefined
    let finished = false
    const begun = performance.now()
    let timer = window.setTimeout(() => finish(), 3500)
    function finish(move?: Move) {
      if (finished) return
      finished = true
      worker?.terminate()
      clearTimeout(timer)
      const chosen = moves.find(
        (m) => m.from === move?.from && m.to === move.to && m.promotion === move.promotion,
      )
      // Some embedded browsers block workers. Still allow a legal reply.
      const reply =
        chosen ??
        moves.find((m) => m.promotion === 'q') ??
        moves.find((m) => m.capture !== undefined) ??
        moves[0]
      timer = window.setTimeout(() => commit(match, reply), Math.max(0, 490 - (performance.now() - begun)))
    }
    try {
      worker = new Think()
      worker.onmessage = (e) => finish(e.data)
      worker.onerror = (e) => {
        e.preventDefault()
        finish()
      }
      worker.onmessageerror = () => finish()
      worker.postMessage({
        pos,
        level: computer.level,
        previous: frames.map((f) => f.key),
      } satisfies Search)
    } catch {
      finish()
    }
    return () => {
      finished = true
      worker?.terminate()
      window.clearTimeout(timer)
    }
  }, [match, moves, enabled])
}
