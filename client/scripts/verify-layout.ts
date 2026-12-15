import assert from 'node:assert/strict'
import * as f3 from 'family-chart'

const NODE_SEPARATION = 160
const LEVEL_SEPARATION = 150

function layout(data: unknown[], horizontal: boolean) {
  const result = f3.calculateTree(JSON.parse(JSON.stringify(data)), {
    main_id: (data[0] as { id: string }).id,
    node_separation: NODE_SEPARATION,
    level_separation: LEVEL_SEPARATION,
    is_horizontal: horizontal,
    show_siblings_of_main: true,
    ancestry_depth: 100,
    progeny_depth: 100,
  })
  return result.data
}

function close(actual: number, expected: number, message: string) {
  assert.ok(Math.abs(actual - expected) < 1e-6, `${message}: got ${actual}, expected ${expected}`)
}

const twoSpouseTree = [
  { id: 'alex', data: { 'first name': 'Alex', 'last name': 'Müller', gender: 'M' }, rels: { parents: ['heinrich', 'ingrid'], spouses: ['maria', 'sophie'], children: ['lena', 'tom', 'mia', 'noah'] } },
  { id: 'maria', data: { 'first name': 'Maria', 'last name': 'Schneider', gender: 'F' }, rels: { parents: [], spouses: ['alex'], children: ['lena', 'tom'] } },
  { id: 'sophie', data: { 'first name': 'Sophie', 'last name': 'Wagner', gender: 'F' }, rels: { parents: [], spouses: ['alex'], children: ['mia', 'noah'] } },
  { id: 'heinrich', data: { 'first name': 'Heinrich', gender: 'M' }, rels: { parents: [], spouses: ['ingrid'], children: ['alex'] } },
  { id: 'ingrid', data: { 'first name': 'Ingrid', gender: 'F' }, rels: { parents: [], spouses: ['heinrich'], children: ['alex'] } },
  { id: 'lena', data: { 'first name': 'Lena', gender: 'F' }, rels: { parents: ['alex', 'maria'], spouses: [], children: [] } },
  { id: 'tom', data: { 'first name': 'Tom', gender: 'M' }, rels: { parents: ['alex', 'maria'], spouses: [], children: [] } },
  { id: 'mia', data: { 'first name': 'Mia', gender: 'F' }, rels: { parents: ['alex', 'sophie'], spouses: [], children: [] } },
  { id: 'noah', data: { 'first name': 'Noah', gender: 'M' }, rels: { parents: ['alex', 'sophie'], spouses: [], children: [] } },
]

for (const horizontal of [false, true]) {
  const label = horizontal ? 'horizontal' : 'vertical'
  const lateralSeparation = horizontal ? LEVEL_SEPARATION : NODE_SEPARATION
  const nodes = layout(twoSpouseTree, horizontal)
  const byId = (id: string) => {
    const found = nodes.find((d: any) => d.data.id === id)
    assert.ok(found, `${label}: missing node ${id}`)
    return found as any
  }
  const lateral = (d: any) => (horizontal ? d.y : d.x)
  const depth = (d: any) => (horizontal ? d.x : d.y)
  const attachLateral = (d: any) => (horizontal ? d.psy : d.psx)
  const attachDepth = (d: any) => (horizontal ? d.psx : d.psy)

  const alex = byId('alex')
  const maria = byId('maria')
  const sophie = byId('sophie')

  const mariaSide = Math.sign(lateral(maria) - lateral(alex))
  const sophieSide = Math.sign(lateral(sophie) - lateral(alex))
  assert.notEqual(mariaSide, 0, `${label}: Maria should not overlap Alex laterally`)
  assert.equal(mariaSide * sophieSide, -1, `${label}: spouses should be on opposite sides of Alex`)
  assert.ok(Math.abs(lateral(maria) - lateral(alex)) >= lateralSeparation, `${label}: Maria too close to Alex`)
  assert.ok(Math.abs(lateral(sophie) - lateral(alex)) >= lateralSeparation, `${label}: Sophie too close to Alex`)

  close(maria.sx, (lateral(alex) + lateral(maria)) / 2, `${label}: Maria attachment should be midpoint with Alex`)
  close(sophie.sx, (lateral(alex) + lateral(sophie)) / 2, `${label}: Sophie attachment should be midpoint with Alex`)

  for (const [childId, spouseId] of [['lena', 'maria'], ['tom', 'maria'], ['mia', 'sophie'], ['noah', 'sophie']] as const) {
    const child = byId(childId)
    const spouse = byId(spouseId)
    close(attachLateral(child), spouse.sx, `${label}: ${childId} should attach to ${spouseId}`)
    close(attachDepth(child), depth(alex), `${label}: ${childId} should attach at Alex's generation`)
    assert.ok(Math.abs(lateral(child) - lateral(alex)) <= Math.abs(lateral(spouse) - lateral(alex)), `${label}: ${childId} should sit between Alex and ${spouseId}`)
  }

  close((lateral(byId('lena')) + lateral(byId('tom'))) / 2, maria.sx, `${label}: Maria's children should be centred under Alex+Maria`)
  close((lateral(byId('mia')) + lateral(byId('noah'))) / 2, sophie.sx, `${label}: Sophie's children should be centred under Alex+Sophie`)

  const childLats = ['lena', 'tom', 'mia', 'noah'].map(id => lateral(byId(id))).sort((a, b) => a - b)
  for (let i = 1; i < childLats.length; i++) {
    assert.ok(childLats[i] - childLats[i - 1] >= lateralSeparation - 1e-6, `${label}: child groups overlap`)
  }

  close((lateral(byId('heinrich')) + lateral(byId('ingrid'))) / 2, lateral(alex), `${label}: ancestry couple should stay centred on Alex`)
}

