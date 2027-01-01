import { Chessground } from '@lichess-org/chessground'
import { cancel as cancelDraw } from '@lichess-org/chessground/draw'
import type { Api } from '@lichess-org/chessground/api'
import type { Config } from '@lichess-org/chessground/config'
import type { Dests, Elements, Key, NumberPair, Role, Pieces } from '@lichess-org/chessground/types'
import { write } from '@lichess-org/chessground/fen'
import { square, type Move, type Position } from './game'
import type { Kind } from './rules'
import type { Frame, Preferences } from './match'
import { prepareSound } from './audio'

export type BoardProps = {
  frame: Frame
  flipped: boolean
  prefs: Preferences
  selected: number | null
  moves: Move[]
  preview?: Kind
  checked: boolean
  canPlay: boolean
  automatic: boolean
  onSelect: (idx: number | null) => void
  onMove: (moves: Move[]) => void
  onHover: (idx: number | null) => void
}

export const roles: Record<Kind, Role> = {
  k: 'king',
  q: 'queen',
  r: 'rook',
  b: 'bishop',
  n: 'knight',
  p: 'pawn',
}
const keys = Array.from({ length: 64 }, (_, i) => square(i) as Key)
const indices = new Map(keys.map((key, i) => [key, i]))
const color = (side: 'w' | 'b') => (side === 'w' ? 'white' : 'black')

// FEN is only the visual position. Rights, charges, revival and history
// always come from the engine, never from Chessground's provisional move.
function boardFen(pos: Position) {
  const pieces: Pieces = new Map()
  pos.cells.forEach((u, i) => {
    if (u) pieces.set(keys[i], { color: color(u.side), role: roles[u.kind] })
  })
  return write(pieces)
}
function legalDests(moves: Move[]): Dests {
  const result: Dests = new Map()
  for (const m of moves) {
    const from = keys[m.from],
      to = keys[m.to]
    const list = result.get(from)
    if (!list) result.set(from, [to])
    else if (!list.includes(to)) list.push(to) // one destination, four promotion choices
  }
  return result
}
const optionsFor = (moves: Move[], from: Key, to: Key) =>
  moves.filter((m) => keys[m.from] === from && keys[m.to] === to)

// Chessground reuses piece nodes of the same color and role. Attach our own
// SVG artwork once per node, and refresh the shared ghost when its role changes.
function mountArt({ board, ghost }: Elements, palette: HTMLElement) {
  const templates = new Map(
    Array.from(palette.querySelectorAll<HTMLElement>('[data-role]'), (el) => [
      el.dataset.role!,
      el.querySelector('svg')!,
    ]),
  )
  const paint = (piece: Element) => {
    const template = templates.get(Array.from(piece.classList).find((c) => templates.has(c)) ?? '')
    if (!template) return
    const svg = template.cloneNode(true) as SVGElement
    if (piece.classList.contains('black')) svg.setAttribute('class', 'piece b')
    piece.replaceChildren(svg)
  }
  const observer = new MutationObserver((changes) => {
    for (const change of changes) {
      if (change.target === ghost) paint(ghost)
      for (const child of change.addedNodes)
        if (child instanceof HTMLElement && child.tagName === 'PIECE') paint(child)
    }
  })
  board.querySelectorAll('piece').forEach(paint)
  observer.observe(board, { childList: true })
  if (ghost) observer.observe(ghost, { attributes: true, attributeFilter: ['class'] })
  return () => observer.disconnect()
}
function locationOf(event: MouseEvent | TouchEvent): NumberPair {
  const point = 'changedTouches' in event ? event.changedTouches[0] : event
  return [point.clientX, point.clientY]
}

