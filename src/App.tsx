import { useEffect, useRef, useState } from 'react'
import { Cabinet, GameArt } from './Artwork'
import {
  AVATAR_COLORS,
  MAX_SCORE,
  createPlayer,
  deletePlayer,
  exportBackupJson,
  importBackupJson,
  initDatabase,
  recordMatch,
  sanitizeName,
  switchPlayer,
  updatePlayer,
  type DatabaseState,
  type PlayerProfile,
  type RecordMatchInput,
} from './db'
import ErrorBoundary from './ErrorBoundary'
import { categories, games, type Category, type Game } from './games'
import { ProfileHubModal, WelcomeModal, type ProfileTab } from './ProfileModal'
import { Icon, Modal, iconButton, mono, primary, secondary } from './ui'

type Mode = 'cpu' | 'local'
type Level = 'easy' | 'medium' | 'hard'
type Settings = { mode: Mode; level: Level; opponent: string }
type Hud = { score0: number; score1: number; p0sub?: string; p1sub?: string; status?: string; turn?: number }
type Word = { word: string; pts: number }
type MatchResult = { title: string; text: string; winner: number; words?: { p0: Word[]; p1: Word[]; missed: Word[] } }
type Match = { start: () => void; destroy: () => void; skipCpu?: () => void }
type Definition = {
  id: string
  rules: string[]
  create: (
    stage: HTMLDivElement,
    options: {
      mode: Mode
      level: Level
      firstTurn: number
      names: [string, string]
      ui: {
        hud: (state: Partial<Hud>) => void
        handoff: (player: number, title?: string, text?: string) => Promise<void>
        end: (result: MatchResult) => void
      }
    },
  ) => Match
}

declare global {
  interface Window {
    Arcade?: {
      GAMES: Definition[]
      Words: { load: () => Promise<void> }
      Sound: { muted: boolean; toggle: () => boolean; unlock: () => void }
    }
  }
}

const zero: Hud = { score0: 0, score1: 0 }
const defaultSettings: Settings = { mode: 'cpu', level: 'medium', opponent: 'Player 2' }
const read = (key: string, fallback: string) => {
  try {
    return localStorage.getItem(key) ?? fallback
  } catch {
    return fallback
  }
}
const save = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value)
  } catch {
    /* continue without storage */
  }
}
const readMode = (value: string): Mode => (value === 'local' ? 'local' : 'cpu')
const readLevel = (value: string): Level => (value === 'easy' || value === 'hard' ? value : 'medium')
const readSettings = (): Settings => ({
  mode: readMode(read('arcade.mode', defaultSettings.mode)),
  level: readLevel(read('arcade.level', defaultSettings.level)),
  opponent: sanitizeName(read('arcade.p2name', defaultSettings.opponent), defaultSettings.opponent),
})

function Options<T extends string>({
  label,
  values,
  value,
  onChange,
}: {
  label: string
  values: readonly (readonly [T, string])[]
  value: T
  onChange: (value: T) => void
}) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 text-sm font-bold">{label}</legend>
      <div className="flex flex-wrap gap-1 rounded-xl border border-line bg-[#eeedf4] p-1">
        {values.map(([key, text]) => (
          <button
            type="button"
            key={key}
            aria-pressed={value === key}
            onClick={() => onChange(key)}
            className={`min-h-11 flex-1 cursor-pointer rounded-lg px-2 text-sm font-bold ${
              value === key ? 'bg-ink text-white' : 'text-muted hover:bg-white'
            }`}
          >
            {text}
          </button>
        ))}
      </div>
    </fieldset>
  )
}

function Rules({ rules }: { rules: string[] }) {
  return (
    <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-muted">
      {rules.map(rule => (
        <li key={rule}>{rule}</li>
      ))}
    </ul>
  )
}

