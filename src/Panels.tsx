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
import {
  levels,
  moveCount,
  type Level,
  type Computer,
  type Match,
  type Preferences,
  type Switch,
} from './match'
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
      <h1>{magic ? 'Skill Chess' : 'Classic Chess'}</h1>
      <p>
        {online ? 'Play a Friend' : match.computer ? 'Vs. Computer' : 'Local Play'}
        <i />
        {match.minutes ? match.minutes + ' min' : 'Untimed'}
      </p>
      {children}
      {allowRoll && (
        <button
          type="button"
          className="roll"
          aria-label="Reroll Skills"
          title="Reroll Skills"
          onClick={() => {
            onRoll()
            setRoll(roll + 1)
          }}
        >
          <Dices key={roll} className={roll ? 'spin' : ''} />
          <span aria-live="polite">{notice ? 'Rerolled' : 'Reroll'}</span>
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
                    {focus === k && spent ? 'Used' : f.once ? 'Once' : 'Reusable'}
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
          Moves will appear here
        </div>
      ) : (
        <>
          <div className="history-head">
            <span>Move</span>
            <span>White</span>
            <span>Black</span>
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
        <button aria-label="First Position" disabled={!cursor} onClick={() => seek(0)}>
          <ChevronsLeft />
        </button>
        <button aria-label="Previous Move" disabled={!cursor} onClick={() => seek(cursor - 1)}>
          <ChevronLeft />
        </button>
        <span>
          {cursor} / {last}
        </span>
        <button aria-label="Next Move" disabled={cursor === last} onClick={() => seek(cursor + 1)}>
          <ChevronRight />
        </button>
        <button aria-label="Latest Position" disabled={cursor === last} onClick={() => seek(last)}>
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
        <button onClick={onClose} className="close icon" aria-label="Close">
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
                {form.name} {loadout?.[active].id === form.id && <em>In Play</em>}
              </strong>
              <p>
                {form.once ? 'Once per piece' : 'Reusable'} · {form.summary}.
              </p>
              {details[form.id] && <p>{details[form.id]}</p>}
            </div>
          </div>
        ))}
      </div>
      <p className="muted">
        Every form keeps its standard moves. Using a skill takes a turn, and your king must remain safe.
      </p>
    </>
  )
}

declare const __CHEESE_SOURCE__: string
declare const __CHEESE_LICENSE__: string

