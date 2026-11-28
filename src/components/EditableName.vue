<script setup lang="ts">
import { nextTick, ref } from 'vue'
import { renamePlayer } from '@/store'

const props = defineProps<{ playerId: string; name: string }>()

const editing = ref(false)
const draft = ref('')
const invalid = ref(false)
const input = ref<HTMLInputElement>()

async function start() {
  draft.value = props.name
  invalid.value = false
  editing.value = true
  await nextTick()
  input.value?.focus()
  input.value?.select()
}

function save() {
  if (!editing.value) return
  if (draft.value.trim() === props.name || renamePlayer(props.playerId, draft.value)) {
    editing.value = false
  } else {
    // Empty, or another player already has this name.
    invalid.value = true
  }
}

// Clicking away saves if it can, otherwise keeps the old name.
function finish() {
  save()
  editing.value = false
}

defineExpose({ start })
</script>

<template>
  <input
    v-if="editing"
    ref="input"
    v-model="draft"
    class="form-control form-control-sm"
    :class="{ 'is-invalid': invalid }"
    aria-label="Player name"
    @keydown.enter.prevent="save"
    @keydown.esc="editing = false"
    @blur="finish"
  />
  <button v-else type="button" class="name" title="Click to rename" @click="start">
    {{ name }}
  </button>
</template>

<style scoped>
.name {
  padding: 0;
  font: inherit;
  color: inherit;
  text-align: start;
  background: none;
  border: 0;
  cursor: text;
}
.name:hover {
  text-decoration: underline dotted;
}
</style>
