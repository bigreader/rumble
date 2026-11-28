<script setup lang="ts">
import { setPlannedRounds, state } from '@/store'
</script>

<template>
  <div class="input-group round-count">
    <button
      type="button"
      class="btn-outline theme-secondary"
      aria-label="Fewer rounds"
      :disabled="state.plannedRounds <= Math.max(1, state.rounds.length)"
      @click="setPlannedRounds(state.plannedRounds - 1)"
    >
      −
    </button>
    <span class="input-group-text">
      {{ state.plannedRounds }} {{ state.plannedRounds === 1 ? 'round' : 'rounds' }}
    </span>
    <button
      type="button"
      class="btn-outline theme-secondary"
      aria-label="More rounds"
      @click="setPlannedRounds(state.plannedRounds + 1)"
    >
      +
    </button>
  </div>
</template>

<style scoped>
.round-count {
  width: auto;
}
</style>
