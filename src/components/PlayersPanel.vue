<script setup lang="ts">
import { computed } from 'vue'
import { confirm } from '@/confirm'
import {
  activePlayers,
  dropPlayer,
  hasPlayed,
  offerSeats,
  reinstatePlayer,
  removePlayer,
  roundComplete,
  standings,
  state,
  type Standing,
} from '@/store'
import ActionMenu from './ActionMenu.vue'
import EditableName from './EditableName.vue'
import PlayerAddForm from './PlayerAddForm.vue'
import RoundCountInput from './RoundCountInput.vue'

function percent(rate: number | null) {
  // One decimal, so the order always matches what's shown.
  return rate === null ? '–' : `${(rate * 100).toFixed(1)}%`
}

function signed(value: number) {
  const rounded = Math.round(value * 100) / 100
  if (rounded === 0) return '0.00'
  return `${rounded > 0 ? '+' : '−'}${Math.abs(rounded).toFixed(2)}`
}

// Lets the menu's "Rename" start editing the name in that row.
const nameEditors: Record<string, InstanceType<typeof EditableName> | null> = {}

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
    </div>

    <table class="table mb-0">
      <thead>
        <tr>
          <th scope="col" class="text-end">#</th>
          <th scope="col">Name</th>
          <th scope="col" class="text-end" title="Wins and losses">Record</th>
          <th scope="col" class="text-end tiebreak" title="Opponents' average win rate">Opp</th>
          <th scope="col" class="text-end tiebreak" title="Wins above expected for table sizes">
            ±
          </th>
          <th scope="col"><span class="visually-hidden">Actions</span></th>
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="row in standings"
          :key="row.player.id"
          :class="{ dropped: row.player.dropped, champion: finished && row.rank === 1 }"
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
          </td>
          <td class="text-end fw-semibold text-nowrap">
            {{ row.wins }}-{{ row.played - row.wins }}
          </td>
          <td class="text-end tiebreak">{{ percent(row.opponentWinRate) }}</td>
          <td class="text-end tiebreak">{{ signed(row.aboveExpected) }}</td>
          <td class="text-end">
            <ActionMenu :label="`Actions for ${row.player.name}`">
              <button type="button" class="menu-item" @click="nameEditors[row.player.id]?.start()">
                Rename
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
      Ties are broken by <strong>Opp</strong>, the average win rate of everyone they've played
      against (counted as at least 25% each), then <strong>±</strong>, wins above what their table
      sizes would predict (a win at a table of 4 is +0.75, a loss −0.25).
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
.dropped td {
  color: var(--bs-fg-3);
}
.champion td {
  background-color: var(--bs-success-bg-subtle);
}
</style>
