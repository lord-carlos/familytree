<script setup lang="ts">
import { onMounted, onUnmounted, createApp, h, ref, computed, watch, nextTick } from 'vue'
import * as f3 from 'family-chart'
import './FamilyChart.css'
import AvatarUpload from './AvatarUpload.vue'
import BrandMark from './BrandMark.vue'
import BottomNavBar from './BottomNavBar.vue'
import PersonSearchSheet from './PersonSearchSheet.vue'
import PersonProfileSheet from './PersonProfileSheet.vue'
import { useI18n } from '../i18n'
import { useSSE } from '../composables/useSSE'
import { useEditLock } from '../composables/useEditLock'
import { useToast } from '../composables/useToast'
import { useAuth } from '../composables/useAuth'
import { useConfirm } from '../composables/useConfirm'
import { useSaveStatus } from '../composables/useSaveStatus'
import {
  computeHiddenRelatives,
  formatMessage,
  pickBestHiddenCard,
  type HiddenCardSummary,
} from '../utils/hiddenRelatives'
import { formatLifespan, getPersonInitials } from '../utils/cardInitials'

type ChartType = ReturnType<typeof f3.createChart>
type EditTreeType = ReturnType<ChartType['editTree']>
type FormCreatorWithDatumId = { datum_id: string }

let f3Chart: ChartType | null = null
let f3EditTree: EditTreeType | null = null
const mountedAvatarApps: ReturnType<typeof createApp>[] = []
let currentData: f3.Data = []
let openFirstPersonOnEdit = false
let saveTimer: ReturnType<typeof setTimeout> | null = null
let pendingSaveData: f3.Data | null = null
let saveVersion = 0
let hiddenDecorationRaf: number | null = null
let chartContainerEl: HTMLElement | null = null
let pendingEditPersonId: string | null = null
let pointerDownFocus: string | null = null
let pointerDownRecorded = false
let pointerMoved = false
let pointerStart: { id: number; x: number; y: number } | null = null

const { t, localeRef } = useI18n()
const { events, connect, clientId, isConnected } = useSSE()
const { isLockedByOther, isEditing, acquireLock } = useEditLock()
const { showToast } = useToast()
const { apiFetch } = useAuth()
const { confirmAction } = useConfirm()
const { setSaveState } = useSaveStatus()

const isVertical = ref(localStorage.getItem('orientation') !== 'horizontal')
const isLoading = ref(true)
const loadError = ref('')
const isTreeEmpty = ref(false)
const isEmptyBusy = ref(false)
const hiddenTotal = ref(0)
const rootVisible = ref(true)
const rootId = ref<string | null>(null)
const suggestedHiddenCard = ref<{ id: string; count: number; name: string } | null>(null)
let hiddenCards: HiddenCardSummary[] = []

const peopleList = ref<f3.Datum[]>([])
const focusedPersonId = ref<string | null>(null)
const isSearchOpen = ref(false)
const profilePersonId = ref<string | null>(null)
const isEditFormOpen = ref(false)

const focusedPerson = computed(() => {
  if (!focusedPersonId.value) return null
  return peopleList.value.find(person => person.id === focusedPersonId.value) ?? null
})

const focusedPersonName = computed(() => {
  if (!focusedPerson.value) return ''
  return personDisplayName(focusedPerson.value)
})

const profilePerson = computed(() => {
  if (!profilePersonId.value) return null
  return peopleList.value.find(person => person.id === profilePersonId.value) ?? null
})

const realPeopleCount = computed(() =>
  peopleList.value.filter(person => !person.to_add && !person._new_rel_data).length
)

const showBottomNav = computed(() =>
  !isLoading.value
  && !loadError.value
  && !isTreeEmpty.value
  && !isEditing.value
  && !isSearchOpen.value
  && !profilePersonId.value
  && !isEditFormOpen.value
)

const MOBILE_QUERY = '(max-width: 768px)'
const MOBILE_SCALE = 0.72
const MAIN_ID_PARAM = 'main'
let historyReady = false

function isMobile() {
  return window.matchMedia(MOBILE_QUERY).matches
}

function getMainIdFromUrl(): string | null {
  return new URLSearchParams(window.location.search).get(MAIN_ID_PARAM)
}

function buildUrlForMainId(mainId: string | null): string {
  const url = new URL(window.location.href)
  if (mainId) {
    url.searchParams.set(MAIN_ID_PARAM, mainId)
  } else {
    url.searchParams.delete(MAIN_ID_PARAM)
  }
  return `${url.pathname}${url.search}${url.hash}`
}

