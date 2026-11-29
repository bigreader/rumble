# Rumble

A small, local-only tournament organizer for casual 4-player free-for-all events. The
organizer adds players, pairs them into tables, clicks each table's winner, and pairs the next
round Swiss-style. It's built for the organizer only: players never see it.

There's no backend, account, or network connection. Everything runs in the browser and is
saved in its localStorage.

## Running it

```sh
npm install
npm run dev        # http://localhost:5173
```

`npm run build` type-checks and builds a static site into `dist/`. You can serve it with
`npm run preview` or any static file server.

## Using Rumble

### Setup

- **Add players** by typing a name and pressing Enter. To add many at once, paste a list (one
  per line, or separated by commas, semicolons or tabs). Duplicate names (case-insensitive)
  are rejected.
- **Add test players**: "Add [8] test players" adds Player 1, Player 2, and so on, skipping
  any names already in use.
- **Rename** a player by clicking their name. **Remove** them with ×.
- **Rounds**: set the planned number of rounds (default 3). The preview line shows how the
  players will be split, e.g. "13 players → 4 tables (4, 3, 3, 3)".
- **Pair round 1** starts the event. It needs at least 2 players.

### During a round

- **Report winners**: click a player on a table card to mark them as that table's winner. Click
  them again to clear it. Each table card shows its size ("4p") and whether it's still
  Playing or Reported. Players show their wins coming into this round, and the winner gets a
  badge with their new total.
- **Draws**: a table's ⋮ menu has **Mark as draw** and **Clear result**. A drawn table counts
  as reported, so the round can finish. Each player gets a draw, which is a game played with
  no win and no loss, shown as a third number in their record (e.g. "1-0-1"). Draws lower
  win rates, so they affect **Opp**, and give 0 **Pts**. For pairing, its players count as
  having met. Clicking a player on a drawn table makes them the winner instead.
- **Pair the next round**: **Pair round N** is enabled once every table has reported. After
  the planned rounds it becomes **Pair extra round**, which also raises the planned count.
- **Past rounds** have tabs at the top. Winners there can still be corrected. This updates
  the standings, but not pairings that have already been made.

### Rearranging

**Rearrange** switches the round into editing mode. Clicking a player picks them up. Then:

- Click another player to **swap** their seats.
- Click **Move here** on a table, or **+ Move to a new table**.
- Click **Sit [name] out this round** under **Not playing this round** to sit them out. That area
  appears while a seated player is picked up, even if nobody is waiting yet.
- **Re-pair open tables** re-pairs everyone at tables that haven't reported, plus anyone
  waiting.

The ⋮ menu next to **Rearrange** has two more actions, both with confirmation:

- **Delete this round** removes the current round's pairings and results. Players are kept.
  Deleting round 1 returns to setup.
- **Restart tournament** deletes every round and result, then pairs a fresh round 1 with the
  same players. Dropped players stay dropped.

Tables that have reported are locked while rearranging, so a result can't be lost by
accident. Clear the result first to change one of those tables.

### Players and standings

