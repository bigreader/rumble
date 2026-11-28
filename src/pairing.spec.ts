import { describe, expect, it } from 'vitest'
import {
  buildHistory,
  pairPlayers,
  pairWithChampionTable,
  seatPlayer,
  tableSizes,
  type History,
} from './pairing'
import type { Round, Table } from './types'

const ids = (count: number) => Array.from({ length: count }, (_, i) => `p${i}`)

/** Build a round where the first player at each table won. */
function roundOf(tables: string[][]): Round {
  return {
    tables: tables.map((playerIds, i) => ({
      id: `t${i}`,
      number: i + 1,
      playerIds,
      winnerId: playerIds[0]!,
    })),
  }
}

/** Total number of times players at the same table have already met. */
function repeats(tables: string[][], history: History) {
  let total = 0
  for (const t of tables) {
    for (let i = 0; i < t.length; i++) {
      for (let j = i + 1; j < t.length; j++) {
        const [a, b] = [t[i]!, t[j]!].sort()
        total += history.met.get(`${a}|${b}`) ?? 0
      }
    }
  }
  return total
}

describe('tableSizes', () => {
  it('prefers 4s, then 3s, and never leaves anyone alone', () => {
    expect(tableSizes(0)).toEqual([])
    expect(tableSizes(1)).toEqual([])
    expect(tableSizes(2)).toEqual([2])
    expect(tableSizes(5)).toEqual([3, 2])
    expect(tableSizes(6)).toEqual([3, 3])
    expect(tableSizes(9)).toEqual([3, 3, 3])
    expect(tableSizes(13)).toEqual([4, 3, 3, 3])
  })

  it('only uses tables of 2 for 2 or 5 players', () => {
    for (let n = 2; n <= 60; n++) {
      const sizes = tableSizes(n)
      expect(sizes.reduce((a, b) => a + b, 0)).toBe(n)
      expect(sizes.every((s) => s >= 2 && s <= 4)).toBe(true)
      expect(sizes.includes(2)).toBe(n === 2 || n === 5)
      // As few 3s as possible: one per player short of a multiple of 4.
      if (n >= 6) expect(sizes.filter((s) => s === 3).length).toBe((4 - (n % 4)) % 4)
    }
  })
})

describe('pairPlayers', () => {
  it('seats everyone exactly once with the expected table sizes', () => {
    for (let n = 2; n <= 40; n++) {
      const players = ids(n)
      const rounds: Round[] = []
      for (let r = 0; r < 3; r++) {
        const tables = pairPlayers(players, buildHistory(rounds))
        const seated = tables.flat()
        expect(seated).toHaveLength(n)
        expect(new Set(seated).size).toBe(n)
        expect(tables.map((t) => t.length).sort()).toEqual(tableSizes(n).sort())
        rounds.push(roundOf(tables))
      }
    }
  })

  it('groups players by wins, top tables first', () => {
    for (let n = 6; n <= 30; n++) {
      const players = ids(n)
      const rounds: Round[] = []
      for (let r = 0; r < 4; r++) {
        const history = buildHistory(rounds)
        const tables = pairPlayers(players, history)
        const wins = (id: string) => history.wins.get(id) ?? 0
        for (let k = 0; k + 1 < tables.length; k++) {
          const lowestHere = Math.min(...tables[k]!.map(wins))
          const highestNext = Math.max(...tables[k + 1]!.map(wins))
          expect(highestNext).toBeLessThanOrEqual(lowestHere + 1)
        }
        rounds.push(roundOf(tables))
      }
    }
  })

  it('puts all round 1 winners together and minimizes repeat opponents', () => {
    const players = ids(12)
    const round1 = pairPlayers(players, buildHistory([]))
    const history = buildHistory([roundOf(round1)])
    const round2 = pairPlayers(players, history)

    const winners = round1.map((t) => t[0]!)
    expect(round2[0]).toEqual(expect.arrayContaining(winners))
    // The 4th seat at the top table has always met one winner, and the 8 remaining
    // players come from three tables of 3, so 3 repeats is the best possible.
    expect(repeats(round2, history)).toBe(3)
  })

  it('avoids repeats entirely when wins allow it', () => {
    // 16 players, nobody has won yet but round 1 happened: a fresh mix is possible.
    const players = ids(16)
    const round1 = pairPlayers(players, buildHistory([]))
    const history = buildHistory([
      {
        tables: round1.map((playerIds, i) => ({
          id: `t${i}`,
          number: i + 1,
          playerIds,
          winnerId: null,
        })),
      },
    ])
    expect(repeats(pairPlayers(players, history), history)).toBe(0)
  })
})

