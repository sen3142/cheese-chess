import { useState, useEffect, useMemo, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import {
  BookOpen,
  Menu,
  UsersRound,
  LogOut,
  Radio,
  Archive,
  X,
  CircleHelp,
  ChevronRight,
  Plus,
  PanelRightClose,
  PanelRightOpen,
  Flag,
  RefreshCw,
  Settings as SettingsIcon,
  Trophy,
  Undo2,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { inCheck, legal, opposite, sideName, type Move, type Result, type Side } from './game'
import { names, type Kind } from './rules'
import {
  advance,
  levels,
  undoCount,
  type Computer,
  type Frame,
  start,
  type Switch,
  type Match,
  type Clock,
} from './match'
import {
  readPreferences,
  writePreferences,
  loadGame,
  saveGame,
  activeKey,
  archive,
  storeRecent,
  type SavedGame,
} from './storage'
import { useComputer } from './useComputer'
import { playSound, setLevel, type Cue } from './audio'
import { Piece } from './Pieces'
import cheese from './cheese.svg?inline'
import { Board, Player } from './Board'
import { Library, Banner, Guide, Help, Modal, Powers, RecordPanel, Settings, Setup } from './Panels'
import { useRooms, canConnect, type Network } from './useRooms'
import { Friends } from './Friends'
import './style.css'
import './friends.css'

const titles = {
  friends: '好友对战',
  leave: '离开房间',
  library: '我的对局',
  guide: '棋子图鉴',
  help: '玩法说明',
  setup: '新对局',
  settings: '对局设置',
  resign: '确认认输',
  promotion: '选择升变棋子',
  end: '对局结束',
}
type Dialog = keyof typeof titles

function App({ network }: { network: Network }) {
  const { room, connected, busy } = network
  const [initial] = useState(() =>
    room ? { match: room.match, time: room.time, issue: undefined } : loadGame(),
  )
  const [localMatch, setMatch] = useState(initial.match)
  const match = room?.match ?? localMatch
  const [settings] = useState(readPreferences)
  const [prefs, setPrefs] = useState(settings.prefs)
  const [flipped, setFlipped] = useState(room ? room.side === 'b' : settings.flipped)
  const [notice, notify] = useState(initial.issue)
  const [stale, setStale] = useState(false)
  const [solo, setSolo] = useState(false)
  const autoMove = useRef<Frame | null>(null)
  const computer = match.computer
  const last = match.frames.length - 1
  const [review, setReview] = useState<number | null>(null)
  const cursor = review ?? last
  const frame = match.frames[cursor]
  const { pos } = frame,
    { turn, loadout } = pos
  const [compact, setCompact] = useState(false)
  const [history, setHistory] = useState(!loadout)
  const [dialog, setDialog] = useState<Dialog | null>(
    (room && !room.ready) || network.invite ? 'friends' : null,
  )
  const [book, setBook] = useState<Kind>('k')
  const [selected, select] = useState<number | null>(null)
  const [hover, hoverSquare] = useState<number | null>(null)
  const [preview, previewKind] = useState<Kind>()
  const [choices, setChoices] = useState<Move[]>([])
  const [visible, setVisible] = useState(!document.hidden)
  const [time, setTime] = useState<Clock>(initial.time)
  const clock = useRef(time)
  const moves = useMemo(() => legal(pos), [pos])
  const checked = useMemo(() => inCheck(pos), [pos])
  const active = selected ?? hover
  const unit = active === null ? null : pos.cells[active]
  const focus = unit?.kind
  const form = unit && loadout?.[unit.kind]
  const canPlay = !match.result && review === null && !stale && (!room || (room.ready && connected))
  const botTurn = computer?.side === turn
  const resigning = room?.side ?? (computer ? opposite(computer.side) : turn)
  const undoSteps = undoCount(match)
  const volume = prefs.sound ? prefs.volume : 0
  const sound = (cue: Cue) => playSound(cue, volume)
  const running = !room && canPlay && last > 0 && !!match.minutes && !dialog && visible
  const timerStart = useRef<{ at: number; time: Clock; turn: Side } | null>(null)
  const previousSave = useRef<string | null>(null)
  const failed = useRef(false)
  function failedSave() {
    if (!failed.current) notify('无法保存进度。请检查浏览器的存储权限和剩余空间。')
    failed.current = true
  }
  useEffect(() => {
    if (room || stale) return
    // The second tab must not overwrite a later game from this browser.
    try {
      const raw = localStorage.getItem(activeKey)
      if (previousSave.current === null && raw !== null) {
        previousSave.current = raw
        return
      }
      if (previousSave.current !== null && raw !== previousSave.current) {
        setStale(true)
        return
      }
      if (!saveGame({ match, time, at: Date.now() })) {
        failedSave()
        return
      }
      previousSave.current = localStorage.getItem(activeKey)
    } catch {
      failedSave()
    }
  }, [match, time, stale])
  useEffect(() => {
    writePreferences(prefs, room ? settings.flipped : flipped)
  }, [prefs, flipped])
  function remaining(): Clock {
    const base = timerStart.current
    if (!base) return clock.current
    const left = Math.max(0, base.time[base.turn] - (performance.now() - base.at))
    return { ...base.time, [base.turn]: left }
  }
  function putTime(next: Clock) {
    clock.current = next
    setTime(next)
  }
  function pause() {
    if (timerStart.current) {
      putTime(remaining())
      timerStart.current = null
    }
  }
  useEffect(() => {
    const visibility = () => {
      if (document.hidden) pause()
      setVisible(!document.hidden)
    }
    const storage = (e: StorageEvent) => {
      if (!room && e.key === activeKey && e.newValue !== previousSave.current) setStale(true)
    }
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !document.querySelector('dialog[open]')) select(null)
    }
    document.addEventListener('visibilitychange', visibility)
    window.addEventListener('storage', storage)
    window.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('visibilitychange', visibility)
      window.removeEventListener('storage', storage)
      window.removeEventListener('keydown', escape)
    }
  }, [])
  useEffect(() => {
    if (!running) return
    timerStart.current = { at: performance.now(), time: clock.current, turn }
    const timer = window.setInterval(() => {
      if (!timerStart.current) return
      const next = remaining()
      if (Math.ceil(next[turn] / 1000) !== Math.ceil(clock.current[turn] / 1000)) putTime(next)
      if (!next[turn]) {
        clearInterval(timer)
        end({ winner: opposite(turn), reason: '超时' })
      }
    }, 100)
    return () => {
      clearInterval(timer)
      timerStart.current = null
    }
  }, [running, turn, match])
  useComputer(match, moves, canPlay && !dialog && visible, play)

  // Online clocks are estimates between authoritative server updates. Opening
  // the guide or switching tabs never pauses the other player's clock.
  useEffect(() => {
    if (!room) return
    const tick = () => {
      const ms = room.time
      if (!match.minutes || !last || match.result) {
        putTime(ms)
        return
      }
      const side = match.frames[last].pos.turn
      const left = Math.max(0, ms[side] - (performance.now() - room.at))
      if (
        Math.ceil(clock.current[side] / 1000) === Math.ceil(left / 1000) &&
        clock.current[opposite(side)] === ms[opposite(side)]
      )
        return
      putTime({ ...ms, [side]: left })
    }
    putTime(room.time)
    if (!match.minutes || !last || match.result) return
    const id = window.setInterval(tick, 200)
    return () => clearInterval(id)
  }, [room])

  useEffect(() => {
    if (network.invite && !room) show('friends')
  }, [network.invite])
  const previousRoom = useRef(room)
  useEffect(() => {
    const prev = previousRoom.current
    previousRoom.current = room
    if (!room || !prev) return
    if (!prev.ready && room.ready) {
      clear()
      show(null)
      sound('reset')
    }
    if (prev.match !== match) {
      clear()
      const current = match.frames[last]
      if (last >= prev.match.frames.length && current.move) moveSound(current.move, match)
      else if (match.result && !prev.match.result) sound('finish')
      if (match.result && !prev.match.result) {
        setReview(null)
        show('end')
      }
    }
  }, [room])
  function exitRoom() {
    if (!room) return
    if (room.ready && !match.result) show('leave')
    else network.leave()
  }
  function closeDialog() {
    if (dialog === 'friends' && !room) network.dismiss()
    show(null)
  }
  const againLabel =
    room && room.again === room.side ? '取消再战邀请' : room?.again ? '接受再战' : '再来一局'

  function clear() {
    select(null)
    hoverSquare(null)
    previewKind(undefined)
  }
  function show(id: Dialog | null) {
    if (id) pause()
    hoverSquare(null)
    previewKind(undefined)
    setDialog(id)
  }
  function inspect(k: Kind) {
    setBook(k)
    show('guide')
  }
  function toggle(key: Switch) {
    if (key === 'sound') {
      const v = prefs.sound ? 0 : prefs.volume || 65
      setLevel(v)
      if (v) playSound('move', v)
      setPrefs({ ...prefs, sound: !!v, volume: v || prefs.volume })
      return
    }
    if (key === 'autoFlip' && !prefs.autoFlip && !computer && !room) setFlipped(turn === 'b')
    setPrefs({ ...prefs, [key]: !prefs[key] })
  }
  function replace(next: Match) {
    const latest = next.frames.at(-1)!
    timerStart.current = null
    setMatch(next)
    setReview(null)
    clear()
    putTime(latest.time)
    if (prefs.autoFlip && !next.computer) setFlipped(latest.pos.turn === 'b')
    show(next.result ? 'end' : null)
  }
  function setup(withComputer = !!computer) {
    setSolo(withComputer)
    show('setup')
  }
  function archiveCurrent(others?: SavedGame[]) {
    if ((last || match.result) && !archive({ match, time: remaining(), at: Date.now() }, others))
      failedSave()
    else if (!last && !match.result && others && !storeRecent(others)) failedSave()
  }
  function begin(magic: boolean, minutes: number, opponent?: Computer) {
    archiveCurrent()
    replace(start(minutes, magic, match, opponent))
    setHistory(!magic)
    setFlipped(opponent?.side === 'w')
    sound('reset')
    window.scrollTo(0, 0)
  }
  function restore({ match: next, time }: SavedGame, others: SavedGame[]) {
    archiveCurrent(others)
    replace(next)
    putTime(time)
    setFlipped(
      next.computer ? next.computer.side === 'w' : prefs.autoFlip && next.frames.at(-1)!.pos.turn === 'b',
    )
    setHistory(!!next.result || !next.frames[0].pos.loadout)
    setCompact(false)
    show(null)
    window.scrollTo(0, 0)
  }
  function end(result: Result) {
    sound('finish')
    setMatch((m) => ({ ...m, result }))
    clear()
    show('end')
  }
  function play(options: Move[]) {
    if (!canPlay || (room && (busy || turn !== room.side))) return
    const nextClock = remaining()
    if (!room && match.minutes && nextClock[turn] === 0) {
      end({ winner: opposite(turn), reason: '超时' })
      return
    }
    if (options.length > 1) {
      setChoices(options)
      show('promotion')
      return
    }
    const m = options[0]
    if (room) {
      show(null)
      clear()
      network.move(m)
      return
    }
    const next = advance(match, m, nextClock)
    autoMove.current = botTurn ? next.frames.at(-1)! : null
    moveSound(m, next)
    replace(next)
  }
  function moveSound(m: Move, next: Match) {
    const capture = m.capture !== undefined
    const skill = m.skill || m.promotion
    sound(m.castle ? 'castle' : skill ? (capture ? 'skillTake' : 'skill') : capture ? 'capture' : 'move')
    if (next.result) sound('finish')
    else if (next.frames.at(-1)?.label?.endsWith('+')) sound('check')
  }
  function undo() {
    if (!undoSteps || review !== null || stale) return
    replace({ ...match, frames: match.frames.slice(0, -undoSteps), result: null })
    sound('undo')
  }
  function seek(i: number) {
    if (i !== last) pause()
    setReview(i === last ? null : i)
    clear()
  }
  function player(side: Side) {
    const active = turn === side && canPlay
    const winner = review === null && match.result?.winner === side
    const isComputer = computer?.side === side
    const status =
      room && !match.result && !connected && side === room.side
        ? '重连中'
        : room && !match.result && side !== room.side && !room.peer
          ? room.ready
            ? '已断线'
            : '等待加入'
          : active
            ? isComputer
              ? '思考中'
              : checked
                ? '被将军'
                : '行动中'
            : winner
              ? '获胜'
              : ''
    return (
      <Player
        {...{ side, frame, active, status }}
        name={
          room
            ? (room.side === side ? '你' : '好友') + ' · ' + sideName(side)
            : computer
              ? isComputer
                ? '电脑 · ' + levels[computer.level]
                : '你 · ' + sideName(side)
              : undefined
        }
        challenge={!room && !computer && side === 'b' && !last && canPlay ? () => setup(true) : undefined}
        timed={!!match.minutes}
        ms={(review !== null ? frame.time : time)[side]}
      />
    )
  }
  const result = match.result
  const outcome = result?.winner ? sideName(result.winner) + '获胜' : '和棋'
  const mobileInfo = selected !== null && unit
  const links = (
    <>
      <button aria-label="棋子图鉴" title="棋子图鉴" onClick={() => inspect(focus ?? 'k')}>
        <BookOpen />
        <span>棋子图鉴</span>
      </button>
      {room ? (
        <button aria-label="房间信息" title="房间信息" onClick={() => show('friends')}>
          <UsersRound />
          <span>房间信息</span>
        </button>
      ) : (
        <button aria-label="我的对局" title="我的对局" onClick={() => show('library')}>
          <Archive />
          <span>我的对局</span>
        </button>
      )}
      <button aria-label="玩法说明" title="玩法说明" onClick={() => show('help')}>
        <CircleHelp />
        <span>玩法说明</span>
      </button>
    </>
  )

  return (
    <>
      <header>
        <div className="bar">
          <button
            className="brand"
            aria-label="对弈"
            title="返回对弈"
            onClick={() => {
              seek(last)
              setHistory(!loadout)
              window.scrollTo(0, 0)
            }}
          >
            <img src={cheese} alt="" />
            <div>
              cheese<span>.com</span>
            </div>
          </button>
          <nav aria-label="主菜单">{links}</nav>
          <div className="tools">
            <button
              className="icon"
              onClick={() => toggle('sound')}
              aria-label={prefs.sound ? '关闭音效' : '开启音效'}
              title={prefs.sound ? '关闭音效' : '开启音效'}
            >
              {prefs.sound ? <Volume2 /> : <VolumeX />}
            </button>
            <button className="icon" aria-label="设置" title="设置" onClick={() => show('settings')}>
              <SettingsIcon />
            </button>
            <button
              className="icon collapse"
              title={compact ? '展开侧栏' : '收起侧栏'}
              aria-label={compact ? '展开侧栏' : '收起侧栏'}
              onClick={() => setCompact(!compact)}
            >
              {compact ? <PanelRightOpen /> : <PanelRightClose />}
            </button>
            <button className="icon menu-trigger" aria-label="菜单" popoverTarget="quick-links">
              <Menu />
            </button>
            <div
              popover="auto"
              id="quick-links"
              onClick={(e) => {
                if (e.currentTarget.matches(':popover-open')) e.currentTarget.hidePopover()
              }}
            >
              {links}
            </div>
          </div>
        </div>
      </header>
      <main className={compact ? 'compact' : ''} data-theme={prefs.board}>
        <section className="table" aria-label="对弈区">
          {player(flipped ? 'w' : 'b')}
          <Board
            {...{ frame, flipped, prefs, selected, moves, preview, checked }}
            canPlay={canPlay && !dialog && !botTurn && (!room || room.side === turn)}
            automatic={room ? room.side === turn && review === null : frame === autoMove.current}
            onSelect={select}
            onMove={play}
            onHover={hoverSquare}
          />
          {player(flipped ? 'b' : 'w')}
          {review !== null && (
            <button className="resume" onClick={() => seek(last)}>
              棋谱回看 · 返回当前棋局
            </button>
          )}
        </section>
        <aside>
          <Banner match={match} online={!!room} onRoll={() => begin(true, match.minutes, computer)}>
            {mobileInfo && (
              <button className="mobile-info" onClick={() => inspect(unit.kind)}>
                <span className="token">
                  <Piece kind={unit.kind} side="b" />
                </span>
                <span className="power-content">
                  <strong>
                    {form?.name || names[unit.kind]}
                    {form && (
                        <small className={form.once && !unit.spent ? 'once' : ''}>
                        {unit.spent ? '技能已用' : form.once ? '限一次' : '常驻'}
                      </small>
                    )}
                  </strong>
                  <span>{form?.summary || '查看基础走法'}</span>
                </span>
                <ChevronRight className="chev" />
              </button>
            )}
          </Banner>
          <section className="box panel">
            <div className="tabs">
              <button
                aria-pressed={!history}
                onClick={() => {
                  setHistory(false)
                  seek(last)
                }}
              >
                {loadout ? '本局技能' : '基础走法'}
              </button>
              <button aria-pressed={history} onClick={() => setHistory(true)}>
                走棋记录
              </button>
            </div>
            {history ? (
              <RecordPanel match={match} cursor={cursor} seek={seek} />
            ) : (
              <Powers
                spent={unit?.spent}
                {...{ loadout, focus }}
                onInspect={inspect}
                onPreview={previewKind}
              />
            )}
          </section>
          <div className={'actions' + (canConnect && !room ? ' with-friends' : '')}>
            {result && (
              <button className="outcome" onClick={() => show('end')}>
                {room?.again && room.again !== room.side ? '好友邀请再战' : result.reason + ' · ' + outcome}
              </button>
            )}
            <div className="controls">
              {room ? (
                <button onClick={exitRoom}>
                  <LogOut />
                  离开
                </button>
              ) : (
                <button onClick={undo} disabled={!undoSteps || review !== null || stale}>
                  <Undo2 />
                  悔棋
                </button>
              )}
              <button
                onClick={() => {
                  setFlipped(!flipped)
                  clear()
                }}
              >
                <RefreshCw />
                翻转
              </button>
              <button disabled={!canPlay || busy} onClick={() => show('resign')}>
                <Flag />
                认输
              </button>
            </div>
            {room ? (
              <button
                className="primary room-button"
                aria-label={'房间 ' + room.code}
                onClick={() => show('friends')}
              >
                <Radio />
                <span>
                  {!connected ? (
                    '重连中'
                  ) : (
                    <>
                      <small>房间 </small>
                      {room.code}
                    </>
                  )}
                </span>
              </button>
            ) : (
              <div className="launch-actions">
                <button className="primary" onClick={() => setup()}>
                  <Plus />
                  新对局
                </button>
                {canConnect && (
                  <button className="friend-button" onClick={() => show('friends')}>
                    <UsersRound />
                    好友对战
                  </button>
                )}
              </div>
            )}
          </div>
        </aside>
      </main>
      {network.error && dialog !== 'friends' && (
        <div className="notice" role="alert">
          {network.error}
          <button aria-label="关闭提示" onClick={network.dismiss}>
            <X />
          </button>
        </div>
      )}
      {notice && !stale && (
        <div className="notice" role="status">
          {notice}
          <button aria-label="关闭提示" onClick={() => notify(undefined)}>
            <X />
          </button>
        </div>
      )}
      {stale && (
        <Modal title="棋局已更新" onClose={() => location.reload()}>
          <p>另一个标签页更新了本机棋局。请载入最新进度后继续。</p>
          <button className="primary" onClick={() => location.reload()}>
            载入最新棋局
          </button>
        </Modal>
      )}
      {dialog && !stale && (
        <Modal
          key={dialog + (network.invite ?? '')}
          title={dialog === 'friends' && room ? (room.ready ? '房间信息' : '邀请好友') : titles[dialog]}
          onClose={closeDialog}
        >
          {dialog === 'friends' && <Friends network={network} exit={exitRoom} />}
          {dialog === 'leave' && (
            <>
              <p>
                {connected ? '离开正在进行的对局将视为认输。' : '连接已断开，离开后将无法在此页面重连。'}
                确认离开吗？
              </p>
              <div className="confirm">
                <button onClick={() => show(null)}>继续对局</button>
                <button className="danger-button" onClick={network.leave}>
                  确认离开
                </button>
              </div>
            </>
          )}
          {dialog === 'guide' && <Guide kind={book} loadout={loadout} />}
          {dialog === 'help' && <Help />}
          {dialog === 'setup' && <Setup match={match} versusComputer={solo} onStart={begin} />}
          {dialog === 'library' && (
            <Library current={{ match, time, at: Date.now() }} onLoad={restore} onError={failedSave} />
          )}
          {dialog === 'settings' && (
            <Settings online={!!room} prefs={prefs} toggle={toggle} change={setPrefs} />
          )}
          {dialog === 'promotion' && (
            <div className="promotion">
              {choices.map((m) => (
                <button key={m.promotion} onClick={() => play([m])}>
                  <Piece side={turn} kind={m.promotion!} />
                  {names[m.promotion!]}
                </button>
              ))}
            </div>
          )}
          {dialog === 'resign' && (
            <>
              <p>
                {sideName(resigning)}确定要认输吗？本局将由{sideName(opposite(resigning))}获胜。
              </p>
              <div className="confirm">
                <button onClick={() => show(null)}>继续对局</button>
                <button
                  className="danger-button"
                  disabled={busy || (!!room && !connected)}
                  onClick={() => {
                    if (room) {
                      network.resign()
                      show(null)
                    } else end({ winner: opposite(resigning), reason: '认输' })
                  }}
                >
                  确认认输
                </button>
              </div>
            </>
          )}
          {dialog === 'end' && result && (
            <div className="ending">
              <Trophy size={50} />
              <h3>{outcome}</h3>
              <p>
                {result.reason} · 共 {last} 步
              </p>
              {room ? (
                <>
                  <p>
                    {room.again === room.side
                      ? '已邀请好友，等待回应。'
                      : room.again
                        ? '好友邀请你再来一局。'
                        : room.peer
                          ? '再战将交换黑白方，并重新抽取技能。'
                          : '好友已离开。'}
                  </p>
                  <button
                    className="primary"
                    disabled={!connected || !room.peer || busy}
                    onClick={network.again}
                  >
                    <RefreshCw />
                    {againLabel}
                  </button>
                  <button className="leave-link" onClick={network.leave}>
                    离开房间
                  </button>
                </>
              ) : (
                <button className="primary" onClick={() => setup()}>
                  <Plus />
                  新对局
                </button>
              )}
              <button
                onClick={() => {
                  setHistory(true)
                  show(null)
                }}
              >
                查看棋谱
              </button>
            </div>
          )}
        </Modal>
      )}
    </>
  )
}
function Root() {
  const network = useRooms()
  const { room } = network
  if (network.restoring)
    return (
      <Modal title="正在重新连接房间" onClose={network.leave}>
        <p>正在获取最新棋局和计时…</p>
        <button className="primary" onClick={network.leave}>
          返回本地对局
        </button>
      </Modal>
    )
  return <App network={network} key={room ? room.code + '-' + room.round : 'local'} />
}
createRoot(document.getElementById('root')!).render(<Root />)