function syncHistoryWithMain() {
  if (!f3Chart || isTreeEmpty.value) return
  const mainId = f3Chart.store.getMainId()
  if (!mainId) return
  const urlMainId = getMainIdFromUrl()
  if (historyReady && urlMainId === mainId) return
  const state = { ...(window.history.state ?? {}), mainId }
  const url = buildUrlForMainId(mainId)
  if (!historyReady) {
    historyReady = true
    window.history.replaceState(state, '', url)
  } else {
    window.history.pushState(state, '', url)
  }
}

function handlePopState() {
  if (!f3Chart) return
  const data = f3Chart.store.getData()
  if (!data.length) return
  const requestedId = getMainIdFromUrl()
  const targetId = requestedId && data.some(person => person.id === requestedId)
    ? requestedId
    : data[0].id
  if (requestedId !== targetId) {
    const state = { ...(window.history.state ?? {}), mainId: targetId }
    window.history.replaceState(state, '', buildUrlForMainId(targetId))
  }
  if (f3Chart.store.getMainId() === targetId) return
  revealPerson(targetId)
}

function toggleOrientation() {
  isVertical.value = !isVertical.value
  localStorage.setItem('orientation', isVertical.value ? 'vertical' : 'horizontal')
  if (isVertical.value) {
    f3Chart?.setOrientationVertical()
  } else {
    f3Chart?.setOrientationHorizontal()
  }
  if (!f3Chart) return
  if (isMobile() && currentData.length > 4) {
    f3Chart.updateTree({ transition_time: 0 })
  } else {
    f3Chart.updateTree()
  }
}

const hiddenCountLabel = computed(() => {
  const count = hiddenTotal.value
  const noun = count === 1 ? t('ui.hiddenRelative') : t('ui.hiddenRelatives')
  return `${count} ${noun}`
})

function personDisplayName(person: { data?: Record<string, unknown> }): string {
  const first = typeof person.data?.['first name'] === 'string' ? person.data['first name'].trim() : ''
  const last = typeof person.data?.['last name'] === 'string' ? person.data['last name'].trim() : ''
  return [first, last].filter(Boolean).join(' ')
}

function revealPerson(personId: string) {
  if (!f3Chart) return
  f3Chart.updateMainId(personId)
  f3Chart.updateTree({})
}

function revealRoot() {
  if (rootId.value) revealPerson(rootId.value)
}

function applyReadableMobileView() {
  if (!f3Chart) return
  if (currentData.length > 4) {
    f3Chart.updateTree({ tree_position: 'main_to_middle', scale: MOBILE_SCALE })
  } else {
    f3Chart.updateTree({ tree_position: 'fit' })
  }
}

function handleRecenter() {
  if (!f3Chart) return
  const targetId = focusedPersonId.value || rootId.value
  if (targetId) f3Chart.updateMainId(targetId)
  if (isMobile()) {
    applyReadableMobileView()
  } else {
    f3Chart.updateTree({ tree_position: 'fit' })
  }
}

function handleSelectFromSearch(personId: string) {
  isSearchOpen.value = false
  profilePersonId.value = null
  revealPerson(personId)
}

function openFocusedProfile() {
  if (focusedPersonId.value) profilePersonId.value = focusedPersonId.value
}

function handleSelectRelative(personId: string) {
  profilePersonId.value = personId
  revealPerson(personId)
}

function openPendingEditForm() {
  if (!pendingEditPersonId || !isEditing.value || !f3EditTree) return
  const personId = pendingEditPersonId
  pendingEditPersonId = null
  isEditFormOpen.value = true
  const editTree = f3EditTree
  requestAnimationFrame(() => {
    if (f3EditTree !== editTree) return
    editTree.openFormWithId(personId)
    requestAnimationFrame(() => {
      if (f3EditTree !== editTree) return
      const editBtn = document.querySelector('.f3-form-cont .f3-edit-btn') as HTMLElement | null
      editBtn?.click()
    })
  })
}

async function handleEditPersonFromProfile(personId: string) {
  profilePersonId.value = null
  const ok = await acquireLock()
  if (!ok) {
    showToast(isLockedByOther.value ? t('ui.lockedByOther') : t('ui.connectionError'), 4000, 'error')
    return
  }
  pendingEditPersonId = personId
  await nextTick()
  openPendingEditForm()
}

function resolvePersonIdFromCard(card: HTMLElement): string | null {
  const cardId = card.dataset.id
  if (!cardId) return null
  const tree = f3Chart?.store.getTree()
  if (tree) {
    const node = tree.data.find(entry => entry.tid === cardId || entry.data.id === cardId)
    if (node) return node.data.id
  }
  return cardId.replace(/--x\d+$/, '')
}

