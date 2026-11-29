import { computed, reactive, ref, watch } from 'vue'
import { confirm } from './confirm'
import {
  buildHistory,
  pairPlayers,
  pairWithChampionTable,
  seatPlayer,
  type SeatResult,
} from './pairing'
import { computeStandings } from './standings'
import { isReported, type Round, type Table, type Tournament } from './types'

export type { Standing } from './standings'

const STORAGE_KEY = 'rumble.tournament'

function newId() {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4)
}

function emptyTournament(): Tournament {
  return { version: 1, players: [], rounds: [], plannedRounds: 3 }
}

/** Basic shape check for saved or imported data. */
export function isTournament(data: unknown): data is Tournament {
  const t = data as Tournament
  return (
    !!t &&
    t.version === 1 &&
    typeof t.plannedRounds === 'number' &&
    Array.isArray(t.players) &&
    t.players.every((p) => typeof p.id === 'string' && typeof p.name === 'string') &&
    Array.isArray(t.rounds) &&
    t.rounds.every(
      (r) =>
        Array.isArray(r.tables) &&
        r.tables.every(
          (table) => typeof table.number === 'number' && Array.isArray(table.playerIds),
        ),
    )
  )
}

// ---------------------------------------------------------------------------
// State and persistence

/** A message for the organizer, e.g. who got moved where. Not saved. */
export const notice = ref<string | null>(null)

/** Player whose past opponents are highlighted, for checking pairing novelty. Not saved. */
export const highlightedPlayerId = ref<string | null>(null)

/** How many times each player sat at a table with `playerId` in the given rounds. */
export function opponentCounts(playerId: string, rounds: Round[]) {
  const counts = new Map<string, number>()
  for (const round of rounds) {
    for (const table of round.tables) {
      if (!table.playerIds.includes(playerId)) continue
      for (const id of table.playerIds) {
        if (id !== playerId) counts.set(id, (counts.get(id) ?? 0) + 1)
      }
    }
  }
  return counts
}

function load(): Tournament {
  let raw: string | null = null
  try {
    raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return emptyTournament()
    const data = JSON.parse(raw)
    if (isTournament(data)) return data
  } catch {
    // Fall through to keeping a copy below.
  }
  if (raw) {
    // Never silently throw away data we couldn't read.
    try {
      localStorage.setItem(`${STORAGE_KEY}.unreadable.${Date.now()}`, raw)
    } catch {
      // Nothing more we can do.
    }
    notice.value =
      'Saved tournament data could not be read, so a new tournament was started. ' +
      'The unreadable data was kept in browser storage.'
  }
  return emptyTournament()
}

export const state = reactive<Tournament>(load())

watch(
  state,
  () => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
    } catch {
      notice.value = 'Could not save to browser storage. Download a backup to be safe.'
    }
  },
  { deep: true },
)

// If the app is open in another tab too, follow its changes so a stale tab never
// overwrites newer results.
window.addEventListener('storage', (event) => {
  if (event.key !== STORAGE_KEY || !event.newValue) return
  try {
    const data = JSON.parse(event.newValue)
    if (isTournament(data)) Object.assign(state, data)
  } catch {
    // Ignore; our own copy is still good.
  }
})

// ---------------------------------------------------------------------------
// Derived data

export const currentRound = computed<Round | null>(() => state.rounds.at(-1) ?? null)

const playersById = computed(() => new Map(state.players.map((p) => [p.id, p])))

export function playerName(id: string) {
  return playersById.value.get(id)?.name ?? 'Unknown player'
}

export const standings = computed(() => computeStandings(state.players, state.rounds))

/** Players still in the event who are tied for the most wins (empty if there's no tie). */
export const tiedLeaders = computed(() => {
  const active = standings.value.filter((s) => !s.player.dropped)
  const leaders = active.filter((s) => s.wins === active[0]?.wins)
  return leaders.length > 1 ? leaders.map((s) => s.player) : []
})

export const activePlayers = computed(() => state.players.filter((p) => !p.dropped))

/** Active players who aren't at any table in the current round. */
export const waitingPlayers = computed(() => {
  const round = currentRound.value
  if (!round) return []
  const seated = new Set(round.tables.flatMap((t) => t.playerIds))
  return activePlayers.value.filter((p) => !seated.has(p.id))
})

export const roundComplete = computed(
  () => !!currentRound.value && currentRound.value.tables.every(isReported),
)

export function hasPlayed(playerId: string) {
  return state.rounds.some((r) => r.tables.some((t) => t.playerIds.includes(playerId)))
}

