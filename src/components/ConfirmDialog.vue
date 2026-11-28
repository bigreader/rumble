<script setup lang="ts">
import { ref, watch } from 'vue'
import { pendingConfirm } from '@/confirm'

const dialog = ref<HTMLDialogElement>()

watch(pendingConfirm, (request) => {
  if (request && !dialog.value?.open) dialog.value?.showModal()
  if (!request && dialog.value?.open) dialog.value.close()
})

function answer(ok: boolean) {
  const request = pendingConfirm.value
  pendingConfirm.value = null
  request?.resolve(ok)
}
</script>

<template>
  <dialog ref="dialog" class="dialog dialog-instant" @cancel="answer(false)">
    <template v-if="pendingConfirm">
      <div class="dialog-header">
        <h2 class="dialog-title fs-lg">{{ pendingConfirm.title }}</h2>
      </div>
      <div class="dialog-body">
        <p class="mb-0">{{ pendingConfirm.message }}</p>
      </div>
      <div class="dialog-footer">
        <button type="button" class="btn-outline theme-secondary" autofocus @click="answer(false)">
          {{ pendingConfirm.cancelLabel ?? 'Cancel' }}
        </button>
        <button
          type="button"
          :class="['btn-solid', pendingConfirm.danger ? 'theme-danger' : 'theme-primary']"
          @click="answer(true)"
        >
          {{ pendingConfirm.confirmLabel }}
        </button>
      </div>
    </template>
  </dialog>
</template>
