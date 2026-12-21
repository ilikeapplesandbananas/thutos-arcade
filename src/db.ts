import { VALID_GAME_IDS } from './games.ts'

export const DB_NAME = 'thutos-arcade-db'
export const DB_VERSION = 1
export const MAX_SCORE = 1_000_000
export const MAX_HISTORY_PER_PLAYER = 200
export const MAX_BACKUP_BYTES = 2 * 1024 * 1024
const FALLBACK_KEY = 'arcade.db.fallback.v1'

export const AVATAR_COLORS = [
  '#dcd6ff',
  '#ffe082',
  '#aee182',
  '#f8ae86',
  '#f3a9c9',
  '#a5d2fb',
  '#a7e2e7',
] as const

export type PlayerStats = {
  played: number
  wins: number
  losses: number
  draws: number
  streak: number
  bestStreak: number
}

export type PlayerProfile = {
  id: string
  name: string
  nameLower: string
  color: string
  createdAt: number
  lastPlayedAt: number
  bestScores: Record<string, number>
  stats: PlayerStats
}

export type MatchRecord = {
  id: string
  playerId: string
  playerName: string
  gameId: string
  gameName: string
  mode: 'cpu' | 'local'
  level?: 'easy' | 'medium' | 'hard'
  opponent: string
  score0: number
  score1: number
  winner: number
  outcome: 'win' | 'loss' | 'draw'
  isNewBest: boolean
  wordsFound?: number
  playedAt: number
}

export type DatabaseState = {
  players: PlayerProfile[]
  activePlayer: PlayerProfile | null
  matches: MatchRecord[]
  needsOnboarding: boolean
  backend: 'indexeddb' | 'fallback'
}

export type RecordMatchInput = {
  playerId: string
  gameId: string
  gameName: string
  mode: 'cpu' | 'local'
  level?: 'easy' | 'medium' | 'hard'
  opponent: string
  score0: number
  score1: number
  winner: number
  wordsFound?: number
}

export type DeviceChampion = {
  name: string
  color: string
  score: number
}

type MetaEntry = { key: string; value: unknown }
type Snapshot = {
  players: PlayerProfile[]
  matches: MatchRecord[]
  meta: Record<string, unknown>
}

export function sanitizeName(raw: string, fallback = 'Player'): string {
  const cleaned = String(raw ?? '')
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 12)
  return cleaned || fallback
}

export function sanitizeColor(color?: string, seed = 0): string {
  if (color && (AVATAR_COLORS as readonly string[]).includes(color)) return color
  const idx = Math.abs(Math.floor(seed)) % AVATAR_COLORS.length
  return AVATAR_COLORS[idx]
}

export function sanitizeScore(raw: unknown): number {
  const num = typeof raw === 'number' ? raw : Number.parseInt(String(raw ?? '0'), 10)
  if (!Number.isFinite(num) || num < 0) return 0
  return Math.min(Math.floor(num), MAX_SCORE)
}

export function sanitizeBestScores(raw: unknown): Record<string, number> {
  const clean: Record<string, number> = Object.create(null)
  if (!raw || typeof raw !== 'object') return {}
  for (const key of VALID_GAME_IDS) {
    if (Object.prototype.hasOwnProperty.call(raw, key)) {
      const value = sanitizeScore((raw as Record<string, unknown>)[key])
      if (value > 0) clean[key] = value
    }
  }
  return { ...clean }
}

function emptyStats(): PlayerStats {
  return { played: 0, wins: 0, losses: 0, draws: 0, streak: 0, bestStreak: 0 }
}

function sanitizeStats(raw: unknown): PlayerStats {
  if (!raw || typeof raw !== 'object') return emptyStats()
  const r = raw as Record<string, unknown>
  const clampCount = (v: unknown) => {
    const n = Number.parseInt(String(v ?? '0'), 10)
    if (!Number.isFinite(n) || n < 0) return 0
    return Math.min(n, 1_000_000)
  }
  const wins = clampCount(r.wins)
  const losses = clampCount(r.losses)
  const draws = clampCount(r.draws)
  const played = Math.max(clampCount(r.played), wins + losses + draws)
  const streak = clampCount(r.streak)
  const bestStreak = Math.max(clampCount(r.bestStreak), streak)
  return { played, wins, losses, draws, streak, bestStreak }
}

