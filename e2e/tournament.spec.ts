import { test, expect, type Page } from '@playwright/test'

async function addPlayers(page: Page, names: string[]) {
  const input = page.getByPlaceholder('Player name')
  for (const name of names) {
    await input.fill(name)
    await input.press('Enter')
  }
}

test('runs a small tournament from start to finish', async ({ page }) => {
  await page.goto('/')
  await addPlayers(page, ['Ana', 'Ben', 'Cy', 'Dee', 'Eli', 'Fay', 'Gus', 'Hal', 'Ivy'])
  await expect(page.getByText('9 players → 3 tables (3, 3, 3)')).toBeVisible()

  await page.getByRole('button', { name: 'Pair round 1' }).click()
  const tables = page.locator('.table-card')
  await expect(tables).toHaveCount(3)
  const pairNext = page.getByRole('button', { name: 'Pair round 2' })
  await expect(pairNext).toBeDisabled()

  // Report the first player at each table as the winner.
  const winners: string[] = []
  for (const table of await tables.all()) {
    const first = table.locator('.player').first()
    winners.push((await first.locator('span').first().textContent())!.trim())
    await first.click()
  }
  await expect(page.getByText('3 of 3 tables reported')).toBeVisible()

  // Results survive a reload.
  await page.reload()
  await expect(page.getByText('3 of 3 tables reported')).toBeVisible()

  await pairNext.click()
  await expect(page.getByRole('heading', { name: 'Round 2' })).toBeVisible()
  // All round 1 winners share the top table.
  const topTable = tables.first()
  for (const name of winners) await expect(topTable).toContainText(name)

  // A late arrival can wait for the next round instead of playing now.
  const dialog = page.getByRole('dialog')
  await addPlayers(page, ['Jo'])
  await dialog.getByRole('button', { name: 'Wait for next round' }).click()
  await expect(page.locator('.table-card .player', { hasText: 'Jo' })).toHaveCount(0)
  await expect(page.getByText('Not playing this round')).toBeVisible()

  // The next latecomer can play now, together with whoever is waiting.
  await addPlayers(page, ['Kim'])
  await expect(dialog).toContainText('play with Jo')
  await dialog.getByRole('button', { name: 'Seat now' }).click()
  const newTable = page.locator('.table-card', { hasText: 'Kim' })
  await expect(newTable).toContainText('Jo')
  await expect(newTable).toContainText('2p')
  await expect(page.getByText('Not playing this round')).toHaveCount(0)

  // While rearranging, a player can be taken out of this round.
  await page.getByRole('button', { name: 'Rearrange' }).click()
  await page.locator('.table-card .player', { hasText: 'Kim' }).click()
  await page.getByRole('button', { name: 'Sit Kim out this round' }).click()
  await expect(page.locator('.table-card .player', { hasText: 'Kim' })).toHaveCount(0)
  await expect(page.getByText('Not playing this round')).toBeVisible()
})

test('pairs a tiebreaker table for players tied for first', async ({ page }) => {
  // 8 players after 3 rounds: Ana and Ben both 2-1, everyone else has fewer wins.
  const names = ['Ana', 'Ben', 'Cy', 'Dee', 'Eli', 'Fay', 'Gus', 'Hal']
  const table = (n: number, playerIds: string[], winnerId: string) => ({
    id: `r${n}`,
    number: n,
    playerIds,
    winnerId,
  })
  const tournament = {
    version: 1,
    plannedRounds: 3,
    players: names.map((name) => ({ id: name, name, dropped: false })),
    rounds: [
      {
        tables: [
          table(1, ['Ana', 'Cy', 'Eli', 'Gus'], 'Ana'),
          table(2, ['Ben', 'Dee', 'Fay', 'Hal'], 'Ben'),
        ],
      },
      {
        tables: [
          table(1, ['Ana', 'Ben', 'Dee', 'Eli'], 'Ana'),
          table(2, ['Cy', 'Fay', 'Gus', 'Hal'], 'Cy'),
        ],
      },
      {
        tables: [
          table(1, ['Ana', 'Ben', 'Cy', 'Fay'], 'Ben'),
          table(2, ['Dee', 'Eli', 'Gus', 'Hal'], 'Dee'),
        ],
      },
    ],
  }
  await page.goto('/')
  await page.evaluate(
    (data) => localStorage.setItem('rumble.tournament', JSON.stringify(data)),
    tournament,
  )
  await page.reload()

  await expect(page.getByText('Ana and Ben are tied for first')).toBeVisible()
  await page.getByRole('button', { name: 'Pair tiebreaker table' }).click()

  await expect(page.getByRole('heading', { name: 'Tiebreaker' })).toBeVisible()
  const tables = page.locator('.table-card')
  await expect(tables).toHaveCount(1)
  await expect(tables.locator('.player')).toHaveCount(2)
  await expect(tables).toContainText('Ana')
  await expect(tables).toContainText('Ben')
  await expect(page.getByText('Not playing this round')).toBeVisible()
  await expect(page.getByText("They'll be paired next round")).toHaveCount(0)

  // Reporting the tiebreaker settles first place.
  await tables.locator('.player', { hasText: 'Ben' }).click()
  await expect(page.getByRole('button', { name: 'Pair tiebreaker table' })).toHaveCount(0)
  await expect(page.locator('.players-panel tbody tr').first()).toContainText('Ben')
})