function handleChartPointerDown(event: PointerEvent) {
  if (isEditing.value) return
  pointerStart = { id: event.pointerId, x: event.clientX, y: event.clientY }
  pointerMoved = false
  pointerDownFocus = focusedPersonId.value
  pointerDownRecorded = true
}

function handleChartPointerMove(event: PointerEvent) {
  if (!pointerStart || event.pointerId !== pointerStart.id) return
  const dx = event.clientX - pointerStart.x
  const dy = event.clientY - pointerStart.y
  if (dx * dx + dy * dy >= 64) pointerMoved = true
}

function handleChartPointerEnd(event: PointerEvent) {
  if (!pointerStart || event.pointerId !== pointerStart.id) return
  pointerStart = null
}

function handleChartClickCapture(event: MouseEvent) {
  if (isEditing.value || !f3Chart) return
  const target = event.target as Element | null
  if (!target) return
  if (target.closest('.f3-hidden-badge') || target.closest('.mini-tree')) return
  const card = target.closest<HTMLElement>('#htmlSvg .cards_view .card')
  if (!card) return

  const focusedBefore = pointerDownRecorded && pointerDownFocus !== null
    ? pointerDownFocus
    : focusedPersonId.value
  const moved = pointerMoved
  pointerMoved = false
  pointerDownRecorded = false
  pointerDownFocus = null
  if (moved) return

  const personId = resolvePersonIdFromCard(card)
  if (!personId) return

  if (personId === focusedBefore && personId === focusedPersonId.value) {
    event.preventDefault()
    event.stopPropagation()
    profilePersonId.value = personId
  } else if (profilePersonId.value) {
    profilePersonId.value = null
  }
}

function cancelScheduledHiddenDecoration() {
  if (hiddenDecorationRaf !== null) {
    cancelAnimationFrame(hiddenDecorationRaf)
    hiddenDecorationRaf = null
  }
}

function scheduleHiddenDecoration() {
  cancelScheduledHiddenDecoration()
  hiddenDecorationRaf = requestAnimationFrame(() => {
    hiddenDecorationRaf = null
    decorateHiddenCards()
  })
}

function resetHiddenState() {
  cancelScheduledHiddenDecoration()
  hiddenCards = []
  if (hiddenTotal.value !== 0) hiddenTotal.value = 0
  if (!rootVisible.value) rootVisible.value = true
  if (rootId.value !== null) rootId.value = null
  if (suggestedHiddenCard.value !== null) suggestedHiddenCard.value = null
}

function handleHiddenBadgeClick(event: Event) {
  const target = event.target as Element | null
  const badge = target?.closest<HTMLButtonElement>('.f3-hidden-badge')
  if (!badge) return
  event.preventDefault()
  event.stopPropagation()
  const personId = badge.dataset.personId
  if (personId) revealPerson(personId)
}

function decorateHiddenCards() {
  const chart = f3Chart
  if (!chart) return
  const container = chartContainerEl ?? document.querySelector('#FamilyChart')
  if (!container) return

  const cardElements = new Map<string, HTMLElement>()
  container.querySelectorAll<HTMLElement>('#htmlSvg .cards_view .card').forEach((cardEl) => {
    const tid = cardEl.dataset.id
    if (tid) cardElements.set(tid, cardEl)
  })

  for (const summary of hiddenCards) {
    const cardEl = cardElements.get(summary.tid)
    const miniTreeEl = cardEl?.querySelector<HTMLElement>('.mini-tree')
    if (!miniTreeEl) continue

    const person = chart.store.getDatum(summary.id)
    const name = person ? personDisplayName(person) : ''
    const relatives = summary.hiddenCount === 1 ? t('ui.hiddenRelative') : t('ui.hiddenRelatives')
    const label = formatMessage(t('ui.showHiddenFor'), {
      count: summary.hiddenCount,
      relatives,
      name: name || '?',
    })

    let badge = miniTreeEl.querySelector<HTMLButtonElement>('.f3-hidden-badge')
    if (!badge) {
      badge = document.createElement('button')
      badge.type = 'button'
      badge.className = 'f3-hidden-badge'
      miniTreeEl.replaceChildren(badge)
    }
    badge.dataset.personId = summary.id
    const badgeText = `+${summary.hiddenCount}`
    if (badge.textContent !== badgeText) badge.textContent = badgeText
    if (badge.getAttribute('aria-label') !== label) badge.setAttribute('aria-label', label)
    if (badge.title !== label) badge.title = label
    if (!miniTreeEl.classList.contains('f3-hidden-branch')) {
      miniTreeEl.classList.add('f3-hidden-branch')
    }
  }
}

