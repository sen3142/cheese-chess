import { useEffect, useRef, useState } from 'react'
import { advance, type Clock, type Match } from './match'
import { legal, type Move } from './game'
import { archive, unpack } from './storage'
import {
  roomPath,
  roomCode,
  type Command,
  type Hello,
  type Reply,
  type Snapshot,
  type Credentials,
} from './protocol'

const storageKey = 'cheese.friend.seat'
export function invitation(hash = location.hash) {
  const code = hash.startsWith('#room=') ? hash.slice(6) : ''
  return roomCode.test(code) ? code : undefined
}
export const canConnect = location.protocol === 'https:' || location.protocol === 'http:'
function savedSeat(): Credentials | undefined {
  if (!canConnect) return
  try {
    const s = JSON.parse(sessionStorage.getItem(storageKey) ?? 'null')
    if (s && roomCode.test(s.code) && typeof s.ticket === 'string' && s.ticket.length === 32) return s
  } catch {
    /* Session storage is optional. */
  }
}
function remember(seat?: Credentials) {
  try {
    if (seat) sessionStorage.setItem(storageKey, JSON.stringify(seat))
    else sessionStorage.removeItem(storageKey)
  } catch {
    /* The open tab can still reconnect from memory. */
  }
}
export type Room = Pick<Snapshot, 'code' | 'round' | 'ready' | 'side' | 'peer' | 'again'> & {
  match: Match
  time: Clock
  at: number
}
// Only replay the entire log when connecting or catching up after missed moves.
function decode(s: Snapshot, old?: Room): Match {
  if (old && s.code === old.code && s.round === old.round && !s.warning) {
    const match = old.match
    const ply = match.frames.length - 1
    if (s.game.moves.length === ply) {
      if (!s.game.result || match.result) return match
      return { ...match, result: s.game.result }
    }
    if (s.game.moves.length === ply + 1) {
      const [from, to, promotion, w, b] = s.game.moves[ply]
      const move = legal(match.frames[ply].pos, from).find(
        (m) => m.from === from && m.to === to && (m.promotion ?? null) === promotion,
      )
      if (move) return { ...advance(match, move, { w, b }), result: s.game.result }
    }
  }
  return unpack(s.game).match
}