const threeSpouseTree = [
  { id: 'pat', data: { gender: 'M' }, rels: { parents: [], spouses: ['s1', 's2', 's3'], children: ['c1', 'c2', 'c3'] } },
  { id: 's1', data: { gender: 'F' }, rels: { parents: [], spouses: ['pat'], children: ['c1'] } },
  { id: 's2', data: { gender: 'F' }, rels: { parents: [], spouses: ['pat'], children: ['c2'] } },
  { id: 's3', data: { gender: 'F' }, rels: { parents: [], spouses: ['pat'], children: ['c3'] } },
  { id: 'c1', data: { gender: 'M' }, rels: { parents: ['pat', 's1'], spouses: [], children: [] } },
  { id: 'c2', data: { gender: 'M' }, rels: { parents: ['pat', 's2'], spouses: [], children: [] } },
  { id: 'c3', data: { gender: 'M' }, rels: { parents: ['pat', 's3'], spouses: [], children: [] } },
]

for (const horizontal of [false, true]) {
  const label = `3 spouses ${horizontal ? 'horizontal' : 'vertical'}`
  const lateralSeparation = horizontal ? LEVEL_SEPARATION : NODE_SEPARATION
  const nodes = layout(threeSpouseTree, horizontal)
  const byId = (id: string) => {
    const found = nodes.find((d: any) => d.data.id === id)
    assert.ok(found, `${label}: missing node ${id}`)
    return found as any
  }
  const lateral = (d: any) => (horizontal ? d.y : d.x)
  const attachLateral = (d: any) => (horizontal ? d.psy : d.psx)
  const pat = byId('pat')
  const s1 = byId('s1')
  const s2 = byId('s2')
  const s3 = byId('s3')

  assert.ok(lateral(s1) > lateral(pat), `${label}: first spouse should be on preferred side`)
  assert.ok(lateral(s2) < lateral(pat), `${label}: second spouse should alternate sides`)
  assert.ok(lateral(s3) > lateral(pat), `${label}: third spouse should alternate back`)
  assert.ok(lateral(s3) > lateral(s1), `${label}: extra spouse on the same side should be further out`)
  assert.ok(lateral(s1) - lateral(s2) >= lateralSeparation, `${label}: spouses should not overlap`)

  for (const [childId, spouse] of [['c1', s1], ['c2', s2], ['c3', s3]] as const) {
    const child = byId(childId)
    close(attachLateral(child), spouse.sx, `${label}: ${childId} should attach to its own couple`)
    close(lateral(child), spouse.sx, `${label}: ${childId} should be centred under its couple`)
  }
  const childLats = ['c1', 'c2', 'c3'].map(id => lateral(byId(id))).sort((a, b) => a - b)
  for (let i = 1; i < childLats.length; i++) {
    assert.ok(childLats[i] - childLats[i - 1] >= lateralSeparation - 1e-6, `${label}: child groups overlap`)
  }
}

const singleSpouseTree = [
  { id: 'sam', data: { gender: 'M' }, rels: { parents: [], spouses: ['sue'], children: ['kid'] } },
  { id: 'sue', data: { gender: 'F' }, rels: { parents: [], spouses: ['sam'], children: ['kid'] } },
  { id: 'kid', data: { gender: 'F' }, rels: { parents: ['sam', 'sue'], spouses: [], children: [] } },
]

{
  const nodes = layout(singleSpouseTree, false)
  const byId = (id: string) => nodes.find((d: any) => d.data.id === id) as any
  const sam = byId('sam')
  const sue = byId('sue')
  const kid = byId('kid')
  close(sue.sx, (sam.x + sue.x) / 2, 'single spouse: attachment should be midpoint')
  close(kid.psx, sue.sx, 'single spouse: child should attach to the couple')
  assert.equal(kid.psy, sam.y, 'single spouse: child should attach at parent generation')
}