function decorateCardAvatars() {
  const chart = f3Chart
  if (!chart) return
  const container = chartContainerEl ?? document.querySelector('#FamilyChart')
  if (!container) return

  const treeNodes = chart.store.getTree()?.data ?? []
  container.querySelectorAll<HTMLElement>('#htmlSvg .cards_view .card').forEach((cardEl) => {
    if (
      cardEl.classList.contains('card-to-add')
      || cardEl.classList.contains('card-new-rel')
      || cardEl.classList.contains('card-unknown')
    ) {
      return
    }
    const tid = cardEl.dataset.id
    if (!tid) return

    let person: f3.Datum | undefined
    const node = treeNodes.find((treeNode) => String(treeNode.tid ?? treeNode.data?.id) === tid)
    if (node?.data) person = node.data
    if (!person) person = chart.store.getDatum(tid)
    if (!person) return

    const data = person.data ?? {}
    const inner = cardEl.querySelector<HTMLElement>('.card-inner')
    if (!inner) return

    const avatar = typeof data.avatar === 'string' ? data.avatar.trim() : ''
    let initialsEl = inner.querySelector<HTMLElement>('.f3-initials-avatar')
    if (avatar.length > 0) {
      inner.classList.remove('f3-has-initials')
      initialsEl?.remove()
    } else {
      inner.classList.add('f3-has-initials')
      const initials = getPersonInitials(
        typeof data['first name'] === 'string' ? data['first name'] : undefined,
        typeof data['last name'] === 'string' ? data['last name'] : undefined,
      )
      if (!initialsEl) {
        initialsEl = document.createElement('span')
        initialsEl.className = 'f3-initials-avatar'
        initialsEl.setAttribute('aria-hidden', 'true')
        const label = inner.querySelector('.card-label')
        if (label) inner.insertBefore(initialsEl, label)
        else inner.appendChild(initialsEl)
      }
      if (initialsEl.textContent !== initials) initialsEl.textContent = initials
    }

    const label = inner.querySelector<HTMLElement>('.card-label')
    if (!label) return
    Array.from(label.children).forEach((child, index) => {
      if (index === 0 || child.classList.contains('f3-card-lifespan')) return
      child.classList.add('f3-raw-date-line')
    })
    const birthday = typeof data.birthday === 'string' ? data.birthday : undefined
    const deathDate = typeof data['death date'] === 'string' ? data['death date'] : undefined
    const lifespan = formatLifespan(birthday, deathDate)
    let lifespanEl = label.querySelector<HTMLElement>('.f3-card-lifespan')
    if (!lifespan) {
      lifespanEl?.remove()
    } else {
      if (!lifespanEl) {
        lifespanEl = document.createElement('div')
        lifespanEl.className = 'f3-card-lifespan'
        label.appendChild(lifespanEl)
      }
      if (lifespanEl.textContent !== lifespan) lifespanEl.textContent = lifespan
    }
  })
}

function updateHiddenAffordances() {
  const chart = f3Chart
  const tree = chart?.store.getTree()
  if (!chart || !tree) {
    resetHiddenState()
    return
  }

  const summary = computeHiddenRelatives(tree.data, chart.store.getData())
  hiddenCards = summary.cards
  if (hiddenTotal.value !== summary.hiddenTotal) hiddenTotal.value = summary.hiddenTotal
  if (rootVisible.value !== summary.rootVisible) rootVisible.value = summary.rootVisible
  if (rootId.value !== summary.rootId) rootId.value = summary.rootId

  const best = summary.hiddenTotal > 0 ? pickBestHiddenCard(summary.cards) : null
  let nextSuggested: { id: string; count: number; name: string } | null = null
  if (best) {
    const person = chart.store.getDatum(best.id)
    nextSuggested = {
      id: best.id,
      count: best.hiddenCount,
      name: person ? personDisplayName(person) : '',
    }
  }
  const prevSuggested = suggestedHiddenCard.value
  if (!nextSuggested) {
    if (prevSuggested !== null) suggestedHiddenCard.value = null
  } else if (
    !prevSuggested
    || prevSuggested.id !== nextSuggested.id
    || prevSuggested.count !== nextSuggested.count
    || prevSuggested.name !== nextSuggested.name
  ) {
    suggestedHiddenCard.value = nextSuggested
  }

  scheduleHiddenDecoration()
}

defineExpose({ toggleOrientation })

async function fetchTree(): Promise<f3.Data> {
  const res = await apiFetch('/api/tree')
  if (!res.ok) throw new Error('Failed to fetch tree')
  return res.json()
}

