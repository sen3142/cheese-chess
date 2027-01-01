import { useState } from 'react'
import { Check, Copy, Link2, LogOut, Plus, UsersRound, WifiOff, Zap } from 'lucide-react'
import { sideName, type Side } from './game'
import { Piece } from './Pieces'
import { roomCode, roomTimes } from './protocol'
import { invitation, type Network } from './useRooms'

export function Friends({ network, exit }: { network: Network; exit: () => void }) {
  const { room, connected, busy, connect, error, invite } = network
  const [minutes, setMinutes] = useState(10)
  const [side, setSide] = useState<Side>('w')
  const [code, input] = useState(invite ?? '')
  const [hint, setHint] = useState('')
  const [copied, copiedTo] = useState('')
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)
  async function copy(text: string, key: string) {
    try {
      if (navigator.clipboard) await navigator.clipboard.writeText(text)
      else {
        const el = document.createElement('textarea')
        el.className = 'copy-source'
        el.value = text
        document.querySelector('dialog')!.appendChild(el)
        el.select()
        try {
          if (!document.execCommand('copy')) throw new Error()
        } finally {
          el.remove()
        }
      }
      copiedTo(key)
      setHint('')
      window.setTimeout(() => copiedTo(''), 1800)
    } catch {
      setHint('Could not copy. Select the room code and copy it manually.')
    }
  }
  if (room) {
    const link = new URL(location.href)
    link.hash = 'room=' + room.code
    return (
      <div className="room-card">
        <div className="room-code">
          <span>Room code</span>
          <strong data-testid="room-code">{room.code}</strong>
          <button aria-label="Copy room code" onClick={() => copy(room.code, 'code')}>
            {copied === 'code' ? <Check /> : <Copy />}
            {copied === 'code' ? 'Copied' : 'Copy'}
          </button>
        </div>
        <div className="seat-row">
          <span>
            <Piece kind="k" side={room.side} />
            You play {sideName(room.side)}
          </span>
          <span>
            <Zap />
            Skill Chess
          </span>
          <span>{room.match.minutes ? room.match.minutes + ' min' : 'Untimed'}</span>
        </div>
        <div className="connection" role="status">
          {!connected ? (
            <>
              <WifiOff />
              Reconnecting…
            </>
          ) : room.ready ? (
            room.match.result ? (
              'Game over'
            ) : room.peer ? (
              'Friend connected'
            ) : (
              'Friend disconnected. Their seat is held for 3 minutes.'
            )
          ) : (
            <>
              <i />
              Waiting for a friend
            </>
          )}
        </div>
        {!room.ready && (
          <>
            <p>
              Ask your friend to open this site and enter the code under “Play a Friend.” The room stays
              open for 30 minutes.
            </p>
            {local ? (
              <p className="local-tip">
                This address works on this device only. To join from your local network, use the address
                shown in the server terminal.
              </p>
            ) : (
              <button className="primary" onClick={() => copy(link.href, 'link')}>
                {copied === 'link' ? <Check /> : <Link2 />}
                {copied === 'link' ? 'Link copied' : 'Copy invite link'}
              </button>
            )}
          </>
        )}
        {room.ready && !room.match.result && (
          <p>
            White moves first. The server runs the clocks after the first move. Refresh this tab to
            reconnect. Online games have no undo or skill rerolls.
          </p>
        )}
        {hint && <p role="alert">{hint}</p>}
        <button className="leave-link" onClick={exit}>
          <LogOut />
          {!room.ready ? 'Close Room' : 'Leave Room'}
        </button>
      </div>
    )
  }
  return (
    <div className="setup friends">
      <p className="room-intro">Both players share the same six randomly selected skills.</p>
      <div className="bot-options">
        <div className="option-row">
          <span>Play as</span>
          <div className="segments">
            {(['w', 'b'] as const).map((s) => (
              <button key={s} aria-pressed={side === s} onClick={() => setSide(s)}>
                <Piece kind="k" side={s} />
                {sideName(s)}
              </button>
            ))}
          </div>
        </div>
      </div>
      <h3>Time per side</h3>
      <div className="times">
        {roomTimes.map((t) => (
          <button
            key={t}
            className={minutes === t ? 'picked' : ''}
            aria-pressed={minutes === t}
            onClick={() => setMinutes(t)}
          >
            {t ? t + ' min' : 'Untimed'}
          </button>
        ))}
      </div>
      <button
        className="primary"
        disabled={busy}
        onClick={() => {
          setHint('')
          connect({ type: 'create', minutes, side })
        }}
      >
        <Plus />
        Create Room
      </button>
      <div className="room-divider">Or enter a room code</div>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (busy) return
          if (!roomCode.test(code)) {
            setHint('Enter a valid 6-digit room code.')
            return
          }
          setHint('')
          connect({ type: 'join', code })
        }}
      >
        <input
          aria-label="Room code"
          placeholder="6-digit code"
          inputMode="numeric"
          autoComplete="off"
          value={code}
          onChange={(e) => {
            const text = e.target.value.normalize('NFKC').trim()
            const hash = text.indexOf('#')
            if (hash !== -1 || text.includes('://')) {
              // Read the invite fragment before filtering digits from a LAN address.
              const invitedCode = hash === -1 ? undefined : invitation(text.slice(hash))
              input(invitedCode ?? '')
              setHint(invitedCode ? '' : 'Enter a valid 6-digit room code.')
              return
            }
            input(text.replace(/\D/g, '').slice(0, 6))
            setHint('')
          }}
        />
        <button disabled={busy}>
          <UsersRound />
          Join
        </button>
      </form>
      {busy ? <p role="status">Connecting…</p> : (hint || error) && <p role="alert">{hint || error}</p>}
    </div>
  )
}