function GameCard({
  game,
  best,
  onClick,
}: {
  game: Game
  best: number
  onClick: () => void
}) {
  return (
    <button
      onClick={onClick}
      className="group flex h-full min-w-0 cursor-pointer flex-col overflow-hidden rounded-2xl border border-line bg-white text-left shadow-[0_2px_0_#19182c09] transition hover:-translate-y-1 hover:border-[#a6a1d0] hover:shadow-lg active:scale-[0.98]"
    >
      <div className="relative aspect-[1.82] w-full overflow-hidden sm:aspect-[1.92]" style={{ backgroundColor: game.color }}>
        <div className="absolute inset-0 transition duration-300 group-hover:scale-105">
          <GameArt game={game.id} color={game.color} shade={game.shade} />
        </div>
      </div>
      <div className="flex w-full flex-1 flex-col justify-between gap-2 p-2.5 sm:flex-row sm:items-center sm:gap-3 sm:p-4">
        <div className="min-w-0">
          <div className="mb-1 flex items-center justify-between gap-1.5 sm:block">
            <p className="truncate font-mono text-[10px] font-bold uppercase tracking-[.08em] text-[#5d5190] sm:text-xs sm:tracking-[.12em]">
              {game.category}
              {best > 0 && ` · Best ${best}`}
            </p>
            <span
              className="grid size-6 shrink-0 place-items-center rounded-full bg-[#efedfa] text-[#473ca2] sm:hidden"
              aria-hidden="true"
            >
              <Icon name="play" size={11} />
            </span>
          </div>
          <h3 className="truncate font-display text-[15px] leading-tight font-bold tracking-[-.035em] sm:text-xl sm:tracking-[-.04em]">
            {game.name}
          </h3>
          <p className="mt-1 line-clamp-2 text-xs leading-snug text-muted sm:text-sm">{game.desc}</p>
        </div>
        <span
          className="hidden size-9 shrink-0 place-items-center rounded-full bg-[#efedfa] text-[#473ca2] transition group-hover:bg-[#4940cf] group-hover:text-white sm:grid"
          aria-hidden="true"
        >
          <Icon name="play" size={17} />
        </span>
      </div>
    </button>
  )
}

