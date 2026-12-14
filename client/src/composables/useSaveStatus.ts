import { ref } from 'vue'

export type SaveState = 'idle' | 'saving' | 'saved' | 'error'

const saveState = ref<SaveState>('idle')
let resetTimer: ReturnType<typeof setTimeout> | null = null

function clearResetTimer() {
  if (resetTimer !== null) {
    clearTimeout(resetTimer)
    resetTimer = null
  }
}

function setSaveState(state: SaveState) {
  clearResetTimer()
  saveState.value = state
  if (state === 'saved' || state === 'error') {
    resetTimer = setTimeout(() => {
      if (saveState.value === state) saveState.value = 'idle'
    }, state === 'saved' ? 2000 : 4000)
  }
}

export function useSaveStatus() {
  return { saveState, setSaveState }
}