test('warns before seating would change the tiebreaker table', async ({ page }) => {
  // Ana and Dee tied for first; Cy and Eli dropped, so only Ben is left waiting.
  const tournament = {
    version: 1,
    plannedRounds: 1,
    players: ['Ana', 'Ben', 'Cy', 'Dee', 'Eli'].map((name) => ({
      id: name,
      name,
      dropped: name === 'Cy' || name === 'Eli',
    })),
    rounds: [
      {
        tables: [
          { id: 't1', number: 1, playerIds: ['Ana', 'Ben', 'Cy'], winnerId: 'Ana' },
          { id: 't2', number: 2, playerIds: ['Dee', 'Eli'], winnerId: 'Dee' },
        ],
      },
    ],
  }
  await page.goto('/')
  await page.evaluate(
    (data) => localStorage.setItem('rumble.tournament', JSON.stringify(data)),
    tournament,
  )
  await page.reload()
  await page.getByRole('button', { name: 'Pair tiebreaker table' }).click()

  // Seating Ben alone would join the tiebreaker table: warn, and keep him waiting on cancel.
  const dialog = page.getByRole('dialog')
  await page.getByRole('button', { name: 'Seat them now' }).click()
  await expect(dialog).toContainText('Change the tiebreaker?')
  await expect(dialog).toContainText('Table 1')
  await dialog.getByRole('button', { name: 'Keep waiting' }).click()
  await expect(page.locator('.table-card')).toHaveCount(1)
  await expect(page.locator('.table-card .player')).toHaveCount(2)

  // With a second latecomer they can play each other, so there's no warning.
  await page.getByPlaceholder('Player name').fill('Zoe')
  await page.getByPlaceholder('Player name').press('Enter')
  await expect(dialog).toContainText('play with Ben')
  await expect(dialog).not.toContainText('tiebreaker')
  await dialog.getByRole('button', { name: 'Seat now' }).click()
  await expect(page.locator('.table-card')).toHaveCount(2)
  await expect(page.locator('.table-card').first().locator('.player')).toHaveCount(2)
})

test('a table can end in a draw', async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => localStorage.clear())
  await page.reload()
  await addPlayers(page, ['Ana', 'Ben', 'Cy', 'Dee'])
  await page.getByRole('button', { name: 'Pair round 1' }).click()

  const table = page.locator('.table-card')
  await page.getByRole('button', { name: 'Actions for Table 1' }).click()
  await page.getByRole('button', { name: 'Mark as draw' }).click()
  await expect(table).toContainText('Draw')
  await expect(page.getByText('1 of 1 tables reported')).toBeVisible()

  // Everyone gets a draw: no win and no loss.
  const rows = page.locator('.players-panel tbody tr')
  for (const row of await rows.all()) await expect(row).toContainText('0-0-1')
  await expect(page.locator('.players-panel thead')).toContainText('W-L-D')

  // Clicking a player turns the draw into a win; clearing makes the table open again.
  await table.locator('.player', { hasText: 'Ana' }).click()
  await expect(table).not.toContainText('Draw')
  await expect(rows.first()).toContainText('1-0')
  await page.getByRole('button', { name: 'Actions for Table 1' }).click()
  await page.getByRole('button', { name: 'Clear result' }).click()
  await expect(page.getByText('0 of 1 tables reported')).toBeVisible()

  // A draw still completes the round.
  await page.getByRole('button', { name: 'Actions for Table 1' }).click()
  await page.getByRole('button', { name: 'Mark as draw' }).click()
  await page.getByRole('button', { name: 'Pair round 2' }).click()
  await expect(page.getByRole('heading', { name: 'Round 2' })).toBeVisible()
})

