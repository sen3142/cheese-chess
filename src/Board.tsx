import { useState, useRef, useLayoutEffect } from 'react'
import { Bot, Infinity as InfinityIcon } from 'lucide-react'
import { sideName, square, type Side } from './game'
import { names, kinds } from './rules'
import { format, type Frame } from './match'
import { Avatar, Piece } from './Pieces'
import { createPortal } from 'react-dom'
import { mountGround, roles, type BoardProps } from './ground'
import '@lichess-org/chessground/assets/chessground.base.css'

export function Player({
  side,
  frame,
  ms,
  timed,
  active,
  status,
  name,
  challenge,
}: {
  side: Side
  frame: Frame
  ms: number
  timed: boolean
  active: boolean
  status: string
  name?: string
  challenge?: () => void
}) {
  const captures = frame.pos.taken.filter((t) => t.side !== side)
  return (
    <div className={`player ${active ? 'active' : ''}`}>
      <Avatar side={side} />
      <span className="player-name">{name ?? sideName(side)}</span>
      {challenge && (
        <button type="button" className="challenge" onClick={challenge}>
          <Bot />
          Play Computer
        </button>
      )}
      {status && (
        <span className="status" role="status">
          <i />
          {status}
        </span>
      )}
      <div
        className="captures"
        aria-label={'Captured pieces: ' + captures.map((t) => names[t.kind]).join(', ')}
      >
        {captures.map((u, i) => (
          <Piece key={i} {...u} />
        ))}
      </div>
      <div className={'timer ' + side + ' ' + (timed && ms <= 30000 ? 'urgent' : '')}>
        {timed ? format(ms) : <InfinityIcon aria-label="Untimed" />}
      </div>
    </div>
  )
}

const rank = (i: number) => Math.floor(i / 8)
export function Board(props: BoardProps) {
  const { frame, flipped, prefs, selected, moves, preview, checked, canPlay, onHover } = props
  const { pos, move: last } = frame
  const { cells, turn, loadout } = pos
  const [tabSquare, focusSquare] = useState(flipped ? 12 : 52)
  const [board, insert] = useState<HTMLElement | null>(null)
  const host = useRef<HTMLDivElement>(null)
  const palette = useRef<HTMLDivElement>(null)
  const ground = useRef<ReturnType<typeof mountGround> | null>(null)
  useLayoutEffect(() => {
    const instance = mountGround(host.current!, palette.current!, props, insert)
    ground.current = instance
    return () => {
      ground.current = null
      instance.destroy()
    }
  }, [])
  useLayoutEffect(() => ground.current?.sync(props))

  const order = Array.from({ length: 64 }, (_, i) => (flipped ? 63 - i : i))
  const destinations = new Map(moves.filter((m) => m.from === selected).map((m) => [m.to, m]))

  return (
    <div className="frame" onPointerLeave={() => onHover(null)}>
      <div hidden ref={palette}>
        {kinds.map((k) => (
          <span key={k} data-role={roles[k]}>
            <Piece kind={k} side="w" />
          </span>
        ))}
      </div>
      <div ref={host} className="board cg-wrap" role="group" aria-label="Chessboard" />
      {/* Keep keyboard navigation, skill markers and descriptions in the same
        board as the Chessground pieces. Only Chessground renders moving pieces. */}
      {board &&
        createPortal(
          <div className="squares">
            {order.map((i, index) => {
              const u = cells[i],
                f = u && loadout?.[u.kind]
              const dest = destinations.get(i)
              const danger = checked && u?.kind === 'k' && u.side === turn
              const mark = !!dest && (prefs.markers || dest.skill)
              const hint = u
                ? sideName(u.side) + ' ' + (f?.name || names[u.kind]) + (u.spent ? ', skill used' : '')
                : 'empty'
              const classes = [
                'sq',
                (index + rank(index)) % 2 ? 'dark' : 'light',
                last && (i === last.from || i === last.to) ? 'recent' : '',
                u && u.kind === preview ? 'preview' : '',
                selected === i ? 'selected' : '',
                danger ? 'danger' : '',
                canPlay && u?.side === turn ? 'grabbable' : '',
                u || dest ? 'usable' : '',
              ]
              return (
                <button
                  key={i}
                  type="button"
                  className={classes.join(' ')}
                  data-square={square(i)}
                  tabIndex={tabSquare === i ? 0 : -1}
                  onFocus={() => focusSquare(i)}
                  aria-label={
                    square(i) + ' ' + hint + (dest?.skill ? ' skill move' : dest ? ' legal move' : '')
                  }
                  aria-pressed={selected === i}
                  onClick={(e) => {
                    if (e.detail === 0) ground.current?.choose(i)
                  }}
                  onPointerMove={(e) => {
                    if (f && e.pointerType === 'mouse' && !e.buttons && !e.currentTarget.dataset.rest)
                      e.currentTarget.dataset.rest = 'true'
                  }}
                  onPointerLeave={(e) => {
                    delete e.currentTarget.dataset.rest
                  }}
                  onPointerEnter={(e) => {
                    if (!e.buttons && e.pointerType === 'mouse') onHover(u ? i : null)
                  }}
                  onKeyDown={(e) => {
                    const dir: Record<string, number> = {
                      ArrowUp: -8,
                      ArrowDown: 8,
                      ArrowLeft: -1,
                      ArrowRight: 1,
                    }
                    if (dir[e.key]) {
                      e.preventDefault()
                      const next = index + dir[e.key]
                      if (Math.abs(dir[e.key]) === 1 && rank(next) !== rank(index)) return
                      board?.querySelectorAll('button')[next]?.focus()
                    }
                  }}
                >
                  {prefs.coords && index % 8 === 0 && <span className="coords rank">{square(i)[1]}</span>}
                  {prefs.coords && index >= 56 && <span className="coords file">{square(i)[0]}</span>}
                  {u?.spent && <span className="spent" aria-hidden="true" />}
                  {mark && (
                    <span
                      className={`target ${dest.skill ? 'skill' : ''} ${u ? 'occupied' : ''} ${dest.capture !== undefined ? 'capture' : ''}`}
                    />
                  )}
                  {f && !mark && (
                    <span
                      aria-hidden="true"
                      className={
                        'tip ' +
                        (index < 16 ? 'below ' : '') +
                        (index % 8 < 2 ? 'start' : index % 8 > 5 ? 'end' : '')
                      }
                    >
                      <strong>
                        {f.name} · {u?.spent ? 'Used' : f.once ? 'Once' : 'Reusable'}
                      </strong>
                      {f.summary}
                    </span>
                  )}
                </button>
              )
            })}
          </div>,
          board,
        )}
    </div>
  )
}