// ---------------------------------------------------------------------------
// Helpers for changing the current round

/** History for seating changes inside the current round: everything before it. */
function historyBeforeCurrentRound() {
  return buildHistory(state.rounds.slice(0, -1))
}

function createTable(round: Round, playerIds: string[]): Table {
  const number = Math.max(0, ...round.tables.map((t) => t.number)) + 1
  round.tables.push({ id: newId(), number, playerIds, winnerId: null })
  return round.tables.at(-1)!
}

function removeTable(round: Round, table: Table) {
  round.tables = round.tables.filter((t) => t.id !== table.id)
}

/** "Ana", "Ana and Ben", "Ana, Ben and Cy" */
function listNames(playerIds: string[]) {
  const names = playerIds.map(playerName)
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names.join('')
}

function describeSeat(playerId: string, result: SeatResult) {
  const name = playerName(playerId)
  if (result.kind === 'joined') return `${name} joined Table ${result.table.number}.`
  if (result.kind === 'unseated') return `${name} will be paired in the next round.`
  const moved = result.pulled.map(
    (p) => `${playerName(p.playerId)} (${p.from ? `from Table ${p.from.number}` : 'waiting'})`,
  )
  return `${name} is at new Table ${result.table.number} with ${moved.join(' and ')}.`
}

// ---------------------------------------------------------------------------
// Actions

export function addPlayers(names: string[]): { added: string[]; duplicates: string[] } {
  const existing = new Set(state.players.map((p) => p.name.toLowerCase()))
  const added: string[] = []
  const duplicates: string[] = []
  for (const raw of names) {
    const name = raw.trim()
    if (!name) continue
    if (existing.has(name.toLowerCase())) {
      duplicates.push(name)
      continue
    }
    existing.add(name.toLowerCase())
    const player = { id: newId(), name, dropped: false }
    state.players.push(player)
    added.push(player.id)
  }
  return { added, duplicates }
}

export function renamePlayer(playerId: string, name: string) {
  const player = playersById.value.get(playerId)
  const trimmed = name.trim()
  if (!player || !trimmed) return false
  const taken = state.players.some(
    (p) => p.id !== playerId && p.name.toLowerCase() === trimmed.toLowerCase(),
  )
  if (taken) return false
  player.name = trimmed
  return true
}

/** Only for players who have never been seated; everyone else is dropped instead. */
export function removePlayer(playerId: string) {
  if (hasPlayed(playerId)) return
  state.players = state.players.filter((p) => p.id !== playerId)
}

export function dropPlayer(playerId: string) {
  const player = playersById.value.get(playerId)
  if (!player) return
  player.dropped = true

  // Take them out of their table this round, unless that table already reported.
  const round = currentRound.value
  const table = round?.tables.find((t) => !isReported(t) && t.playerIds.includes(playerId))
  if (!round || !table) return
  table.playerIds = table.playerIds.filter((id) => id !== playerId)

  if (table.playerIds.length === 0) {
    removeTable(round, table)
  } else if (table.playerIds.length === 1) {
    // Nobody left to play against: find the last player a seat at another table.
    const lone = table.playerIds[0]!
    removeTable(round, table)
    const result = seatPlayer(
      lone,
      round.tables,
      historyBeforeCurrentRound(),
      (ids) => createTable(round, ids),
      waitingPlayers.value.map((p) => p.id),
    )
    if (result.kind === 'unseated') {
      round.tables.push(table)
      notice.value = `${playerName(lone)} is the only player left at Table ${table.number}.`
    } else {
      notice.value = `${player.name} dropped. ${describeSeat(lone, result)}`
    }
  }
}

export function reinstatePlayer(playerId: string) {
  const player = playersById.value.get(playerId)
  if (!player) return
  player.dropped = false
}

/**
 * Seat everyone who's waiting in the current round. Waiting players are paired with
 * each other first; a single waiting player takes an open seat or a new table.
 */
export function seatWaitingPlayers() {
  const round = currentRound.value
  const ids = waitingPlayers.value.map((p) => p.id)
  if (!round || !ids.length) return
  if (ids.length === 1) {
    const result = seatPlayer(ids[0]!, round.tables, historyBeforeCurrentRound(), (tableIds) =>
      createTable(round, tableIds),
    )
    notice.value = describeSeat(ids[0]!, result)
    return
  }
  const tables = pairPlayers(ids, historyBeforeCurrentRound()).map((g) => createTable(round, g))
  notice.value = tables.map((t) => `New Table ${t.number}: ${listNames(t.playerIds)}.`).join(' ')
}