test('offers a champion table for the final round', async ({ page }) => {
  // 8 players before round 3 of 3: Ana, Ben and Cy lead with 1 win; normal pairing
  // (two tables of 4) can't seat just them.
  const names = ['Ana', 'Ben', 'Cy', 'Dee', 'Eli', 'Fay', 'Gus', 'Hal']
  const table = (n: number, playerIds: string[], winnerId: string | null, draw = false) => ({
    id: `r${n}${playerIds[0]}`,
    number: n,
    playerIds,
    winnerId,
    draw,
  })
  const tournament = {
    version: 1,
    plannedRounds: 3,
    players: names.map((name) => ({ id: name, name, dropped: false })),
    rounds: [
      {
        tables: [
          table(1, ['Ana', 'Cy', 'Eli', 'Gus'], 'Ana'),
          table(2, ['Ben', 'Dee', 'Fay', 'Hal'], 'Ben'),
        ],
      },
      {
        tables: [
          table(1, ['Ana', 'Ben', 'Dee', 'Eli'], null, true),
          table(2, ['Cy', 'Fay', 'Gus', 'Hal'], 'Cy'),
        ],
      },
    ],
  }
  await page.goto('/')
  await page.evaluate(
    (data) => localStorage.setItem('rumble.tournament', JSON.stringify(data)),
    tournament,
  )
  await page.reload()

  await expect(page.getByText('Ana, Ben and Cy lead with 1 win')).toBeVisible()
  await expect(page.getByText('tables of 3, 2')).toBeVisible()
  await page.getByRole('button', { name: 'Pair champion table' }).click()

  await expect(page.getByRole('heading', { name: 'Round 3' })).toBeVisible()
  const champion = page.locator('.table-card').first()
  await expect(champion.locator('.player')).toHaveCount(3)
  for (const name of ['Ana', 'Ben', 'Cy']) await expect(champion).toContainText(name)
  await expect(page.locator('.table-card')).toHaveCount(3)
})

test('debug menu picks random winners for open tables', async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => localStorage.clear())
  await page.reload()
  await addPlayers(page, ['Ana', 'Ben', 'Cy', 'Dee', 'Eli', 'Fay', 'Gus'])
  await page.getByRole('button', { name: 'Pair round 1' }).click()

  // Report one table by hand; the debug tool should leave it alone.
  const first = page.locator('.table-card').first()
  const chosen = (await first.locator('.player span').first().textContent())!.trim()
  await first.locator('.player').first().click()

  await page.getByRole('button', { name: 'Debug' }).click()
  await page.getByRole('button', { name: 'Pick random winners for open tables' }).click()
  await expect(page.getByText('2 of 2 tables reported')).toBeVisible()
  await expect(first.locator('.winner')).toContainText(chosen)

  await page.getByRole('button', { name: 'Debug' }).click()
  await expect(
    page.getByRole('button', { name: 'Pick random winners for open tables' }),
  ).toBeDisabled()
})

test('restarting deletes every round and pairs a new round 1', async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => localStorage.clear())
  await page.reload()
  await addPlayers(page, ['Ana', 'Ben', 'Cy', 'Dee', 'Eli', 'Fay', 'Gus', 'Hal'])
  await page.getByRole('button', { name: 'Pair round 1' }).click()
  for (const table of await page.locator('.table-card').all()) {
    await table.locator('.player').first().click()
  }
  await page.getByRole('button', { name: 'Pair round 2' }).click()
  await expect(page.getByRole('heading', { name: 'Round 2' })).toBeVisible()

  await page.getByRole('button', { name: 'More round actions' }).click()
  await page.getByRole('button', { name: 'Restart tournament' }).click()
  await expect(page.getByRole('dialog')).toContainText('all 2 rounds')
  await page.getByRole('dialog').getByRole('button', { name: 'Restart' }).click()

  await expect(page.getByRole('heading', { name: 'Round 1' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Round 2', exact: true })).toHaveCount(0)
  await expect(page.locator('.table-card')).toHaveCount(2)
  await expect(page.getByText('0 of 2 tables reported')).toBeVisible()
  for (const row of await page.locator('.players-panel tbody tr').all()) {
    await expect(row).toContainText('0-0')
  }
})
