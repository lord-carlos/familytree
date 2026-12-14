import { ref, watch } from 'vue'
import { useSSE } from './useSSE'
import { useAuth } from './useAuth'

const isLockedByOther = ref(false)
const isEditing = ref(false)
const HEARTBEAT_INTERVAL = 60 * 1000

let heartbeatTimer: ReturnType<typeof setInterval> | null = null

function stopHeartbeat() {
  if (heartbeatTimer !== null) {
    clearInterval(heartbeatTimer)
    heartbeatTimer = null
  }
}

function startHeartbeat() {
  stopHeartbeat()
  heartbeatTimer = setInterval(async () => {
    const { clientId } = useSSE()
    if (!clientId.value) return
    const { apiFetch } = useAuth()
    try {
      const res = await apiFetch('/api/lock/heartbeat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clientId: clientId.value }),
      })
      if (res.status === 404) {
        isEditing.value = false
      }
    } catch {
      // network failure; keep editing and retry next interval
    }
  }, HEARTBEAT_INTERVAL)
}

watch(isEditing, (editing) => {
  if (editing) startHeartbeat()
  else stopHeartbeat()
})

async function acquireLock(): Promise<boolean> {
  const { clientId } = useSSE()
  const { apiFetch } = useAuth()
  if (!clientId.value) return false
  try {
    const res = await apiFetch('/api/lock', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ clientId: clientId.value }),
    })
    if (res.ok) {
      isEditing.value = true
      return true
    }
  } catch {
    // network failure
  }
  return false
}

async function releaseLock(): Promise<boolean> {
  const { clientId } = useSSE()
  const { apiFetch } = useAuth()
  if (!clientId.value) {
    isEditing.value = false
    return true
  }
  try {
    const res = await apiFetch(`/api/lock?clientId=${clientId.value}`, {
      method: 'DELETE',
    })
    if (res.ok || res.status === 404) {
      isEditing.value = false
      return true
    }
  } catch {
    // network failure
  }
  return false
}

function resetLockState() {
  isEditing.value = false
  isLockedByOther.value = false
}

export function useEditLock() {
  return { isLockedByOther, isEditing, acquireLock, releaseLock, resetLockState }
}
