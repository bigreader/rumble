<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { buildHistory } from '@/pairing'
import { confirm } from '@/confirm'
import {
  deleteCurrentRound,
  movePlayer,
  championTableOption,
  highlightedPlayerId,
  opponentCounts,
  pairNextRound,
  pairTiebreaker,
  playerName,
  repairUnreported,
  restartTournament,
  roundComplete,
  setDraw,
  setWinner,
  state,
  swapPlayers,
  tiedLeaders,
  seatWaitingPlayersSafely,
  unseatPlayer,
  waitingPlayers,
} from '@/store'
import { isReported, type Round, type Table } from '@/types'
import ActionMenu from './ActionMenu.vue'
import TableCard from './TableCard.vue'

const viewIndex = ref(state.rounds.length - 1)
const arranging = ref(false)
const selectedId = ref<string | null>(null)

// Jump to the newest round whenever rounds are added or removed.
watch(
  () => state.rounds.length,
  (count) => {
    viewIndex.value = count - 1
    stopArranging()
  },
)

const round = computed(() => state.rounds[viewIndex.value] ?? state.rounds.at(-1)!)
const roundNumber = computed(() => state.rounds.indexOf(round.value) + 1)
const isCurrent = computed(() => roundNumber.value === state.rounds.length)
const tables = computed(() => [...round.value.tables].sort((a, b) => a.number - b.number))
const winsBefore = computed(() => buildHistory(state.rounds.slice(0, roundNumber.value - 1)).wins)
// Highlighted player's opponents from rounds before the one being viewed.
const metBefore = computed(() =>
  highlightedPlayerId.value
    ? opponentCounts(highlightedPlayerId.value, state.rounds.slice(0, roundNumber.value - 1))
    : new Map<string, number>(),
)
const reportedCount = computed(() => round.value.tables.filter(isReported).length)
const roundLabel = (r: Round, index: number) => (r.tiebreaker ? 'Tiebreaker' : `Round ${index + 1}`)
const tiedNames = computed(() => {
  const names = tiedLeaders.value.map((p) => p.name)
  return `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`
})
const championSummary = computed(() => {
  const option = championTableOption.value
  if (!option) return ''
  const names = option.leaders.map(playerName)
  const wins = option.wins === 1 ? '1 win' : `${option.wins} wins`
  return `${names.slice(0, -1).join(', ')} and ${names.at(-1)} lead with ${wins}.`
})
const isFinalRound = computed(() => state.rounds.length >= state.plannedRounds)

function viewRound(index: number) {
  viewIndex.value = index
  stopArranging()
}

function stopArranging() {
  arranging.value = false
  selectedId.value = null
}

function onPlayer(table: Table, playerId: string) {
  if (!arranging.value) {
    // Click the winner; click them again to clear.
    setWinner(table, table.winnerId === playerId ? null : playerId)
    return
  }
  onArrangePick(playerId, table)
}

function onArrangePick(playerId: string, table: Table | null) {
  const selected = selectedId.value
  if (!selected || selected === playerId) {
    selectedId.value = selected === playerId ? null : playerId
    return
  }
  const selectedTable = round.value.tables.find((t) => t.playerIds.includes(selected)) ?? null
  if (selectedTable === table) {
    // Same table (or both waiting): just pick the other player instead.
    selectedId.value = playerId
    return
  }
  swapPlayers(selected, playerId)
  selectedId.value = null
}

const selectedIsSeated = computed(
  () =>
    !!selectedId.value && round.value.tables.some((t) => t.playerIds.includes(selectedId.value!)),
)

function sitOutSelected() {
  if (!selectedId.value) return
  unseatPlayer(selectedId.value)
  selectedId.value = null
}

function moveSelected(table: Table | null) {
  if (!selectedId.value) return
  movePlayer(selectedId.value, table)
  selectedId.value = null
}

async function repair() {
  const ok = await confirm({
    title: 'Re-pair open tables?',
    message:
      'Everyone at a table without a reported winner will be paired again. Reported tables stay as they are.',
    confirmLabel: 'Re-pair',
  })
  if (ok) {
    repairUnreported()
    stopArranging()
  }
}

async function removeRound() {
  const ok = await confirm({
    title: `Delete round ${state.rounds.length}?`,
    message:
      reportedCount.value > 0
        ? `This removes the round's pairings and ${reportedCount.value} reported result(s). Players are kept.`
        : "This removes the round's pairings. Players are kept.",
    confirmLabel: 'Delete round',
    danger: true,
  })
  if (ok) deleteCurrentRound()
}

async function restart() {
  const rounds = state.rounds.length
  const ok = await confirm({
    title: 'Restart the tournament?',
    message: `This deletes ${rounds === 1 ? 'the round' : `all ${rounds} rounds`} and every result, then pairs a new round 1. Players are kept.`,
    confirmLabel: 'Restart',
    danger: true,
  })
  if (ok) {
    restartTournament()
    stopArranging()
  }
}
</script>

