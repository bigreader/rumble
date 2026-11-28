<script setup lang="ts">
import { computed, ref } from 'vue'
import { tableSizes } from '@/pairing'
import {
  activePlayers,
  addPlayers,
  pairNextRound,
  reinstatePlayer,
  removePlayer,
  state,
} from '@/store'
import EditableName from './EditableName.vue'
import PlayerAddForm from './PlayerAddForm.vue'
import RoundCountInput from './RoundCountInput.vue'

const count = computed(() => activePlayers.value.length)

const testCount = ref(10)

/** Add "Player 1", "Player 2", ... skipping names already in use. */
function addTestPlayers() {
  const taken = new Set(state.players.map((p) => p.name.toLowerCase()))
  const names: string[] = []
  for (let n = 1; names.length < testCount.value; n++) {
    if (!taken.has(`player ${n}`)) names.push(`Player ${n}`)
  }
  addPlayers(names)
}

const tablePreview = computed(() => {
  const sizes = tableSizes(count.value)
  if (!sizes.length) return 'Add at least 2 players to start.'
  const tables = sizes.length === 1 ? '1 table' : `${sizes.length} tables`
  return `${count.value} players → ${tables} (${sizes.join(', ')})`
})
</script>

<template>
  <div class="setup">
    <section class="card">
      <div class="card-body">
        <h2 class="fs-xl mb-0">
          Players
          <span class="badge badge-subtle theme-secondary">{{ count }}</span>
        </h2>
        <PlayerAddForm />
        <p class="form-text mt-0">
          Tip: paste a list of names (one per line or comma-separated) to add them all at once.
        </p>
        <form class="d-flex align-items-center gap-2 fs-sm" @submit.prevent="addTestPlayers">
          <button type="submit" class="btn-outline theme-secondary btn-sm">Add</button>
          <input
            v-model.number="testCount"
            type="number"
            min="1"
            max="128"
            required
            class="form-control form-control-sm test-count"
            aria-label="Number of test players"
          />
          <span class="fg-3">test players</span>
        </form>

        <ul v-if="state.players.length" class="list-unstyled d-flex flex-wrap gap-2 mb-0">
          <li
            v-for="player in state.players"
            :key="player.id"
            class="chip"
            :class="{ dropped: player.dropped }"
          >
            <EditableName :player-id="player.id" :name="player.name" />
            <button
              v-if="player.dropped"
              type="button"
              class="btn-text theme-primary btn-xs"
              @click="reinstatePlayer(player.id)"
            >
              Bring back
            </button>
            <button
              type="button"
              class="chip-dismiss"
              :aria-label="`Remove ${player.name}`"
              @click="removePlayer(player.id)"
            >
              <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                <path
                  d="M4.646 4.646a.5.5 0 0 1 .708 0L8 7.293l2.646-2.647a.5.5 0 0 1 .708.708L8.707 8l2.647 2.646a.5.5 0 0 1-.708.708L8 8.707l-2.646 2.647a.5.5 0 0 1-.708-.708L7.293 8 4.646 5.354a.5.5 0 0 1 0-.708"
                />
              </svg>
            </button>
          </li>
        </ul>
      </div>
    </section>

    <section class="card">
      <div class="card-body">
        <div class="d-flex align-items-center justify-content-between gap-3 flex-wrap">
          <h2 class="fs-xl mb-0">Rounds</h2>
          <RoundCountInput />
        </div>
        <p class="fg-3 mb-0">{{ tablePreview }}</p>
        <button
          type="button"
          class="btn-solid theme-primary btn-lg w-100"
          :disabled="count < 2"
          @click="pairNextRound()"
        >
          Pair round 1
        </button>
      </div>
    </section>
  </div>
</template>

<style scoped>
.setup {
  display: grid;
  gap: 1rem;
  max-width: 40rem;
  margin-inline: auto;
}

.test-count {
  width: 4.5rem;
}

.chip {
  --bs-chip-height: 2.25rem;
  --bs-chip-font-size: 1rem;
  --bs-chip-dismiss-size: 1.25rem;
}

.dropped :deep(.name) {
  color: var(--bs-fg-3);
  text-decoration: line-through;
}
</style>
