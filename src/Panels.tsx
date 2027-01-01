import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Dices,
  Bot,
  Trash2,
  Download,
  Upload,
  Users,
  Volume2,
  VolumeX,
  Check,
  Zap,
  ScrollText,
  Sparkles,
  Swords,
  X,
} from 'lucide-react'
import { baseRules, details, forms, kinds, names, type Kind, type Loadout } from './rules'
import { levels, type Level, type Computer, type Match, type Preferences, type Switch } from './match'
import { recentGames, storeRecent, pack, unpack, type SavedGame } from './storage'
import { sideName } from './game'
import { playSound, setLevel, type Cue } from './audio'
import { Piece } from './Pieces'

export function Banner({
  match,
  onRoll,
  online,
  children,
}: {
  match: Match
  online: boolean
  onRoll: () => void
  children: ReactNode
}) {
  const magic = !!match.frames[0].pos.loadout
  const [roll, setRoll] = useState(0)
  const [notice, notify] = useState(false)
  useEffect(() => {
    if (!roll) return
    notify(true)
    const t = window.setTimeout(() => notify(false), 1250)
    return () => clearTimeout(t)
  }, [roll])
  const allowRoll = !online && magic && !match.result && match.frames.length === 1
  return (
    <div className="banner">
      <h1>{magic ? '镜像对决' : '经典对弈'}</h1>
      <p>
        {online ? '好友对战' : match.computer ? '人机对弈' : '本地双人'}
        <i />
        {match.minutes ? match.minutes + ' 分钟' : '不限时'}
      </p>
      {children}
      {allowRoll && (
        <button
          type="button"
          className="roll"
          aria-label="重新随机技能"
          title="重新随机技能"
          onClick={() => {
            onRoll()
            setRoll(roll + 1)
          }}
        >
          <Dices key={roll} className={roll ? 'spin' : ''} />
          <span aria-live="polite">{notice ? '已重抽' : '重抽'}</span>
        </button>
      )}
    </div>
  )
}

export function Powers({
  loadout,
  spent,
  focus,
  onInspect,
  onPreview,
}: {
  loadout: Loadout
  spent?: boolean
  focus?: Kind
  onInspect: (kind: Kind) => void
  onPreview: (kind?: Kind) => void
}) {
  return (
    <div className="powers" onMouseLeave={() => onPreview()}>
      {kinds.map((k) => {
        const f = loadout?.[k]
        return (
          <button
            key={k}
            className={'power ' + (focus === k ? 'lit' : '')}
            onClick={() => {
              onPreview()
              onInspect(k)
            }}
            onMouseEnter={() => onPreview(k)}
          >
            <span className="token">
              <Piece kind={k} side="b" />
            </span>
            <span className="power-content">
              <strong>
                {f?.name || names[k]}
                {f && (
                  <small className={f.once && !(focus === k && spent) ? 'once' : ''}>
                    {focus === k && spent ? '已用' : f.once ? '限一次' : '常驻'}
                  </small>
                )}
              </strong>
              <span>{f?.summary || baseRules[k]}</span>
            </span>
          </button>
        )
      })}
    </div>
  )
}

