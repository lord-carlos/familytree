import { ref } from 'vue'

export interface ConfirmOptions {
  title: string
  message: string
  confirmLabel: string
  cancelLabel: string
  danger?: boolean
}

const isOpen = ref(false)
const options = ref<ConfirmOptions | null>(null)
let resolver: ((confirmed: boolean) => void) | null = null

function confirmAction(opts: ConfirmOptions): Promise<boolean> {
  if (resolver) {
    resolver(false)
    resolver = null
  }
  options.value = opts
  isOpen.value = true
  return new Promise<boolean>((resolve) => {
    resolver = resolve
  })
}

function resolveConfirm(confirmed: boolean) {
  isOpen.value = false
  options.value = null
  if (resolver) {
    const resolve = resolver
    resolver = null
    resolve(confirmed)
  }
}

export function useConfirm() {
  return { isOpen, options, confirmAction, resolveConfirm }
}
