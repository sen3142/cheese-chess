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
      setHint('复制失败，请选中房间号手动复制。')
    }
  }
  if (room) {
    const link = new URL(location.href)
    link.hash = 'room=' + room.code
    return (
      <div className="room-card">
        <div className="room-code">
          <span>房间号</span>
          <strong data-testid="room-code">{room.code}</strong>
          <button aria-label="复制房间号" onClick={() => copy(room.code, 'code')}>
            {copied === 'code' ? <Check /> : <Copy />}
            {copied === 'code' ? '已复制' : '复制'}
          </button>
        </div>
        <div className="seat-row">
          <span>
            <Piece kind="k" side={room.side} />
            你执{room.side === 'w' ? '白' : '黑'}
          </span>
          <span>
            <Zap />
            镜像对决
          </span>
          <span>{room.match.minutes ? room.match.minutes + ' 分钟' : '不限时'}</span>
        </div>
        <div className="connection" role="status">
          {!connected ? (
            <>
              <WifiOff />
              正在重新连接…
            </>
          ) : room.ready ? (
            room.match.result ? (
              '本局已结束'
            ) : room.peer ? (
              '好友已连接'
            ) : (
              '好友已断线，座位保留 3 分钟'
            )
          ) : (
            <>
              <i />
              等待好友加入
            </>
          )}
        </div>
        {!room.ready && (
          <>
            <p>好友打开同一个站点，点「好友对战」，输入上方房间号即可开始。房间等待时间为 30 分钟。</p>
            {local ? (
              <p className="local-tip">你打开的是本机地址。其他设备需使用服务器启动时显示的局域网地址。</p>
            ) : (
              <button className="primary" onClick={() => copy(link.href, 'link')}>
                {copied === 'link' ? <Check /> : <Link2 />}
                {copied === 'link' ? '链接已复制' : '复制邀请链接'}
              </button>
            )}
          </>
        )}
        {room.ready && !room.match.result && (
          <p>
            你是{sideName(room.side)}
            ，白方先行。首步后服务器持续计时，刷新页面可自动回到原座位。双方均不能单独悔棋或重抽技能。
          </p>
        )}
        {hint && <p role="alert">{hint}</p>}
        <button className="leave-link" onClick={exit}>
          <LogOut />
          {!room.ready ? '解散房间' : '离开房间'}
        </button>
      </div>
    )
  }
  return (
    <div className="setup friends">
      <p className="room-intro">每局随机抽取 6 种技能，双方共享。</p>
      <div className="bot-options">
        <div className="option-row">
          <span>我方</span>
          <div className="segments">
            {(['w', 'b'] as const).map((s) => (
              <button key={s} aria-pressed={side === s} onClick={() => setSide(s)}>
                <Piece kind="k" side={s} />
                {s === 'w' ? '执白' : '执黑'}
              </button>
            ))}
          </div>
        </div>
      </div>
      <h3>每方用时</h3>
      <div className="times">
        {roomTimes.map((t) => (
          <button
            key={t}
            className={minutes === t ? 'picked' : ''}
            aria-pressed={minutes === t}
            onClick={() => setMinutes(t)}
          >
            {t ? t + ' 分' : '不限时'}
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
        创建房间
      </button>
      <div className="room-divider">或输入好友的房间号</div>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (busy) return
          if (!roomCode.test(code)) {
            setHint('请输入正确的 6 位房间号。')
            return
          }
          setHint('')
          connect({ type: 'join', code })
        }}
      >
        <input
          aria-label="房间号"
          placeholder="6 位房间号"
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
              setHint(invitedCode ? '' : '请输入正确的 6 位房间号。')
              return
            }
            input(text.replace(/\D/g, '').slice(0, 6))
            setHint('')
          }}
        />
        <button disabled={busy}>
          <UsersRound />
          加入房间
        </button>
      </form>
      {busy ? (
        <p role="status">正在连接房间服务…</p>
      ) : (
        (hint || error) && <p role="alert">{hint || error}</p>
      )}
    </div>
  )
}