export function RecordPanel({
  match,
  cursor,
  seek,
}: {
  match: Match
  cursor: number
  seek: (n: number) => void
}) {
  const history = useRef<HTMLDivElement>(null)
  const last = match.frames.length - 1
  useEffect(() => {
    const el = history.current?.querySelector<HTMLElement>('.current')
    if (el && history.current) {
      const box = history.current
      if (el.offsetTop < box.scrollTop || el.offsetTop + el.offsetHeight > box.scrollTop + box.clientHeight)
        box.scrollTop = el.offsetTop - box.clientHeight / 2
    }
  }, [cursor])
  return (
    <div className="history">
      {last === 0 ? (
        <div className="empty">
          <ScrollText size={38} />
          走棋后将在这里记录棋谱
        </div>
      ) : (
        <>
          <div className="history-head">
            <span>回合</span>
            <span>白方</span>
            <span>黑方</span>
          </div>
          <div ref={history} className="history-scroll">
            {Array.from({ length: Math.ceil(last / 2) }, (_, i) => (
              <div key={i} className="history-row">
                <span>{i + 1}</span>
                {[i * 2 + 1, i * 2 + 2].map((j) => {
                  const f = match.frames[j]
                  return f ? (
                    <button key={j} className={j === cursor ? 'current' : ''} onClick={() => seek(j)}>
                      {f.move?.skill && <Sparkles size={13} />}
                      {f.label}
                    </button>
                  ) : null
                })}
              </div>
            ))}
          </div>
        </>
      )}
      <div className="seek">
        <button aria-label="初始局面" disabled={!cursor} onClick={() => seek(0)}>
          <ChevronsLeft />
        </button>
        <button aria-label="上一步" disabled={!cursor} onClick={() => seek(cursor - 1)}>
          <ChevronLeft />
        </button>
        <span>
          {cursor} / {last}
        </span>
        <button aria-label="下一步" disabled={cursor === last} onClick={() => seek(cursor + 1)}>
          <ChevronRight />
        </button>
        <button aria-label="最新局面" disabled={cursor === last} onClick={() => seek(last)}>
          <ChevronsRight />
        </button>
      </div>
    </div>
  )
}

export function Modal({
  title,
  onClose,
  children,
}: {
  title: string
  onClose: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="dialog-body">
        <h2>{title}</h2>
        <button onClick={onClose} className="close icon" aria-label="关闭">
          <X size={20} />
        </button>
        {children}
      </div>
    </dialog>
  )
}

export function Guide({ kind, loadout }: { kind: Kind; loadout: Loadout }) {
  const [active, setActive] = useState(kind)
  return (
    <>
      <div className="piece-picker">
        {kinds.map((k) => (
          <button key={k} className={active === k ? 'picked' : ''} onClick={() => setActive(k)}>
            <Piece kind={k} side="w" />
            {names[k]}
          </button>
        ))}
      </div>
      <p>{baseRules[active]}</p>
      <div className="guide-forms">
        {forms[active].map((form) => (
          <div key={form.id} className={loadout?.[active].id === form.id ? 'chosen' : ''}>
            <div>
              <strong>
                {form.name} {loadout?.[active].id === form.id && <em>本局</em>}
              </strong>
              <p>
                {form.once ? '每枚棋子限一次' : '常驻'} · {form.summary}。
              </p>
              {details[form.id] && <p>{details[form.id]}</p>}
            </div>
          </div>
        ))}
      </div>
      <p className="muted">形态保留基础走法。技能占一步棋，发动后也必须确保己方王安全。</p>
    </>
  )
}

declare const __CHEESE_SOURCE__: string
declare const __CHEESE_LICENSE__: string