<template>
  <section class="round-panel">
    <nav v-if="state.rounds.length > 1" class="nav nav-pills mb-3" aria-label="Rounds">
      <button
        v-for="(r, i) in state.rounds"
        :key="i"
        type="button"
        class="nav-link"
        :class="{ active: i === roundNumber - 1 }"
        @click="viewRound(i)"
      >
        {{ roundLabel(r, i) }}
      </button>
    </nav>

    <div class="d-flex align-items-center gap-2 flex-wrap mb-3">
      <div class="me-auto">
        <h2 class="fs-2xl mb-0">{{ roundLabel(round, roundNumber - 1) }}</h2>
        <p class="fg-3 mb-0">{{ reportedCount }} of {{ round.tables.length }} tables reported</p>
      </div>
      <template v-if="isCurrent">
        <ActionMenu v-if="!arranging" label="More round actions">
          <button type="button" class="menu-item theme-danger" @click="removeRound">
            Delete this round
          </button>
          <button type="button" class="menu-item theme-danger" @click="restart">
            Restart tournament
          </button>
        </ActionMenu>
        <button
          v-if="!arranging"
          type="button"
          class="btn-outline theme-secondary"
          @click="arranging = true"
        >
          Rearrange
        </button>
        <button
          v-if="!arranging"
          type="button"
          :class="[roundComplete && !isFinalRound ? 'btn-solid' : 'btn-outline', 'theme-primary']"
          :disabled="!roundComplete"
          :title="roundComplete ? undefined : 'Report every table first'"
          @click="pairNextRound(championTableOption?.normal)"
        >
          {{ isFinalRound ? 'Pair extra round' : `Pair round ${roundNumber + 1}` }}
        </button>
        <button
          v-if="!arranging && championTableOption"
          type="button"
          class="btn-solid theme-primary"
          @click="pairNextRound(championTableOption.champion)"
        >
          Pair champion table
        </button>
        <button
          v-if="!arranging && roundComplete && isFinalRound && tiedLeaders.length"
          type="button"
          class="btn-solid theme-primary"
          :title="`One table for ${tiedNames}; nobody else plays`"
          @click="pairTiebreaker"
        >
          Pair tiebreaker table
        </button>
      </template>
    </div>

    <div v-if="arranging" class="alert theme-primary mb-3">
      <div class="flex-grow-1">
        <p class="mb-2">
          <strong>Rearranging.</strong>
          {{
            selectedId
              ? 'Click another player to swap seats, or click a “Move here” button to move them.'
              : 'Click a player to pick them up.'
          }}
        </p>
        <div class="d-flex gap-2 flex-wrap">
          <button type="button" class="btn-solid theme-primary btn-sm" @click="stopArranging">
            Done
          </button>
          <button type="button" class="btn-outline theme-primary btn-sm" @click="repair">
            Re-pair open tables
          </button>
        </div>
      </div>
    </div>
    <p v-else-if="isCurrent && !roundComplete" class="fg-3">
      Click a player to mark them as the winner of their table.
    </p>
    <div v-else-if="isCurrent && championTableOption" class="alert theme-info mb-3">
      <div>
        {{ championSummary }} For the final round you can seat just them at a
        <strong>champion table</strong>: its winner finishes alone in first (unless it's a draw).
        Everyone else is paired as usual, at tables of
        {{
          championTableOption.champion
            .slice(1)
            .map((t) => t.length)
            .join(', ') || 'none'
        }}. Or, you can pair the final round as normal; there may not be a conclusive victor at the
        end.
      </div>
    </div>
    <div v-else-if="isCurrent && isFinalRound" class="alert theme-success mb-3">
      <template v-if="tiedLeaders.length">
        {{ tiedNames }} are tied for first. Pair a tiebreaker table to settle it, or go by the
        tiebreakers in the players list.
      </template>
      <template v-else>
        All {{ state.plannedRounds }} rounds are done. Final standings are in the players list.
      </template>
    </div>
    <p v-else-if="!isCurrent" class="fg-3">
      Past round. You can still correct winners here; it updates the standings but not later
      pairings.
    </p>

    <div class="tables">
      <TableCard
        v-for="table in tables"
        :key="table.id"
        :table="table"
        :arranging="arranging"
        :selected-id="selectedId"
        :wins="winsBefore"
        :highlighted-id="highlightedPlayerId"
        :met="metBefore"
        @player="onPlayer(table, $event)"
        @move-here="moveSelected(table)"
        @draw="setDraw(table)"
        @clear="setWinner(table, null)"
      />
      <button
        v-if="arranging && selectedId"
        type="button"
        class="btn-outline theme-primary new-table"
        @click="moveSelected(null)"
      >
        + Move to a new table
      </button>
    </div>

    <div
      v-if="isCurrent && (waitingPlayers.length || (arranging && selectedIsSeated))"
      class="mt-3 waiting"
    >
      <h3 class="fs-md fw-semibold">Not playing this round</h3>
      <div class="d-flex gap-2 flex-wrap">
        <button
          v-for="player in waitingPlayers"
          :key="player.id"
          type="button"
          :class="[
            'btn-sm',
            arranging && player.id === selectedId
              ? 'btn-solid wiggle'
              : arranging && selectedIsSeated
                ? 'btn-subtle'
                : 'btn-outline',
            arranging ? 'theme-primary' : 'theme-secondary',
          ]"
          :disabled="!arranging"
          @click="onArrangePick(player.id, null)"
        >
          {{ arranging && selectedIsSeated ? `Swap with ${player.name}` : player.name }}
        </button>
        <button
          v-if="arranging && selectedIsSeated"
          type="button"
          class="btn-subtle theme-primary btn-sm"
          @click="sitOutSelected"
        >
          Sit {{ playerName(selectedId!) }} out this round
        </button>
      </div>
      <div v-if="waitingPlayers.length" class="d-flex align-items-center gap-2 flex-wrap mt-2">
        <span v-if="!round.tiebreaker" class="fs-sm fg-3">They'll be paired next round.</span>
        <button
          v-if="!arranging && !roundComplete"
          type="button"
          class="btn-subtle theme-primary btn-sm"
          @click="seatWaitingPlayersSafely"
        >
          Seat {{ waitingPlayers.length === 1 ? 'them' : 'them together' }} now
        </button>
      </div>
    </div>
  </section>
</template>

<style scoped>
.tables {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(15rem, 1fr));
  gap: 1rem;
  align-items: start;
}

.new-table {
  min-height: 8rem;
  border-style: dashed;
}
</style>
