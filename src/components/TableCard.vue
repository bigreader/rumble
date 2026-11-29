<script setup lang="ts">
import { computed } from 'vue'
import { playerName } from '@/store'
import { isReported, type Table } from '@/types'
import ActionMenu from './ActionMenu.vue'

const props = defineProps<{
  table: Table
  /** Rearranging seats instead of reporting winners. */
  arranging: boolean
  /** Player picked for a swap or move, if any. */
  selectedId: string | null
  /** Each player's wins coming into this round. */
  wins: Map<string, number>
  /** Player whose past opponents are highlighted, and how often each was met before. */
  highlightedId: string | null
  met: Map<string, number>
}>()

const emit = defineEmits<{ player: [playerId: string]; moveHere: []; draw: []; clear: [] }>()

const size = computed(() => props.table.playerIds.length)
const reported = computed(() => isReported(props.table))
// Reported tables are left alone while rearranging, so results can't be lost by accident.
const locked = computed(() => props.arranging && reported.value)
// The picked-up player can move to this table, or swap with anyone at it.
const canMoveHere = computed(
  () =>
    props.arranging &&
    !locked.value &&
    !!props.selectedId &&
    !props.table.playerIds.includes(props.selectedId),
)

function winsLabel(id: string, add = 0) {
  const wins = (props.wins.get(id) ?? 0) + add
  return wins === 0 ? '' : wins === 1 ? '1 win' : `${wins} wins`
}
</script>

<template>
  <section class="card table-card" :class="{ reported, locked }">
    <header class="card-header d-flex align-items-center gap-2">
      <h3 class="fs-md fw-semibold mb-0">Table {{ table.number }}</h3>
      <span
        class="badge badge-subtle"
        :class="size < 3 || size > 4 ? 'theme-warning' : 'theme-secondary'"
        :title="size < 3 || size > 4 ? 'Unusual table size' : undefined"
      >
        {{ size }}p
      </span>
      <span v-if="table.draw" class="badge badge-subtle theme-warning ms-auto">Draw</span>
      <span v-else-if="reported" class="badge theme-success ms-auto">Reported</span>
      <span v-else class="badge badge-subtle theme-secondary ms-auto">Playing</span>
      <ActionMenu v-if="!arranging" :label="`Actions for Table ${table.number}`">
        <button v-if="!table.draw" type="button" class="menu-item" @click="emit('draw')">
          Mark as draw
        </button>
        <button v-if="reported" type="button" class="menu-item" @click="emit('clear')">
          Clear result
        </button>
      </ActionMenu>
    </header>

    <div class="list-group list-group-flush">
      <button
        v-for="id in table.playerIds"
        :key="id"
        type="button"
        class="list-group-item list-group-item-action player"
        :class="{
          'theme-success winner': !arranging && id === table.winnerId,
          other: !arranging && reported && id !== table.winnerId,
          'theme-primary selected wiggle': arranging && id === selectedId,
          'theme-primary swap-target': canMoveHere,
          'highlight-player': id === highlightedId,
          'highlight-met': met.has(id),
        }"
        :disabled="locked"
        :aria-pressed="arranging ? id === selectedId : id === table.winnerId"
        @click="emit('player', id)"
      >
        <span class="flex-grow-1">
          {{ canMoveHere ? `Swap with ${playerName(id)}` : playerName(id) }}
        </span>
        <span v-if="met.has(id)" class="badge badge-subtle theme-warning">
          {{ met.get(id)! > 1 ? `met ${met.get(id)}×` : 'met' }}
        </span>
        <span v-if="id === table.winnerId" class="badge theme-success">{{ winsLabel(id, 1) }}</span>
        <span v-else class="fs-sm fg-3">{{ winsLabel(id) }}</span>
      </button>
    </div>

    <div v-if="canMoveHere" class="card-footer">
      <button type="button" class="btn-subtle theme-primary w-100" @click="emit('moveHere')">
        Move {{ playerName(selectedId!) }} here
      </button>
    </div>
    <div v-else-if="locked" class="card-footer fs-sm fg-3">
      Reported. Clear the result to change this table.
    </div>
  </section>
</template>

<style scoped>
.card-header {
  flex-direction: row;
  align-items: center;
}

.player {
  display: flex;
  gap: 0.5rem;
  align-items: center;
  min-height: 3rem;
}

.highlight-player {
  box-shadow: inset 4px 0 0 var(--bs-primary-bg);
}
.highlight-met {
  box-shadow: inset 4px 0 0 var(--bs-warning-bg);
}
.winner {
  font-weight: 600;
  background-color: var(--bs-theme-bg-subtle);
}

.other {
  color: var(--bs-fg-3);
}

.selected {
  font-weight: 600;
  background-color: var(--bs-theme-bg-subtle);
  outline: 2px solid var(--bs-theme-border);
  outline-offset: -2px;
}

.reported {
  border-color: var(--bs-success-border);
}

.locked {
  opacity: 0.6;
}
</style>
