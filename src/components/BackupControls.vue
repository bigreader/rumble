<script setup lang="ts">
import { computed, ref } from 'vue'
import { confirm } from '@/confirm'
import {
  currentRound,
  exportTournament,
  isTournament,
  notice,
  pickRandomWinners,
  replaceTournament,
  resetTournament,
} from '@/store'
import { isReported } from '@/types'
import ActionMenu from './ActionMenu.vue'

const fileInput = ref<HTMLInputElement>()

const hasOpenTables = computed(
  () => !!currentRound.value?.tables.some((t) => !isReported(t) && t.playerIds.length),
)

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
    <p class="me-auto mb-0">
      Everything is saved in this browser. You can
      <button type="button" class="link" @click="download">download</button> or
      <button type="button" class="link" @click="fileInput?.click()">restore</button> a backup file.
    </p>
    <input ref="fileInput" type="file" accept=".json,application/json" hidden @change="restore" />
    <ActionMenu label="Debug tools" text="Debug">
      <button type="button" class="menu-item" :disabled="!hasOpenTables" @click="pickRandomWinners">
        Pick random winners for open tables
      </button>
    </ActionMenu>
    <button type="button" class="btn-text theme-danger btn-sm" @click="startOver">
      New tournament
    </button>
  </footer>
</template>

<style scoped>
.link {
  padding: 0;
  font: inherit;
  color: inherit;
  text-decoration: underline;
  background: none;
  border: 0;
  cursor: pointer;
}

.link:hover {
  color: var(--bs-fg-body);
}

.backup {
  padding-block: 1rem;
  margin-top: 2rem;
  border-top: 1px solid var(--bs-border-color);
}
</style>