export function mountGround(
  host: HTMLElement,
  palette: HTMLElement,
  initial: BoardProps,
  insert: (el: HTMLElement) => void,
) {
  let props = initial
  let unpaint: (() => void) | undefined
  let disposed = false
  let target: HTMLElement | undefined
  let swap: Move[] | undefined
  let held = false
  let origin: Key | undefined
  let travel = false
  let generation = 0
  const api: Api = Chessground(host, {
    fen: boardFen(initial.frame.pos),
    orientation: initial.flipped ? 'black' : 'white',
    coordinates: false,
    autoCastle: false,
    premovable: { enabled: false },
    movable: { free: false, showDests: false },
    draggable: { enabled: true, distance: 3, showGhost: true },
    // A skill can point at a square outside standard chess movement lines.
    drawable: { enabled: true, visible: true, defaultSnapToValidMove: false },
    events: {
      insert: (elements) => {
        unpaint?.()
        unpaint = mountArt(elements, palette)
        insert(elements.board)
      },
    },
  })
  function resetDrag() {
    held = false
    origin = undefined
    travel = false
    swap = undefined
    target?.removeAttribute('data-drop')
    target = undefined
    delete host.dataset.holding
    delete host.dataset.touch
  }
  function cancel() {
    resetDrag()
    cancelDraw(api.state)
    api.cancelMove()
    props.onSelect(null)
  }
  function sync(next: BoardProps, init = false) {
    const { frame, flipped, checked, prefs, moves, canPlay } = next
    const { pos, move } = frame
    const positionChanged = frame !== props.frame
    const changed =
      init ||
      positionChanged ||
      flipped !== props.flipped ||
      canPlay !== props.canPlay ||
      moves !== props.moves
    const animate = prefs.animation && !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const settings = init || prefs.animation !== props.prefs.animation
    if (props.selected !== next.selected && next.selected === null && !held) api.selectSquare(null)
    props = next
    if (!changed && !settings) return
    const id = ++generation
    if (changed) {
      resetDrag()
      cancelDraw(api.state)
      api.cancelMove()
    }
    const fen = boardFen(pos)
    const config: Config = {
      orientation: flipped ? 'black' : 'white',
      turnColor: color(pos.turn),
      lastMove: move ? [keys[move.from], keys[move.to]] : undefined,
      check: checked,
      selected:
        canPlay && next.selected !== null && pos.cells[next.selected]?.side === pos.turn
          ? keys[next.selected]
          : undefined,
      animation: { enabled: animate, duration: 165 },
      movable: {
        free: false,
        color: canPlay ? color(pos.turn) : undefined,
        dests: legalDests(canPlay ? moves : []),
        events: {
          after: (from, to) => {
            if (disposed || id !== generation || !props.canPlay) return
            const options = optionsFor(props.moves, from, to)
            if (options.length) props.onMove(options)
          },
        },
      },
    }
    if (api.getFen() !== fen) {
      config.fen = fen
      // Discard a standard move animation when the engine returns a
      // different position, e.g. the bishop stays in place during revival.
      if (!next.automatic) {
        api.stop()
        config.animation = { enabled: false }
      }
    }
    api.set(config)
    if (config.animation?.enabled !== animate) api.set({ animation: { enabled: animate, duration: 165 } })
    if (positionChanged) api.setShapes([])
    api.state.dom.redrawNow()
  }
  sync(initial, true)
  // A friendly swap target is also a draggable piece. Delay only that tap
  // until release, so dragging the target can still start its own normal move.
  function beforeStart(e: MouseEvent | TouchEvent) {
    if (e.shiftKey || ('button' in e && e.button === 2)) {
      cancel()
      return
    }
    if (!props.canPlay || ('button' in e && e.button !== 0)) return
    if ('touches' in e && e.touches.length !== 1) {
      cancel()
      return
    }
    if (props.prefs.sound) prepareSound(props.prefs.volume)
    const key = api.getKeyAtDomPos(locationOf(e))
    if (!key) return
    origin = key
    const from = api.state.selected
    if (from && api.state.pieces.get(key)?.color === api.state.turnColor) {
      const options = optionsFor(props.moves, from, key)
      if (options.some((m) => m.skill === 'guardian' || m.skill === 'switch')) {
        swap = options
        api.selectSquare(null)
      }
    }
  }
  function afterStart(e: MouseEvent | TouchEvent) {
    if (!origin) return
    const drag = api.state.draggable.current
    if (!drag) {
      // Preserve inspection of the other side's skills. A click-to-move
      // clears dests while the asynchronous Chessground callback is pending.
      const i = indices.get(origin)!
      props.onSelect(api.state.movable.dests && props.frame.pos.cells[i] && props.selected !== i ? i : null)
      resetDrag()
      return
    }
    held = true
    host.dataset.holding = 'true'
    if ('touches' in e) host.dataset.touch = 'true'
    props.onSelect(indices.get(drag.orig)!)
    props.onHover(null)
  }
  function track(e: MouseEvent | TouchEvent) {
    const drag = api.state.draggable.current
    if (!held || !drag || ('touches' in e && e.touches.length !== 1)) return
    const point = locationOf(e)
    if (!travel && Math.hypot(point[0] - drag.origPos[0], point[1] - drag.origPos[1]) < 3) return
    travel = true
    const key = api.getKeyAtDomPos(point)
    const next =
      key && key !== drag.orig
        ? (host.querySelector<HTMLElement>('[data-square="' + key + '"]') ?? undefined)
        : undefined
    if (next === target) return
    target?.removeAttribute('data-drop')
    target = next
    if (next && key) {
      const option = optionsFor(props.moves, drag.orig, key)[0]
      next.dataset.drop = option ? (option.skill ? 'skill' : 'legal') : 'invalid'
    }
  }
  function beforeEnd(e: MouseEvent | TouchEvent) {
    const drawing = api.state.drawable.current
    if (drawing) {
      // A quick right click can finish before Chessground's first draw frame.
      const square = api.getKeyAtDomPos(locationOf(e))
      drawing.mouseSq = square
      drawing.dest = square !== drawing.orig ? square : undefined
      return
    }
    const drag = api.state.draggable.current
    if (!held || !drag) return
    const point = locationOf(e)
    const key = api.getKeyAtDomPos(point)
    if (swap && key === origin && !travel) {
      const options = swap
      cancel()
      props.onMove(options)
      return
    }
    if (!key || key !== drag.orig) {
      const options = key ? optionsFor(props.moves, drag.orig, key) : []
      if (!options.length) {
        const piece = drag.element
        const delta = [point[0] - drag.origPos[0], point[1] - drag.origPos[1]]
        cancel()
        api.state.dom.redrawNow()
        if (
          piece instanceof HTMLElement &&
          props.prefs.animation &&
          !matchMedia('(prefers-reduced-motion: reduce)').matches
        )
          piece.animate(
            [
              { translate: delta[0] + 'px ' + delta[1] + 'px', zIndex: 8 },
              { translate: '0px 0px', zIndex: 8 },
            ],
            { duration: 135, easing: 'ease-out' },
          )
      } else if (!drag.started || ('touches' in e && api.getKeyAtDomPos(drag.pos) !== key)) {
        // Release before the first animation frame, or a touchend whose
        // final coordinates differ from the last coalesced touchmove.
        cancel()
        props.onMove(options)
      }
    }
  }
  function afterEnd() {
    if (!held) return
    resetDrag()
    const key = api.state.selected
    props.onSelect(key ? indices.get(key)! : null)
  }
  function choose(i: number) {
    if (!props.canPlay || held) return
    const key = keys[i]
    const was = api.state.selected
    if (was === key) {
      cancel()
      return
    }
    api.selectSquare(key, true)
    const selected = api.state.selected
    props.onSelect(selected ? indices.get(selected)! : null)
  }
  const control = new AbortController()
  const options = { signal: control.signal }
  const capture = { ...options, capture: true }
  for (const event of ['mousedown', 'touchstart'] as const) {
    host.addEventListener(event, beforeStart, capture)
    host.addEventListener(event, afterStart, options)
  }
  for (const event of ['mousemove', 'touchmove'] as const)
    document.addEventListener(event, track, { ...options, passive: true })
  for (const event of ['mouseup', 'touchend'] as const) {
    document.addEventListener(event, beforeEnd, capture)
    document.addEventListener(event, afterEnd, options)
  }
  function abort() {
    if (held || api.state.drawable.current) cancel()
  }
  document.addEventListener('touchcancel', abort, options)
  window.addEventListener('blur', abort, options)
  window.addEventListener('resize', abort, options)
  window.addEventListener('scroll', abort, options)
  window.addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'Escape') {
        cancel()
        api.setShapes([])
      }
    },
    options,
  )

  return {
    sync,
    choose,
    destroy() {
      disposed = true
      control.abort()
      unpaint?.()
      cancelDraw(api.state)
      api.cancelMove()
      api.destroy()
    },
  }
}
