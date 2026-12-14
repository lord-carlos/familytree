import { ref } from 'vue'
import { useAuth } from './useAuth'

const clientId = ref<string | null>(null)
const isConnected = ref(false)
const hasConnected = ref(false)
const connectionFailed = ref(false)
const events = new EventTarget()

let es: EventSource | null = null

function connect() {
  if (es) return

  es = new EventSource('/api/events')

  es.onopen = () => {
    console.log('[SSE] connection opened')
  }

  es.onmessage = (e) => {
    const data = JSON.parse(e.data)
    console.log(`[SSE] event: ${data.type}`, data)
    if (data.type === 'welcome') {
      clientId.value = data.clientId
      isConnected.value = true
      hasConnected.value = true
      connectionFailed.value = false
      console.log(`[SSE] assigned clientId: ${data.clientId.slice(0,8)}, locked: ${data.locked}`)
      if (data.locked) {
        events.dispatchEvent(new CustomEvent('locked'))
      } else {
        events.dispatchEvent(new CustomEvent('unlocked'))
      }
    } else {
      events.dispatchEvent(new CustomEvent(data.type, { detail: data }))
    }
  }

  es.onerror = () => {
    console.log(`[SSE] error (readyState: ${es?.readyState})`)
    isConnected.value = false
    connectionFailed.value = true
    if (es?.readyState === EventSource.CLOSED) {
      es = null
      const { isAuthenticated } = useAuth()
      if (isAuthenticated.value) {
        setTimeout(() => {
          if (isAuthenticated.value) connect()
        }, 3000)
      }
    }
  }
}

function disconnect() {
  if (es) {
    es.close()
    es = null
  }
  isConnected.value = false
  hasConnected.value = false
  connectionFailed.value = false
  clientId.value = null
}

export function useSSE() {
  return { clientId, isConnected, hasConnected, connectionFailed, events, connect, disconnect }
}
