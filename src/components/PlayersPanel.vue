<script setup lang="ts">
import { computed } from 'vue'
import { confirm } from '@/confirm'
import {
  activePlayers,
  currentRound,
  dropPlayer,
  hasPlayed,
  highlightedPlayerId,
  offerSeats,
  opponentCounts,
  playerName,
  reinstatePlayer,
  removePlayer,
  roundComplete,
  standings,
  state,
  type Standing,
} from '@/store'
import { isReported } from '@/types'
import ActionMenu from './ActionMenu.vue'
import EditableName from './EditableName.vue'
import PlayerAddForm from './PlayerAddForm.vue'
import RoundCountInput from './RoundCountInput.vue'

function percent(rate: number | null) {
  // One decimal, so the order always matches what's shown.
  return rate === null ? '–' : `${(rate * 100).toFixed(1)}%`
}

// Whole numbers normally; tables of 5 or 7 (only by rearranging) give fractions.
function signed(value: number) {
  const rounded = Math.round(value * 10) / 10
  if (rounded === 0) return '0'
  const digits = Number.isInteger(rounded) ? 0 : 1
  return `${rounded > 0 ? '+' : '−'}${Math.abs(rounded).toFixed(digits)}`
}

// Lets the menu's "Rename" start editing the name in that row.
const nameEditors: Record<string, InstanceType<typeof EditableName> | null> = {}

// Past opponents of the highlighted player, in rounds before the current one.
const metBefore = computed(() =>
  highlightedPlayerId.value
    ? opponentCounts(highlightedPlayerId.value, state.rounds.slice(0, -1))
    : new Map<string, number>(),
)

const highlightSummary = computed(() => {
  const id = highlightedPlayerId.value
  if (!id) return ''
  const name = playerName(id)
  const met = metBefore.value.size
  const before = state.rounds.length > 1 ? 'before this round' : 'yet'
  let text = `${name} has met ${met} ${met === 1 ? 'player' : 'players'} ${before}.`
  const table = currentRound.value?.tables.find((t) => t.playerIds.includes(id))
  if (table) {
    const repeats = table.playerIds.filter((other) => metBefore.value.has(other)).length
    text += repeats
      ? ` ${repeats} of them ${repeats === 1 ? 'is' : 'are'} at their table this round.`
      : ' Their table this round is all new opponents.'
  }
  return text
})

function toggleHighlight(playerId: string) {
  highlightedPlayerId.value = highlightedPlayerId.value === playerId ? null : playerId
}

function metLabel(count: number) {
  return count > 1 ? `met ${count}×` : 'met'
}

// Players at a table in the current round that hasn't reported yet.
const stillPlaying = computed(
  () =>
    new Set(
      (currentRound.value?.tables ?? []).filter((t) => !isReported(t)).flatMap((t) => t.playerIds),
    ),
)

function recordNote({ player }: Standing) {
  if (player.dropped) return 'Dropped'
  if (stillPlaying.value.has(player.id)) return 'Still playing this round'
  return undefined
}

const anyDraws = computed(() => standings.value.some((row) => row.draws > 0))

const finished = computed(() => roundComplete.value && state.rounds.length >= state.plannedRounds)

function bringBack({ player }: Standing) {
  reinstatePlayer(player.id)
  offerSeats([player.id])
}

async function drop({ player }: Standing) {
  const ok = await confirm({
    title: `Drop ${player.name}?`,
    message:
      "They'll leave their table if it hasn't reported yet and won't be paired in later rounds. " +
      'Their results are kept, and you can bring them back later.',
    confirmLabel: 'Drop',
    danger: true,
  })
  if (ok) dropPlayer(player.id)
}
</script>