The side panel shows each player's rank, **Record** (wins-losses; once anyone has a draw the header becomes **W-L-D**), and the two tiebreaker
columns, **Opp** and **Pts** (see [Standings](#standings)). After the final round it's titled
"Final standings" and highlights first place. Rounds a player sat out don't count as losses.

The ⋮ menu on each row has:

- **Rename**.
- **Drop**, with confirmation. The player leaves their table if it hasn't reported yet, and
  isn't paired in later rounds. Their results are kept.
- **Bring back**, for dropped players.
- **Show past opponents**, a testing aid for checking how well pairing avoids repeat
  opponents. Everyone the player has sat with in earlier rounds is marked "met" (or
  "met 2×"), in the list and on the table cards. A summary says how many different players
  they've met, and how many of those are at their table this round. Choose it again, or
  press × on the summary, to turn it off.
- **Delete**, only for dropped players who have never played.

### Latecomers and the waiting list

When a player is added or brought back while tables are still playing, Rumble asks
**"Seat [name] now?"**:

- **Wait for next round** (the default, focused button): the player sits out this round.
  That means no game and no win. They're paired normally in the next round.
- **Seat now**: anyone already waiting is seated together with them first, so latecomers play
  each other. A lone player takes the smallest open seat, or, if every table still playing is
  full, gets a new table made by moving one player from each of up to two of those tables. A
  banner says who moved where.

If the round is already fully reported, new players just wait, with no prompt.

Waiting players are listed under **Not playing this round**. **Seat them (together) now**
seats them later using the same rules. They can also be placed by hand in Rearrange mode.

If dropping a player leaves only one person at their table, that person is moved to another
table, joining waiting players first if there are any.

### Champion table

Before the last planned round, if 3 or 4 players share the most wins, Rumble offers
**Pair champion table** next to the normal **Pair round N**. The final round then seats exactly
those leaders at one table, and everyone else is paired as usual. The banner shows the
resulting table sizes, which can include a 2-player table.

The winner of that table finishes alone in first. The other leaders stay level, and nobody
else can reach their total. The only exception is a draw, in which case the tiebreaker
table below still applies.

It's only offered when the normal pairing wouldn't already seat the leaders together, and
when it leaves no single player unpaired. Choosing **Pair round N** uses exactly the normal
pairing that was checked.

### Tiebreaker table

If two or more players share the most wins after the final round, **Pair tiebreaker table**
appears. It adds a round, labelled "Tiebreaker", with a single table of exactly those players,
however many there are. Everyone else sits it out, though they can be seated by hand. The
tiebreaker's winner gets an extra win, which settles first place.

Seating a single waiting player during a tiebreaker would mean adding them to the tiebreaker
table, or moving a tiebreaker player to a new table with them. In that case Rumble warns first,
naming the affected table and players. Two or more waiting players get a table of their own,
so there's no warning.

### Backups

The footer has **Download** and **Restore** links for a backup file (JSON; restoring asks first),
and **New tournament** (clears everything, with confirmation).

### Debug menu

The footer's **Debug** menu has testing aids. **Pick random winners for open tables** gives
every unreported table in the current round a random winner. Tables that have already reported
are left alone.

## How pairing works

The code is in [src/pairing.ts](src/pairing.ts).

**Table sizes.** As many tables of 4 as possible, then 3s. Tables of 2 are used only when
nothing else works, which is exactly 2 or 5 players. Nobody is left alone with a bye.

**Choosing tables.** In order of priority, each strictly more important than the next:

1. **Wins**: players with the same number of wins sit together, with the top tables
   numbered first. When a win group doesn't fill its tables evenly, the closest players by
   wins fill the gap.
2. **Fewest repeat opponents** among arrangements that are equally good on wins.
3. **Small-table rotation**: seats at tables of 3 or 2 are easier to win, so they go to
   players who've had the fewest of them so far.

Round 1 has no history, so it's a random split.

**Method.** Local search: start from players sorted by wins, swap pairs of players between
tables while that lowers the cost, and repeat from 50 random starting orders, keeping the best
result. A 40-player round takes a few tens of milliseconds.

**Mid-round seating** (`seatPlayer`) only ever touches tables that haven't reported.

## Standings

The code is in [src/standings.ts](src/standings.ts). Only reported tables count.

Players are ranked by **wins**, then:

1. **Opp** (strength of schedule): the average win rate of everyone they've sat with. Each
   opponent counts once per game, and anyone below 25% counts as 25%. Draws count as games
   without a win. Shown to one decimal place, so the displayed order always matches the
   ranking.
2. **Pts** (table-size points): each game gives 12 for a win, minus 12 ÷ table size. A win at
   a table of 4 is +9 and a loss −3; at a table of 3, +8 and −4; at a table of 2, +6 and −6.
   That's 12 × wins above expected, so smaller tables count for less. Tables of 5 or 7 (only
   possible by rearranging) give fractional points, shown to one decimal place. A draw is 0.

Players tied on all three share a rank. Players who haven't played a reported game show "–"
for Opp and rank after everyone else with the same wins.

## Data and reliability

The tournament is saved to localStorage under `rumble.tournament` after every change.

- **Unreadable data**: if saved data can't be read on load, it's copied to
  `rumble.tournament.unreadable.<timestamp>` instead of being overwritten, and a new
  tournament starts.
- **Replaced tournaments**: starting a new tournament, restarting one, or restoring a backup
  first copies the current one to `rumble.tournament.previous`. There's no button for this; recover it from
  the browser's developer tools if needed.
- **Multiple tabs**: tabs open on the app stay in sync, so an old tab never overwrites newer
  results.
- **Failed saves**: if saving fails (e.g. storage is full or blocked), a banner warns the
  organizer to download a backup.
- **Saved format**: plain JSON, version 1 (see [src/types.ts](src/types.ts)). Restored
  backups get a basic shape check.

Data lives in one browser on one device. Use the **Download** link in the footer to move it or keep a copy.

## Project structure

```text
src/
  types.ts           Saved data: Tournament, Player, Round, Table
  pairing.ts         Table sizes, Swiss pairing, mid-round seating (pure functions)
  standings.ts       Ranking and tiebreakers (pure function)
  store.ts           Reactive state, saving, and every action the UI calls
  confirm.ts         Promise-based confirm() used with <ConfirmDialog>
  App.vue            Layout: setup screen, or round panel + players panel
  components/
    SetupView.vue        Player list and round count before round 1
    RoundPanel.vue       Round tabs, actions, tables, rearrange mode, waiting list
    TableCard.vue        One table: players, winner, move targets
    PlayersPanel.vue     Standings table with ⋮ menus
    PlayerAddForm.vue    Name input with paste-a-list support
    EditableName.vue     Click-to-rename name
    ActionMenu.vue       ⋮ menu (native popover, Bootstrap menu styles)
    RoundCountInput.vue  − N rounds + control
    ConfirmDialog.vue    Modal for confirm()
    BackupControls.vue   Download / restore / new tournament
  *.spec.ts          Vitest unit tests
e2e/                 Playwright end-to-end tests
```

The stack is Vue 3 single-file components with TypeScript and Vite. Styling uses Bootstrap 6
(`6.0.0-alpha.2`), compiled CSS only, plus small scoped styles. Bootstrap's JavaScript isn't
used, and no other runtime dependencies are added.

## Development

```sh
npm run dev          # dev server with hot reload
npm run build        # type-check + production build
npm run test:unit    # Vitest: pairing and standings (watch mode; add `run` for a single pass)
npm run test:e2e     # Playwright: full tournament flow and tiebreaker
npm run format       # Prettier
```

For end-to-end tests, run `npx playwright install` once first. Outside CI, Playwright opens
visible browsers against the dev server. To run headless against a production build, use
`npm run build && CI=1 npm run test:e2e -- --project=chromium`.

Pairing is randomized, so the unit tests check properties (sizes, grouping, best-possible
repeat counts) rather than exact tables.

## Known limitations

- **Only winners are recorded**, not 2nd–4th place, so tiebreakers are based on wins and
  table sizes only.
- **No undo**. Destructive actions ask for confirmation, and **Delete this round** can undo a
  pairing, but there's no general undo history.
- **No head-to-head or random final tiebreaker**: players tied on wins, Opp and Pts share a
  rank.
- **Bootstrap 6 is an alpha release.** The app only uses its compiled CSS, so swapping it out
  would be confined to class names.
