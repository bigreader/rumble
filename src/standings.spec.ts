import { describe, expect, it } from 'vitest'
import { computeStandings } from './standings'
import type { Player, Round } from './types'

const players = (...names: string[]): Player[] =>
  names.map((name) => ({ id: name, name, dropped: false }))

const round = (...tables: [string[], string | null][]): Round => ({
  tables: tables.map(([playerIds, winnerId], i) => ({
    id: `t${i}`,
    number: i + 1,
    playerIds,
    winnerId,
  })),
})

const byName = (rows: ReturnType<typeof computeStandings>) =>
  Object.fromEntries(rows.map((r) => [r.player.name, r]))

describe('computeStandings', () => {
  it('ranks by wins first', () => {
    const rows = computeStandings(players('a', 'b', 'c', 'd'), [round([['a', 'b', 'c', 'd'], 'c'])])
    expect(rows[0]!.player.name).toBe('c')
    expect(rows[0]!.rank).toBe(1)
  })

  it('gives table-size points per game', () => {
    const rows = byName(
      computeStandings(players('a', 'b', 'c', 'd', 'e', 'f', 'g'), [
        round([['a', 'b', 'c', 'd'], 'a'], [['e', 'f', 'g'], 'e']),
      ]),
    )
    expect(rows.a!.points).toBe(9)
    expect(rows.b!.points).toBe(-3)
    expect(rows.e!.points).toBe(8)
    expect(rows.f!.points).toBe(-4)
  })

  it('gives ±6 at a table of 2 and adds points across games', () => {
    const rows = byName(
      computeStandings(players('a', 'b', 'c'), [
        round([['a', 'b'], 'a']),
        round([['a', 'b', 'c'], 'b']),
      ]),
    )
    expect(rows.a!.points).toBe(6 - 4)
    expect(rows.b!.points).toBe(-6 + 8)
    expect(rows.c!.points).toBe(-4)
  })

  it('uses opponents’ win rate with a 25% floor', () => {
    // Round 1: a wins a 4-table, e wins a 4-table. Round 2: a, e, b, f together; a wins.
    const rows = byName(
      computeStandings(players('a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'), [
        round([['a', 'b', 'c', 'd'], 'a'], [['e', 'f', 'g', 'h'], 'e']),
        round([['a', 'e', 'b', 'f'], 'a'], [['c', 'd', 'g', 'h'], 'c']),
      ]),
    )
    // Win rates: a 2/2, e 1/2, c 1/2, everyone else 0 (floored to 0.25).
    // b faced a, c, d, then a, e, f.
    expect(rows.b!.opponentWinRate).toBeCloseTo((1 + 0.5 + 0.25 + 1 + 0.5 + 0.25) / 6)
    // d faced a, b, c, then c, g, h.
    expect(rows.d!.opponentWinRate).toBeCloseTo((1 + 0.25 + 0.5 + 0.5 + 0.25 + 0.25) / 6)
  })

  it('breaks ties by opponents’ win rate, then table-size points', () => {
    const list = computeStandings(players('a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'), [
      round([['a', 'b', 'c', 'd'], 'a'], [['e', 'f', 'g', 'h'], 'e']),
      round([['a', 'e', 'b', 'f'], 'a'], [['c', 'd', 'g', 'h'], 'c']),
    ])
    const zeroWins = list.filter((r) => r.wins === 0)
    // b faced the 2-0 player twice (58%); d and f both come to 46%, and every other
    // tiebreaker is equal too, so they share a rank; g and h faced the weakest tables.
    expect(zeroWins[0]!.player.name).toBe('b')
    expect(zeroWins[1]!.rank).toBe(zeroWins[2]!.rank)
    expect(
      zeroWins
        .slice(1, 3)
        .map((r) => r.player.name)
        .sort(),
    ).toEqual(['d', 'f'])
    expect(zeroWins[3]!.rank).toBeGreaterThan(zeroWins[2]!.rank)
    for (let i = 1; i < list.length; i++) {
      const [prev, row] = [list[i - 1]!, list[i]!]
      if (prev.wins === row.wins) {
        expect(prev.opponentWinRate!).toBeGreaterThanOrEqual(row.opponentWinRate! - 1e-9)
      }
    }
  })

  it('uses table size when opponents’ win rate is tied', () => {
    // a won at a table of 4, e won at a table of 3; all opponents are 0-win (25%).
    const rows = computeStandings(players('a', 'b', 'c', 'd', 'e', 'f', 'g'), [
      round([['a', 'b', 'c', 'd'], 'a'], [['e', 'f', 'g'], 'e']),
    ])
    expect(rows.map((r) => r.player.name).slice(0, 2)).toEqual(['a', 'e'])
    expect(rows[0]!.rank).toBe(1)
    expect(rows[1]!.rank).toBe(2)
  })

  it('shares a rank only when every tiebreaker is equal', () => {
    const rows = computeStandings(players('a', 'b', 'c', 'd', 'x'), [
      round([['a', 'b', 'c', 'd'], 'a']),
    ])
    const r = byName(rows)
    expect(r.b!.rank).toBe(r.c!.rank)
    expect(r.c!.rank).toBe(r.d!.rank)
    // x hasn't played: no opponents' win rate, ranked after everyone who has.
    expect(r.x!.opponentWinRate).toBeNull()
    expect(rows.at(-1)!.player.name).toBe('x')
  })

  it('counts a draw as a game with no win, no loss and no points', () => {
    // Round 1: a beats b. Round 2: a, b and c draw.
    const rows = byName(
      computeStandings(players('a', 'b', 'c'), [
        round([['a', 'b'], 'a']),
        {
          tables: [{ id: 't', number: 1, playerIds: ['a', 'b', 'c'], winnerId: null, draw: true }],
        },
      ]),
    )
    expect(rows.a).toMatchObject({ wins: 1, played: 2, draws: 1, points: 6 })
    expect(rows.b).toMatchObject({ wins: 0, played: 2, draws: 1, points: -6 })
    expect(rows.c).toMatchObject({ wins: 0, played: 1, draws: 1, points: 0 })
    // c's opponents: a (1 win in 2 games = 50%) and b (0%, floored to 25%).
    expect(rows.c!.opponentWinRate).toBeCloseTo((0.5 + 0.25) / 2)
    // a's opponents: b, then b (25% floor) and c (0 wins, floored to 25%).
    expect(rows.a!.opponentWinRate).toBeCloseTo(0.25)
  })

  it('ignores tables that have not reported', () => {
    const rows = byName(computeStandings(players('a', 'b', 'c'), [round([['a', 'b', 'c'], null])]))
    expect(rows.a!.played).toBe(0)
    expect(rows.a!.opponentWinRate).toBeNull()
  })
})
