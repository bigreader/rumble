import { isReported, type Round, type Table } from './types'

/**
 * What the pairing logic knows about past rounds: how many wins each player has,
 * how many times each pair of players has already sat at the same table, and how
 * many "small table" seats each player has had (1 per game at a table of 3,
 * 2 per game at a table of 2).
 */
export interface History {
  wins: Map<string, number>
  met: Map<string, number>
  smallSeats: Map<string, number>
}

// Strict priorities: grouping by wins always comes first, then avoiding repeat
// opponents, then rotating who gets the (easier to win) small tables.
const WIN_WEIGHT = 1e9
const REPEAT_WEIGHT = 1e5
const RESTARTS = 50

function pairKey(a: string, b: string) {
  return a < b ? `${a}|${b}` : `${b}|${a}`
}

export function buildHistory(rounds: Round[]): History {
  const wins = new Map<string, number>()
  const met = new Map<string, number>()
  const smallSeats = new Map<string, number>()
  for (const round of rounds) {
    for (const table of round.tables) {
      if (table.winnerId) wins.set(table.winnerId, (wins.get(table.winnerId) ?? 0) + 1)
      const ids = table.playerIds
      const smallness = Math.max(0, 4 - ids.length)
      if (smallness) {
        for (const id of ids) smallSeats.set(id, (smallSeats.get(id) ?? 0) + smallness)
      }
      for (let i = 0; i < ids.length; i++) {
        for (let j = i + 1; j < ids.length; j++) {
          const key = pairKey(ids[i]!, ids[j]!)
          met.set(key, (met.get(key) ?? 0) + 1)
        }
      }
    }
  }
  return { wins, met, smallSeats }
}

/** How unhappy we'd be to seat these two players together. Lower is better. */
function pairCost(a: string, b: string, history: History) {
  const diff = (history.wins.get(a) ?? 0) - (history.wins.get(b) ?? 0)
  return diff * diff * WIN_WEIGHT + (history.met.get(pairKey(a, b)) ?? 0) * REPEAT_WEIGHT
}

/**
 * Table sizes for a player count: as many 4s as possible, then 3s, and 2s only
 * when nothing else works (2 or 5 players). Never a table of 1.
 */
export function tableSizes(count: number): number[] {
  if (count < 2) return []
  const tables = Math.ceil(count / 4)
  const base = Math.floor(count / tables)
  const extra = count % tables
  return Array.from({ length: tables }, (_, i) => base + (i < extra ? 1 : 0))
}

function shuffle<T>(items: T[]): T[] {
  const result = [...items]
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[result[i], result[j]] = [result[j]!, result[i]!]
  }
  return result
}

/**
 * Split players into tables, Swiss style: players with the same number of wins sit
 * together, and among equally good options we pick the one with the fewest repeat
 * opponents, then the one that gives 3- and 2-player seats to people who've had the
 * fewest so far. With no history (round 1) this is a random split.
 *
 * Works by local search: start from players sorted by wins, then keep swapping pairs
 * of players between tables while that lowers the total cost. Repeat from a few
 * random starting orders and keep the best result.
 */
export function pairPlayers(playerIds: string[], history: History): string[][] {
  const sizes = tableSizes(playerIds.length)
  if (!sizes.length) return []

  // Precompute costs by index so the search loop stays fast.
  const n = playerIds.length
  const cost = new Float64Array(n * n)
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      if (i !== j) cost[i * n + j] = pairCost(playerIds[i]!, playerIds[j]!, history)
    }
  }
  // Seating someone at a small table again costs more the more small seats they've had.
  const smallSeats = playerIds.map((id) => history.smallSeats.get(id) ?? 0)
  const tableCost = (table: number[]) => {
    const smallness = Math.max(0, 4 - table.length)
    let total = 0
    for (let i = 0; i < table.length; i++) {
      total += smallness * smallSeats[table[i]!]!
      for (let j = i + 1; j < table.length; j++) total += cost[table[i]! * n + table[j]!]!
    }
    return total
  }
  const wins = (index: number) => history.wins.get(playerIds[index]!) ?? 0

  let best: number[][] = []
  let bestCost = Infinity

  for (let attempt = 0; attempt < RESTARTS; attempt++) {
    const order = shuffle([...Array(n).keys()]).sort((a, b) => wins(b) - wins(a))
    const tables: number[][] = []
    let offset = 0
    for (const size of sizes) {
      tables.push(order.slice(offset, offset + size))
      offset += size
    }

    let improved = true
    while (improved) {
      improved = false
      for (let a = 0; a < tables.length; a++) {
        for (let b = a + 1; b < tables.length; b++) {
          const ta = tables[a]!
          const tb = tables[b]!
          for (let i = 0; i < ta.length; i++) {
            for (let j = 0; j < tb.length; j++) {
              const before = tableCost(ta) + tableCost(tb)
              ;[ta[i], tb[j]] = [tb[j]!, ta[i]!]
              if (tableCost(ta) + tableCost(tb) < before) improved = true
              else [ta[i], tb[j]] = [tb[j]!, ta[i]!]
            }
          }
        }
      }
    }

    const total = tables.reduce((sum, t) => sum + tableCost(t), 0)
    if (total < bestCost) {
      bestCost = total
      best = tables
    }
    if (bestCost === 0) break
  }

  // Top tables (most wins) first.
  const averageWins = (t: number[]) => t.reduce((sum, i) => sum + wins(i), 0) / t.length
  return best
    .sort((a, b) => averageWins(b) - averageWins(a))
    .map((t) => t.map((i) => playerIds[i]!))
}