export function Help() {
  return (
    <div className="help">
      <h3>开始对弈</h3>
      <p>
        白方先行，点击棋子再点击目标格，或直接拖动棋子。也可以用方向键移动焦点，按回车选中或落子。将死对手的王即可获胜。
      </p>
      <p>
        「新对局」可选同屏双人或人机对弈。和电脑对弈时，你可以选择执白或执黑。悔棋会退回自己上次落子前，自动翻转仅适用于本地双人对局。
      </p>
      {location.protocol !== 'file:' && (
        <>
          <h3>好友对战</h3>
          <p>
            两人打开同一个联机站点。房主点「好友对战」创建房间，另一人输入 6
            位房间号加入。双方共享随机技能，白方先行。房间号只发给受邀好友。
          </p>
          <p>
            首步后由服务器计时。刷新当前标签页可重连，掉线超过 3
            分钟判负。主动离开对局视为认输。终局后可邀请好友换边再战。
          </p>
        </>
      )}
      <p>开新局时，有走棋记录的旧局会自动保存在「我的对局」中，仅限本机当前浏览器。</p>
      <p>在电脑上按住右键拖动画箭头，右键单击标记格子。再次画相同标记可以取消，按 Esc 清除全部标记。</p>
      <h3>镜像对决</h3>
      <p>
        每局为六类棋子各抽一种形态，双方共享这套规则。悬停棋子或点击技能列表查看详情。限次技能按单枚棋子计算，用完后棋子右下角会出现减号。第一步落子前，可以点击「重抽」更换本局技能。
      </p>
      <div className="legend">
        <span>普通落点</span>
        <span>技能落点</span>
        <span>吃子</span>
      </div>
      <p>
        金色菱形或金框表示技能，红圈表示可吃子。技能与走棋二选一。可吃子的技能也能将军，王不能进入这些受攻击的格子。
      </p>
      <h3>特殊走法与终局</h3>
      <p>王车易位时，王和车均未移动且中间无子，王不能处于、途经或落入被将的位置。选王走两格即可易位。</p>
      <p>
        兵走两格后，对方仅在紧接的一手可向它经过的格子斜吃。兵抵达底线可升变为后、车、象或马，并获得相应形态。
      </p>
      <p>
        无合法走法且未被将、三次重复局面、连续 50
        回合未动兵且未吃子或只剩双王时自动和棋。经典模式还判断常见子力不足。
      </p>
      <p>
        第一手落子后开始计时。超时判负，仅本地对局在回看棋谱、打开对话框或离开页面时暂停。悔棋恢复上一手的局面和时钟。
      </p>
      <section className="source">
        <strong>开源与许可</strong>
        <p>
          棋盘使用{' '}
          <a href="https://github.com/lichess-org/chessground" target="_blank" rel="noreferrer">
            Chessground
          </a>
          ，由 Lichess 团队开发。本项目采用 GPL-3.0-or-later 许可发布。
        </p>
        <div className="links">
          <a href={__CHEESE_SOURCE__} download="cheese-source.zip">
            <Download />
            下载本版源码
          </a>
          <a href={__CHEESE_LICENSE__} download="licenses.txt">
            许可与署名
          </a>
        </div>
      </section>
    </div>
  )
}

