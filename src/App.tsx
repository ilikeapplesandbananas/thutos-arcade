import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Cabinet, GameArt } from './Artwork'
import ErrorBoundary from './ErrorBoundary'

const categories = ['All games', 'Pool', 'Sports', 'Word Games'] as const
type Category = typeof categories[number]
type Mode = 'cpu' | 'local'
type Level = 'easy' | 'medium' | 'hard'
type Settings = { mode: Mode; level: Level; opponent: string }
type Hud = { score0: number; score1: number; p0sub?: string; p1sub?: string; status?: string; turn?: number }
type Word = { word: string; pts: number }
type MatchResult = { title: string; text: string; winner: number; words?: { p0: Word[]; p1: Word[]; missed: Word[] } }
type Match = { start: () => void; destroy: () => void; skipCpu?: () => void }
type Definition = {
  id: string; rules: string[]
  create: (stage: HTMLDivElement, options: {
    mode: Mode; level: Level; firstTurn: number; names: [string, string]
    ui: { hud: (state: Partial<Hud>) => void; handoff: (player: number, title?: string, text?: string) => Promise<void>; end: (result: MatchResult) => void }
  }) => Match
}
declare global {
  interface Window { Arcade?: { GAMES: Definition[]; Words: { load: () => Promise<void> }; Sound: { muted: boolean; toggle: () => boolean; unlock: () => void } } }
}

const games = [
  { id: '8ball', name: '8-Ball Pool', category: 'Pool', desc: 'Clear your set, then sink the 8-ball.', color: '#6acb9a', shade: '#269070' },
  { id: '9ball', name: '9-Ball Pool', category: 'Pool', desc: 'Play the lowest ball first and sink the 9.', color: '#ffe082', shade: '#e6ac3a' },
  { id: 'basketball', name: 'Basketball', category: 'Sports', desc: 'Find your rhythm and rack up buckets.', color: '#f8ae86', shade: '#e17e64' },
  { id: 'cuppong', name: 'Cup Pong', category: 'Sports', desc: 'Land your shots and clear all ten cups.', color: '#f3a9c9', shade: '#d66d9c' },
  { id: 'minigolf', name: 'Mini Golf', category: 'Sports', desc: 'Putt your way through three tricky holes.', color: '#aee182', shade: '#73ab52' },
  { id: 'archery', name: 'Archery', category: 'Sports', desc: 'Chase the bullseye across three rounds.', color: '#a8c8ff', shade: '#6692e5' },
  { id: 'darts', name: 'Darts', category: 'Sports', desc: 'Count down from 301 to exactly zero.', color: '#f1b6ab', shade: '#d6887d' },
  { id: 'knockout', name: 'Knockout', category: 'Sports', desc: 'Slide the rival penguins off the ice.', color: '#a7e2e7', shade: '#64b9c7' },
  { id: 'wordhunt', name: 'Word Hunt', category: 'Word Games', desc: 'Connect letters before the clock runs out.', color: '#b8df9d', shade: '#79ae63' },
  { id: 'anagrams', name: 'Anagrams', category: 'Word Games', desc: 'Unscramble six letters into as many words as you can.', color: '#caaff4', shade: '#a181d9' },
  { id: 'wordbites', name: 'Word Bites', category: 'Word Games', desc: 'Build words with interlocking letter tiles.', color: '#a5d2fb', shade: '#72a6d8' },
] as const
type Game = typeof games[number]

