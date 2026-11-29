<script setup lang="ts">
import { currentRound, notice, state } from '@/store'
import BackupControls from './components/BackupControls.vue'
import ConfirmDialog from './components/ConfirmDialog.vue'
import PlayersPanel from './components/PlayersPanel.vue'
import RoundPanel from './components/RoundPanel.vue'
import SetupView from './components/SetupView.vue'

function dismissNotice() {
  notice.value = null
}
</script>

<template>
  <div class="container py-3">
    <header class="d-flex align-items-baseline gap-3 mb-3">
      <h1 class="fs-3xl fw-bold mb-0">Rumble</h1>
      <span v-if="currentRound" class="fg-3">
        {{
          currentRound.tiebreaker
            ? 'Tiebreaker'
            : `Round ${state.rounds.length} of ${state.plannedRounds}`
        }}
      </span>
    </header>

    <div v-if="notice" class="alert theme-info mb-3" role="status">
      <div class="flex-grow-1">{{ notice }}</div>
      <button type="button" class="btn-close" aria-label="Dismiss" @click="dismissNotice"></button>
    </div>

    <SetupView v-if="!currentRound" />
    <div v-else class="event">
      <RoundPanel />
      <PlayersPanel />
    </div>

    <BackupControls />
    <ConfirmDialog />
  </div>
</template>

<style scoped>
.event {
  display: grid;
  gap: 1.5rem;
  align-items: start;
}
@media (min-width: 992px) {
  .event {
    grid-template-columns: minmax(0, 1fr) 27rem;
  }
}
</style>

<style>
/* Shared: a subtle wiggle for the player picked up while rearranging. */
@keyframes wiggle {
  from {
    transform: rotate(-0.8deg);
  }
  to {
    transform: rotate(0.8deg);
  }
}
@media (prefers-reduced-motion: no-preference) {
  .wiggle {
    position: relative;
    z-index: 2;
    animation: wiggle 0.18s ease-in-out infinite alternate;
  }
}
</style>