export function Setup({
  match,
  versusComputer,
  onStart,
}: {
  match: Match
  versusComputer: boolean
  onStart: (magic: boolean, minutes: number, computer?: Computer) => void
}) {
  const [magic, setMagic] = useState(!!match.frames[0].pos.loadout)
  const [minutes, setMinutes] = useState(match.minutes)
  const [solo, setSolo] = useState(versusComputer)
  const [side, setSide] = useState(match.computer?.side ?? 'b')
  const [level, setLevel] = useState<Level>(match.computer?.level ?? 1)
  return (
    <div className="setup">
      <div className="opponents">
        <button aria-pressed={!solo} onClick={() => setSolo(false)}>
          <Users />
          本地双人
        </button>
        <button aria-pressed={solo} onClick={() => setSolo(true)}>
          <Bot />
          人机对弈
        </button>
      </div>
      {solo && (
        <div className="bot-options">
          <div className="option-row">
            <span>难度</span>
            <div className="segments">
              {levels.map((label, i) => (
                <button key={i} aria-pressed={i === level} onClick={() => setLevel(i as Level)}>
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div className="option-row">
            <span>我方</span>
            <div className="segments">
              <button aria-pressed={side === 'b'} onClick={() => setSide('b')}>
                <Piece kind="k" side="w" />
                执白
              </button>
              <button aria-pressed={side === 'w'} onClick={() => setSide('w')}>
                <Piece kind="k" side="b" />
                执黑
              </button>
            </div>
          </div>
        </div>
      )}
      <h3>对局模式</h3>
      <div className="mode-choices">
        <button className={magic ? 'picked' : ''} aria-pressed={magic} onClick={() => setMagic(true)}>
          <Zap />
          镜像对决<small>随机形态，双方对称</small>
        </button>
        <button className={magic ? '' : 'picked'} aria-pressed={!magic} onClick={() => setMagic(false)}>
          <Swords />
          经典对弈<small>标准走法，无技能</small>
        </button>
      </div>
      <h3>每方用时</h3>
      <div className="times">
        {[5, 10, 15, 30, 0].map((t) => (
          <button
            key={t}
            className={t === minutes ? 'picked' : ''}
            aria-pressed={t === minutes}
            onClick={() => setMinutes(t)}
          >
            {t ? t + ' 分' : '不限时'}
          </button>
        ))}
      </div>
      <p className="setup-note">
        {match.frames.length > 1
          ? '当前棋局将保存在「我的对局」。'
          : solo
            ? '电脑在本机计算走法，白方先行。'
            : magic
              ? '每局重新抽取六种形态。'
              : '白方先行。'}
      </p>
      <button
        className="primary"
        onClick={() => onStart(magic, minutes, solo ? { side, level } : undefined)}
      >
        <Swords />
        开始对局
      </button>
    </div>
  )
}

export function Library({
  current,
  onLoad,
  onError,
}: {
  current: SavedGame
  onLoad: (game: SavedGame, others: SavedGame[]) => void
  onError: () => void
}) {
  const [games, setGames] = useState(recentGames)
  const [confirm, ask] = useState(-1)
  const [incoming, preview] = useState<SavedGame>()
  const [error, report] = useState('')
  const file = useRef<HTMLInputElement>(null)
  function download() {
    const blob = new Blob([JSON.stringify({ format: 'cheese-game-v1', game: pack(current) })], {
      type: 'application/json',
    })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download =
      'cheese-' + new Date().toISOString().slice(0, 10) + '-' + (current.match.frames.length - 1) + '.json'
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 5000)
  }
  async function loadFile(selected?: File) {
    if (!selected) return
    preview(undefined)
    report('')
    try {
      if (selected.size > 256 * 1024) throw new Error()
      const data = JSON.parse(await selected.text())
      if (data.format !== 'cheese-game-v1') throw new Error()
      preview(unpack(data.game))
    } catch {
      report('无法导入。请选择从本游戏导出的完整 JSON 棋局文件。')
    }
  }
  function remove(i: number) {
    const remaining = games.filter((_, j) => j !== i)
    if (storeRecent(remaining)) setGames(remaining)
    else onError()
    ask(-1)
  }
  return (
    <div className="library">
      <div className="transfer">
        <button onClick={download}>
          <Download />
          导出当前棋局
        </button>
        <button onClick={() => file.current?.click()}>
          <Upload />
          导入棋局
        </button>
        <input
          ref={file}
          aria-label="选择棋局文件"
          type="file"
          accept=".json,application/json"
          hidden
          onChange={(e) => {
            void loadFile(e.currentTarget.files?.[0])
            e.currentTarget.value = ''
          }}
        />
      </div>
      {error && <p role="alert">{error}</p>}
      {incoming && (
        <div className="incoming">
          <strong>
            {incoming.match.frames[0].pos.loadout ? '镜像对决' : '经典对弈'} ·{' '}
            {incoming.match.computer ? '人机对弈' : '本地双人'} · {incoming.match.frames.length - 1} 步
          </strong>
          <p>已核对走法。导入后，当前已走过棋的对局会保存到下方列表。</p>
          <div className="confirm">
            <button onClick={() => preview(undefined)}>取消</button>
            <button className="picked" onClick={() => onLoad(incoming, games)}>
              确认导入
            </button>
          </div>
        </div>
      )}
      {!games.length && (
        <div className="library-empty">
          <ScrollText />
          <strong>还没有历史对局</strong>
          <p>开始新对局时，走过棋的上一局会自动存到这里。</p>
        </div>
      )}
      {games.length > 0 && <h3>最近对局</h3>}
      {games.map(({ match, at }, i) => {
        const { frames, computer, result } = match
        const status = result ? (result.winner ? sideName(result.winner) + '胜' : '和棋') : '未结束'
        return (
          <div key={at + '-' + i} className="archive-row">
            <button
              className="open-save"
              onClick={() =>
                onLoad(
                  games[i],
                  games.filter((_, n) => n !== i),
                )
              }
            >
              {computer ? <Bot /> : <Users />}
              <span>
                <strong>
                  {frames[0].pos.loadout ? '镜像对决' : '经典对弈'} ·{' '}
                  {computer ? '电脑 ' + levels[computer.level] : '本地双人'}
                </strong>
                <small>
                  {new Date(at).toLocaleString('zh-CN', {
                    month: 'numeric',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                    hour12: false,
                  })}{' '}
                  · {frames.length - 1} 步 · {status}
                </small>
              </span>
              <em>{result ? '回看' : '继续'}</em>
            </button>
            {confirm === i ? (
              <div className="remove-confirm">
                删除这局棋谱？
                <button onClick={() => ask(-1)}>取消</button>
                <button onClick={() => remove(i)}>确认删除</button>
              </div>
            ) : (
              <button
                aria-label={'删除第 ' + (i + 1) + ' 局'}
                className="remove-save"
                onClick={() => ask(i)}
              >
                <Trash2 />
              </button>
            )}
          </div>
        )
      })}
      <p className="muted">仅保存在当前浏览器，最多保留最近 8 局。清除网站数据会删除这些记录。</p>
    </div>
  )
}

const themes = [
  ['sage', '鼠尾草', '#7c9985', '#edeedb'],
  ['olive', '经典绿', '#779556', '#eeeed2'],
  ['ocean', '海盐蓝', '#6991aa', '#e0e8ed'],
  ['wood', '胡桃木', '#ae7c5a', '#f3d9b4'],
]
const tests: [Cue, string][] = [
  ['move', '走子'],
  ['capture', '吃子'],
  ['skill', '技能'],
]
export function Settings({
  online,
  prefs,
  toggle,
  change,
}: {
  online: boolean
  prefs: Preferences
  toggle: (key: Switch) => void
  change: (next: Preferences) => void
}) {
  const labels: Record<Exclude<Switch, 'sound'>, string> = {
    markers: '普通走法提示',
    coords: '棋盘坐标',
    animation: '移动动画',
    autoFlip: '每步后自动翻转棋盘',
  }
  const level = prefs.sound ? prefs.volume : 0
  return (
    <div className="settings">
      <h3>棋盘配色</h3>
      <div className="themes">
        {themes.map(([key, name, c1, c2]) => (
          <button
            key={key}
            aria-pressed={prefs.board === key}
            onClick={() => change({ ...prefs, board: key })}
          >
            <span
              style={{
                backgroundImage:
                  'conic-gradient(' + c1 + ' 25%, ' + c2 + ' 25% 50%, ' + c1 + ' 50% 75%, ' + c2 + ' 75%)',
              }}
            >
              {prefs.board === key && <Check />}
            </span>
            {name}
          </button>
        ))}
      </div>
      <h3>落子音效</h3>
      <div className="volume">
        <button onClick={() => toggle('sound')} aria-label={level ? '静音' : '恢复声音'}>
          {level ? <Volume2 /> : <VolumeX />}
        </button>
        <input
          type="range"
          aria-label="音量"
          min={0}
          max={100}
          value={level}
          onChange={(e) => {
            const v = Number(e.target.value)
            setLevel(v)
            change({ ...prefs, sound: v > 0, volume: v })
          }}
          onPointerUp={(e) => playSound('move', Number(e.currentTarget.value))}
          onKeyUp={() => playSound('move', level)}
        />
        <output>{level}%</output>
      </div>
      <div className="samples">
        {tests.map(([cue, label]) => (
          <button key={cue} disabled={!level} onClick={() => playSound(cue, level)}>
            <Volume2 />
            试听{label}
          </button>
        ))}
      </div>
      {(Object.keys(labels) as (keyof typeof labels)[])
        .filter((k) => !online || k !== 'autoFlip')
        .map((k) => (
          <button className="pref" key={k} role="switch" aria-checked={prefs[k]} onClick={() => toggle(k)}>
            {labels[k]}
            <span className="switch" />
          </button>
        ))}
    </div>
  )
}
