import { useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import {
  AVATAR_COLORS,
  getDeviceChampions,
  type DatabaseState,
  type MatchRecord,
  type PlayerProfile,
} from './db'
import { games } from './games'
import { Icon, Modal, mono, primary, secondary } from './ui'

export type ProfileTab = 'profile' | 'scores' | 'history'

function formatRelative(ts: number): string {
  const diff = Date.now() - ts
  if (diff < 60_000) return 'Just now'
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h ago`
  if (diff < 604_800_000) return `${Math.floor(diff / 86_400_000)}d ago`
  try {
    return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
  } catch {
    return ''
  }
}

function ColorPicker({
  value,
  onChange,
  label = 'Avatar color',
}: {
  value: string
  onChange: (color: string) => void
  label?: string
}) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 text-sm font-bold">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {AVATAR_COLORS.map(swatch => {
          const selected = swatch === value
          return (
            <button
              key={swatch}
              type="button"
              aria-label={`Color ${swatch}`}
              aria-pressed={selected}
              onClick={() => onChange(swatch)}
              className={`size-9 cursor-pointer rounded-full border-2 transition active:scale-95 ${
                selected ? 'scale-110 border-ink shadow-sm' : 'border-transparent hover:border-[#8f8ab3]'
              }`}
              style={{ backgroundColor: swatch }}
            />
          )
        })}
      </div>
    </fieldset>
  )
}

export function WelcomeModal({
  onCreate,
  onGuest,
}: {
  onCreate: (name: string, color: string) => Promise<void>
  onGuest: () => Promise<void>
}) {
  const [name, setName] = useState('')
  const [color, setColor] = useState<string>(AVATAR_COLORS[0])
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setError(null)
    setBusy(true)
    try {
      await onCreate(name, color)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save profile.')
    } finally {
      setBusy(false)
    }
  }

  const handleGuest = async () => {
    setError(null)
    setBusy(true)
    try {
      await onGuest()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start as guest.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title="Welcome to Thuto's Arcade" badge="Create your profile">
      <p className="mb-4 text-sm leading-relaxed text-muted">
        Pick a player name so your personal high scores, win streak, and match history are saved in your browser database. Anyone sharing this device can add their own profile anytime.
      </p>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="flex items-center gap-3">
          <span
            aria-hidden="true"
            className="grid size-12 shrink-0 place-items-center rounded-2xl border border-line font-display text-xl font-bold text-ink"
            style={{ backgroundColor: color }}
          >
            {(name.trim()[0] ?? '?').toUpperCase()}
          </span>
          <label className="block min-w-0 flex-1 text-sm font-bold">
            Your display name
            <input
              autoFocus
              maxLength={12}
              placeholder="e.g. Thuto"
              value={name}
              onChange={event => {
                setName(event.target.value)
                if (error) setError(null)
              }}
              className="mt-1.5 block min-h-11 w-full rounded-xl border border-line bg-white px-3 text-base font-semibold text-ink sm:text-sm"
            />
          </label>
        </div>

        <ColorPicker value={color} onChange={setColor} />

        {error && (
          <p role="alert" className="rounded-xl border border-[#f5c2c7] bg-[#fff5f5] px-3 py-2 text-sm font-semibold text-[#9a2230]">
            {error}
          </p>
        )}

        <div className="flex flex-col gap-2 pt-1 sm:flex-row">
          <button type="submit" disabled={busy} className={`${primary} w-full sm:flex-1 disabled:opacity-60`}>
            <Icon name="play" size={16} /> Save &amp; Play
          </button>
          <button type="button" disabled={busy} onClick={handleGuest} className={`${secondary} w-full sm:w-auto disabled:opacity-60`}>
            Play as Guest
          </button>
        </div>
      </form>
    </Modal>
  )
}

export function ProfileHubModal({
  dbState,
  initialTab = 'profile',
  onClose,
  onCreatePlayer,
  onSwitchPlayer,
  onUpdatePlayer,
  onDeletePlayer,
  onExport,
  onImport,
}: {
  dbState: DatabaseState
  initialTab?: ProfileTab
  onClose: () => void
  onCreatePlayer: (name: string, color: string) => Promise<void>
  onSwitchPlayer: (playerId: string) => Promise<void>
  onUpdatePlayer: (playerId: string, name: string, color: string) => Promise<void>
  onDeletePlayer: (playerId: string) => Promise<void>
  onExport: () => Promise<string>
  onImport: (raw: string) => Promise<{ importedPlayers: number; importedMatches: number }>
}) {
  const active = dbState.activePlayer
  const [tab, setTab] = useState<ProfileTab>(initialTab)
  const [editName, setEditName] = useState(active?.name ?? '')
  const [editColor, setEditColor] = useState(active?.color ?? AVATAR_COLORS[0])
  const [showAdd, setShowAdd] = useState(false)
  const [newName, setNewName] = useState('')
  const [newColor, setNewColor] = useState<string>(
    AVATAR_COLORS[dbState.players.length % AVATAR_COLORS.length],
  )
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  const [historyFilter, setHistoryFilter] = useState<string>('all')
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const syncEditFields = (player: PlayerProfile | null) => {
    setEditName(player?.name ?? '')
    setEditColor(player?.color ?? AVATAR_COLORS[0])
  }

  const runAction = async (fn: () => Promise<string | void>) => {
    setBusy(true)
    setFeedback(null)
    try {
      const msg = await fn()
      if (msg) setFeedback({ kind: 'ok', text: msg })
    } catch (err) {
      setFeedback({ kind: 'err', text: err instanceof Error ? err.message : 'Something went wrong.' })
    } finally {
      setBusy(false)
    }
  }

  const handleSaveEdit = (event: FormEvent) => {
    event.preventDefault()
    if (!active) return
    void runAction(async () => {
      await onUpdatePlayer(active.id, editName, editColor)
      return 'Profile saved.'
    })
  }

  const handleAddPlayer = (event: FormEvent) => {
    event.preventDefault()
    void runAction(async () => {
      await onCreatePlayer(newName, newColor)
      const createdName = newName.trim()
      setNewName('')
      setShowAdd(false)
      setNewColor(AVATAR_COLORS[(dbState.players.length + 1) % AVATAR_COLORS.length])
      setEditName(createdName)
      setEditColor(newColor)
      return `Switched to ${createdName || 'new player'}.`
    })
  }

  const handleExport = () => {
    void runAction(async () => {
      const json = await onExport()
      const blob = new Blob([json], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = 'thutos-arcade-backup.json'
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
      return 'Backup downloaded.'
    })
  }

  const handleImportFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    void runAction(async () => {
      const raw = await file.text()
      const res = await onImport(raw)
      return `Imported ${res.importedPlayers} profile(s) and ${res.importedMatches} match(es).`
    })
  }

  const champions = getDeviceChampions(dbState.players)
  const stats = active?.stats ?? { played: 0, wins: 0, losses: 0, draws: 0, streak: 0, bestStreak: 0 }
  const winRate = stats.played > 0 ? Math.round((stats.wins / stats.played) * 100) : 0
  const filteredMatches =
    historyFilter === 'all'
      ? dbState.matches
      : dbState.matches.filter(m => m.gameId === historyFilter)

  const tabs: readonly (readonly [ProfileTab, string])[] = [
    ['profile', 'Profile'],
    ['scores', 'High Scores'],
    ['history', 'History'],
  ]

  return (
    <Modal
      title={active ? active.name : 'Players'}
      badge={dbState.backend === 'indexeddb' ? 'Local database · IndexedDB' : 'Local database'}
      onClose={onClose}
      wide
    >
      <div role="tablist" aria-label="Player hub" className="mb-4 flex gap-1 rounded-xl border border-line bg-[#eeedf4] p-1">
        {tabs.map(([id, label]) => (
          <button
            key={id}
            role="tab"
            type="button"
            aria-selected={tab === id}
            onClick={() => {
              setTab(id)
              setFeedback(null)
            }}
            className={`min-h-10 flex-1 cursor-pointer rounded-lg px-2 text-xs font-bold transition sm:min-h-11 sm:text-sm ${
              tab === id ? 'bg-ink text-white' : 'text-muted hover:bg-white'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {feedback && (
        <p
          role={feedback.kind === 'err' ? 'alert' : 'status'}
          className={`mb-4 rounded-xl border px-3 py-2 text-sm font-semibold ${
            feedback.kind === 'err'
              ? 'border-[#f5c2c7] bg-[#fff5f5] text-[#9a2230]'
              : 'border-[#b7e4c7] bg-[#f2fbf5] text-[#1f6a43]'
          }`}
        >
          {feedback.text}
        </p>
      )}

      {tab === 'profile' && (
        <div className="space-y-5">
          {active && (
            <>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <StatCard label="Played" value={String(stats.played)} />
                <StatCard label="Win rate" value={`${winRate}%`} />
                <StatCard label="W-L-D" value={`${stats.wins}-${stats.losses}-${stats.draws}`} />
                <StatCard label="Best streak" value={String(stats.bestStreak)} />
              </div>

              <form onSubmit={handleSaveEdit} className="space-y-3 rounded-2xl border border-line bg-white p-3.5 sm:p-4">
                <p className={`${mono} text-[#5045b5]`}>Edit active profile</p>
                <div className="flex items-center gap-3">
                  <span
                    aria-hidden="true"
                    className="grid size-11 shrink-0 place-items-center rounded-xl font-display text-lg font-bold text-ink"
                    style={{ backgroundColor: editColor }}
                  >
                    {(editName.trim()[0] ?? '?').toUpperCase()}
                  </span>
                  <input
                    aria-label="Display name"
                    maxLength={12}
                    value={editName}
                    onChange={event => setEditName(event.target.value)}
                    className="min-h-11 min-w-0 flex-1 rounded-xl border border-line bg-paper px-3 text-base font-semibold text-ink sm:text-sm"
                  />
                </div>
                <ColorPicker value={editColor} onChange={setEditColor} />
                <button type="submit" disabled={busy} className={`${primary} w-full sm:w-auto disabled:opacity-60`}>
                  Save changes
                </button>
              </form>
            </>
          )}

          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className={`${mono} text-[#5045b5]`}>Players on this device ({dbState.players.length})</p>
              <button
                type="button"
                onClick={() => {
                  setShowAdd(v => !v)
                  setFeedback(null)
                }}
                className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-lg border border-line bg-white px-2.5 text-xs font-bold text-ink hover:bg-[#f1effa]"
              >
                <Icon name="plus" size={14} /> Add player
              </button>
            </div>

            {showAdd && (
              <form onSubmit={handleAddPlayer} className="space-y-3 rounded-2xl border border-[#b9adff] bg-[#f4f2ff] p-3.5">
                <label className="block text-sm font-bold">
                  New player name
                  <input
                    autoFocus
                    maxLength={12}
                    placeholder="Enter name"
                    value={newName}
                    onChange={event => setNewName(event.target.value)}
                    className="mt-1.5 block min-h-11 w-full rounded-xl border border-line bg-white px-3 text-base font-semibold text-ink sm:text-sm"
                  />
                </label>
                <ColorPicker value={newColor} onChange={setNewColor} />
                <div className="flex gap-2">
                  <button type="submit" disabled={busy} className={`${primary} flex-1 disabled:opacity-60`}>
                    Create &amp; switch
                  </button>
                  <button type="button" onClick={() => setShowAdd(false)} className={secondary}>
                    Cancel
                  </button>
                </div>
              </form>
            )}

            <ul className="space-y-2">
              {dbState.players.map(p => {
                const isActive = active?.id === p.id
                const confirming = confirmDeleteId === p.id
                return (
                  <li
                    key={p.id}
                    className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border p-2.5 sm:px-3 ${
                      isActive ? 'border-[#5145e7] bg-[#f4f2ff]' : 'border-line bg-white'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        aria-hidden="true"
                        className="grid size-9 shrink-0 place-items-center rounded-xl font-display text-sm font-bold text-ink"
                        style={{ backgroundColor: p.color }}
                      >
                        {p.name[0]?.toUpperCase()}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-ink">
                          {p.name}
                          {isActive && (
                            <span className="ml-2 rounded-full bg-[#5145e7] px-2 py-0.5 text-[10px] font-bold uppercase text-white">
                              Active
                            </span>
                          )}
                        </p>
                        <p className="text-xs text-muted">
                          {p.stats.played} played · {p.stats.wins} wins
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {!isActive && !confirming && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void runAction(async () => {
                              await onSwitchPlayer(p.id)
                              syncEditFields(p)
                              return `Switched to ${p.name}.`
                            })
                          }
                          className="min-h-9 cursor-pointer rounded-lg bg-ink px-3 text-xs font-bold text-white hover:bg-[#33315d] disabled:opacity-60"
                        >
                          Switch
                        </button>
                      )}
                      {confirming ? (
                        <>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              void runAction(async () => {
                                await onDeletePlayer(p.id)
                                setConfirmDeleteId(null)
                                return `Deleted ${p.name}.`
                              })
                            }
                            className="min-h-9 cursor-pointer rounded-lg bg-[#c92a2a] px-2.5 text-xs font-bold text-white hover:bg-[#a61e1e]"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="min-h-9 cursor-pointer rounded-lg border border-line bg-white px-2.5 text-xs font-bold text-ink"
                          >
                            Cancel
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          aria-label={`Delete ${p.name}`}
                          onClick={() => setConfirmDeleteId(p.id)}
                          className="grid size-9 cursor-pointer place-items-center rounded-lg border border-line bg-white text-muted hover:border-[#f5c2c7] hover:bg-[#fff5f5] hover:text-[#c92a2a]"
                        >
                          <Icon name="trash" size={15} />
                        </button>
                      )}
                    </div>
                  </li>
                )
              })}
            </ul>
          </div>

          <div className="rounded-2xl border border-line bg-white p-3.5 sm:p-4">
            <p className={`${mono} mb-1 text-[#5045b5]`}>Backup &amp; transfer</p>
            <p className="mb-3 text-xs leading-relaxed text-muted">
              Saved privately on this browser. Export a JSON backup anytime or import it on another device.
            </p>
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={busy} onClick={handleExport} className={`${secondary} flex-1 sm:flex-none disabled:opacity-60`}>
                <Icon name="download" size={16} /> Export JSON
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => fileRef.current?.click()}
                className={`${secondary} flex-1 sm:flex-none disabled:opacity-60`}
              >
                <Icon name="upload" size={16} /> Import JSON
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={handleImportFile}
              />
            </div>
          </div>
        </div>
      )}

      {tab === 'scores' && (
        <ul className="space-y-2">
          {games.map(g => {
            const myBest = active?.bestScores[g.id] ?? 0
            const champ = champions[g.id]
            const showChamp = dbState.players.length > 1 && champ && champ.score > 0
            return (
              <li
                key={g.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-line bg-white px-3 py-2.5"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span
                    aria-hidden="true"
                    className="size-3 shrink-0 rounded-full"
                    style={{ backgroundColor: g.shade }}
                  />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-ink">{g.name}</p>
                    <p className="truncate text-xs text-muted">
                      {showChamp ? `Top: ${champ.name} (${champ.score})` : g.category}
                    </p>
                  </div>
                </div>
                <strong className="font-display text-lg tabular-nums text-ink">
                  {myBest > 0 ? myBest : '—'}
                </strong>
              </li>
            )
          })}
        </ul>
      )}

      {tab === 'history' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="history-game-filter" className="text-xs font-bold uppercase tracking-wider text-muted">
              Filter
            </label>
            <select
              id="history-game-filter"
              value={historyFilter}
              onChange={event => setHistoryFilter(event.target.value)}
              className="min-h-10 rounded-xl border border-line bg-white px-3 text-base font-semibold text-ink sm:text-sm"
            >
              <option value="all">All games ({dbState.matches.length})</option>
              {games.map(g => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          </div>

          {filteredMatches.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-line bg-white p-6 text-center">
              <p className="text-sm font-bold text-ink">No matches yet</p>
              <p className="mt-1 text-xs text-muted">Finish a game and your score and result will show up here automatically.</p>
            </div>
          ) : (
            <ul className="space-y-2">
              {filteredMatches.map(match => (
                <HistoryRow key={match.id} match={match} />
              ))}
            </ul>
          )}
        </div>
      )}
    </Modal>
  )
}