export function useRooms() {
  const [room, setRoom] = useState<Room>()
  const [error, report] = useState('')
  const [busy, setBusy] = useState(false)
  const [connected, setConnected] = useState(false)
  const [restoring, setRestoring] = useState(() => !!savedSeat())
  const current = useRef<Room | undefined>(undefined)
  const credentials = useRef<Credentials | undefined>(undefined)
  const socket = useRef<WebSocket | undefined>(undefined)
  const retry = useRef<number | undefined>(undefined)
  const sent = useRef(false)
  const attempts = useRef(0)
  const [invite, setInvite] = useState(invitation)

  function shutdown() {
    window.clearTimeout(retry.current)
    const old = socket.current
    socket.current = undefined
    old?.close()
  }
  function forget(message = '') {
    shutdown()
    credentials.current = undefined
    current.current = undefined
    remember()
    setRoom(undefined)
    setRestoring(false)
    setBusy(false)
    setConnected(false)
    report(message)
    sent.current = false
    attempts.current = 0
  }
  function connect(hello: Hello) {
    shutdown()
    setConnected(false)
    if (hello.type !== 'resume') {
      report('')
      setBusy(true)
    }
    const endpoint = new URL(roomPath, location.href)
    endpoint.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:'
    let ws: WebSocket
    try {
      ws = new WebSocket(endpoint)
    } catch {
      forget('Could not connect. Open the hosted game to play online.')
      return
    }
    socket.current = ws
    let heard = Date.now()
    let joined = false
    const watchdog = window.setInterval(() => {
      if (ws !== socket.current) {
        clearInterval(watchdog)
        return
      }
      if (Date.now() - heard > (joined ? 25000 : 9000)) ws.close()
      else if (joined && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: 'ping' }))
    }, 5000)
    ws.onopen = () => {
      if (socket.current === ws) ws.send(JSON.stringify(hello))
    }
    ws.onmessage = (event) => {
      if (socket.current !== ws) return
      heard = Date.now()
      try {
        const packet: Reply = JSON.parse(event.data)
        if (packet.type === 'pong') return
        if (packet.type === 'closed') {
          forget(packet.message)
          return
        }
        if (packet.type !== 'state') throw new Error()
        const { code, round, side, peer, ready, again, ticket, game } = packet
        const match = decode(packet, current.current)
        if (match.result && !current.current?.match.result) {
          const id = code + '-' + round
          let archived = false
          try {
            archived = sessionStorage.getItem('cheese.friend.last') === id
          } catch {
            /* Storage may be blocked. */
          }
          if (!archived && archive({ match, time: game.time, at: Date.now() })) {
            try {
              sessionStorage.setItem('cheese.friend.last', id)
            } catch {
              /* No persistent history. */
            }
          }
        }
        joined = true
        attempts.current = 0
        sent.current = false
        credentials.current = { code, ticket }
        remember({ code, ticket })
        current.current = {
          code,
          round,
          side,
          peer,
          ready,
          again,
          match,
          time: game.time,
          at: performance.now(),
        }
        setRoom(current.current)
        setConnected(true)
        setRestoring(false)
        setBusy(false)
        report(packet.warning ?? '')
        setInvite(undefined)
        if (location.hash.startsWith('#room='))
          history.replaceState(null, '', location.pathname + location.search)
      } catch {
        forget('Could not load the room. Refresh and try again.')
      }
    }
    ws.onclose = () => {
      window.clearInterval(watchdog)
      if (socket.current !== ws) return
      socket.current = undefined
      setConnected(false)
      setBusy(false)
      sent.current = false
      if (!credentials.current) {
        report('Could not reach the room server. Make sure both players are on the same site.')
        return
      }
      retry.current = window.setTimeout(
        () => {
          if (credentials.current) connect({ type: 'resume', ...credentials.current })
        },
        Math.min(5000, 500 * 2 ** attempts.current++),
      )
    }
  }
  useEffect(() => {
    const stored = savedSeat()
    if (stored) {
      credentials.current = stored
      connect({ type: 'resume', ...stored })
    }
    function resume() {
      if (credentials.current && (!socket.current || socket.current.readyState >= WebSocket.CLOSING))
        connect({ type: 'resume', ...credentials.current })
    }
    function hide() {
      shutdown()
    }
    function fromLink() {
      if (!credentials.current && invitation()) setInvite(invitation())
    }
    window.addEventListener('hashchange', fromLink)
    window.addEventListener('online', resume)
    window.addEventListener('pageshow', resume)
    window.addEventListener('pagehide', hide)
    return () => {
      shutdown()
      window.removeEventListener('hashchange', fromLink)
      window.removeEventListener('online', resume)
      window.removeEventListener('pageshow', resume)
      window.removeEventListener('pagehide', hide)
    }
  }, [])
  function command(req: Command) {
    const ws = socket.current
    if (!connected || ws?.readyState !== WebSocket.OPEN || sent.current) return
    sent.current = true
    setBusy(true)
    ws.send(JSON.stringify(req))
  }
  function leave() {
    if (socket.current?.readyState === WebSocket.OPEN && room && connected)
      socket.current.send(JSON.stringify({ type: 'leave' }))
    forget()
  }
  return {
    room,
    busy,
    connected,
    error,
    restoring,
    invite,
    connect,
    leave,
    dismiss: () => {
      report('')
      setInvite(undefined)
      if (invitation()) history.replaceState(null, '', location.pathname + location.search)
      if (!room) {
        shutdown()
        setBusy(false)
      }
    },
    move: (m: Move) => {
      if (room)
        command({
          type: 'move',
          round: room.round,
          ply: room.match.frames.length - 1,
          from: m.from,
          to: m.to,
          promotion: m.promotion,
        })
    },
    again: () => {
      if (room) command({ type: 'again', round: room.round })
    },
    resign: () => {
      if (room) command({ type: 'resign', round: room.round })
    },
  }
}
export type Network = ReturnType<typeof useRooms>