export function Help() {
  return (
    <div className="help">
      <h3>Getting Started</h3>
      <p>
        White moves first. Select a piece and its destination, or drag it directly. Use the arrow keys to
        move around the board and Enter to select or move. Checkmate wins the game.
      </p>
      <p>
        Choose “New Game” to share a board or play the computer as White or Black. Undo returns you to your
        previous turn. Auto-flip is available in local two-player games.
      </p>
      {location.protocol !== 'file:' && (
        <>
          <h3>Play a Friend</h3>
          <p>
            Open the same site on both devices. Create a room under “Play a Friend” and share the six-digit
            code with your friend. Both players get the same skills, and White moves first.
          </p>
          <p>
            The server runs the clocks after the first move. Refresh this tab to reconnect. You forfeit
            after three minutes offline or if you leave. A rematch swaps your colors.
          </p>
        </>
      )}
      <p>
        When you start a new game, your previous game is saved to “My Games” in this browser if you made any
        moves.
      </p>
      <p>
        On desktop, right-drag to draw an arrow or right-click to mark a square. Repeat a mark to remove it,
        or press Esc to clear all marks.
      </p>
      <h3>Skill Chess</h3>
      <p>
        Each game draws one form for each of the six piece types. Both players share the same forms. Hover
        over a piece or open the Piece Guide for details. A minus sign shows that a piece has used its
        one-use skill. In local play, you can reroll the skills before the first move.
      </p>
      <div className="legend">
        <span>Regular move</span>
        <span>Skill move</span>
        <span>Capture</span>
      </div>
      <p>
        Gold diamonds and borders mark skill moves. Red rings mark captures. A skill takes the place of your
        regular move and can give check if it can capture.
      </p>
      <h3>Special Moves and Draws</h3>
      <p>
        To castle, move the king two squares toward the rook. Neither piece may have moved, all squares
        between them must be empty, and the king cannot start in, pass through, or end in check.
      </p>
      <p>
        En passant is available on the turn immediately after a pawn advances two squares. A pawn reaching
        the far rank promotes to a queen, rook, bishop, or knight and gains that piece type’s form.
      </p>
      <p>
        The game is drawn on stalemate, threefold repetition, 50 moves per side without a pawn move or
        capture, or when only the kings remain. Classic Chess also detects standard cases of insufficient
        material.
      </p>
      <p>
        The clocks start after the first move. Running out of time loses the game. Local games pause while
        you review moves, open a dialog, or switch away from the page. Undo restores the previous position
        and clocks.
      </p>
      <section className="source">
        <strong>Source and Licenses</strong>
        <p>
          The board uses{' '}
          <a href="https://github.com/lichess-org/chessground" target="_blank" rel="noreferrer">
            Chessground
          </a>
          , developed by the Lichess team. This project is licensed under GPL-3.0-or-later.
        </p>
        <div className="links">
          <a href={__CHEESE_SOURCE__} download="cheese-source.zip">
            <Download />
            Download Source
          </a>
          <a href={__CHEESE_LICENSE__} download="licenses.txt">
            Licenses and Credits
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
          Local Play
        </button>
        <button aria-pressed={solo} onClick={() => setSolo(true)}>
          <Bot />
          Vs. Computer
        </button>
      </div>
      {solo && (
        <div className="bot-options">
          <div className="option-row">
            <span>Difficulty</span>
            <div className="segments">
              {levels.map((label, i) => (
                <button key={i} aria-pressed={i === level} onClick={() => setLevel(i as Level)}>
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div className="option-row">
            <span>Play as</span>
            <div className="segments">
              <button aria-pressed={side === 'b'} onClick={() => setSide('b')}>
                <Piece kind="k" side="w" />
                White
              </button>
              <button aria-pressed={side === 'w'} onClick={() => setSide('w')}>
                <Piece kind="k" side="b" />
                Black
              </button>
            </div>
          </div>
        </div>
      )}
      <h3>Game Mode</h3>
      <div className="mode-choices">
        <button className={magic ? 'picked' : ''} aria-pressed={magic} onClick={() => setMagic(true)}>
          <Zap />
          Skill Chess<small>Shared random skills</small>
        </button>
        <button className={magic ? '' : 'picked'} aria-pressed={!magic} onClick={() => setMagic(false)}>
          <Swords />
          Classic Chess<small>Standard chess rules</small>
        </button>
      </div>
      <h3>Time per side</h3>
      <div className="times">
        {[5, 10, 15, 30, 0].map((t) => (
          <button
            key={t}
            className={t === minutes ? 'picked' : ''}
            aria-pressed={t === minutes}
            onClick={() => setMinutes(t)}
          >
            {t ? t + ' min' : 'Untimed'}
          </button>
        ))}
      </div>
      <p className="setup-note">
        {match.frames.length > 1
          ? 'Your current game will be saved in “My Games.”'
          : solo
            ? 'The computer runs on this device. White moves first.'
            : magic
              ? 'Each game draws six new forms.'
              : 'White moves first.'}
      </p>
      <button
        className="primary"
        onClick={() => onStart(magic, minutes, solo ? { side, level } : undefined)}
      >
        <Swords />
        Start Game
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
      report('Could not import this game. Choose a JSON file exported from this site.')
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
          Export Game
        </button>
        <button onClick={() => file.current?.click()}>
          <Upload />
          Import Game
        </button>
        <input
          ref={file}
          aria-label="Choose game file"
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
            {incoming.match.frames[0].pos.loadout ? 'Skill Chess' : 'Classic Chess'} ·{' '}
            {incoming.match.computer ? 'Vs. Computer' : 'Local Play'} ·{' '}
            {moveCount(incoming.match.frames.length - 1)}
          </strong>
          <p>Moves verified. Importing saves your current game below if you made any moves.</p>
          <div className="confirm">
            <button onClick={() => preview(undefined)}>Cancel</button>
            <button className="picked" onClick={() => onLoad(incoming, games)}>
              Confirm Import
            </button>
          </div>
        </div>
      )}
      {!games.length && (
        <div className="library-empty">
          <ScrollText />
          <strong>No saved games</strong>
          <p>Games with moves are saved here when you start a new one.</p>
        </div>
      )}
      {games.length > 0 && <h3>Recent Games</h3>}
      {games.map(({ match, at }, i) => {
        const { frames, computer, result } = match
        const status = result ? (result.winner ? sideName(result.winner) + ' wins' : 'Draw') : 'In progress'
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
                  {frames[0].pos.loadout ? 'Skill Chess' : 'Classic Chess'} ·{' '}
                  {computer ? 'Computer ' + levels[computer.level] : 'Local Play'}
                </strong>
                <small>
                  {new Date(at).toLocaleString('en-US', {
                    month: 'numeric',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                    hour12: false,
                  })}{' '}
                  · {moveCount(frames.length - 1)} · {status}
                </small>
              </span>
              <em>{result ? 'Review' : 'Resume'}</em>
            </button>
            {confirm === i ? (
              <div className="remove-confirm">
                Delete this game?
                <button onClick={() => ask(-1)}>Cancel</button>
                <button onClick={() => remove(i)}>Delete Game</button>
              </div>
            ) : (
              <button aria-label={'Delete game ' + (i + 1)} className="remove-save" onClick={() => ask(i)}>
                <Trash2 />
              </button>
            )}
          </div>
        )
      })}
      <p className="muted">This browser keeps up to eight recent games. Clearing site data removes them.</p>
    </div>
  )
}

const themes = [
  ['sage', 'Sage', '#7c9985', '#edeedb'],
  ['olive', 'Olive', '#779556', '#eeeed2'],
  ['ocean', 'Ocean', '#6991aa', '#e0e8ed'],
  ['wood', 'Walnut', '#ae7c5a', '#f3d9b4'],
]
const tests: [Cue, string][] = [
  ['move', 'Move'],
  ['capture', 'Capture'],
  ['skill', 'Skill'],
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
    markers: 'Show legal moves',
    coords: 'Board coordinates',
    animation: 'Piece animations',
    autoFlip: 'Auto-flip board',
  }
  const level = prefs.sound ? prefs.volume : 0
  return (
    <div className="settings">
      <h3>Board Colors</h3>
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
      <h3>Sound Effects</h3>
      <div className="volume">
        <button onClick={() => toggle('sound')} aria-label={level ? 'Mute' : 'Unmute'}>
          {level ? <Volume2 /> : <VolumeX />}
        </button>
        <input
          type="range"
          aria-label="Volume"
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
          <button
            key={cue}
            aria-label={'Preview ' + label.toLowerCase() + ' sound'}
            disabled={!level}
            onClick={() => playSound(cue, level)}
          >
            <Volume2 />
            {label}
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