describe('pairWithChampionTable', () => {
  const withWins = (wins: Record<string, number>): History => ({
    wins: new Map(Object.entries(wins)),
    met: new Map(),
    smallSeats: new Map(),
  })

  it('seats exactly the leaders together and pairs everyone else', () => {
    const players = ids(8)
    const tables = pairWithChampionTable(players, withWins({ p0: 2, p1: 2, p2: 2, p3: 1 }))!
    expect([...tables[0]!].sort()).toEqual(['p0', 'p1', 'p2'])
    expect(
      tables
        .slice(1)
        .map((t) => t.length)
        .sort(),
    ).toEqual([2, 3])
    expect(tables.flat().sort()).toEqual([...players].sort())
  })

  it('works with 4 leaders', () => {
    const tables = pairWithChampionTable(ids(10), withWins({ p0: 1, p1: 1, p2: 1, p3: 1 }))!
    expect([...tables[0]!].sort()).toEqual(['p0', 'p1', 'p2', 'p3'])
  })

  it('is not offered for 2 or 5+ leaders, or when one player would be left over', () => {
    expect(pairWithChampionTable(ids(8), withWins({ p0: 1, p1: 1 }))).toBeNull()
    expect(
      pairWithChampionTable(ids(8), withWins({ p0: 1, p1: 1, p2: 1, p3: 1, p4: 1 })),
    ).toBeNull()
    expect(pairWithChampionTable(ids(5), withWins({ p0: 1, p1: 1, p2: 1, p3: 1 }))).toBeNull()
  })
})

describe('small table rotation', () => {
  it('counts a drawn table as having met, with no wins', () => {
    const history = buildHistory([
      { tables: [{ id: 't', number: 1, playerIds: ['a', 'b', 'c'], winnerId: null, draw: true }] },
    ])
    expect(history.met.get('a|b')).toBe(1)
    expect(history.wins.size).toBe(0)
    expect(history.smallSeats.get('a')).toBe(1)
  })

  it('counts small seats from past rounds', () => {
    const history = buildHistory([
      roundOf([
        ['a', 'b', 'c', 'd'],
        ['e', 'f', 'g'],
        ['h', 'i'],
      ]),
    ])
    expect(history.smallSeats.get('a')).toBeUndefined()
    expect(history.smallSeats.get('e')).toBe(1)
    expect(history.smallSeats.get('h')).toBe(2)
  })

  it('gives 3-player seats to people who have had fewer of them', () => {
    // 7 players, so one table of 3. Wins and past opponents are all equal.
    const history: History = {
      wins: new Map(),
      met: new Map(),
      smallSeats: new Map([
        ['p0', 1],
        ['p1', 1],
        ['p2', 1],
      ]),
    }
    for (let attempt = 0; attempt < 20; attempt++) {
      const tables = pairPlayers(ids(7), history)
      const small = tables.find((t) => t.length === 3)!
      expect(small).not.toContain('p0')
      expect(small).not.toContain('p1')
      expect(small).not.toContain('p2')
    }
  })

  it('never lets rotation outweigh avoiding repeat opponents', () => {
    // Round 1 was 4 + 3. With 7 players again, the best repeat count is 3 (see below);
    // rotation must not trade a repeat for a fairer small table.
    const players = ids(7)
    const history = buildHistory([
      {
        tables: [
          { id: 't1', number: 1, playerIds: players.slice(0, 4), winnerId: null },
          { id: 't2', number: 2, playerIds: players.slice(4), winnerId: null },
        ],
      },
    ])
    expect(repeats(pairPlayers(players, history), history)).toBe(3)
  })
})

describe('seatPlayer', () => {
  let nextNumber = 1
  const table = (playerIds: string[], winnerId: string | null = null): Table => ({
    id: `t${nextNumber}`,
    number: nextNumber++,
    playerIds,
    winnerId,
  })
  const seat = (tables: Table[]) =>
    seatPlayer('new', tables, buildHistory([]), (playerIds) => {
      const t = table(playerIds)
      tables.push(t)
      return t
    })
  const sizes = (tables: Table[]) => tables.map((t) => t.playerIds.length)

  it('joins the smallest open table', () => {
    const tables = [table(['a', 'b', 'c', 'd']), table(['e', 'f']), table(['g', 'h', 'i'])]
    expect(seat(tables)).toMatchObject({ kind: 'joined', table: tables[1] })
    expect(sizes(tables)).toEqual([4, 3, 3])
  })

  it('forms a new table of 3 when every open table is full', () => {
    const tables = [table(['a', 'b', 'c', 'd']), table(['e', 'f', 'g', 'h'])]
    const result = seat(tables)
    expect(result.kind).toBe('newTable')
    expect(sizes(tables)).toEqual([3, 3, 3])
  })

  it('makes a table of 2 when only one open table can give up a player', () => {
    const tables = [table(['a', 'b', 'c', 'd'], 'a'), table(['e', 'f', 'g', 'h'])]
    seat(tables)
    expect(sizes(tables)).toEqual([4, 3, 2])
  })

  it('seats waiting players together before touching tables in progress', () => {
    const tables = [table(['a', 'b', 'c']), table(['d', 'e', 'f', 'g'])]
    const result = seatPlayer(
      'new',
      tables,
      buildHistory([]),
      (playerIds) => {
        const t = table(playerIds)
        tables.push(t)
        return t
      },
      ['w1', 'w2', 'w3', 'w4'],
    )
    expect(result.kind).toBe('newTable')
    expect(sizes(tables)).toEqual([3, 4, 4])
    expect(tables[2]!.playerIds[0]).toBe('new')
  })

  it('never touches reported tables, and waits when all have reported', () => {
    const tables = [table(['a', 'b', 'c'], 'a')]
    expect(seat(tables)).toEqual({ kind: 'unseated' })
    expect(sizes(tables)).toEqual([3])
  })
})
