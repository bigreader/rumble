<script setup lang="ts">
import { ref, useId } from 'vue'

/** `text` shows a labelled button instead of the ⋮ icon. */
defineProps<{ label: string; text?: string }>()

const id = useId()
const button = ref<HTMLButtonElement>()
const menu = ref<HTMLElement>()

function close() {
  menu.value?.hidePopover()
}

// Position the menu under the button, right-aligned, flipping up if it won't fit.
function onBeforeToggle(event: Event) {
  if ((event as ToggleEvent).newState !== 'open' || !button.value || !menu.value) return
  const rect = button.value.getBoundingClientRect()
  Object.assign(menu.value.style, {
    top: `${rect.bottom + 4}px`,
    bottom: 'auto',
    right: `${window.innerWidth - rect.right}px`,
  })
}

function onToggle(event: Event) {
  if ((event as ToggleEvent).newState !== 'open') {
    window.removeEventListener('scroll', close, { capture: true })
    return
  }
  if (!button.value || !menu.value) return
  const rect = button.value.getBoundingClientRect()
  if (menu.value.getBoundingClientRect().bottom > window.innerHeight) {
    Object.assign(menu.value.style, {
      top: 'auto',
      bottom: `${window.innerHeight - rect.top + 4}px`,
    })
  }
  // A fixed menu would drift away from its button, so close it on scroll.
  window.addEventListener('scroll', close, { capture: true })
}

// Choosing an item closes the menu.
function onClick(event: MouseEvent) {
  if ((event.target as HTMLElement).closest('.menu-item')) close()
}
</script>

<template>
  <button
    ref="button"
    type="button"
    :class="text ? 'btn-text btn-sm' : 'btn-text btn-xs btn-icon'"
    :popovertarget="id"
    :aria-label="text ? undefined : label"
    :title="label"
  >
    <template v-if="text">{{ text }} ▾</template>
    <svg v-else viewBox="0 0 16 16" width="16" height="16" fill="currentColor" aria-hidden="true">
      <circle cx="8" cy="3" r="1.5" />
      <circle cx="8" cy="8" r="1.5" />
      <circle cx="8" cy="13" r="1.5" />
    </svg>
  </button>
  <div
    :id="id"
    ref="menu"
    popover
    class="menu"
    @beforetoggle="onBeforeToggle"
    @toggle="onToggle"
    @click="onClick"
  >
    <slot />
  </div>
</template>

<style scoped>
.menu {
  position: fixed;
  inset: auto;
  margin: 0;
}
.menu:popover-open {
  display: flex;
  opacity: 1;
  transform: none;
}
</style>
