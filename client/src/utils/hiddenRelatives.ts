export interface PersonLike {
  id: string
  data?: Record<string, unknown>
  rels?: {
    parents?: string[]
    spouses?: string[]
    children?: string[]
  }
  to_add?: boolean
  _new_rel_data?: unknown
}

export interface TreeNodeLike {
  tid?: string
  data: PersonLike
}

export interface HiddenCardSummary {
  id: string
  tid: string
  hiddenCount: number
  hiddenIds: string[]
}

export interface HiddenRelativesSummary {
  hiddenTotal: number
  hiddenIds: string[]
  cards: HiddenCardSummary[]
  rootId: string | null
  rootVisible: boolean
}

function isRealPerson(person: PersonLike): boolean {
  return !person.to_add && !person._new_rel_data
}

function relationIds(person: PersonLike): string[] {
  const rels = person.rels
  if (!rels) return []
  return [
    ...(rels.parents ?? []),
    ...(rels.spouses ?? []),
    ...(rels.children ?? []),
  ].filter((id): id is string => typeof id === 'string' && id.length > 0)
}

/**
 * Works out which real people are not rendered in the current chart tree, and for
 * each visible card how many hidden relatives are reachable through its missing
 * direct relations (the branch that focusing that card reveals).
 */
export function computeHiddenRelatives(
  treeData: readonly TreeNodeLike[],
  allData: readonly PersonLike[],
): HiddenRelativesSummary {
  const people = new Map<string, PersonLike>()
  for (const person of allData) {
    if (isRealPerson(person)) people.set(person.id, person)
  }

  const visibleIds = new Set<string>()
  for (const node of treeData) {
    if (isRealPerson(node.data) && people.has(node.data.id)) {
      visibleIds.add(node.data.id)
    }
  }

  const adjacency = new Map<string, Set<string>>()
  for (const person of people.values()) {
    let neighbours = adjacency.get(person.id)
    if (!neighbours) {
      neighbours = new Set<string>()
      adjacency.set(person.id, neighbours)
    }
    for (const relId of relationIds(person)) {
      if (!people.has(relId) || relId === person.id) continue
      neighbours.add(relId)
      let reverse = adjacency.get(relId)
      if (!reverse) {
        reverse = new Set<string>()
        adjacency.set(relId, reverse)
      }
      reverse.add(person.id)
    }
  }

  // The first real person is the tree's root, matching family-chart's default main person.
  const rootId = allData.find(isRealPerson)?.id ?? null
  const rootVisible = rootId !== null && visibleIds.has(rootId)

  const hiddenIds = [...people.keys()].filter(id => !visibleIds.has(id))
  const cards: HiddenCardSummary[] = []
  const seenTids = new Set<string>()

  for (const node of treeData) {
    if (!isRealPerson(node.data) || !people.has(node.data.id)) continue
    const tid = node.tid ?? node.data.id
    if (seenTids.has(tid)) continue
    seenTids.add(tid)

    const branch = new Set<string>()
    const queue: string[] = []
    for (const relId of relationIds(node.data)) {
      if (!people.has(relId) || visibleIds.has(relId) || branch.has(relId)) continue
      branch.add(relId)
      queue.push(relId)
    }
    if (branch.size === 0) continue

    while (queue.length > 0) {
      const current = queue.shift()!
      for (const neighbour of adjacency.get(current) ?? []) {
        if (visibleIds.has(neighbour) || branch.has(neighbour)) continue
        branch.add(neighbour)
        queue.push(neighbour)
      }
    }

    cards.push({
      id: node.data.id,
      tid,
      hiddenCount: branch.size,
      hiddenIds: [...branch],
    })
  }

  return { hiddenTotal: hiddenIds.length, hiddenIds, cards, rootId, rootVisible }
}

export function pickBestHiddenCard(cards: readonly HiddenCardSummary[]): HiddenCardSummary | null {
  let best: HiddenCardSummary | null = null
  for (const card of cards) {
    if (!best || card.hiddenCount > best.hiddenCount) best = card
  }
  return best
}

export function formatMessage(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => {
    const value = values[key]
    return value === undefined ? match : String(value)
  })
}
