import { useAuth } from './useAuth'

function safeFilenamePart(name: string): string {
  const cleaned = name.trim().replace(/[^a-zA-Z0-9-_]+/g, '-').replace(/^-+|-+$/g, '')
  return cleaned || 'family-tree'
}

function triggerDownload(url: string, filename: string) {
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
}

async function exportTreeJson(name: string): Promise<void> {
  const { apiFetch } = useAuth()
  const res = await apiFetch('/api/tree')
  if (!res.ok) throw new Error('Failed to fetch tree')
  const data = await res.json()
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  try {
    triggerDownload(url, `${safeFilenamePart(name)}.json`)
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
}

async function exportTreeImage(name: string): Promise<void> {
  const target = document.querySelector('#FamilyChart') as HTMLElement | null
  if (!target) throw new Error('Chart not found')
  const { toPng } = await import('html-to-image')
  const dataUrl = await toPng(target, {
    backgroundColor: '#F7F3EB',
    pixelRatio: 2,
    filter: (node) => {
      if (!(node instanceof HTMLElement)) return true
      return !node.classList.contains('f3-form-cont')
        && !node.classList.contains('f3-nav-cont')
    },
  })
  triggerDownload(dataUrl, `${safeFilenamePart(name)}.png`)
}

export function useTreeExport() {
  return { exportTreeJson, exportTreeImage }
}
