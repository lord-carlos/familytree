<script setup lang="ts">
import { onMounted, onUnmounted, createApp, h, ref, watch } from 'vue'
import * as f3 from 'family-chart'
import './FamilyChart.css'
import AvatarUpload from './AvatarUpload.vue'
import { useI18n } from '../i18n'
import { useSSE } from '../composables/useSSE'
import { useEditLock } from '../composables/useEditLock'
import { useToast } from '../composables/useToast'
import { useAuth } from '../composables/useAuth'

type ChartType = ReturnType<typeof f3.createChart>
type EditTreeType = ReturnType<ChartType['editTree']>
type FormCreatorWithDatumId = { datum_id: string }

let f3Chart: ChartType | null = null
let f3EditTree: EditTreeType | null = null
const mountedAvatarApps: ReturnType<typeof createApp>[] = []
let currentData: f3.Data = []

const { t, localeRef } = useI18n()
const { events, connect, clientId } = useSSE()
const { isLockedByOther, isEditing } = useEditLock()
const { showToast } = useToast()
const { apiFetch } = useAuth()

const isVertical = ref(localStorage.getItem('orientation') !== 'horizontal')
const isLoading = ref(true)
const loadError = ref('')

const MOBILE_QUERY = '(max-width: 768px)'
const MOBILE_SCALE = 0.72

function isMobile() {
  return window.matchMedia(MOBILE_QUERY).matches
}

function applyReadableMobileView() {
  if (!f3Chart || !isMobile() || currentData.length <= 4) return
  f3Chart.updateTree({ tree_position: 'main_to_middle', scale: MOBILE_SCALE, transition_time: 0 })
}

function toggleOrientation() {
  isVertical.value = !isVertical.value
  localStorage.setItem('orientation', isVertical.value ? 'vertical' : 'horizontal')
  if (isVertical.value) {
    f3Chart?.setOrientationVertical()
  } else {
    f3Chart?.setOrientationHorizontal()
  }
  f3Chart?.updateTree()
  applyReadableMobileView()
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
    data: { 'first name': t('ui.click'), 'last name': t('ui.toEdit'), 'birthday': '', 'death date': '', 'avatar': '', gender: 'M' },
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

function setupFormExtensions(cont: HTMLElement, form_creator: FormCreatorWithDatumId) {
  const form = cont.tagName === 'FORM' ? cont : cont.querySelector('form')
  const isFieldEditable = form ? !form.classList.contains('non-editable') : true
  const personId = form_creator.datum_id

  const closeBtn = cont.querySelector('.f3-close-btn')
  if (closeBtn) closeBtn.setAttribute('title', t('ui.close'))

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

  // Opening the form makes family-chart re-fit the tree; restore readable zoom on mobile.
  if (isMobile()) {
    requestAnimationFrame(() => requestAnimationFrame(applyReadableMobileView))
  }
}

function initChart(data: f3.Data, animate = true) {
  destroyChart()

  f3Chart = f3.createChart('#FamilyChart', data)
    .setTransitionTime(animate ? 500 : 0)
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

  const f3Card = f3Chart.setCardHtml()
    .setCardDisplay([['first name', 'last name'], ['birthday'], ['death date']])
    .setMiniTree(true)
    .setStyle('imageCircle')
    .setOnHoverPathToMain()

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
        saveTree(currentData).catch((error) => {
          console.error('Save error:', error)
          showToast(t('ui.saveFailed'), 4500, 'error')
        })
      }
    })

    f3EditTree!.setEdit()
  }

  f3Chart.updateTree({ initial: true })

  // On small screens "fit" zooms the whole tree out until names are unreadable.
  // Start at a readable zoom focused on the main person; the user can pan/zoom.
  applyReadableMobileView()
}

function destroyChart() {
  mountedAvatarApps.forEach(app => app.unmount())
  mountedAvatarApps.length = 0
  f3EditTree?.destroy()
  f3EditTree = null
  f3Chart = null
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
    let data = await fetchTree()
    if (data.length === 0) data = placeholderData()
    currentData = data
    initChart(data)
  } catch (error) {
    console.error('Fetch tree error:', error)
    loadError.value = t('ui.loadTreeError')
  } finally {
    isLoading.value = false
  }
}

onMounted(async () => {
  connect()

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
  if (!isLoading.value && currentData.length) initChart(currentData, false)
})

watch(isEditing, () => {
  if (!isLoading.value && currentData.length) initChart(currentData, false)
})

onUnmounted(() => {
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
    <div v-if="isLoading" class="chart-state" role="status">
      <div class="spinner" aria-hidden="true"></div>
      <p>{{ t('ui.loadingTree') }}</p>
    </div>
    <div v-else-if="loadError" class="chart-state chart-state-error" role="alert">
      <p>{{ loadError }}</p>
      <button type="button" class="retry-btn" @click="loadTree">{{ t('ui.retry') }}</button>
    </div>
  </div>
</template>
