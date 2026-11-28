<script setup lang="ts">
import { confirm } from '@/confirm'
import { exportTournament, isTournament, notice, replaceTournament, resetTournament } from '@/store'

function download() {
  const blob = new Blob([exportTournament()], { type: 'application/json' })
  const stamp = new Date().toISOString().slice(0, 16).replace(/[T:]/g, '-')
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = `rumble-${stamp}.json`
  link.click()
  URL.revokeObjectURL(link.href)
}

async function restore(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  let data: unknown
  try {
    data = JSON.parse(await file.text())
  } catch {
    data = null
  }
  if (!isTournament(data)) {
    notice.value = `${file.name} isn't a Rumble backup, so nothing was changed.`
    return
  }
  const ok = await confirm({
    title: 'Restore backup?',
    message: `This replaces the current tournament with ${file.name} (${data.players.length} players, ${data.rounds.length} rounds).`,
    confirmLabel: 'Restore',
    danger: true,
  })
  if (ok) replaceTournament(data)
}

async function startOver() {
  const ok = await confirm({
    title: 'Start a new tournament?',
    message:
      'This clears all players and results. Download a backup first if you might need them again.',
    confirmLabel: 'Clear everything',
    danger: true,
  })
  if (ok) resetTournament()
}
</script>

<template>
  <footer class="backup d-flex align-items-center gap-2 flex-wrap fs-sm fg-3">
    <span class="me-auto">Everything is saved automatically in this browser.</span>
    <button type="button" class="btn-text btn-sm" @click="download">Download backup</button>
    <label class="btn-text btn-sm">
      Restore backup
      <input type="file" accept=".json,application/json" hidden @change="restore" />
    </label>
    <button type="button" class="btn-text theme-danger btn-sm" @click="startOver">
      New tournament
    </button>
  </footer>
</template>

<style scoped>
.backup {
  padding-block: 1rem;
  margin-top: 2rem;
  border-top: 1px solid var(--bs-border-color);
}
</style>
