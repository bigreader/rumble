<script setup lang="ts">
import { ref } from 'vue'
import { addPlayers, offerSeats } from '@/store'

const name = ref('')
const warning = ref('')

function add(names: string[]) {
  const { added, duplicates } = addPlayers(names)
  warning.value = duplicates.length ? `Already added: ${duplicates.join(', ')}` : ''
  offerSeats(added)
  return added.length > 0
}

function submit() {
  if (add([name.value])) name.value = ''
}

// Pasting a list (one per line, or comma-separated) adds everyone at once.
function onPaste(event: ClipboardEvent) {
  const names = (event.clipboardData?.getData('text') ?? '').split(/[\n\r,;\t]+/)
  if (names.filter((n) => n.trim()).length < 2) return
  event.preventDefault()
  add(names)
}
</script>

<template>
  <form @submit.prevent="submit">
    <div class="input-group">
      <input
        v-model="name"
        class="form-control"
        placeholder="Player name"
        aria-label="Player name"
        autocomplete="off"
        enterkeyhint="done"
        @paste="onPaste"
      />
      <button type="submit" class="btn-solid theme-primary" :disabled="!name.trim()">Add</button>
    </div>
    <p v-if="warning" class="form-text fg-warning mb-0" role="alert">{{ warning }}</p>
  </form>
</template>
