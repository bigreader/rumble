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
