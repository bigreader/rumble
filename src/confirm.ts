import { shallowRef } from 'vue'

export interface ConfirmRequest {
  title: string
  message: string
  confirmLabel: string
  cancelLabel?: string
  danger?: boolean
  resolve: (ok: boolean) => void
}

/** The question currently shown by <ConfirmDialog>, if any. */
export const pendingConfirm = shallowRef<ConfirmRequest | null>(null)

/** Ask the organizer to confirm something. Resolves to true if they confirmed. */
export function confirm(options: Omit<ConfirmRequest, 'resolve'>): Promise<boolean> {
  pendingConfirm.value?.resolve(false)
  return new Promise((resolve) => {
    pendingConfirm.value = { ...options, resolve }
  })
}
