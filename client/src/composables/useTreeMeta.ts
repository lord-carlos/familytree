import { ref } from 'vue'
import { useAuth } from './useAuth'

const treeName = ref('')

async function fetchTreeName(): Promise<void> {
  const { apiFetch } = useAuth()
  const res = await apiFetch('/api/tree-meta')
  if (!res.ok) throw new Error('Failed to fetch tree name')
  const data = await res.json() as { name?: string }
  if (typeof data.name === 'string') treeName.value = data.name
}

async function renameTree(name: string): Promise<void> {
  const { apiFetch } = useAuth()
  const res = await apiFetch('/api/tree-name', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name }),
  })
  if (!res.ok) throw new Error('Failed to rename tree')
  const data = await res.json() as { name?: string }
  if (typeof data.name === 'string') treeName.value = data.name
}

function setTreeName(name: string) {
  treeName.value = name
}

export function useTreeMeta() {
  return { treeName, fetchTreeName, renameTree, setTreeName }
}