/**
 * In a tiebreaker round, describe how seating the waiting players would change the
 * tables already playing, or return null if it wouldn't. Only a lone waiting player
 * ever touches existing tables, so we try it on a copy and compare.
 */
function tiebreakerDisruption(): string | null {
  const round = currentRound.value
  const waiting = waitingPlayers.value.map((p) => p.id)
  if (!round?.tiebreaker || roundComplete.value || waiting.length !== 1) return null
  const copy: Table[] = JSON.parse(JSON.stringify(round.tables))
  const result = seatPlayer(waiting[0]!, copy, historyBeforeCurrentRound(), (playerIds) => {
    const table = { id: '', number: 0, playerIds, winnerId: null }
    copy.push(table)
    return table
  })
  const name = playerName(waiting[0]!)
  if (result.kind === 'joined') {
    return `${name} is the only one waiting, so seating them would add them to Table ${result.table.number}, which is playing the tiebreaker.`
  }
  if (result.kind === 'newTable') {
    const moved = result.pulled.filter((p) => p.from)
    if (!moved.length) return null
    const who = moved.map((p) => `${playerName(p.playerId)} from Table ${p.from!.number}`)
    return `${name} is the only one waiting, so seating them would move ${who.join(' and ')} to a new table with them, changing the tiebreaker.`
  }
  return null
}

/** Seat everyone waiting, but warn first if that would change a tiebreaker table. */
export async function seatWaitingPlayersSafely() {
  const disruption = tiebreakerDisruption()
  if (disruption) {
    const ok = await confirm({
      title: 'Change the tiebreaker?',
      message: disruption,
      confirmLabel: 'Seat anyway',
      cancelLabel: 'Keep waiting',
      danger: true,
    })
    if (!ok) return
  }
  seatWaitingPlayers()
}

/**
 * Players just added (or brought back) during a round: ask whether they should play
 * now. If not, they wait (no game, no win) and are paired next round, or seated
 * together with whoever arrives after them.
 */
export async function offerSeats(playerIds: string[]) {
  const waiting = playerIds.filter((id) => waitingPlayers.value.some((p) => p.id === id))
  if (!currentRound.value || !waiting.length) return
  const names = listNames(waiting)
  const later = `${names} will sit out this round and be paired in the next one.`
  if (roundComplete.value) {
    notice.value = later
    return
  }
  const others = waitingPlayers.value.map((p) => p.id).filter((id) => !waiting.includes(id))
  const plan = others.length
    ? `They'll play with ${listNames(others)}, who ${others.length === 1 ? 'is' : 'are'} already waiting.`
    : waiting.length > 1
      ? "They'll start a new game together."
      : "They'll take an open seat, or a new table will be made by moving players from full tables."
  const disruption = tiebreakerDisruption()
  const ok = await confirm({
    title: `Seat ${names} now?`,
    message: `${disruption ?? plan} Otherwise they'll sit out this round (no win) and wait for the next one.`,
    confirmLabel: disruption ? 'Seat anyway' : 'Seat now',
    cancelLabel: 'Wait for next round',
    danger: !!disruption,
  })
  if (ok) seatWaitingPlayers()
  else notice.value = later
}

export function setPlannedRounds(count: number) {
  state.plannedRounds = Math.max(1, state.rounds.length, Math.min(20, Math.round(count)))
}

/** Set or clear a table's winner (clearing any draw). */
export function setWinner(table: Table, playerId: string | null) {
  table.winnerId = playerId
  table.draw = undefined
}

export function setDraw(table: Table) {
  table.winnerId = null
  table.draw = true
}

/** Testing aid: give every open table in the current round a random winner. */
export function pickRandomWinners() {
  for (const table of currentRound.value?.tables ?? []) {
    if (isReported(table) || !table.playerIds.length) continue
    table.winnerId = table.playerIds[Math.floor(Math.random() * table.playerIds.length)]!
  }
}

/**
 * When the next round is the last planned one and a champion table is possible (see
 * pairWithChampionTable), both ways of pairing it. Only offered when the normal
 * pairing doesn't already seat the leaders together; picking "normal" then uses
 * exactly the pairing that was checked.
 */