const iconPaths = {
  controller: 'M7 7h10c2 0 3.2 1.5 3.6 3.3l1 4.2c.7 3.1-2.5 4.8-4.5 2.8L15.5 16h-7l-1.6 1.3c-2 2-5.2.3-4.5-2.8l1-4.2C3.8 8.5 5 7 7 7ZM8 10v4m-2-2h4m5.5-1h.01m3 2h.01',
  sound: 'M3 9v6h4l5 4V5L7 9H3Zm12.5-.5a5 5 0 0 1 0 7m2.5-10a9 9 0 0 1 0 13',
  mute: 'M3 9v6h4l5 4V5L7 9H3Zm13 0 5 6m0-6-5 6',
  play: 'm9 5 11 7-11 7z',
  arrow: 'M4 12h15m-6-6 6 6-6 6',
  back: 'M20 12H5m6 6-6-6 6-6',
  down: 'M12 4v15m-6-6 6 6 6-6',
  grid: 'M3 3h7v7H3zm11 0h7v7h-7zM3 14h7v7H3zm11 0h7v7h-7z',
  close: 'm6 6 12 12M18 6 6 18',
  help: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20ZM9 9a3 3 0 1 1 4 3c-1 .4-1 1-1 2m0 3h.01',
  replay: 'M4 11a8 8 0 1 1 2 6M4 5v6h6',
  zap: 'm13 2-9 12h7l-1 8 10-12h-7z',
} as const
function Icon({ name, size = 20 }: { name: keyof typeof iconPaths; size?: number }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill={name === 'play' ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d={iconPaths[name]} /></svg>
}

const primary = 'inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-xl bg-ink px-5 py-2.5 text-sm font-bold text-white transition hover:bg-[#33315d]'
const secondary = 'inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-line bg-white px-4 py-2 text-sm font-bold text-ink transition hover:border-[#a9a5c7] hover:bg-[#f1effa]'
const iconButton = `${secondary} w-11 shrink-0 !p-0`
const mono = 'font-mono text-xs font-bold uppercase tracking-[.12em]'
const zero: Hud = { score0: 0, score1: 0 }
const defaultSettings: Settings = { mode: 'cpu', level: 'medium', opponent: 'Player 2' }
const MAX_SCORE = 1_000_000
const read = (key: string, fallback: string) => { try { return localStorage.getItem(key) ?? fallback } catch { return fallback } }
const save = (key: string, value: string) => { try { localStorage.setItem(key, value) } catch { /* continue without storage */ } }
const sanitizeName = (raw: string, fallback: string) => {
  const cleaned = raw.replace(/[\u0000-\u001F\u007F]/g, '').replace(/\s+/g, ' ').trim().slice(0, 12)
  return cleaned || fallback
}
const readMode = (value: string): Mode => (value === 'local' ? 'local' : 'cpu')
const readLevel = (value: string): Level => (value === 'easy' || value === 'hard' ? value : 'medium')
const readSettings = (): Settings => ({
  mode: readMode(read('arcade.mode', defaultSettings.mode)),
  level: readLevel(read('arcade.level', defaultSettings.level)),
  opponent: sanitizeName(read('arcade.p2name', defaultSettings.opponent), defaultSettings.opponent),
})
const bestFor = (id: string) => {
  const parsed = Number.parseInt(read(`arcade.highscore.${id}`, '0'), 10)
  if (!Number.isFinite(parsed) || parsed < 0 || parsed > MAX_SCORE) return 0
  return parsed
}

function Modal({ title, children, onClose, badge }: { title: string; children: ReactNode; onClose?: () => void; badge?: string }) {
  const ref = useRef<HTMLDialogElement>(null)
  const label = useId()
  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    const opener = document.activeElement
    if (!dialog.open) dialog.showModal()
    return () => {
      if (dialog.open) dialog.close()
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus()
    }
  }, [])
  return <dialog ref={ref} aria-labelledby={label}
    onCancel={event => { event.preventDefault(); onClose?.() }}
    onClick={event => { if (onClose && event.target === ref.current) onClose() }}
    className="fixed inset-0 m-auto max-h-[calc(100dvh-2rem)] w-[min(32rem,calc(100%-2rem))] overflow-auto rounded-3xl border border-line bg-paper p-5 text-ink shadow-2xl backdrop:bg-[#17152d]/65 sm:p-7">
    <div className="mb-5 flex items-start justify-between gap-4">
      <div>{badge && <p className={`${mono} mb-2 text-[#5045b5]`}>{badge}</p>}<h2 id={label} className="font-display text-3xl leading-tight font-bold tracking-[-.04em]">{title}</h2></div>
      {onClose && <button type="button" className={iconButton} onClick={onClose} aria-label="Close"><Icon name="close" /></button>}
    </div>
    {children}
  </dialog>
}

