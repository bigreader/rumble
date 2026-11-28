import { isReported, type Player, type Round } from './types'

export interface Standing {
  player: Player
  rank: number
  wins: number
  /** Games with a result, including draws. Losses are played − wins − draws. */
  played: number
  draws: number
  /**
   * Tiebreaker 1, strength of schedule: the average win rate of everyone they've sat
   * with (one entry per opponent per game, each counted as at least 25%).
   * Null until they've played a reported game.
   */
  opponentWinRate: number | null
  /**
   * Tiebreaker 2, table-size points: each game gives 12 for a win, minus 12 ÷ table
   * size. A win at a table of 4 is +9 and a loss −3; at a table of 3, +8 and −4;
   * at a table of 2, +6 and −6. A draw is 0. (12 × wins above expected, kept as
   * whole numbers.)
   */
  points: number
}

const MIN_OPPONENT_WIN_RATE = 0.25

const POINTS_PER_WIN = 12

/** Players ranked by wins, then opponents' win rate, then table-size points. */
export function computeStandings(players: Player[], rounds: Round[]): Standing[] {
  // Every reported table is a game. A draw is a game nobody won: it counts as
  // played (lowering win rates) and towards Opp, but gives no points.
  const games = rounds.flatMap((r) => r.tables).filter(isReported)
  const wins = new Map<string, number>()
  const played = new Map<string, number>()
  const draws = new Map<string, number>()
  const points = new Map<string, number>()
  const add = (map: Map<string, number>, id: string, amount = 1) =>
    map.set(id, (map.get(id) ?? 0) + amount)
  for (const table of games) {
    if (table.winnerId) add(wins, table.winnerId)
    for (const id of table.playerIds) {
      add(played, id)
      if (!table.winnerId) {
        add(draws, id)
        continue
      }
      const won = id === table.winnerId ? POINTS_PER_WIN : 0
      add(points, id, won - POINTS_PER_WIN / table.playerIds.length)
    }
  }

  const winRate = (id: string) => (wins.get(id) ?? 0) / (played.get(id) ?? 1)
  const opponentRates = new Map<string, number[]>()
  for (const table of games) {
    for (const id of table.playerIds) {
      const rates = opponentRates.get(id) ?? []
      for (const other of table.playerIds) {
        if (other !== id) rates.push(Math.max(MIN_OPPONENT_WIN_RATE, winRate(other)))
      }
      opponentRates.set(id, rates)
    }
  }

  const rows: Standing[] = players.map((player) => {
    const rates = opponentRates.get(player.id) ?? []
    const playerWins = wins.get(player.id) ?? 0
    return {
      player,
      rank: 0,
      wins: playerWins,
      played: played.get(player.id) ?? 0,
      draws: draws.get(player.id) ?? 0,
      opponentWinRate: rates.length ? rates.reduce((a, b) => a + b, 0) / rates.length : null,
      points: points.get(player.id) ?? 0,
    }
  })

  // Round so floating point noise never splits a real tie.
  const round = (x: number) => Math.round(x * 1e6)
  const compare = (a: Standing, b: Standing) =>
    b.wins - a.wins ||
    round(b.opponentWinRate ?? -1) - round(a.opponentWinRate ?? -1) ||
    round(b.points) - round(a.points)

  rows.sort((a, b) => compare(a, b) || a.player.name.localeCompare(b.player.name))
  rows.forEach((row, i) => {
    const prev = rows[i - 1]
    row.rank = prev && compare(prev, row) === 0 ? prev.rank : i + 1
  })
  return rows
}
