export interface Player {
  id: string
  name: string
  dropped: boolean
}

export interface Table {
  id: string
  /** Stable display number; doesn't change when other tables are added or removed. */
  number: number
  playerIds: string[]
  winnerId: string | null
  /**
   * The table ended without a winner. It counts as reported, but not in the standings:
   * nobody gets a win, a loss, or tiebreaker credit.
   */
  draw?: boolean
}

/** A table is done once it has a winner or is marked as a draw. */
export function isReported(table: Table) {
  return !!table.winnerId || !!table.draw
}

export interface Round {
  tables: Table[]
  /** A single table for players tied for first, after the planned rounds. */
  tiebreaker?: boolean
}

export interface Tournament {
  version: 1
  players: Player[]
  rounds: Round[]
  plannedRounds: number
}