function Options<T extends string>({ label, values, value, onChange }: { label: string; values: readonly (readonly [T, string])[]; value: T; onChange: (value: T) => void }) {
  return <fieldset className="min-w-0"><legend className="mb-2 text-sm font-bold">{label}</legend>
    <div className="flex flex-wrap gap-1 rounded-xl border border-line bg-[#eeedf4] p-1">
      {values.map(([key, text]) => <button type="button" key={key} aria-pressed={value === key} onClick={() => onChange(key)} className={`min-h-11 flex-1 cursor-pointer rounded-lg px-2 text-sm font-bold ${value === key ? 'bg-ink text-white' : 'text-muted hover:bg-white'}`}>{text}</button>)}
    </div>
  </fieldset>
}

function Rules({ rules }: { rules: string[] }) {
  return <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-muted">{rules.map(rule => <li key={rule}>{rule}</li>)}</ul>
}

function GameCard({ game, onClick }: { game: Game; onClick: () => void }) {
  const best = bestFor(game.id)
  return <button onClick={onClick} className="group flex h-full min-w-0 cursor-pointer flex-col overflow-hidden rounded-2xl border border-line bg-white text-left shadow-[0_2px_0_#19182c09] transition hover:-translate-y-1 hover:border-[#a6a1d0] hover:shadow-lg">
    <div className="relative aspect-[1.92] w-full overflow-hidden" style={{ backgroundColor: game.color }}>
      <div className="absolute inset-0 transition duration-300 group-hover:scale-105"><GameArt game={game.id} color={game.color} shade={game.shade} /></div>
    </div>
    <div className="flex w-full flex-1 items-center justify-between gap-3 p-4">
      <div className="min-w-0">
        <p className={`${mono} mb-1 text-[#5d5190]`}>{game.category}{best > 0 && ` · Best ${best}`}</p>
        <h3 className="font-display text-xl leading-tight font-bold tracking-[-.04em]">{game.name}</h3>
        <p className="mt-1 text-sm leading-snug text-muted">{game.desc}</p>
      </div>
      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-[#efedfa] text-[#473ca2] transition group-hover:bg-[#4940cf] group-hover:text-white" aria-hidden="true"><Icon name="play" size={17} /></span>
    </div>
  </button>
}

function GameRoom({ game, settings, player, muted, toggleSound, leave, edit }: { game: Game; settings: Settings; player: string; muted: boolean; toggleSound: () => void; leave: () => void; edit: () => void }) {
  const stage = useRef<HTMLDivElement>(null)
  const instance = useRef<Match | null>(null)
  const resume = useRef<(() => void) | null>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const [hud, setHud] = useState<Hud>(zero)
  const [round, setRound] = useState(0)
  const [help, setHelp] = useState(false)
  const [handoff, setHandoff] = useState<{ player: number; title?: string; text?: string } | null>(null)
  const [result, setResult] = useState<MatchResult | null>(null)
  const [scoreMeta, setScoreMeta] = useState<{ best: number; isNewBest: boolean }>({ best: 0, isNewBest: false })
  const [showMissed, setShowMissed] = useState(false)
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  const def = window.Arcade?.GAMES.find(item => item.id === game.id)
  const opponent = settings.mode === 'cpu' ? 'CPU' : sanitizeName(settings.opponent, 'Player 2')
  const isWords = game.category === 'Word Games'
  const restart = () => { setHelp(false); setResult(null); setScoreMeta({ best: 0, isNewBest: false }); setHandoff(null); setShowMissed(false); setRound(value => value + 1) }

  useEffect(() => { heading.current?.focus() }, [])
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
          mode: settings.mode, level: settings.level,
          firstTurn: !isWords && settings.mode === 'cpu' && Math.random() < .5 ? 1 : 0,
          names: [player, opponent],
          ui: {
            hud: update => { if (active) setHud(current => ({ ...current, ...update })) },
            handoff: (next, title, text) => new Promise(resolve => {
              if (!active) return resolve()
              resume.current = resolve
              setHandoff({ player: next, title, text })
            }),
            end: outcome => {
              if (!active) return
              const rawScore = Number.parseInt(String(hudRef.current.score0), 10)
              const score = Number.isFinite(rawScore) && rawScore > 0 ? Math.min(rawScore, MAX_SCORE) : 0
              const prevBest = bestFor(game.id)
              const isNewBest = score > prevBest
              const best = isNewBest ? score : prevBest
              if (isNewBest) save(`arcade.highscore.${game.id}`, String(score))
              setScoreMeta({ best, isNewBest })
              setHelp(false)
              setResult(outcome)
            },
          },
        })
        instance.current = match
        match.start()
        target.querySelector('canvas')?.setAttribute('aria-label', `${game.name} playfield`)
        setReady(true)
      } catch { if (active) setFailed(true) }
    }
    void start()
    return () => { active = false; match?.destroy(); instance.current = null; resume.current?.(); resume.current = null }
  }, [def, round, isWords, game.id, opponent, player, settings.level, settings.mode])
  const hudRef = useRef(hud)
  hudRef.current = hud

  const scores = [
    { name: player, score: hud.score0, detail: hud.p0sub, color: '#dcd6ff' },
    { name: opponent, score: hud.score1, detail: hud.p1sub, color: '#ffdeaa' },
  ]
  const canSkip = settings.mode === 'cpu' && hud.turn === 1 && game.id !== 'knockout' && game.id !== 'darts' && !!instance.current?.skipCpu && !result

  return <main className="mx-auto w-full max-w-[1312px] px-4 pt-5 pb-8 sm:px-8">
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <button onClick={leave} className={secondary}><Icon name="back" size={17} /> Back to arcade</button>
      <div className="flex gap-2">
        <button onClick={() => setHelp(true)} className={secondary}><Icon name="help" size={18} /> How to play</button>
        <button onClick={toggleSound} aria-label="Mute sound" aria-pressed={muted} className={iconButton}><Icon name={muted ? 'mute' : 'sound'} /></button>
      </div>
    </div>
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_290px]">
      <section className="min-w-0 overflow-hidden rounded-2xl border border-[#3a3856] bg-[#18172d] text-white">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#454263] px-4 py-3 sm:px-5">
          <h1 tabIndex={-1} ref={heading} className="font-display text-2xl font-bold tracking-[-.035em]">{game.name}</h1>
          <span className={`${mono} rounded-full bg-[#343153] px-3 py-1.5 text-[#f0ebff]`}>{settings.mode === 'cpu' ? `${settings.level} CPU` : 'Pass & Play'}</span>
        </div>
        <div className="grid grid-cols-2 gap-2 px-3 pt-3 sm:px-5">
          {scores.map((score, index) => <div key={index} className={`flex min-w-0 items-center gap-2 rounded-xl border bg-[#262540] px-2 py-2.5 sm:gap-3 sm:px-3 ${hud.turn === index ? 'border-[#b9adff]' : 'border-[#454263]'}`}>
            <span aria-hidden="true" className="hidden size-8 shrink-0 place-items-center rounded-lg text-sm font-bold text-ink sm:grid" style={{ background: score.color }}>{score.name[0]?.toUpperCase()}</span>
            <div className="min-w-0 flex-1"><p className="text-sm font-bold [overflow-wrap:anywhere]">{score.name}</p><p className="text-sm text-[#d2cde9]">{score.detail || (hud.turn === index ? 'Playing' : `Player ${index + 1}`)}</p></div>
            <strong className="font-display text-xl tabular-nums sm:text-2xl">{score.score}</strong>
          </div>)}
        </div>
        <div className="flex min-h-12 flex-wrap items-center justify-between gap-x-2 px-4 py-1 text-sm sm:px-5">
          <p role="status" className="font-semibold text-[#fbe1a0]">{hud.status || (failed ? 'Game unavailable' : ready ? 'Match in progress' : 'Preparing match…')}</p>
          {canSkip && <button className="min-h-11 cursor-pointer rounded-lg bg-[#ffe377] px-3 font-bold text-ink" onClick={() => instance.current?.skipCpu?.()}>Skip CPU turn</button>}
        </div>
        <div className="relative m-2 mt-0 overflow-hidden rounded-xl border border-[#454263] bg-[#100e24] sm:m-3 sm:mt-0">
          <div ref={stage} className="relative h-[clamp(460px,68dvh,720px)] touch-none select-none [&_canvas]:absolute [&_canvas]:inset-0 [&_canvas]:block [&_canvas]:size-full" />
          {!ready && <div className="absolute inset-0 grid place-items-center bg-[#100e24] p-4 text-center"><div><p>{failed ? "This game couldn't load." : 'Preparing the playfield…'}</p>{failed && <button className={`${secondary} mt-4`} onClick={restart}>Try again</button>}</div></div>}
        </div>
      </section>
      <aside className="min-w-0 lg:self-start">
        <div className="overflow-hidden rounded-2xl border border-line bg-white">
          <div className="aspect-[2.1]"><GameArt game={game.id} color={game.color} shade={game.shade} /></div>
          <div className="p-5">
            <p className={`${mono} mb-2 text-[#5d5190]`}>{game.category}</p>
            <h2 className="font-display text-2xl font-bold tracking-[-.035em]">Controls &amp; rules</h2>
            <div className="mt-3"><Rules rules={def?.rules ?? ['Return to the arcade and try again if the game is unavailable.']} /></div>
            <button className={`${secondary} mt-5 w-full`} onClick={() => setHelp(true)}><Icon name="replay" size={16} /> Game options</button>
          </div>
        </div>
      </aside>
    </div>
    {help && !handoff && !result && <Modal title="How to play" badge={game.name} onClose={() => setHelp(false)}>
      <Rules rules={def?.rules ?? []} />
      <div className="mt-6 flex flex-wrap gap-2"><button className={secondary} onClick={restart}><Icon name="replay" size={16} /> Restart match</button><button className={secondary} onClick={edit}>Match settings</button><button className={primary} onClick={() => setHelp(false)}>Back to game</button></div>
    </Modal>}
    {handoff && <Modal title={handoff.title || `Pass to ${scores[handoff.player]?.name ?? opponent}`} badge="Pass & Play">
      <p className="text-muted">{handoff.text || 'Hand over the device. Start when the next player is ready.'}</p>
      <button className={`${primary} mt-5`} onClick={() => { setHandoff(null); resume.current?.(); resume.current = null }}>I'm ready <Icon name="arrow" size={17} /></button>
    </Modal>}
    {result && <Modal title={result.title} badge="Match complete">
      <p className="text-muted">{result.text}</p>
      <div className="mt-4 grid grid-cols-2 gap-2">{scores.map((score, i) => <div key={i} className="rounded-xl p-3" style={{ background: score.color }}><p className="text-sm font-bold">{score.name}{result.winner === i ? ' · Winner' : ''}</p><strong className="font-display text-2xl">{score.score}</strong></div>)}</div>
      {scoreMeta.best > 0 && <div className="mt-3 flex justify-center">
        {scoreMeta.isNewBest ? (
          <span className={`${mono} inline-flex items-center gap-1.5 rounded-full border border-[#e6ac3a] bg-[#fff4c4] px-3.5 py-1.5 text-[#5c3d00]`}>New high score: {scoreMeta.best}</span>
        ) : (
          <span className={`${mono} inline-flex items-center gap-1.5 rounded-full border border-line bg-white px-3.5 py-1.5 text-[#5045b5]`}>Best: {scoreMeta.best}</span>
        )}
      </div>}
      {result.words && <div className="mt-4 space-y-3">
        {([result.words.p0, result.words.p1] as const).map((words, i) => <div key={i}><h3 className="text-sm font-bold">{scores[i].name} · {words.length} words</h3><WordList words={words} /></div>)}
        <button className={secondary} aria-expanded={showMissed} onClick={() => setShowMissed(!showMissed)}>{showMissed ? 'Hide' : 'Show'} missed words ({result.words.missed.length})</button>
        {showMissed && <WordList words={result.words.missed} />}
      </div>}
      <div className="mt-6 flex flex-wrap gap-2"><button className={secondary} onClick={leave}>Arcade</button><button className={secondary} onClick={edit}>Settings</button><button className={primary} onClick={restart}><Icon name="replay" size={17} /> Rematch</button></div>
    </Modal>}
  </main>
}