function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-line bg-white p-2.5 text-center sm:p-3">
      <p className="text-[11px] font-bold uppercase tracking-wider text-muted">{label}</p>
      <strong className="mt-0.5 block font-display text-lg tabular-nums text-ink sm:text-xl">{value}</strong>
    </div>
  )
}

function HistoryRow({ match }: { match: MatchRecord }) {
  const badgeClass =
    match.outcome === 'win'
      ? 'bg-[#e6f7ed] text-[#1f6a43] border-[#b7e4c7]'
      : match.outcome === 'loss'
        ? 'bg-[#fff0f1] text-[#9a2230] border-[#f5c2c7]'
        : 'bg-[#f1effa] text-[#5045b5] border-[#d3ccf5]'
  const badgeLabel = match.outcome === 'win' ? 'Win' : match.outcome === 'loss' ? 'Loss' : 'Draw'
  const oppLabel = match.mode === 'cpu' ? `${match.level ?? 'medium'} CPU` : match.opponent

  return (
    <li className="flex items-center justify-between gap-3 rounded-xl border border-line bg-white px-3 py-2.5">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-1.5">
          <p className="truncate text-sm font-bold text-ink">{match.gameName}</p>
          <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${badgeClass}`}>
            {badgeLabel}
          </span>
          {match.isNewBest && (
            <span className="rounded-full border border-[#e6ac3a] bg-[#fff4c4] px-2 py-0.5 text-[10px] font-bold uppercase text-[#5c3d00]">
              Best
            </span>
          )}
        </div>
        <p className="mt-0.5 truncate text-xs text-muted">
          vs {oppLabel}
          {typeof match.wordsFound === 'number' ? ` · ${match.wordsFound} words` : ''}
          {` · ${formatRelative(match.playedAt)}`}
        </p>
      </div>
      <strong className="shrink-0 font-display text-base tabular-nums text-ink sm:text-lg">
        {match.score0}–{match.score1}
      </strong>
    </li>
  )
}
