import type { Player, Round } from './types'

export interface Standing {
  player: Player
  rank: number
  wins: number
  played: number
  /**
   * Tiebreaker 1, strength of schedule: the average win rate of everyone they've sat
   * with (one entry per opponent per game, each counted as at least 25%).
   * Null until they've played a reported game.
   */
  opponentWinRate: number | null
  /**
   * Tiebreaker 2: wins minus expected wins, where each game is expected to give
   * 1/size wins. A win at a 4-player table is +0.75, at a 3-player table +0.67.
   */
  aboveExpected: number
}

const MIN_OPPONENT_WIN_RATE = 0.25

/** Players ranked by wins, then opponents' win rate, then wins above expected. */
export function computeStandings(players: Player[], rounds: Round[]): Standing[] {
  const games = rounds.flatMap((r) => r.tables).filter((t) => t.winnerId)
  const wins = new Map<string, number>()
  const played = new Map<string, number>()
  const expected = new Map<string, number>()
  for (const table of games) {
    wins.set(table.winnerId!, (wins.get(table.winnerId!) ?? 0) + 1)
    for (const id of table.playerIds) {
      played.set(id, (played.get(id) ?? 0) + 1)
      expected.set(id, (expected.get(id) ?? 0) + 1 / table.playerIds.length)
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
      opponentWinRate: rates.length ? rates.reduce((a, b) => a + b, 0) / rates.length : null,
      aboveExpected: playerWins - (expected.get(player.id) ?? 0),
    }
  })

  // Round so floating point noise never splits a real tie.
  const round = (x: number) => Math.round(x * 1e6)
  const compare = (a: Standing, b: Standing) =>
    b.wins - a.wins ||
    round(b.opponentWinRate ?? -1) - round(a.opponentWinRate ?? -1) ||
    round(b.aboveExpected) - round(a.aboveExpected)

  rows.sort((a, b) => compare(a, b) || a.player.name.localeCompare(b.player.name))
  rows.forEach((row, i) => {
    const prev = rows[i - 1]
    row.rank = prev && compare(prev, row) === 0 ? prev.rank : i + 1
  })
  return rows
}