function WordList({ words }: { words: Word[] }) {
  return words.length ? <ul className="mt-2 flex max-h-32 flex-wrap gap-1 overflow-auto">{words.map(item => <li key={item.word} className="rounded-md bg-[#ece8f8] px-2 py-1 text-sm">{item.word} <strong>+{item.pts}</strong></li>)}</ul> : <p className="mt-1 text-sm text-muted">No words</p>
}

export default function App() {
  const [category, setCategory] = useState<Category>(categories[0])
  const [selected, setSelected] = useState<Game | null>(null)
  const [playing, setPlaying] = useState<Game | null>(null)
  const [settings, setSettings] = useState<Settings>(() => readSettings())
  const [player, setPlayer] = useState(() => sanitizeName(read('arcade.name', 'Thuto'), 'Thuto'))
  const [name, setName] = useState<string | null>(null)
  const [muted, setMuted] = useState(() => read('arcade.muted', '0') === '1')
  const library = useRef<HTMLHeadingElement>(null)
  const afterMatch = useRef<HTMLElement | null>(null)
  const shown = category === 'All games' ? games : games.filter(game => game.category === category)
  const rules = window.Arcade?.GAMES.find(item => item.id === selected?.id)?.rules ?? []
  const toggleSound = () => setMuted(window.Arcade?.Sound.toggle() ?? !muted)
  useEffect(() => {
    if (window.Arcade?.Sound) setMuted(Boolean(window.Arcade.Sound.muted))
  }, [])
  useEffect(() => {
    save('arcade.mode', settings.mode)
    save('arcade.level', settings.level)
    save('arcade.p2name', sanitizeName(settings.opponent, 'Player 2'))
  }, [settings])
  const goLibrary = () => library.current?.focus()
  const open = (game: Game) => { afterMatch.current = document.activeElement instanceof HTMLElement ? document.activeElement : null; setSelected(game) }
  const leave = () => {
    setPlaying(null)
    requestAnimationFrame(() => {
      if (afterMatch.current?.isConnected) afterMatch.current.focus()
      else goLibrary()
    })
  }

  return <div className="min-h-dvh">
    <header className="border-b border-line bg-paper">
      <div className="mx-auto flex min-h-[70px] w-full max-w-[1312px] items-center justify-between gap-2 px-4 sm:gap-4 sm:px-8">
        <a href="#" className="flex min-h-11 items-center gap-2.5 rounded-lg " onClick={event => { event.preventDefault(); if (playing) leave(); setCategory('All games'); window.scrollTo({ top: 0 }) }}>
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#5145e7] text-white shadow-[0_2px_0_#2e2398]"><Icon name="controller" size={24} /></span>
          <span className="font-display text-xl leading-none font-bold tracking-[-.055em] sm:text-[23px]">Thuto's <span className="text-[#4c40c6]">Arcade</span></span>
        </a>
        {!playing && <>
          <a href="#games" onClick={event => { event.preventDefault(); goLibrary() }} className="hidden min-h-11 items-center gap-2 rounded-lg px-3 text-sm font-bold text-muted hover:bg-white hover:text-ink sm:inline-flex"><Icon name="grid" size={15} /> Game library</a>
          <div className="flex items-center gap-2">
            <button onClick={toggleSound} className={`${iconButton} !rounded-full`} aria-label="Mute sound" aria-pressed={muted}><Icon name={muted ? 'mute' : 'sound'} size={18} /></button>
            <button onClick={() => setName(player)} className={`${secondary} !rounded-full !px-2 sm:!pr-3`} aria-label={`Edit player name, ${player}`}><span className="grid size-7 shrink-0 place-items-center rounded-full bg-[#e7e1fc] text-sm text-[#4a3591]">{player[0]?.toUpperCase()}</span><span className="hidden sm:block">{player}</span></button>
          </div>
        </>}
      </div>
    </header>

    {playing ? (
      <ErrorBoundary
        fallbackTitle={`Couldn't run ${playing.name}`}
        fallbackText="This match hit an unexpected error. Return to the arcade to pick another game or start a fresh rematch."
        onReset={leave}
        resetLabel="Back to arcade"
      >
        <GameRoom game={playing} settings={settings} player={player} muted={muted} toggleSound={toggleSound} leave={leave} edit={() => { setSelected(playing); setPlaying(null) }} />
      </ErrorBoundary>
    ) :
      <main className="mx-auto w-full max-w-[1312px] px-4 pt-6 pb-8 sm:px-8 sm:pt-8">
        <section className="relative isolate overflow-hidden rounded-[24px] bg-[#4542db] text-white shadow-[0_4px_0_#322ca3] sm:rounded-[28px]">
          <div className="pointer-events-none absolute inset-y-0 right-0 hidden w-[53%] bg-[#4e50ed] md:block [mask-image:linear-gradient(to_right,transparent,#000_21%)]" />
          <div className="pointer-events-none absolute inset-y-0 right-0 hidden h-full w-[57%] lg:w-[54%] md:block"><Cabinet /></div>
          <div className="relative z-10 px-6 pt-7 pb-5 sm:px-10 md:max-w-[57%] md:py-9 lg:px-12 lg:py-10">
            <p className={`${mono} inline-flex items-center gap-2 rounded-md border border-[#a19dff] bg-[#322caa] px-2.5 py-1.5 text-[#fff0a0]`}><span className="size-1.5 bg-[#ffe575]" /> THE BROWSER ARCADE</p>
            <h1 className="mt-4 font-display text-[clamp(2.95rem,6vw,5.5rem)] leading-[.91] font-bold tracking-[-.075em]">Ready for a<br /><span className="text-[#ffe476]">rematch?</span></h1>
            <p className="mt-4 max-w-[410px] text-[15px] leading-relaxed font-medium text-[#f0efff] sm:text-base">Quick games, big rematches. Challenge the CPU or pass the screen to a friend.</p>
            <div className="mt-5 flex flex-wrap gap-2.5">
              <button className={`${primary} !bg-[#ffe476] !text-ink hover:!bg-[#fff1ae]`} onClick={() => open(shown[Math.floor(Math.random() * shown.length)])}><Icon name="play" size={16} /> Quick Play</button>
              <a href="#games" onClick={event => { event.preventDefault(); goLibrary() }} className={`${secondary} !min-h-12 !border-[#a29eff] !bg-[#3c36c0] !text-white hover:!bg-[#302a9e]`}>Browse games <Icon name="down" size={16} /></a>
            </div>
          </div>
          <div className="mx-auto h-40 max-w-sm overflow-hidden md:hidden"><Cabinet /></div>
        </section>

        <section className="mt-9 sm:mt-10" aria-labelledby="games">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-x-5 gap-y-4">
            <div>
              <p className={`${mono} mb-1.5 flex items-center gap-2 text-[#58469a]`}><Icon name="zap" size={14} /> THE GAME LIBRARY</p>
              <h2 id="games" ref={library} tabIndex={-1} className="scroll-mt-5 font-display text-[clamp(2.25rem,4vw,3.1rem)] leading-none font-bold tracking-[-.065em]">Pick a game<span className="text-[#5448de]">.</span></h2>
            </div>
            <div role="group" aria-label="Game categories" className="flex flex-wrap gap-1.5 rounded-2xl border border-line bg-white p-1.5">
              {categories.map(item => <button key={item} onClick={() => setCategory(item)} aria-pressed={category === item} className={`inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl px-3.5 text-sm font-bold transition ${category === item ? 'bg-ink text-white' : 'text-muted hover:bg-[#eeebf9]'}`}>{item === 'All games' && <Icon name="grid" size={15} />}{item}</button>)}
            </div>
          </div>
          <p className="mb-3 text-sm font-semibold text-muted" aria-live="polite">Showing {shown.length} {shown.length === 1 ? 'game' : 'games'}</p>
          <div className="grid grid-cols-1 gap-3.5 min-[390px]:grid-cols-2 lg:grid-cols-4">{shown.map(game => <GameCard key={game.id} game={game} onClick={() => open(game)} />)}</div>
        </section>
        <footer className="mt-9 flex flex-wrap justify-between gap-2 border-t border-line py-5 text-sm text-muted"><span className="font-bold">Made by Thuto</span><span>Play in your browser. No downloads or accounts.</span></footer>
      </main>
    }

    {selected && <Modal title={selected.name} badge="Match setup" onClose={() => setSelected(null)}>
      <div className="mb-5 h-24 overflow-hidden rounded-xl sm:h-28"><GameArt game={selected.id} color={selected.color} shade={selected.shade} /></div>
      <div className="space-y-4">
        <Options label="Opponent" values={[[ 'cpu', 'vs CPU' ], [ 'local', 'Pass & Play' ]]} value={settings.mode} onChange={mode => setSettings({ ...settings, mode })} />
        {settings.mode === 'cpu' ? <Options label="CPU difficulty" values={[[ 'easy', 'Easy' ], [ 'medium', 'Medium' ], [ 'hard', 'Hard' ]]} value={settings.level} onChange={level => setSettings({ ...settings, level })} /> :
          <label className="block text-sm font-bold">Player 2 name<input maxLength={12} value={settings.opponent} onChange={event => setSettings({ ...settings, opponent: event.target.value })} className="mt-2 block min-h-11 w-full rounded-xl border border-line bg-white px-3" /></label>}
        <details className="rounded-xl border border-line bg-white px-3"><summary className="min-h-11 cursor-pointer py-3 text-sm font-bold">How to play</summary><div className="pb-3"><Rules rules={rules} /></div></details>
      </div>
      <button className={`${primary} mt-5 w-full`} onClick={() => {
        window.Arcade?.Sound.unlock()
        setPlaying(selected); setSelected(null); window.scrollTo({ top: 0 })
      }}><Icon name="play" size={17} /> Start match</button>
    </Modal>}
    {name !== null && <Modal title="Player name" badge="Your arcade" onClose={() => setName(null)}>
      <form onSubmit={event => { event.preventDefault(); const next = sanitizeName(name, 'Thuto'); setPlayer(next); save('arcade.name', next); setName(null) }}>
        <label className="block text-sm font-bold">Display name<input value={name} maxLength={12} onChange={event => setName(event.target.value)} className="mt-2 block min-h-11 w-full rounded-xl border border-line bg-white px-3" /></label>
        <p className="mt-2 text-sm text-muted">Your name is saved on this browser.</p>
        <button className={`${primary} mt-5`}>Save name</button>
      </form>
    </Modal>}
  </div>
}