export const championTableOption = computed(() => {
  if (!roundComplete.value || state.rounds.length + 1 !== state.plannedRounds) return null
  const ids = activePlayers.value.map((p) => p.id)
  const history = buildHistory(state.rounds)
  const champion = pairWithChampionTable(ids, history)
  if (!champion) return null
  const leaders = champion[0]!
  const normal = pairPlayers(ids, history)
  const isLeaders = (t: string[]) =>
    t.length === leaders.length && leaders.every((id) => t.includes(id))
  if (normal.some(isLeaders)) return null
  return { leaders, wins: history.wins.get(leaders[0]!) ?? 0, normal, champion }
})

/** Pair the next round; `groups` overrides the normal pairing (e.g. a champion table). */
export function pairNextRound(groups?: string[][]) {
  const ids = activePlayers.value.map((p) => p.id)
  if (ids.length < 2) return
  groups ??= pairPlayers(ids, buildHistory(state.rounds))
  state.rounds.push({
    tables: groups.map((playerIds, i) => ({
      id: newId(),
      number: i + 1,
      playerIds,
      winnerId: null,
    })),
  })
  state.plannedRounds = Math.max(state.plannedRounds, state.rounds.length)
  notice.value = null
}

/**
 * Add a round with one table of everyone tied for first. Nobody else is seated,
 * though the organizer can still seat them by hand.
 */
export function pairTiebreaker() {
  const ids = tiedLeaders.value.map((p) => p.id)
  if (ids.length < 2) return
  state.rounds.push({
    tiebreaker: true,
    tables: [{ id: newId(), number: 1, playerIds: ids, winnerId: null }],
  })
  notice.value = null
}

/** Re-pair everyone in the current round who isn't at a reported table. */
export function repairUnreported() {
  const round = currentRound.value
  if (!round) return
  const open = round.tables.filter((t) => !isReported(t))
  const active = new Set(activePlayers.value.map((p) => p.id))
  const ids = [...open.flatMap((t) => t.playerIds), ...waitingPlayers.value.map((p) => p.id)]
  const groups = pairPlayers(
    ids.filter((id) => active.has(id)),
    historyBeforeCurrentRound(),
  )
  if (!groups.length) return
  // Reuse the freed table numbers first so physical tables keep their numbers.
  const freeNumbers = open.map((t) => t.number).sort((a, b) => a - b)
  round.tables = round.tables.filter(isReported)
  for (const playerIds of groups) {
    const number = freeNumbers.shift()
    if (number === undefined) createTable(round, playerIds)
    else round.tables.push({ id: newId(), number, playerIds, winnerId: null })
  }
  notice.value = null
}

/** Move a player to another table in the current round, or to a new table. */
export function movePlayer(playerId: string, target: Table | null) {
  const round = currentRound.value
  if (!round) return
  const source = round.tables.find((t) => t.playerIds.includes(playerId))
  if (source === target) return
  unseatPlayer(playerId)
  if (target) target.playerIds.push(playerId)
  else createTable(round, [playerId])
}

/** Take a player out of their table for this round; they wait and are paired next round. */
export function unseatPlayer(playerId: string) {
  const round = currentRound.value
  const source = round?.tables.find((t) => t.playerIds.includes(playerId))
  if (!round || !source) return
  source.playerIds = source.playerIds.filter((id) => id !== playerId)
  if (!source.playerIds.length) removeTable(round, source)
}

/** Swap two players' seats in the current round (either may be waiting). */
export function swapPlayers(a: string, b: string) {
  const round = currentRound.value
  if (!round) return
  const tableA = round.tables.find((t) => t.playerIds.includes(a))
  const tableB = round.tables.find((t) => t.playerIds.includes(b))
  if (tableA === tableB) return
  if (tableA) tableA.playerIds = tableA.playerIds.map((id) => (id === a ? b : id))
  if (tableB) tableB.playerIds = tableB.playerIds.map((id) => (id === b ? a : id))
}

export function deleteCurrentRound() {
  state.rounds.pop()
  notice.value = null
}

/** Safety net before wiping data: keep one copy of the current tournament. */
function keepPreviousCopy() {
  try {
    if (state.players.length) localStorage.setItem(`${STORAGE_KEY}.previous`, exportTournament())
  } catch {
    // Not critical.
  }
}

export function replaceTournament(data: Tournament) {
  keepPreviousCopy()
  Object.assign(state, data)
  notice.value = null
}

/** Delete every round and pair a fresh round 1. Players (and who's dropped) are kept. */
export function restartTournament() {
  keepPreviousCopy()
  state.rounds = []
  pairNextRound()
}

export function resetTournament() {
  replaceTournament(emptyTournament())
}

export function exportTournament() {
  return JSON.stringify(state, null, 2)
}