async function saveTree(data: f3.Data): Promise<void> {
  const res = await apiFetch(`/api/tree?clientId=${clientId.value}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
  if (!res.ok) throw new Error('Failed to save tree')
}

function placeholderData(): f3.Data {
  return [{
    id: '0',
    data: { 'first name': t('ui.newPerson'), 'last name': '', 'birthday': '', 'death date': '', 'avatar': '', gender: 'M' },
    rels: { parents: [], spouses: [], children: [] }
  }] as f3.Data
}

function getI18nFields() {
  return [
    { type: 'text' as const, id: 'first name', label: t('fields.first name') },
    { type: 'text' as const, id: 'last name', label: t('fields.last name') },
    { type: 'text' as const, id: 'birthday', label: t('fields.birthday') },
    { type: 'text' as const, id: 'death date', label: t('fields.death date') },
    { type: 'text' as const, id: 'avatar', label: t('fields.avatar') },
  ]
}

function scheduleSave(data: f3.Data) {
  pendingSaveData = data
  setSaveState('saving')
  if (saveTimer !== null) clearTimeout(saveTimer)
  saveTimer = setTimeout(() => {
    saveTimer = null
    void flushSave()
  }, 450)
}

async function flushSave() {
  const data = pendingSaveData
  if (!data) return
  pendingSaveData = null
  const version = ++saveVersion
  try {
    await saveTree(data)
    if (version === saveVersion && !pendingSaveData) {
      setSaveState('saved')
    }
    if (data.length === 0) {
      isTreeEmpty.value = true
      if (!isEditing.value) {
        currentData = placeholderData()
        initChart(currentData, false)
      }
    } else {
      isTreeEmpty.value = false
    }
  } catch (error) {
    console.error('Save error:', error)
    setSaveState('error')
    showToast(t('ui.saveFailed'), 4500, 'error')
  }
}

function setupFormExtensions(cont: HTMLElement, form_creator: FormCreatorWithDatumId) {
  const form = (cont.tagName === 'FORM' ? cont : cont.querySelector('form')) as HTMLFormElement | null
  const isFieldEditable = form ? !form.classList.contains('non-editable') : true
  const personId = form_creator.datum_id

  const closeBtn = cont.querySelector('.f3-close-btn')
  if (closeBtn) closeBtn.setAttribute('title', t('ui.close'))

  if (form) {
    const cancelBtn = form.querySelector('.f3-cancel-btn') as HTMLButtonElement | null
    if (cancelBtn) cancelBtn.textContent = t('ui.cancel')
    const submitBtn = form.querySelector('button[type="submit"]') as HTMLButtonElement | null
    if (submitBtn) submitBtn.textContent = t('ui.save')
    const deleteBtn = form.querySelector('.f3-delete-btn') as HTMLButtonElement | null
    if (deleteBtn) deleteBtn.textContent = t('ui.delete')
    const removeBtn = form.querySelector('.f3-remove-relative-btn') as HTMLButtonElement | null
    if (removeBtn) removeBtn.textContent = t('ui.removeRelation')

    if (!form.dataset.confirmAdded) {
      form.dataset.confirmAdded = 'true'
      form.addEventListener('click', async (event) => {
        const target = event.target as Element | null
        const btn = target?.closest('.f3-delete-btn, .f3-remove-relative-btn') as HTMLButtonElement | null
        if (!btn) return
        if (btn.dataset.confirmed === 'true') {
          delete btn.dataset.confirmed
          return
        }
        event.preventDefault()
        event.stopPropagation()
        event.stopImmediatePropagation()
        const isDelete = btn.classList.contains('f3-delete-btn')
        const ok = await confirmAction({
          title: isDelete ? t('ui.confirmDeleteTitle') : t('ui.confirmRemoveRelationTitle'),
          message: isDelete ? t('ui.confirmDeleteMessage') : t('ui.confirmRemoveRelationMessage'),
          confirmLabel: isDelete ? t('ui.delete') : t('ui.removeRelation'),
          cancelLabel: t('ui.cancel'),
          danger: true,
        })
        if (ok && form.contains(btn)) {
          btn.dataset.confirmed = 'true'
          btn.click()
          delete btn.dataset.confirmed
        }
      }, true)
    }
  }

  if (isFieldEditable) {
    cont.querySelector('.f3-add-relative-btn')?.setAttribute('title', t('ui.addRelative'))
    cont.querySelector('.f3-edit-btn')?.setAttribute('title', t('ui.editPerson'))

    const avatarField = cont.querySelector('[name="avatar"]') as HTMLInputElement
    if (avatarField && !avatarField.dataset.avatarUploadAdded) {
      avatarField.dataset.avatarUploadAdded = 'true'
      const fieldParent = avatarField.closest('.f3-form-field') || avatarField.parentElement
      if (fieldParent) {
        fieldParent.classList.add('hidden')
        const avatarContainer = document.createElement('div')
        avatarContainer.className = 'f3-avatar-upload'
        fieldParent.parentNode?.insertBefore(avatarContainer, fieldParent.nextSibling)

        const currentAvatar = avatarField.value || ''

        const avatarApp = createApp({
          render: () => h(AvatarUpload, {
            personId: personId,
            currentAvatar: currentAvatar,
            'onUpdate:avatar': (url: string) => {
              avatarField.value = url
              avatarField.dispatchEvent(new Event('input', { bubbles: true }))
            }
          })
        })
        avatarApp.mount(avatarContainer)
        mountedAvatarApps.push(avatarApp)
      }
    }
  } else {
    const allFields = cont.querySelectorAll('.f3-info-field')
    allFields.forEach((field) => {
      const labelEl = field.querySelector('.f3-info-field-label')
      const isAvatarField = labelEl?.textContent?.trim().toLowerCase() === 'avatar'
      if (isAvatarField) {
        const valueEl = field.querySelector('.f3-info-field-value') as HTMLElement | null
        if (valueEl && !field.querySelector('.f3_avatar_display')) {
          const avatarUrl = valueEl.textContent?.trim() || ''
          valueEl.classList.add('hidden')
          if (avatarUrl) {
            const img = document.createElement('img')
            img.className = 'f3-avatar-display'
            img.alt = t('fields.avatar')
            img.src = avatarUrl.replace('_thumb.webp', '_full.webp')
            field.appendChild(img)
          }
        }
      }
    })
    const editBtn = cont.querySelector('.f3-edit-btn')
    if (editBtn) editBtn.setAttribute('title', t('ui.editPerson'))
    const addBtn = cont.querySelector('.f3-add-relative-btn')
    if (addBtn) addBtn.setAttribute('title', t('ui.addRelative'))
  }

  const addDatePicker = (fieldName: string) => {
    const field = cont.querySelector(`[name="${fieldName}"]`) as HTMLInputElement
    if (field && !field.dataset.datePickerAdded) {
      field.dataset.datePickerAdded = 'true'
      const wrapper = document.createElement('div')
      wrapper.className = 'f3-date-wrapper'
      field.parentNode?.insertBefore(wrapper, field)
      wrapper.appendChild(field)

      const dateInput = document.createElement('input')
      dateInput.type = 'date'
      dateInput.className = 'f3-date-input-hidden'
      dateInput.tabIndex = -1
      dateInput.setAttribute('aria-hidden', 'true')
      dateInput.value = field.value || ''
      dateInput.addEventListener('change', () => {
        field.value = dateInput.value
        field.dispatchEvent(new Event('input', { bubbles: true }))
      })
      field.addEventListener('input', () => {
        dateInput.value = field.value || ''
      })
      wrapper.appendChild(dateInput)

      const btn = document.createElement('button')
      btn.type = 'button'
      btn.className = 'f3-date-picker-btn'
      btn.setAttribute('aria-label', fieldName)
      btn.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>'
      btn.addEventListener('click', () => {
        if (dateInput.showPicker) {
          dateInput.showPicker()
        } else {
          dateInput.click()
        }
      })
      wrapper.appendChild(btn)
    }
  }
  addDatePicker('birthday')
  addDatePicker('death date')
}

function initChart(data: f3.Data, animate = true) {
  destroyChart()

  f3Chart = f3.createChart('#FamilyChart', data)
    .setTransitionTime(animate ? 250 : 0)
    .setCardXSpacing(160)
    .setCardYSpacing(150)
    .setSingleParentEmptyCard(true, { label: t('ui.addPerson') })
    .setShowSiblingsOfMain(true)
    .setAncestryDepth(100)
    .setProgenyDepth(100)

  if (isVertical.value) {
    f3Chart.setOrientationVertical()
  } else {
    f3Chart.setOrientationHorizontal()
  }

  const urlMainId = getMainIdFromUrl()
  if (urlMainId && data.some(person => person.id === urlMainId)) {
    f3Chart.updateMainId(urlMainId)
  }

  const f3Card = f3Chart.setCardHtml()
    .setCardDisplay([['first name', 'last name'], ['birthday'], ['death date']])
    .setMiniTree(true)
    .setStyle('imageCircle')

  if (isEditing.value) {
    f3EditTree = f3Chart.editTree()
      .fixed()
      .setFields(getI18nFields())
      .setEditFirst(false)
      .setCardClickOpen(f3Card)
      .setOnFormCreation(({ cont, form_creator }: { cont: HTMLElement; form_creator: FormCreatorWithDatumId }) => {
        setupFormExtensions(cont, form_creator)
      })

    ;(f3EditTree as unknown as { setOnChange: (fn: () => void) => void }).setOnChange(() => {
      const updatedData = f3EditTree?.exportData()
      if (updatedData) {
        currentData = updatedData as f3.Data
        scheduleSave(currentData)
      }
    })

    f3EditTree!.setEdit()
  }

  f3Chart.setBeforeUpdate((props: { initial?: boolean; tree_position?: string; scale?: number }) => {
    if (!props) return
    const readableMobile = isMobile() && currentData.length > 4
    if (!readableMobile) return
    if (props.initial) {
      // On small screens "fit" zooms the whole tree out until names are unreadable.
      // Render once directly at a readable zoom focused on the main person instead.
      props.initial = false
      props.tree_position = 'main_to_middle'
      props.scale = MOBILE_SCALE
    } else if (!props.tree_position) {
      // family-chart internally calls updateTree({}) for card taps, form saves and
      // history updates; keep the readable mobile view for those updates too.
      props.tree_position = 'main_to_middle'
      props.scale = MOBILE_SCALE
    }
  })

  f3Chart.setAfterUpdate(() => {
    updateHiddenAffordances()
    decorateCardAvatars()
    syncHistoryWithMain()
    peopleList.value = [...f3Chart!.store.getData()]
    focusedPersonId.value = f3Chart!.store.getMainId() ?? null
    if (profilePersonId.value && !peopleList.value.some(person => person.id === profilePersonId.value)) {
      profilePersonId.value = null
    }
  })

  f3Chart.updateTree({ initial: true, transition_time: 0 })

  if (openFirstPersonOnEdit && isEditing.value && f3EditTree) {
    openFirstPersonOnEdit = false
    requestAnimationFrame(() => {
      f3EditTree?.openFormWithId('0')
      requestAnimationFrame(() => {
        const editBtn = document.querySelector('.f3-form-cont .f3-edit-btn') as HTMLElement | null
        editBtn?.click()
      })
    })
  }
  openPendingEditForm()
}

function destroyChart() {
  mountedAvatarApps.forEach(app => app.unmount())
  mountedAvatarApps.length = 0
  f3EditTree?.destroy()
  f3EditTree = null
  f3Chart = null
  resetHiddenState()
  const container = document.querySelector('#FamilyChart')
  if (container) container.innerHTML = ''
}

const eventHandlers: Array<{ event: string; handler: EventListener }> = []

function addSSEListener(event: string, handler: EventListener) {
  events.addEventListener(event, handler)
  eventHandlers.push({ event, handler })
}

async function loadTree() {
  isLoading.value = true
  loadError.value = ''
  try {
    const data = await fetchTree()
    isTreeEmpty.value = data.length === 0
    currentData = data.length === 0 ? placeholderData() : data
    initChart(currentData)
  } catch (error) {
    console.error('Fetch tree error:', error)
    loadError.value = t('ui.loadTreeError')
  } finally {
    isLoading.value = false
  }
}

async function startEmptyTree() {
  if (isEmptyBusy.value) return
  isEmptyBusy.value = true
  openFirstPersonOnEdit = true
  try {
    const ok = await acquireLock()
    if (!ok) {
      openFirstPersonOnEdit = false
      showToast(isLockedByOther.value ? t('ui.lockedByOther') : t('ui.connectionError'), 4000, 'error')
    }
  } finally {
    isEmptyBusy.value = false
  }
}

onMounted(async () => {
  connect()
  window.addEventListener('popstate', handlePopState)
  chartContainerEl = document.querySelector<HTMLElement>('#FamilyChart')
  chartContainerEl?.addEventListener('click', handleHiddenBadgeClick, true)
  chartContainerEl?.addEventListener('pointerdown', handleChartPointerDown, true)
  window.addEventListener('pointermove', handleChartPointerMove, true)
  window.addEventListener('pointerup', handleChartPointerEnd, true)
  window.addEventListener('pointercancel', handleChartPointerEnd, true)
  chartContainerEl?.addEventListener('click', handleChartClickCapture, true)

  addSSEListener('locked', () => {
    isLockedByOther.value = true
  })

  addSSEListener('unlocked', () => {
    isLockedByOther.value = false
  })

  addSSEListener('lock_expired', () => {
    isEditing.value = false
    isLockedByOther.value = false
    showToast(t('ui.lockExpired'), 4000)
  })

  addSSEListener('tree_updated', () => {
    if (isEditing.value) return
    fetchTree().then(data => {
      isTreeEmpty.value = data.length === 0
      currentData = data.length === 0 ? placeholderData() : data
      initChart(currentData, false)
      showToast(t('ui.treeUpdated'), 2500, 'success')
    }).catch((error) => {
      console.error('Fetch tree error:', error)
      showToast(t('ui.connectionError'), 4000, 'error')
    })
  })

  await loadTree()
})

watch(localeRef, () => {
  if (isLoading.value) return
  if (isTreeEmpty.value) currentData = placeholderData()
  if (currentData.length) initChart(currentData, false)
})

watch(isEditing, (editing) => {
  if (editing) {
    profilePersonId.value = null
    isSearchOpen.value = false
  } else {
    isEditFormOpen.value = false
    pendingEditPersonId = null
  }
  if (isLoading.value) return
  if (currentData.length === 0) {
    isTreeEmpty.value = true
    currentData = placeholderData()
  }
  if (currentData.length) initChart(currentData, false)
})

onUnmounted(() => {
  window.removeEventListener('popstate', handlePopState)
  cancelScheduledHiddenDecoration()
  chartContainerEl?.removeEventListener('click', handleHiddenBadgeClick, true)
  chartContainerEl?.removeEventListener('pointerdown', handleChartPointerDown, true)
  window.removeEventListener('pointermove', handleChartPointerMove, true)
  window.removeEventListener('pointerup', handleChartPointerEnd, true)
  window.removeEventListener('pointercancel', handleChartPointerEnd, true)
  chartContainerEl?.removeEventListener('click', handleChartClickCapture, true)
  chartContainerEl = null
  if (saveTimer !== null) {
    clearTimeout(saveTimer)
    saveTimer = null
  }
  for (const { event, handler } of eventHandlers) {
    events.removeEventListener(event, handler)
  }
  eventHandlers.length = 0
  destroyChart()
})
</script>

<template>
  <div class="chart-root">
    <div id="FamilyChart" class="f3"></div>
    <div
      v-if="hiddenTotal > 0 && !rootVisible"
      class="hidden-notice"
      role="status"
      aria-live="polite"
    >
      <span class="hidden-notice-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M19 8v6M22 11h-6" />
        </svg>
      </span>
      <span class="hidden-notice-body">
        <span class="hidden-notice-title">{{ hiddenCountLabel }}</span>
        <span v-if="suggestedHiddenCard" class="hidden-notice-hint">{{ t('ui.hiddenNoticeHint') }}</span>
      </span>
      <button
        v-if="suggestedHiddenCard"
        type="button"
        class="hidden-notice-action"
        :title="t('ui.showHidden')"
        :aria-label="t('ui.showHidden')"
        @click="revealRoot"
      >
        {{ t('ui.showHidden') }}
      </button>
    </div>
    <div v-if="!isLoading && !loadError && isTreeEmpty && !isEditing" class="empty-state">
      <div class="empty-card">
        <span class="empty-mark"><BrandMark /></span>
        <h2 class="empty-title">{{ t('ui.emptyTitle') }}</h2>
        <p class="empty-text">{{ t('ui.emptyDescription') }}</p>
        <button
          type="button"
          class="empty-btn"
          :disabled="isEmptyBusy || isLockedByOther || !isConnected"
          @click="startEmptyTree"
        >
          {{ isLockedByOther ? t('ui.someoneEditing') : t('ui.addFirstPerson') }}
        </button>
      </div>
    </div>
    <div v-if="isLoading" class="chart-state" role="status">
      <div class="spinner" aria-hidden="true"></div>
      <p>{{ t('ui.loadingTree') }}</p>
    </div>
    <div v-else-if="loadError" class="chart-state chart-state-error" role="alert">
      <p>{{ loadError }}</p>
      <button type="button" class="retry-btn" @click="loadTree">{{ t('ui.retry') }}</button>
    </div>

    <BottomNavBar
      v-if="showBottomNav"
      :focused-person-name="focusedPersonName"
      :person-count="realPeopleCount"
      @open-search="isSearchOpen = true"
      @open-profile="openFocusedProfile"
      @recenter="handleRecenter"
    />

    <PersonSearchSheet
      :open="isSearchOpen"
      :people="peopleList"
      :focused-id="focusedPersonId"
      @close="isSearchOpen = false"
      @select="handleSelectFromSearch"
    />

    <PersonProfileSheet
      :open="!!profilePersonId"
      :person="profilePerson"
      :all-people="peopleList"
      :can-edit="!isLockedByOther && isConnected"
      @close="profilePersonId = null"
      @select-relative="handleSelectRelative"
      @edit-person="handleEditPersonFromProfile"
    />
  </div>
</template>