function sanitizeTimestamp(raw: unknown, fallback: number): number {
  const n = Number(raw)
  if (!Number.isFinite(n) || n <= 0) return fallback
  return Math.min(Math.floor(n), fallback + 86_400_000)
}

function makeId(prefix: string): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return `${prefix}_${crypto.randomUUID()}`
    }
  } catch {
    // fall through
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`
}

function safeReadLocal(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function safeWriteLocal(key: string, value: string): void {
  try {
    localStorage.setItem(key, value)
  } catch {
    // continue without localStorage
  }
}

// ---------- Storage Adapter (IndexedDB + Fallback) ----------

let dbInstance: IDBDatabase | null = null
let activeBackend: 'indexeddb' | 'fallback' = 'indexeddb'
let memoryFallback: Snapshot = { players: [], matches: [], meta: {} }

function loadFallbackSnapshot(): Snapshot {
  try {
    const raw = localStorage.getItem(FALLBACK_KEY)
    if (!raw) return memoryFallback
    const parsed = JSON.parse(raw) as Partial<Snapshot>
    return {
      players: Array.isArray(parsed.players) ? parsed.players : [],
      matches: Array.isArray(parsed.matches) ? parsed.matches : [],
      meta: parsed.meta && typeof parsed.meta === 'object' ? { ...parsed.meta } : {},
    }
  } catch {
    return memoryFallback
  }
}

function saveFallbackSnapshot(snap: Snapshot): void {
  memoryFallback = snap
  try {
    localStorage.setItem(FALLBACK_KEY, JSON.stringify(snap))
  } catch {
    // keep in memory only
  }
}

function openIndexedDb(): Promise<IDBDatabase | null> {
  if (dbInstance) return Promise.resolve(dbInstance)
  if (typeof indexedDB === 'undefined') return Promise.resolve(null)

  return new Promise(resolve => {
    let settled = false
    const finish = (db: IDBDatabase | null) => {
      if (settled) return
      settled = true
      resolve(db)
    }

    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION)
      req.onupgradeneeded = () => {
        const db = req.result
        if (!db.objectStoreNames.contains('players')) {
          const playersStore = db.createObjectStore('players', { keyPath: 'id' })
          playersStore.createIndex('by_name_lower', 'nameLower', { unique: true })
        }
        if (!db.objectStoreNames.contains('matches')) {
          const matchesStore = db.createObjectStore('matches', { keyPath: 'id' })
          matchesStore.createIndex('by_player', 'playerId', { unique: false })
          matchesStore.createIndex('by_playedAt', 'playedAt', { unique: false })
        }
        if (!db.objectStoreNames.contains('meta')) {
          db.createObjectStore('meta', { keyPath: 'key' })
        }
      }
      req.onsuccess = () => {
        dbInstance = req.result
        dbInstance.onversionchange = () => {
          dbInstance?.close()
          dbInstance = null
        }
        finish(dbInstance)
      }
      req.onerror = () => finish(null)
      req.onblocked = () => finish(null)
    } catch {
      finish(null)
    }
  })
}

async function ensureBackend(): Promise<'indexeddb' | 'fallback'> {
  const db = await openIndexedDb()
  if (db) {
    activeBackend = 'indexeddb'
    return 'indexeddb'
  }
  activeBackend = 'fallback'
  return 'fallback'
}

function reqPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error ?? new Error('IndexedDB request failed'))
  })
}

function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed'))
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'))
  })
}

async function readSnapshot(): Promise<Snapshot> {
  const backend = await ensureBackend()
  if (backend === 'fallback') return loadFallbackSnapshot()

  const db = dbInstance!
  const tx = db.transaction(['players', 'matches', 'meta'], 'readonly')
  const [players, matches, metaEntries] = await Promise.all([
    reqPromise(tx.objectStore('players').getAll() as IDBRequest<PlayerProfile[]>),
    reqPromise(tx.objectStore('matches').getAll() as IDBRequest<MatchRecord[]>),
    reqPromise(tx.objectStore('meta').getAll() as IDBRequest<MetaEntry[]>),
  ])
  await txDone(tx)

  const meta: Record<string, unknown> = {}
  for (const entry of metaEntries) {
    if (entry && typeof entry.key === 'string') meta[entry.key] = entry.value
  }
  return { players, matches, meta }
}

async function writeSnapshotChanges(changes: {
  putPlayers?: PlayerProfile[]
  deletePlayerIds?: string[]
  putMatches?: MatchRecord[]
  deleteMatchIds?: string[]
  putMeta?: Record<string, unknown>
}): Promise<void> {
  const backend = await ensureBackend()
  if (backend === 'fallback') {
    const snap = loadFallbackSnapshot()
    const playersById = new Map(snap.players.map(p => [p.id, p]))
    const matchesById = new Map(snap.matches.map(m => [m.id, m]))
    for (const p of changes.putPlayers ?? []) playersById.set(p.id, p)
    for (const id of changes.deletePlayerIds ?? []) playersById.delete(id)
    for (const m of changes.putMatches ?? []) matchesById.set(m.id, m)
    for (const id of changes.deleteMatchIds ?? []) matchesById.delete(id)
    const meta = { ...snap.meta, ...(changes.putMeta ?? {}) }
    saveFallbackSnapshot({
      players: Array.from(playersById.values()),
      matches: Array.from(matchesById.values()),
      meta,
    })
    return
  }

  const db = dbInstance!
  const tx = db.transaction(['players', 'matches', 'meta'], 'readwrite')
  const playersStore = tx.objectStore('players')
  const matchesStore = tx.objectStore('matches')
  const metaStore = tx.objectStore('meta')

  for (const p of changes.putPlayers ?? []) playersStore.put(p)
  for (const id of changes.deletePlayerIds ?? []) playersStore.delete(id)
  for (const m of changes.putMatches ?? []) matchesStore.put(m)
  for (const id of changes.deleteMatchIds ?? []) matchesStore.delete(id)
  for (const [key, value] of Object.entries(changes.putMeta ?? {})) {
    metaStore.put({ key, value } satisfies MetaEntry)
  }

  await txDone(tx)
}

function buildState(snap: Snapshot): DatabaseState {
  const players = [...snap.players].sort((a, b) => b.lastPlayedAt - a.lastPlayedAt || a.createdAt - b.createdAt)
  const activeId = typeof snap.meta.activePlayerId === 'string' ? snap.meta.activePlayerId : null
  const activePlayer = players.find(p => p.id === activeId) ?? players[0] ?? null
  const onboarded = snap.meta.onboarded === true
  const matches = activePlayer
    ? snap.matches
        .filter(m => m.playerId === activePlayer.id)
        .sort((a, b) => b.playedAt - a.playedAt)
    : []

  return {
    players,
    activePlayer,
    matches,
    needsOnboarding: !onboarded || !activePlayer,
    backend: activeBackend,
  }
}

function syncLegacyActivePlayer(player: PlayerProfile | null): void {
  if (!player) return
  safeWriteLocal('arcade.name', player.name)
  for (const id of VALID_GAME_IDS) {
    const score = player.bestScores[id] ?? 0
    if (score > 0) safeWriteLocal(`arcade.highscore.${id}`, String(score))
  }
}

// ---------- Public Database API ----------

export async function initDatabase(): Promise<DatabaseState> {
  const snap = await readSnapshot()
  const alreadyMigrated = snap.meta.migratedLegacyV1 === true

  if (snap.players.length === 0 && !alreadyMigrated) {
    const legacyNameRaw = safeReadLocal('arcade.name')
    const legacyScores: Record<string, number> = {}
    let hasLegacyScore = false
    for (const id of VALID_GAME_IDS) {
      const val = sanitizeScore(safeReadLocal(`arcade.highscore.${id}`))
      if (val > 0) {
        legacyScores[id] = val
        hasLegacyScore = true
      }
    }

    if (legacyNameRaw || hasLegacyScore) {
      const now = Date.now()
      const name = sanitizeName(legacyNameRaw || 'Thuto', 'Thuto')
      const profile: PlayerProfile = {
        id: makeId('p'),
        name,
        nameLower: name.toLowerCase(),
        color: sanitizeColor(undefined, 0),
        createdAt: now,
        lastPlayedAt: now,
        bestScores: legacyScores,
        stats: emptyStats(),
      }
      await writeSnapshotChanges({
        putPlayers: [profile],
        putMeta: {
          activePlayerId: profile.id,
          onboarded: true,
          migratedLegacyV1: true,
        },
      })
      syncLegacyActivePlayer(profile)
      return buildState(await readSnapshot())
    }

    await writeSnapshotChanges({
      putMeta: { migratedLegacyV1: true },
    })
    return buildState(await readSnapshot())
  }

  return buildState(snap)
}

export async function createPlayer(rawName: string, color?: string): Promise<DatabaseState> {
  const trimmed = String(rawName ?? '')
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 12)
  if (!trimmed) throw new Error('Please enter a display name.')

  const snap = await readSnapshot()
  const lower = trimmed.toLowerCase()
  if (snap.players.some(p => p.nameLower === lower)) {
    throw new Error('A player with that name already exists.')
  }

  const now = Date.now()
  const profile: PlayerProfile = {
    id: makeId('p'),
    name: trimmed,
    nameLower: lower,
    color: sanitizeColor(color, snap.players.length),
    createdAt: now,
    lastPlayedAt: now,
    bestScores: {},
    stats: emptyStats(),
  }

  await writeSnapshotChanges({
    putPlayers: [profile],
    putMeta: { activePlayerId: profile.id, onboarded: true },
  })
  syncLegacyActivePlayer(profile)
  return buildState(await readSnapshot())
}

export async function switchPlayer(playerId: string): Promise<DatabaseState> {
  const snap = await readSnapshot()
  const target = snap.players.find(p => p.id === playerId)
  if (!target) throw new Error('Player profile not found.')

  const updated: PlayerProfile = { ...target, lastPlayedAt: Date.now() }
  await writeSnapshotChanges({
    putPlayers: [updated],
    putMeta: { activePlayerId: updated.id, onboarded: true },
  })
  syncLegacyActivePlayer(updated)
  return buildState(await readSnapshot())
}

export async function updatePlayer(playerId: string, rawName: string, color: string): Promise<DatabaseState> {
  const trimmed = String(rawName ?? '')
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 12)
  if (!trimmed) throw new Error('Please enter a display name.')

  const snap = await readSnapshot()
  const target = snap.players.find(p => p.id === playerId)
  if (!target) throw new Error('Player profile not found.')

  const lower = trimmed.toLowerCase()
  if (snap.players.some(p => p.id !== playerId && p.nameLower === lower)) {
    throw new Error('Another player already uses that name.')
  }

  const updated: PlayerProfile = {
    ...target,
    name: trimmed,
    nameLower: lower,
    color: sanitizeColor(color, 0),
    lastPlayedAt: Date.now(),
  }

  await writeSnapshotChanges({ putPlayers: [updated] })
  if (snap.meta.activePlayerId === playerId) {
    syncLegacyActivePlayer(updated)
  }
  return buildState(await readSnapshot())
}

export async function deletePlayer(playerId: string): Promise<DatabaseState> {
  const snap = await readSnapshot()
  const remaining = snap.players
    .filter(p => p.id !== playerId)
    .sort((a, b) => b.lastPlayedAt - a.lastPlayedAt)
  const deleteMatchIds = snap.matches.filter(m => m.playerId === playerId).map(m => m.id)

  const putMeta: Record<string, unknown> = {}
  if (snap.meta.activePlayerId === playerId) {
    const next = remaining[0] ?? null
    putMeta.activePlayerId = next ? next.id : ''
    putMeta.onboarded = Boolean(next)
    if (next) syncLegacyActivePlayer(next)
  }

  await writeSnapshotChanges({
    deletePlayerIds: [playerId],
    deleteMatchIds,
    putMeta,
  })
  return buildState(await readSnapshot())
}

export async function recordMatch(
  input: RecordMatchInput,
): Promise<{ state: DatabaseState; record: MatchRecord; best: number; isNewBest: boolean }> {
  if (!VALID_GAME_IDS.has(input.gameId)) {
    throw new Error('Unknown game identifier.')
  }

  const snap = await readSnapshot()
  const target = snap.players.find(p => p.id === input.playerId)
  if (!target) throw new Error('Active player profile not found.')

  const score0 = sanitizeScore(input.score0)
  const score1 = sanitizeScore(input.score1)
  const outcome: MatchRecord['outcome'] =
    input.winner === 0 ? 'win' : input.winner === 1 ? 'loss' : 'draw'
  const now = Date.now()

  const prevBest = sanitizeScore(target.bestScores[input.gameId])
  const isNewBest = score0 > prevBest
  const best = isNewBest ? score0 : prevBest

  const nextBestScores = { ...target.bestScores }
  if (best > 0) nextBestScores[input.gameId] = best

  const nextStreak = outcome === 'win' ? target.stats.streak + 1 : 0
  const nextStats: PlayerStats = {
    played: target.stats.played + 1,
    wins: target.stats.wins + (outcome === 'win' ? 1 : 0),
    losses: target.stats.losses + (outcome === 'loss' ? 1 : 0),
    draws: target.stats.draws + (outcome === 'draw' ? 1 : 0),
    streak: nextStreak,
    bestStreak: Math.max(target.stats.bestStreak, nextStreak),
  }

  const updatedPlayer: PlayerProfile = {
    ...target,
    lastPlayedAt: now,
    bestScores: nextBestScores,
    stats: nextStats,
  }

  const record: MatchRecord = {
    id: makeId('m'),
    playerId: target.id,
    playerName: target.name,
    gameId: input.gameId,
    gameName: sanitizeName(input.gameName, input.gameId).slice(0, 24),
    mode: input.mode === 'local' ? 'local' : 'cpu',
    level: input.mode === 'cpu' ? (input.level === 'easy' || input.level === 'hard' ? input.level : 'medium') : undefined,
    opponent: sanitizeName(input.opponent, input.mode === 'cpu' ? 'CPU' : 'Player 2'),
    score0,
    score1,
    winner: outcome === 'win' ? 0 : outcome === 'loss' ? 1 : -1,
    outcome,
    isNewBest,
    wordsFound: typeof input.wordsFound === 'number' && Number.isFinite(input.wordsFound)
      ? Math.max(0, Math.min(500, Math.floor(input.wordsFound)))
      : undefined,
    playedAt: now,
  }
  // Keep full game display name (up to 32 chars, control chars stripped)
  record.gameName = String(input.gameName ?? input.gameId)
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .trim()
    .slice(0, 32) || input.gameId

  // Prune oldest matches for this player past MAX_HISTORY_PER_PLAYER
  const playerMatches = snap.matches
    .filter(m => m.playerId === target.id)
    .sort((a, b) => b.playedAt - a.playedAt)
  const deleteMatchIds = playerMatches
    .slice(Math.max(0, MAX_HISTORY_PER_PLAYER - 1))
    .map(m => m.id)

  await writeSnapshotChanges({
    putPlayers: [updatedPlayer],
    putMatches: [record],
    deleteMatchIds,
    putMeta: { activePlayerId: updatedPlayer.id, onboarded: true },
  })
  if (isNewBest) safeWriteLocal(`arcade.highscore.${input.gameId}`, String(best))

  return {
    state: buildState(await readSnapshot()),
    record,
    best,
    isNewBest,
  }
}

export async function exportBackupJson(): Promise<string> {
  const snap = await readSnapshot()
  const payload = {
    app: 'thutos-arcade',
    version: 1,
    exportedAt: Date.now(),
    players: snap.players,
    matches: snap.matches,
  }
  return JSON.stringify(payload, null, 2)
}

export function parseAndSanitizeBackup(
  rawText: string,
  now = Date.now(),
): { players: PlayerProfile[]; matches: MatchRecord[] } {
  if (typeof rawText !== 'string' || rawText.length === 0) {
    throw new Error('Backup file is empty.')
  }
  if (rawText.length > MAX_BACKUP_BYTES) {
    throw new Error('Backup file is too large (max 2 MB).')
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(rawText)
  } catch {
    throw new Error('Backup file is not valid JSON.')
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Invalid backup format.')
  }

  const root = parsed as Record<string, unknown>
  if (root.version !== 1 || !Array.isArray(root.players) || !Array.isArray(root.matches)) {
    throw new Error('Unsupported backup version or missing data arrays.')
  }

  const cleanPlayers: PlayerProfile[] = []
  const seenNames = new Set<string>()
  const seenPlayerIds = new Set<string>()
  const idMap = new Map<string, string>()

  for (const raw of root.players.slice(0, 100)) {
    if (!raw || typeof raw !== 'object') continue
    const p = raw as Record<string, unknown>
    const rawId = typeof p.id === 'string' && /^[a-zA-Z0-9_-]{3,80}$/.test(p.id) ? p.id : makeId('p')
    if (seenPlayerIds.has(rawId)) continue

    let name = sanitizeName(typeof p.name === 'string' ? p.name : 'Player', 'Player')
    let lower = name.toLowerCase()
    let suffix = 2
    while (seenNames.has(lower) && suffix < 99) {
      const tag = String(suffix++)
      name = `${name.slice(0, 12 - tag.length)}${tag}`
      lower = name.toLowerCase()
    }
    if (seenNames.has(lower)) continue

    const player: PlayerProfile = {
      id: rawId,
      name,
      nameLower: lower,
      color: sanitizeColor(typeof p.color === 'string' ? p.color : undefined, cleanPlayers.length),
      createdAt: sanitizeTimestamp(p.createdAt, now),
      lastPlayedAt: sanitizeTimestamp(p.lastPlayedAt, now),
      bestScores: sanitizeBestScores(p.bestScores),
      stats: sanitizeStats(p.stats),
    }
    cleanPlayers.push(player)
    seenNames.add(lower)
    seenPlayerIds.add(rawId)
    idMap.set(rawId, rawId)
  }

  const cleanMatches: MatchRecord[] = []
  const seenMatchIds = new Set<string>()
  for (const raw of root.matches.slice(0, 2000)) {
    if (!raw || typeof raw !== 'object') continue
    const m = raw as Record<string, unknown>
    const gameId = typeof m.gameId === 'string' ? m.gameId : ''
    if (!VALID_GAME_IDS.has(gameId)) continue
    const playerId = typeof m.playerId === 'string' ? m.playerId : ''
    if (!idMap.has(playerId)) continue

    const rawId = typeof m.id === 'string' && /^[a-zA-Z0-9_-]{3,80}$/.test(m.id) ? m.id : makeId('m')
    if (seenMatchIds.has(rawId)) continue
    seenMatchIds.add(rawId)

    const winner = m.winner === 0 ? 0 : m.winner === 1 ? 1 : -1
    const outcome: MatchRecord['outcome'] = winner === 0 ? 'win' : winner === 1 ? 'loss' : 'draw'
    const mode: MatchRecord['mode'] = m.mode === 'local' ? 'local' : 'cpu'
    const level: MatchRecord['level'] =
      mode === 'cpu' ? (m.level === 'easy' || m.level === 'hard' ? m.level : 'medium') : undefined

    const playerObj = cleanPlayers.find(p => p.id === playerId)
    cleanMatches.push({
      id: rawId,
      playerId,
      playerName: sanitizeName(typeof m.playerName === 'string' ? m.playerName : playerObj?.name || 'Player', 'Player'),
      gameId,
      gameName: String(typeof m.gameName === 'string' ? m.gameName : gameId)
        .replace(/[\u0000-\u001F\u007F]/g, '')
        .trim()
        .slice(0, 32) || gameId,
      mode,
      level,
      opponent: sanitizeName(typeof m.opponent === 'string' ? m.opponent : (mode === 'cpu' ? 'CPU' : 'Player 2'), mode === 'cpu' ? 'CPU' : 'Player 2'),
      score0: sanitizeScore(m.score0),
      score1: sanitizeScore(m.score1),
      winner,
      outcome,
      isNewBest: Boolean(m.isNewBest),
      wordsFound: typeof m.wordsFound === 'number' && Number.isFinite(m.wordsFound)
        ? Math.max(0, Math.min(500, Math.floor(m.wordsFound)))
        : undefined,
      playedAt: sanitizeTimestamp(m.playedAt, now),
    })
  }

  return { players: cleanPlayers, matches: cleanMatches }
}

export async function importBackupJson(
  rawText: string,
): Promise<{ state: DatabaseState; importedPlayers: number; importedMatches: number }> {
  const incoming = parseAndSanitizeBackup(rawText)
  const snap = await readSnapshot()

  const existingById = new Map(snap.players.map(p => [p.id, p]))
  const existingByName = new Map(snap.players.map(p => [p.nameLower, p]))
  const idRemap = new Map<string, string>()
  const putPlayers: PlayerProfile[] = []

  for (const p of incoming.players) {
    const match = existingById.get(p.id) ?? existingByName.get(p.nameLower)
    if (match) {
      idRemap.set(p.id, match.id)
      const mergedBest: Record<string, number> = { ...match.bestScores }
      for (const id of VALID_GAME_IDS) {
        const cur = sanitizeScore(mergedBest[id])
        const inc = sanitizeScore(p.bestScores[id])
        if (Math.max(cur, inc) > 0) mergedBest[id] = Math.max(cur, inc)
      }
      putPlayers.push({
        ...match,
        bestScores: mergedBest,
        lastPlayedAt: Math.max(match.lastPlayedAt, p.lastPlayedAt),
        stats: {
          played: Math.max(match.stats.played, p.stats.played),
          wins: Math.max(match.stats.wins, p.stats.wins),
          losses: Math.max(match.stats.losses, p.stats.losses),
          draws: Math.max(match.stats.draws, p.stats.draws),
          streak: Math.max(match.stats.streak, p.stats.streak),
          bestStreak: Math.max(match.stats.bestStreak, p.stats.bestStreak),
        },
      })
    } else {
      idRemap.set(p.id, p.id)
      putPlayers.push(p)
    }
  }

  const existingMatchIds = new Set(snap.matches.map(m => m.id))
  const putMatches: MatchRecord[] = []
  for (const m of incoming.matches) {
    if (existingMatchIds.has(m.id)) continue
    const mappedPlayerId = idRemap.get(m.playerId)
    if (!mappedPlayerId) continue
    putMatches.push({ ...m, playerId: mappedPlayerId })
  }

  const putMeta: Record<string, unknown> = { migratedLegacyV1: true }
  if (!snap.meta.activePlayerId && putPlayers.length > 0) {
    putMeta.activePlayerId = putPlayers[0].id
    putMeta.onboarded = true
  }

  await writeSnapshotChanges({ putPlayers, putMatches, putMeta })
  return {
    state: buildState(await readSnapshot()),
    importedPlayers: putPlayers.length,
    importedMatches: putMatches.length,
  }
}

export function getDeviceChampions(players: PlayerProfile[]): Record<string, DeviceChampion> {
  const champs: Record<string, DeviceChampion> = {}
  for (const p of players) {
    for (const id of VALID_GAME_IDS) {
      const score = sanitizeScore(p.bestScores[id])
      if (score > 0 && (!champs[id] || score > champs[id].score)) {
        champs[id] = { name: p.name, color: p.color, score }
      }
    }
  }
  return champs
}
