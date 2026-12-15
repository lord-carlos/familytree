import { describe, expect, test } from 'bun:test'
import {
  computeHiddenRelatives,
  formatMessage,
  pickBestHiddenCard,
  type PersonLike,
  type TreeNodeLike,
} from '../client/src/utils/hiddenRelatives'

function person(
  id: string,
  rels: PersonLike['rels'] = {},
  extra: Partial<PersonLike> = {},
): PersonLike {
  return { id, data: { 'first name': id }, rels, ...extra }
}

describe('computeHiddenRelatives', () => {
  test('returns no hidden people when every person is displayed', () => {
    const people = [person('a', { children: ['b'] }), person('b', { parents: ['a'] })]
    const tree: TreeNodeLike[] = people.map(p => ({ tid: p.id, data: p }))
    const summary = computeHiddenRelatives(tree, people)
    expect(summary.hiddenTotal).toBe(0)
    expect(summary.hiddenIds).toEqual([])
    expect(summary.cards).toEqual([])
    expect(summary.rootId).toBe('a')
    expect(summary.rootVisible).toBe(true)
  })

  test('reports when the root node (first person) is not displayed', () => {
    const people = [
      person('root', { children: ['child'] }),
      person('child', { parents: ['root'], spouses: ['spouse'] }),
      person('spouse', { spouses: ['child'] }),
    ]
    const tree: TreeNodeLike[] = [{ tid: 'child', data: people[1]! }]
    const summary = computeHiddenRelatives(tree, people)
    expect(summary.rootId).toBe('root')
    expect(summary.rootVisible).toBe(false)
    expect(summary.hiddenIds).toEqual(['root', 'spouse'])
    expect(summary.cards.find(c => c.id === 'child')?.hiddenIds).toEqual(['root', 'spouse'])
  })

  test('counts hidden branch reachable from a card missing direct relatives', () => {
    // Visible: main and sibling. Hidden: sibling's spouse, children and their spouses.
    const people = [
      person('main', { parents: ['p1', 'p2'], children: ['kid'] }),
      person('p1', { spouses: ['p2'], children: ['main', 'sib'] }),
      person('p2', { spouses: ['p1'], children: ['main', 'sib'] }),
      person('sib', { parents: ['p1', 'p2'], spouses: ['sibSpouse'], children: ['n1', 'n2'] }),
      person('kid', { parents: ['main'] }),
      person('sibSpouse', { spouses: ['sib'], children: ['n1', 'n2'] }),
      person('n1', { parents: ['sib', 'sibSpouse'], spouses: ['n1Spouse'] }),
      person('n2', { parents: ['sib', 'sibSpouse'] }),
      person('n1Spouse', { spouses: ['n1'] }),
    ]
    const visible = ['main', 'p1', 'p2', 'sib', 'kid']
    const tree: TreeNodeLike[] = visible.map(id => ({
      tid: id,
      data: people.find(p => p.id === id)!,
    }))

    const summary = computeHiddenRelatives(tree, people)
    expect(summary.hiddenIds.sort()).toEqual(['n1', 'n1Spouse', 'n2', 'sibSpouse'])
    expect(summary.hiddenTotal).toBe(4)

    const sibCard = summary.cards.find(c => c.id === 'sib')
    expect(sibCard?.hiddenCount).toBe(4)
    expect(sibCard?.hiddenIds.sort()).toEqual(['n1', 'n1Spouse', 'n2', 'sibSpouse'])
    expect(summary.cards.find(c => c.id === 'main')).toBeUndefined()

    expect(pickBestHiddenCard(summary.cards)?.id).toBe('sib')
  })

  test('ignores generated placeholder and new-relative rows', () => {
    const people = [
      person('a', { spouses: ['to-add-1'], children: ['b'] }),
      person('b', { parents: ['a'] }),
      person('to-add-1', {}, { to_add: true }),
      person('temp', {}, { _new_rel_data: { rel_type: 'son' } }),
    ]
    const tree: TreeNodeLike[] = [
      { tid: 'a', data: people[0]! },
      { tid: 'b', data: people[1]! },
      { tid: 'to-add-1', data: people[2]! },
    ]
    const summary = computeHiddenRelatives(tree, people)
    expect(summary.hiddenTotal).toBe(0)
    expect(summary.cards).toEqual([])
  })

  test('handles one-sided relation data when traversing hidden branches', () => {
    const people = [
      person('main', { parents: ['hiddenA'], children: ['child'] }),
      person('hiddenA', { spouses: ['hiddenB'] }),
      person('hiddenB', {}),
      person('child', {}),
    ]
    const tree: TreeNodeLike[] = [{ tid: 'main', data: people[0]! }]
    const summary = computeHiddenRelatives(tree, people)
    expect(summary.hiddenTotal).toBe(3)
    expect(summary.cards[0]?.hiddenIds.sort()).toEqual(['child', 'hiddenA', 'hiddenB'])
  })
})

describe('formatMessage', () => {
  test('replaces placeholders and leaves unknown keys untouched', () => {
    expect(formatMessage('Show {count} {relatives} of {name}', {
      count: 3,
      relatives: 'hidden relatives',
      name: 'Alex',
    })).toBe('Show 3 hidden relatives of Alex')
    expect(formatMessage('Hello {missing}', {})).toBe('Hello {missing}')
  })
})