function GameRoom({
  game,
  settings,
  activePlayer,
  muted,
  toggleSound,
  leave,
  edit,
  onMatchComplete,
}: {
  game: Game
  settings: Settings
  activePlayer: PlayerProfile | null
  muted: boolean
  toggleSound: () => void
  leave: () => void
  edit: () => void
  onMatchComplete: (input: Omit<RecordMatchInput, 'playerId'>) => Promise<{ best: number; isNewBest: boolean }>
}) {
  const stage = useRef<HTMLDivElement>(null)
  const instance = useRef<Match | null>(null)
  const resume = useRef<(() => void) | null>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const onMatchCompleteRef = useRef(onMatchComplete)
  onMatchCompleteRef.current = onMatchComplete

  const [hud, setHud] = useState<Hud>(zero)
  const [round, setRound] = useState(0)
  const [help, setHelp] = useState(false)
  const [handoff, setHandoff] = useState<{ player: number; title?: string; text?: string } | null>(null)
  const [result, setResult] = useState<MatchResult | null>(null)
  const [scoreMeta, setScoreMeta] = useState<{ best: number; isNewBest: boolean }>({ best: 0, isNewBest: false })
  const [showMissed, setShowMissed] = useState(false)
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)

  const player = activePlayer?.name ?? 'Player'
  const playerColor = activePlayer?.color ?? '#dcd6ff'
  const def = window.Arcade?.GAMES.find(item => item.id === game.id)
  const opponent = settings.mode === 'cpu' ? 'CPU' : sanitizeName(settings.opponent, 'Player 2')
  const isWords = game.category === 'Word Games'
  const restart = () => {
    setHelp(false)
    setResult(null)
    setScoreMeta({ best: 0, isNewBest: false })
    setHandoff(null)
    setShowMissed(false)
    setRound(value => value + 1)
  }

  useEffect(() => {
    heading.current?.focus()
  }, [])

  useEffect(() => {
    const target = stage.current!
    let active = true
    let match: Match | undefined
    setHud(zero)
    setFailed(false)
    setReady(false)
    async function start() {
      try {
        if (!def) throw new Error('Game unavailable')
        if (isWords) await window.Arcade?.Words.load()
        if (!active) return
        match = def.create(target, {
          mode: settings.mode,
          level: settings.level,
          firstTurn: !isWords && settings.mode === 'cpu' && Math.random() < 0.5 ? 1 : 0,
          names: [player, opponent],
          ui: {
            hud: update => {
              if (active) setHud(current => ({ ...current, ...update }))
            },
            handoff: (next, title, text) =>
              new Promise(resolve => {
                if (!active) return resolve()
                resume.current = resolve
                setHandoff({ player: next, title, text })
              }),
            end: outcome => {
              if (!active) return
              const raw0 = Number.parseInt(String(hudRef.current.score0), 10)
              const raw1 = Number.parseInt(String(hudRef.current.score1), 10)
              const score0 = Number.isFinite(raw0) && raw0 > 0 ? Math.min(raw0, MAX_SCORE) : 0
              const score1 = Number.isFinite(raw1) && raw1 > 0 ? Math.min(raw1, MAX_SCORE) : 0
              setHelp(false)
              setResult(outcome)
              void onMatchCompleteRef
                .current({
                  gameId: game.id,
                  gameName: game.name,
                  mode: settings.mode,
                  level: settings.mode === 'cpu' ? settings.level : undefined,
                  opponent,
                  score0,
                  score1,
                  winner: outcome.winner,
                  wordsFound: outcome.words ? outcome.words.p0.length : undefined,
                })
                .then(meta => {
                  if (active) setScoreMeta(meta)
                })
                .catch(() => {
                  if (active) setScoreMeta({ best: score0, isNewBest: false })
                })
            },
          },
        })
        instance.current = match
        match.start()
        target.querySelector('canvas')?.setAttribute('aria-label', `${game.name} playfield`)
        setReady(true)
      } catch {
        if (active) setFailed(true)
      }
    }
    void start()
    return () => {
      active = false
      match?.destroy()
      instance.current = null
      resume.current?.()
      resume.current = null
    }
  }, [def, round, isWords, game.id, game.name, opponent, player, settings.level, settings.mode])

  const hudRef = useRef(hud)
  hudRef.current = hud

  const scores = [
    { name: player, score: hud.score0, detail: hud.p0sub, color: playerColor },
    { name: opponent, score: hud.score1, detail: hud.p1sub, color: '#ffdeaa' },
  ]
  const canSkip =
    settings.mode === 'cpu' &&
    hud.turn === 1 &&
    game.id !== 'knockout' &&
    game.id !== 'darts' &&
    !!instance.current?.skipCpu &&
    !result

  return (
    <main className="flex h-[100dvh] flex-col overflow-hidden overscroll-none bg-[#121024] px-2 pt-[max(0.5rem,env(safe-area-inset-top))] pb-[max(0.5rem,env(safe-area-inset-bottom))] lg:mx-auto lg:block lg:h-auto lg:w-full lg:max-w-[1312px] lg:overflow-visible lg:bg-transparent lg:px-8 lg:pt-5 lg:pb-8">
      {/* Desktop action bar */}
      <div className="mb-4 hidden flex-wrap items-center justify-between gap-3 lg:flex">
        <button onClick={leave} className={secondary}>
          <Icon name="back" size={17} /> Back to arcade
        </button>
        <div className="flex gap-2">
          <button onClick={() => setHelp(true)} className={secondary}>
            <Icon name="help" size={18} /> How to play
          </button>
          <button onClick={toggleSound} aria-label="Mute sound" aria-pressed={muted} className={iconButton}>
            <Icon name={muted ? 'mute' : 'sound'} />
          </button>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-2 lg:grid lg:grid-cols-[minmax(0,1fr)_290px] lg:gap-4">
        <section className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-[#3a3856] bg-[#18172d] text-white">
          {/* Compact mobile header bar */}
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[#454263] px-2.5 py-2 lg:px-5 lg:py-3">
            <div className="flex min-w-0 items-center gap-2">
              <button
                type="button"
                onClick={leave}
                aria-label="Back to arcade"
                className="grid size-9 shrink-0 cursor-pointer place-items-center rounded-xl border border-[#454263] bg-[#262540] text-white active:scale-95 lg:hidden"
              >
                <Icon name="back" size={18} />
              </button>
              <div className="min-w-0">
                <h1
                  tabIndex={-1}
                  ref={heading}
                  className="truncate font-display text-lg leading-tight font-bold tracking-[-.03em] lg:text-2xl lg:tracking-[-.035em]"
                >
                  {game.name}
                </h1>
                <span className="block truncate font-mono text-[10px] font-bold uppercase tracking-[.08em] text-[#c7c0ec] lg:hidden">
                  {settings.mode === 'cpu' ? `${settings.level} CPU` : 'Pass & Play'}
                </span>
              </div>
            </div>
            <span className={`${mono} hidden rounded-full bg-[#343153] px-3 py-1.5 text-[#f0ebff] lg:inline-block`}>
              {settings.mode === 'cpu' ? `${settings.level} CPU` : 'Pass & Play'}
            </span>
            <div className="flex shrink-0 items-center gap-1.5 lg:hidden">
              <button
                type="button"
                onClick={() => setHelp(true)}
                aria-label="How to play"
                className="grid size-9 cursor-pointer place-items-center rounded-xl border border-[#454263] bg-[#262540] text-white active:scale-95"
              >
                <Icon name="help" size={18} />
              </button>
              <button
                type="button"
                onClick={toggleSound}
                aria-label="Mute sound"
                aria-pressed={muted}
                className="grid size-9 cursor-pointer place-items-center rounded-xl border border-[#454263] bg-[#262540] text-white active:scale-95"
              >
                <Icon name={muted ? 'mute' : 'sound'} size={18} />
              </button>
            </div>
          </div>

          {/* Scoreboard cards */}
          <div className="grid shrink-0 grid-cols-2 gap-1.5 px-2 pt-2 sm:gap-2 sm:px-5 sm:pt-3">
            {scores.map((score, index) => (
              <div
                key={index}
                className={`flex min-w-0 items-center gap-1.5 rounded-xl border bg-[#262540] px-2 py-1.5 sm:gap-3 sm:px-3 sm:py-2.5 ${
                  hud.turn === index ? 'border-[#b9adff]' : 'border-[#454263]'
                }`}
              >
                <span
                  aria-hidden="true"
                  className="grid size-6 shrink-0 place-items-center rounded-md text-xs font-bold text-ink sm:size-8 sm:rounded-lg sm:text-sm"
                  style={{ background: score.color }}
                >
                  {score.name[0]?.toUpperCase()}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-bold sm:text-sm">{score.name}</p>
                  <p className="truncate text-[11px] text-[#d2cde9] sm:text-xs">
                    {score.detail || (hud.turn === index ? 'Playing' : `Player ${index + 1}`)}
                  </p>
                </div>
                <strong className="shrink-0 font-display text-lg tabular-nums sm:text-2xl">{score.score}</strong>
              </div>
            ))}
          </div>

          {/* Status strip (fixed height so text never shifts canvas) */}
          <div className="flex min-h-9 shrink-0 items-center justify-between gap-2 px-3 py-1 text-xs sm:min-h-11 sm:px-5 sm:text-sm">
            <p role="status" className="min-w-0 truncate font-semibold text-[#fbe1a0]">
              {hud.status || (failed ? 'Game unavailable' : ready ? 'Match in progress' : 'Preparing match…')}
            </p>
            {canSkip && (
              <button
                className="min-h-8 shrink-0 cursor-pointer rounded-lg bg-[#ffe377] px-2.5 text-xs font-bold text-ink active:scale-95 sm:min-h-9 sm:px-3 sm:text-sm"
                onClick={() => instance.current?.skipCpu?.()}
              >
                Skip CPU
              </button>
            )}
          </div>

          {/* Playfield stage */}
          <div className="relative m-1.5 mt-0 flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-[#454263] bg-[#100e24] sm:m-3 sm:mt-0 lg:block lg:flex-none">
            <div
              ref={stage}
              className="relative min-h-0 flex-1 touch-none select-none lg:h-[clamp(520px,70dvh,720px)] [&_canvas]:absolute [&_canvas]:inset-0 [&_canvas]:block [&_canvas]:size-full"
            />
            {!ready && (
              <div className="absolute inset-0 grid place-items-center bg-[#100e24] p-4 text-center">
                <div>
                  <p className="text-sm">{failed ? "This game couldn't load." : 'Preparing the playfield…'}</p>
                  {failed && (
                    <button className={`${secondary} mt-4`} onClick={restart}>
                      Try again
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Desktop controls sidebar (hidden on mobile; accessed via ? button) */}
        <aside className="hidden min-w-0 lg:block lg:self-start">
          <div className="overflow-hidden rounded-2xl border border-line bg-white">
            <div className="aspect-[2.1]">
              <GameArt game={game.id} color={game.color} shade={game.shade} />
            </div>
            <div className="p-5">
              <p className={`${mono} mb-2 text-[#5d5190]`}>{game.category}</p>
              <h2 className="font-display text-2xl font-bold tracking-[-.035em]">Controls &amp; rules</h2>
              <div className="mt-3">
                <Rules rules={def?.rules ?? ['Return to the arcade and try again if the game is unavailable.']} />
              </div>
              <button className={`${secondary} mt-5 w-full`} onClick={() => setHelp(true)}>
                <Icon name="replay" size={16} /> Game options
              </button>
            </div>
          </div>
        </aside>
      </div>

      {help && !handoff && !result && (
        <Modal title="How to play" badge={game.name} onClose={() => setHelp(false)}>
          <Rules rules={def?.rules ?? []} />
          <div className="mt-5 flex flex-wrap gap-2 sm:mt-6">
            <button className={secondary} onClick={restart}>
              <Icon name="replay" size={16} /> Restart match
            </button>
            <button className={secondary} onClick={edit}>
              Match settings
            </button>
            <button className={primary} onClick={() => setHelp(false)}>
              Back to game
            </button>
          </div>
        </Modal>
      )}

      {handoff && (
        <Modal title={handoff.title || `Pass to ${scores[handoff.player]?.name ?? opponent}`} badge="Pass & Play">
          <p className="text-sm text-muted">{handoff.text || 'Hand over the device. Start when the next player is ready.'}</p>
          <button
            className={`${primary} mt-5 w-full sm:w-auto`}
            onClick={() => {
              setHandoff(null)
              resume.current?.()
              resume.current = null
            }}
          >
            I'm ready <Icon name="arrow" size={17} />
          </button>
        </Modal>
      )}

      {result && (
        <Modal title={result.title} badge="Match complete">
          <p className="text-sm text-muted">{result.text}</p>
          <div className="mt-4 grid grid-cols-2 gap-2">
            {scores.map((score, i) => (
              <div key={i} className="rounded-xl p-3" style={{ background: score.color }}>
                <p className="truncate text-xs font-bold sm:text-sm">
                  {score.name}
                  {result.winner === i ? ' · Winner' : ''}
                </p>
                <strong className="font-display text-2xl tabular-nums">{score.score}</strong>
              </div>
            ))}
          </div>
          {scoreMeta.best > 0 && (
            <div className="mt-3 flex justify-center">
              {scoreMeta.isNewBest ? (
                <span
                  className={`${mono} inline-flex items-center gap-1.5 rounded-full border border-[#e6ac3a] bg-[#fff4c4] px-3.5 py-1.5 text-[#5c3d00]`}
                >
                  New high score: {scoreMeta.best}
                </span>
              ) : (
                <span
                  className={`${mono} inline-flex items-center gap-1.5 rounded-full border border-line bg-white px-3.5 py-1.5 text-[#5045b5]`}
                >
                  Best: {scoreMeta.best}
                </span>
              )}
            </div>
          )}
          {result.words && (
            <div className="mt-4 space-y-3">
              {([result.words.p0, result.words.p1] as const).map((words, i) => (
                <div key={i}>
                  <h3 className="text-sm font-bold">
                    {scores[i].name} · {words.length} words
                  </h3>
                  <WordList words={words} />
                </div>
              ))}
              <button className={secondary} aria-expanded={showMissed} onClick={() => setShowMissed(!showMissed)}>
                {showMissed ? 'Hide' : 'Show'} missed words ({result.words.missed.length})
              </button>
              {showMissed && <WordList words={result.words.missed} />}
            </div>
          )}
          <div className="mt-5 flex flex-wrap gap-2 sm:mt-6">
            <button className={secondary} onClick={leave}>
              Arcade
            </button>
            <button className={secondary} onClick={edit}>
              Settings
            </button>
            <button className={`${primary} flex-1 sm:flex-none`} onClick={restart}>
              <Icon name="replay" size={17} /> Rematch
            </button>
          </div>
        </Modal>
      )}
    </main>
  )
}

function WordList({ words }: { words: Word[] }) {
  return words.length ? (
    <ul className="mt-2 flex max-h-32 flex-wrap gap-1 overflow-auto">
      {words.map(item => (
        <li key={item.word} className="rounded-md bg-[#ece8f8] px-2 py-1 text-xs sm:text-sm">
          {item.word} <strong>+{item.pts}</strong>
        </li>
      ))}
    </ul>
  ) : (
    <p className="mt-1 text-sm text-muted">No words</p>
  )
}

export default function App() {
  const [category, setCategory] = useState<Category>(categories[0])
  const [selected, setSelected] = useState<Game | null>(null)
  const [playing, setPlaying] = useState<Game | null>(null)
  const [settings, setSettings] = useState<Settings>(() => readSettings())
  const [muted, setMuted] = useState(() => read('arcade.muted', '0') === '1')
  const [dbState, setDbState] = useState<DatabaseState | null>(null)
  const [profileTab, setProfileTab] = useState<ProfileTab | null>(null)

  const library = useRef<HTMLHeadingElement>(null)
  const afterMatch = useRef<HTMLElement | null>(null)

  const activePlayer = dbState?.activePlayer ?? null
  const playerLabel = activePlayer?.name ?? 'Player'
  const playerColor = activePlayer?.color ?? AVATAR_COLORS[0]
  const shown = category === 'All games' ? games : games.filter(game => game.category === category)
  const rules = window.Arcade?.GAMES.find(item => item.id === selected?.id)?.rules ?? []
  const toggleSound = () => setMuted(window.Arcade?.Sound.toggle() ?? !muted)

  useEffect(() => {
    if (window.Arcade?.Sound) setMuted(Boolean(window.Arcade.Sound.muted))
  }, [])

  useEffect(() => {
    let alive = true
    void initDatabase().then(state => {
      if (alive) setDbState(state)
    })
    return () => {
      alive = false
    }
  }, [])

  useEffect(() => {
    save('arcade.mode', settings.mode)
    save('arcade.level', settings.level)
    save('arcade.p2name', sanitizeName(settings.opponent, 'Player 2'))
  }, [settings])

  const goLibrary = () => library.current?.focus()
  const open = (game: Game) => {
    afterMatch.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    setSelected(game)
  }
  const leave = () => {
    setPlaying(null)
    requestAnimationFrame(() => {
      if (afterMatch.current?.isConnected) afterMatch.current.focus()
      else goLibrary()
    })
  }

  const handleCreatePlayer = async (rawName: string, color: string) => {
    const next = await createPlayer(rawName, color)
    setDbState(next)
  }

  const handleGuest = async () => {
    const existingGuest = dbState?.players.find(p => p.nameLower === 'guest')
    if (existingGuest) {
      setDbState(await switchPlayer(existingGuest.id))
      return
    }
    setDbState(await createPlayer('Guest', AVATAR_COLORS[5]))
  }

  const handleSwitchPlayer = async (playerId: string) => {
    setDbState(await switchPlayer(playerId))
  }

  const handleUpdatePlayer = async (playerId: string, rawName: string, color: string) => {
    setDbState(await updatePlayer(playerId, rawName, color))
  }

  const handleDeletePlayer = async (playerId: string) => {
    setDbState(await deletePlayer(playerId))
  }

  const handleImport = async (raw: string) => {
    const res = await importBackupJson(raw)
    setDbState(res.state)
    return { importedPlayers: res.importedPlayers, importedMatches: res.importedMatches }
  }

  const handleMatchComplete = async (input: Omit<RecordMatchInput, 'playerId'>) => {
    if (!activePlayer) return { best: input.score0, isNewBest: false }
    const res = await recordMatch({ ...input, playerId: activePlayer.id })
    setDbState(res.state)
    return { best: res.best, isNewBest: res.isNewBest }
  }

  const stats = activePlayer?.stats
  const winRate = stats && stats.played > 0 ? Math.round((stats.wins / stats.played) * 100) : 0
  const savedOpponents = dbState?.players.filter(p => p.id !== activePlayer?.id) ?? []

  return (
    <div className="min-h-dvh">
      <header className={playing ? 'hidden border-b border-line bg-paper lg:block' : 'border-b border-line bg-paper'}>
        <div className="mx-auto flex min-h-[62px] w-full max-w-[1312px] items-center justify-between gap-2 px-3 sm:min-h-[70px] sm:gap-4 sm:px-8">
          <a
            href="#"
            className="flex min-h-11 min-w-0 items-center gap-2 rounded-lg sm:gap-2.5"
            onClick={event => {
              event.preventDefault()
              if (playing) leave()
              setCategory('All games')
              window.scrollTo({ top: 0 })
            }}
          >
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-[#5145e7] text-white shadow-[0_2px_0_#2e2398] sm:size-10">
              <Icon name="controller" size={22} />
            </span>
            <span className="truncate font-display text-lg leading-none font-bold tracking-[-.05em] sm:text-[23px] sm:tracking-[-.055em]">
              Thuto's <span className="text-[#4c40c6]">Arcade</span>
            </span>
          </a>

          {!playing && (
            <>
              <a
                href="#games"
                onClick={event => {
                  event.preventDefault()
                  goLibrary()
                }}
                className="hidden min-h-11 items-center gap-2 rounded-lg px-3 text-sm font-bold text-muted hover:bg-white hover:text-ink md:inline-flex"
              >
                <Icon name="grid" size={15} /> Game library
              </a>
              <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
                <button
                  onClick={() => setProfileTab('history')}
                  className={`${iconButton} hidden !rounded-full sm:inline-flex`}
                  aria-label="Match history"
                >
                  <Icon name="history" size={18} />
                </button>
                <button
                  onClick={toggleSound}
                  className={`${iconButton} !rounded-full`}
                  aria-label="Mute sound"
                  aria-pressed={muted}
                >
                  <Icon name={muted ? 'mute' : 'sound'} size={18} />
                </button>
                <button
                  onClick={() => setProfileTab('profile')}
                  className={`${secondary} !min-h-11 max-w-[140px] !rounded-full !px-2 !pr-3 sm:max-w-none`}
                  aria-label={`Open profile, ${playerLabel}`}
                >
                  <span
                    className="grid size-7 shrink-0 place-items-center rounded-full text-sm font-bold text-ink"
                    style={{ backgroundColor: playerColor }}
                  >
                    {playerLabel[0]?.toUpperCase()}
                  </span>
                  <span className="max-w-[76px] truncate sm:max-w-none">{playerLabel}</span>
                </button>
              </div>
            </>
          )}
        </div>
      </header>

      {playing ? (
        <ErrorBoundary
          fallbackTitle={`Couldn't run ${playing.name}`}
          fallbackText="This match hit an unexpected error. Return to the arcade to pick another game or start a fresh rematch."
          onReset={leave}
          resetLabel="Back to arcade"
        >
          <GameRoom
            game={playing}
            settings={settings}
            activePlayer={activePlayer}
            muted={muted}
            toggleSound={toggleSound}
            leave={leave}
            edit={() => {
              setSelected(playing)
              setPlaying(null)
            }}
            onMatchComplete={handleMatchComplete}
          />
        </ErrorBoundary>
      ) : (
        <main className="mx-auto w-full max-w-[1312px] px-3 pt-4 pb-8 sm:px-8 sm:pt-8">
          <section className="relative isolate overflow-hidden rounded-[22px] bg-[#4542db] text-white shadow-[0_4px_0_#322ca3] sm:rounded-[28px]">
            <div className="pointer-events-none absolute inset-y-0 right-0 hidden w-[53%] bg-[#4e50ed] [mask-image:linear-gradient(to_right,transparent,#000_21%)] md:block" />
            <div className="pointer-events-none absolute inset-y-0 right-0 hidden h-full w-[57%] md:block lg:w-[54%]">
              <Cabinet />
            </div>
            <div className="relative z-10 px-5 pt-6 pb-4 sm:px-10 md:max-w-[57%] md:py-9 lg:px-12 lg:py-10">
              <p
                className={`${mono} inline-flex items-center gap-2 rounded-md border border-[#a19dff] bg-[#322caa] px-2.5 py-1.5 text-[#fff0a0]`}
              >
                <span className="size-1.5 bg-[#ffe575]" /> THE BROWSER ARCADE
              </p>
              <h1 className="mt-3.5 font-display text-[clamp(2.25rem,10vw,5.5rem)] leading-[.93] font-bold tracking-[-.065em] sm:mt-4 sm:leading-[.91] sm:tracking-[-.075em]">
                Ready for a
                <br />
                <span className="text-[#ffe476]">rematch?</span>
              </h1>
              <p className="mt-3 max-w-[410px] text-sm leading-relaxed font-medium text-[#f0efff] sm:mt-4 sm:text-base">
                Quick games, big rematches. Challenge the CPU or pass the screen to a friend — every player gets their own saved scores.
              </p>
              <div className="mt-4 flex gap-2 sm:mt-5 sm:flex-wrap sm:gap-2.5">
                <button
                  className={`${primary} flex-1 !bg-[#ffe476] !text-ink hover:!bg-[#fff1ae] sm:flex-none`}
                  onClick={() => open(shown[Math.floor(Math.random() * shown.length)])}
                >
                  <Icon name="play" size={16} /> Quick Play
                </button>
                <a
                  href="#games"
                  onClick={event => {
                    event.preventDefault()
                    goLibrary()
                  }}
                  className={`${secondary} flex-1 !min-h-11 !border-[#a29eff] !bg-[#3c36c0] !text-white hover:!bg-[#302a9e] sm:min-h-12 sm:flex-none`}
                >
                  Browse games <Icon name="down" size={16} />
                </a>
              </div>
            </div>
            <div className="mx-auto h-36 max-w-sm overflow-hidden sm:h-44 md:hidden">
              <Cabinet />
            </div>
          </section>

          {activePlayer && stats && stats.played > 0 && (
            <button
              type="button"
              onClick={() => setProfileTab('history')}
              className="mt-4 flex w-full cursor-pointer items-center justify-between gap-2 rounded-2xl border border-line bg-white px-3.5 py-2.5 text-left transition hover:border-[#a6a1d0] sm:mt-5 sm:px-4"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <span
                  aria-hidden="true"
                  className="grid size-8 shrink-0 place-items-center rounded-xl font-display text-sm font-bold text-ink"
                  style={{ backgroundColor: activePlayer.color }}
                >
                  {activePlayer.name[0]?.toUpperCase()}
                </span>
                <p className="truncate text-xs font-bold text-ink sm:text-sm">
                  {activePlayer.name} · {stats.played} played · {winRate}% win rate
                </p>
              </div>
              <span className="inline-flex shrink-0 items-center gap-1 text-xs font-bold text-[#4c40c6] sm:text-sm">
                History <Icon name="arrow" size={14} />
              </span>
            </button>
          )}

          <section className="mt-7 sm:mt-10" aria-labelledby="games">
            <div className="mb-3.5 flex flex-col gap-3 sm:mb-4 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between sm:gap-x-5 sm:gap-y-4">
              <div>
                <p className={`${mono} mb-1.5 flex items-center gap-2 text-[#58469a]`}>
                  <Icon name="zap" size={14} /> THE GAME LIBRARY
                </p>
                <h2
                  id="games"
                  ref={library}
                  tabIndex={-1}
                  className="scroll-mt-5 font-display text-[clamp(1.85rem,6vw,3.1rem)] leading-none font-bold tracking-[-.06em]"
                >
                  Pick a game<span className="text-[#5448de]">.</span>
                </h2>
              </div>
              <div
                role="group"
                aria-label="Game categories"
                className="no-scrollbar flex flex-nowrap gap-1.5 overflow-x-auto rounded-2xl border border-line bg-white p-1.5 sm:flex-wrap sm:overflow-visible"
              >
                {categories.map(item => (
                  <button
                    key={item}
                    onClick={() => setCategory(item)}
                    aria-pressed={category === item}
                    className={`inline-flex min-h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl px-3 text-xs font-bold whitespace-nowrap transition sm:min-h-11 sm:gap-2 sm:px-3.5 sm:text-sm ${
                      category === item ? 'bg-ink text-white' : 'text-muted hover:bg-[#eeebf9]'
                    }`}
                  >
                    {item === 'All games' && <Icon name="grid" size={14} />}
                    {item}
                  </button>
                ))}
              </div>
            </div>

            <div className="mb-3 flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-muted sm:text-sm" aria-live="polite">
                Showing {shown.length} {shown.length === 1 ? 'game' : 'games'}
              </p>
              <button
                type="button"
                onClick={() => setProfileTab('scores')}
                className="inline-flex cursor-pointer items-center gap-1 text-xs font-bold text-[#4c40c6] hover:underline sm:text-sm"
              >
                <Icon name="trophy" size={14} /> High scores
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:gap-3.5 lg:grid-cols-4">
              {shown.map(game => (
                <GameCard
                  key={game.id}
                  game={game}
                  best={activePlayer?.bestScores[game.id] ?? 0}
                  onClick={() => open(game)}
                />
              ))}
            </div>
          </section>

          <footer className="mt-8 flex flex-wrap justify-between gap-2 border-t border-line py-5 text-xs text-muted sm:mt-9 sm:text-sm">
            <span className="font-bold">Made by Thuto</span>
            <span>Scores &amp; history save privately in your browser.</span>
          </footer>
        </main>
      )}

      {selected && (
        <Modal title={selected.name} badge="Match setup" onClose={() => setSelected(null)}>
          <div className="mb-4 h-24 overflow-hidden rounded-xl sm:mb-5 sm:h-28">
            <GameArt game={selected.id} color={selected.color} shade={selected.shade} />
          </div>
          <div className="space-y-4">
            <Options
              label="Opponent"
              values={[
                ['cpu', 'vs CPU'],
                ['local', 'Pass & Play'],
              ]}
              value={settings.mode}
              onChange={mode => setSettings({ ...settings, mode })}
            />
            {settings.mode === 'cpu' ? (
              <Options
                label="CPU difficulty"
                values={[
                  ['easy', 'Easy'],
                  ['medium', 'Medium'],
                  ['hard', 'Hard'],
                ]}
                value={settings.level}
                onChange={level => setSettings({ ...settings, level })}
              />
            ) : (
              <div>
                <label className="block text-sm font-bold">
                  Player 2 name
                  <input
                    maxLength={12}
                    value={settings.opponent}
                    onChange={event => setSettings({ ...settings, opponent: event.target.value })}
                    className="mt-2 block min-h-11 w-full rounded-xl border border-line bg-white px-3 text-base sm:text-sm"
                  />
                </label>
                {savedOpponents.length > 0 && (
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-semibold text-muted">Saved:</span>
                    {savedOpponents.slice(0, 6).map(p => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setSettings({ ...settings, opponent: p.name })}
                        className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-full border border-line bg-white px-2.5 text-xs font-bold text-ink hover:bg-[#f1effa]"
                      >
                        <span
                          aria-hidden="true"
                          className="size-2.5 rounded-full"
                          style={{ backgroundColor: p.color }}
                        />
                        {p.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
            <details className="rounded-xl border border-line bg-white px-3">
              <summary className="min-h-11 cursor-pointer py-3 text-sm font-bold">How to play</summary>
              <div className="pb-3">
                <Rules rules={rules} />
              </div>
            </details>
          </div>
          <button
            className={`${primary} mt-5 w-full`}
            onClick={() => {
              window.Arcade?.Sound.unlock()
              setPlaying(selected)
              setSelected(null)
              window.scrollTo({ top: 0 })
            }}
          >
            <Icon name="play" size={17} /> Start match
          </button>
        </Modal>
      )}

      {dbState && dbState.needsOnboarding && !playing && !profileTab && (
        <WelcomeModal onCreate={handleCreatePlayer} onGuest={handleGuest} />
      )}

      {dbState && profileTab && (
        <ProfileHubModal
          dbState={dbState}
          initialTab={profileTab}
          onClose={() => setProfileTab(null)}
          onCreatePlayer={handleCreatePlayer}
          onSwitchPlayer={handleSwitchPlayer}
          onUpdatePlayer={handleUpdatePlayer}
          onDeletePlayer={handleDeletePlayer}
          onExport={exportBackupJson}
          onImport={handleImport}
        />
      )}
    </div>
  )
}