/**
 * A final-round option: one "champion table" of exactly the players with the most
 * wins, and everyone else paired as usual. Whoever wins that table finishes alone in
 * first: the other champions stay level and nobody else can catch up.
 *
 * Only offered for 3 or 4 leaders, and only when the rest can be paired (not exactly
 * one player left over). The champion table comes first. Returns null otherwise.
 */
export function pairWithChampionTable(playerIds: string[], history: History): string[][] | null {
  const wins = (id: string) => history.wins.get(id) ?? 0
  const top = Math.max(...playerIds.map(wins))
  const leaders = playerIds.filter((id) => wins(id) === top)
  const rest = playerIds.filter((id) => wins(id) !== top)
  if (leaders.length < 3 || leaders.length > 4 || rest.length === 1) return null
  return [leaders, ...pairPlayers(rest, history)]
}

export type SeatResult =
  | { kind: 'joined'; table: Table }
  | { kind: 'newTable'; table: Table; pulled: { playerId: string; from: Table | null }[] }
  | { kind: 'unseated' }

/**
 * Fit one player into a round that's already in progress, moving as few people as
 * possible. Only tables without a reported winner are touched.
 *
 * - If anyone is waiting (not seated this round), start a new table with up to three of
 *   them, so latecomers play together and games in progress aren't disturbed.
 * - If a table has an open seat, join the smallest one (best fit by wins/novelty).
 * - Otherwise start a new table, pulling one player from each of up to two full tables.
 * - If every table has already reported, the player waits for the next round.
 *
 * Mutates the given tables; `createTable` must add the new table to the round.
 * `pulled` lists who was moved to the new table, with `from: null` for waiting players.
 */
export function seatPlayer(
  playerId: string,
  tables: Table[],
  history: History,
  createTable: (playerIds: string[]) => Table,
  waiting: string[] = [],
): SeatResult {
  const open = tables.filter((t) => !isReported(t))
  if (!open.length) return { kind: 'unseated' }

  const costWith = (ids: string[]) =>
    ids.reduce((sum, id) => sum + pairCost(playerId, id, history), 0)

  const pool = waiting.filter((id) => id !== playerId)
  if (pool.length) {
    const mates = [...pool].sort((a, b) => costWith([a]) - costWith([b])).slice(0, 3)
    const table = createTable([playerId, ...mates])
    return { kind: 'newTable', table, pulled: mates.map((id) => ({ playerId: id, from: null })) }
  }

  const roomy = open.filter((t) => t.playerIds.length < 4)
  if (roomy.length) {
    const table = roomy.sort(
      (a, b) =>
        a.playerIds.length - b.playerIds.length || costWith(a.playerIds) - costWith(b.playerIds),
    )[0]!
    table.playerIds.push(playerId)
    return { kind: 'joined', table }
  }

  const pulled = open
    .map((from) => {
      const best = [...from.playerIds].sort((a, b) => costWith([a]) - costWith([b]))[0]!
      return { from, playerId: best, cost: costWith([best]) }
    })
    .sort((a, b) => b.from.playerIds.length - a.from.playerIds.length || a.cost - b.cost)
    .slice(0, 2)
  for (const pull of pulled) {
    pull.from.playerIds = pull.from.playerIds.filter((id) => id !== pull.playerId)
  }
  const table = createTable([playerId, ...pulled.map((p) => p.playerId)])
  return {
    kind: 'newTable',
    table,
    pulled: pulled.map(({ from, playerId }) => ({ from, playerId })),
  }
}