<template>
  <section class="card players-panel">
    <div class="card-body">
      <div class="d-flex align-items-center justify-content-between gap-2 flex-wrap">
        <h2 class="fs-xl mb-0">{{ finished ? 'Final standings' : 'Players' }}</h2>
        <span class="fg-3 fs-sm">{{ activePlayers.length }} playing</span>
      </div>
      <PlayerAddForm />
      <div v-if="highlightedPlayerId" class="alert theme-warning fs-sm py-2 px-3 mb-0 mt-3">
        <div class="flex-grow-1">{{ highlightSummary }}</div>
        <button
          type="button"
          class="btn-close"
          aria-label="Stop highlighting"
          @click="toggleHighlight(highlightedPlayerId)"
        ></button>
      </div>
    </div>

    <table class="table mb-0">
      <thead>
        <tr>
          <th scope="col" class="text-end">#</th>
          <th scope="col">Name</th>
          <th scope="col" class="text-end" title="Wins-losses, plus draws if any">
            {{ anyDraws ? 'W-L-D' : 'Record' }}
          </th>
          <th scope="col" class="text-end tiebreak" title="Opponents' average win rate">Opp</th>
          <th scope="col" class="text-end tiebreak" title="Tiebreaker points for table sizes">
            Pts
          </th>
          <th scope="col"><span class="visually-hidden">Actions</span></th>
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="row in standings"
          :key="row.player.id"
          :class="{
            dropped: row.player.dropped,
            champion: finished && row.rank === 1,
            'highlight-player': row.player.id === highlightedPlayerId,
            'highlight-met': metBefore.has(row.player.id),
          }"
        >
          <td class="text-end">{{ row.rank }}</td>
          <td>
            <EditableName
              :ref="(el) => (nameEditors[row.player.id] = el as InstanceType<typeof EditableName>)"
              :player-id="row.player.id"
              :name="row.player.name"
            />
            <span v-if="row.player.dropped" class="badge badge-subtle theme-secondary ms-2"
              >Dropped</span
            >
            <span v-if="metBefore.has(row.player.id)" class="badge badge-subtle theme-warning ms-2">
              {{ metLabel(metBefore.get(row.player.id)!) }}
            </span>
          </td>
          <td
            class="text-end fw-semibold text-nowrap"
            :class="{ 'record-dim': recordNote(row) }"
            :title="recordNote(row)"
          >
            {{ row.wins }}-{{ row.played - row.wins - row.draws
            }}<template v-if="row.draws">-{{ row.draws }}</template>
          </td>
          <td class="text-end tiebreak">{{ percent(row.opponentWinRate) }}</td>
          <td class="text-end tiebreak">{{ signed(row.points) }}</td>
          <td class="text-end">
            <ActionMenu :label="`Actions for ${row.player.name}`">
              <button type="button" class="menu-item" @click="nameEditors[row.player.id]?.start()">
                Rename
              </button>
              <button type="button" class="menu-item" @click="toggleHighlight(row.player.id)">
                {{
                  row.player.id === highlightedPlayerId
                    ? 'Hide past opponents'
                    : 'Show past opponents'
                }}
              </button>
              <button
                v-if="!row.player.dropped"
                type="button"
                class="menu-item theme-danger"
                @click="drop(row)"
              >
                Drop
              </button>
              <template v-else>
                <button type="button" class="menu-item" @click="bringBack(row)">Bring back</button>
                <button
                  v-if="!hasPlayed(row.player.id)"
                  type="button"
                  class="menu-item theme-danger"
                  @click="removePlayer(row.player.id)"
                >
                  Delete
                </button>
              </template>
            </ActionMenu>
          </td>
        </tr>
      </tbody>
    </table>

    <p class="fs-xs fg-3 px-3 py-2 mb-0">
      Standings are ordered by <strong>wins</strong>, then by <strong>Opp</strong>, the average win
      rate of faced opponents, then <strong>Pts</strong>, points per win/loss based on table size.
    </p>

    <p class="fs-xs fg-3 px-3 py-2 mb-0">
      Pairings are ordered by <strong>record</strong>, then by players who haven't faced each other
      before, then randomly.
    </p>

    <div class="card-footer d-flex align-items-center justify-content-between gap-2 flex-wrap">
      <span class="fs-sm fg-3">Planned length</span>
      <RoundCountInput />
    </div>
  </section>
</template>

<style scoped>
.table td,
.table th {
  vertical-align: middle;
}

.table td.tiebreak,
.table th.tiebreak {
  padding-inline: 0.25rem;
  font-size: var(--bs-font-size-sm);
  font-variant-numeric: tabular-nums;
}

.highlight-player td:first-child {
  box-shadow: inset 4px 0 0 var(--bs-primary-bg);
}

.highlight-met td:first-child {
  box-shadow: inset 4px 0 0 var(--bs-warning-bg);
}

.table td.record-dim {
  font-weight: normal;
  color: var(--bs-fg-3);
}
.dropped td {
  color: var(--bs-fg-3);
}

.champion td {
  background-color: var(--bs-success-bg-subtle);
}
</style>