// Regression: a sibling's multi-spouse group must not collide with the
// neighbouring sibling's spouse (production tree layout).
const neighbouringFamiliesTree = [
  { id: 'oma', data: { 'first name': 'Oma Gerdi', gender: 'F' }, rels: { parents: [], spouses: ['christian_top'], children: ['karin', 'christian', 'stefan'] } },
  { id: 'christian_top', data: { 'first name': 'Christian', gender: 'M' }, rels: { parents: [], spouses: ['oma'], children: ['karin', 'christian', 'stefan'] } },
  { id: 'karin', data: { 'first name': 'Karin', gender: 'F' }, rels: { parents: ['oma', 'christian_top'], spouses: [], children: ['sabine'] } },
  { id: 'christian', data: { 'first name': 'Christian', gender: 'M' }, rels: { parents: ['oma', 'christian_top'], spouses: ['gina'], children: ['cosima'] } },
  { id: 'gina', data: { 'first name': 'Gina', gender: 'F' }, rels: { parents: [], spouses: ['christian'], children: ['cosima'] } },
  { id: 'stefan', data: { 'first name': 'Stefan', gender: 'M' }, rels: { parents: ['oma', 'christian_top'], spouses: ['angela', 'anja'], children: ['elan', 'david', 'miriam'] } },
  { id: 'angela', data: { 'first name': 'Angela', gender: 'F' }, rels: { parents: [], spouses: ['stefan'], children: ['david', 'miriam'] } },
  { id: 'anja', data: { 'first name': 'Anja', gender: 'F' }, rels: { parents: [], spouses: ['stefan'], children: ['elan'] } },
  { id: 'sabine', data: { 'first name': 'Sabine', gender: 'F' }, rels: { parents: ['karin'], spouses: [], children: ['alina'] } },
  { id: 'cosima', data: { 'first name': 'Cosima', gender: 'F' }, rels: { parents: ['christian', 'gina'], spouses: [], children: [] } },
  { id: 'elan', data: { 'first name': 'Elan', gender: 'M' }, rels: { parents: ['anja', 'stefan'], spouses: [], children: [] } },
  { id: 'david', data: { 'first name': 'David', gender: 'M' }, rels: { parents: ['stefan', 'angela'], spouses: [], children: [] } },
  { id: 'miriam', data: { 'first name': 'Miriam', gender: 'F' }, rels: { parents: ['stefan', 'angela'], spouses: [], children: [] } },
  { id: 'alina', data: { 'first name': 'Alina', gender: 'F' }, rels: { parents: ['sabine'], spouses: [], children: [] } },
]

for (const horizontal of [false, true]) {
  const label = `neighbouring families ${horizontal ? 'horizontal' : 'vertical'}`
  const lateralSeparation = horizontal ? LEVEL_SEPARATION : NODE_SEPARATION
  const nodes = layout(neighbouringFamiliesTree, horizontal)
  const byId = (id: string) => {
    const found = nodes.find((d: any) => d.data.id === id)
    assert.ok(found, `${label}: missing node ${id}`)
    return found as any
  }
  const lateral = (d: any) => (horizontal ? d.y : d.x)
  const depth = (d: any) => (horizontal ? d.x : d.y)
  const attachLateral = (d: any) => (horizontal ? d.psy : d.psx)

  const rows = new Map<string, any[]>()
  for (const node of nodes as any[]) {
    const key = `${node.is_ancestry ? 'a' : 'p'}:${depth(node)}`
    const row = rows.get(key) ?? []
    row.push(node)
    rows.set(key, row)
  }
  for (const row of rows.values()) {
    row.sort((a, b) => lateral(a) - lateral(b))
    for (let i = 1; i < row.length; i++) {
      const gap = lateral(row[i]) - lateral(row[i - 1])
      assert.ok(
        gap >= lateralSeparation - 1e-6,
        `${label}: nodes at depth ${depth(row[i])} overlap (${row[i - 1].data.id} / ${row[i].data.id}, gap ${gap})`,
      )
    }
  }

  const christian = byId('christian')
  const gina = byId('gina')
  const cosima = byId('cosima')
  close(attachLateral(cosima), (lateral(christian) + lateral(gina)) / 2, `${label}: Cosima should attach to Christian+Gina`)

  const stefan = byId('stefan')
  const anja = byId('anja')
  const angela = byId('angela')
  const elan = byId('elan')
  const david = byId('david')
  const miriam = byId('miriam')
  close(attachLateral(elan), (lateral(anja) + lateral(stefan)) / 2, `${label}: Elan should attach to Anja+Stefan`)
  close((lateral(david) + lateral(miriam)) / 2, (lateral(stefan) + lateral(angela)) / 2, `${label}: David/Miriam should be centred under Stefan+Angela`)
}

console.log('layout verification passed')
