<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue'
import LanguageSwitcher from './LanguageSwitcher.vue'
import BrandMark from './BrandMark.vue'
import AppMenu from './AppMenu.vue'
import TreeNameDialog from './TreeNameDialog.vue'
import { useEditLock } from '../composables/useEditLock'
import { useSSE } from '../composables/useSSE'
import { useToast } from '../composables/useToast'
import { useAuth } from '../composables/useAuth'
import { useTreeMeta } from '../composables/useTreeMeta'
import { useSaveStatus } from '../composables/useSaveStatus'
import { useTreeExport } from '../composables/useTreeExport'
import { useI18n } from '../i18n'

const props = defineProps<{ title: string }>()
defineEmits<{ 'toggle-orientation': [] }>()

const { isLockedByOther, isEditing, acquireLock, releaseLock, resetLockState } = useEditLock()
const { isConnected, hasConnected, connectionFailed, disconnect, events } = useSSE()
const { showToast } = useToast()
const { authEnabled, logout } = useAuth()
const { treeName, fetchTreeName, renameTree, setTreeName } = useTreeMeta()
const { saveState } = useSaveStatus()
const { exportTreeJson, exportTreeImage } = useTreeExport()
const { t } = useI18n()

const isBusy = ref(false)
const isExporting = ref(false)
const showRenameDialog = ref(false)
const isRenaming = ref(false)

const displayTitle = computed(() => treeName.value || props.title)
const showOffline = computed(() => !isConnected.value && (hasConnected.value || connectionFailed.value))

const saveLabel = computed(() => {
  if (saveState.value === 'saving') return t('ui.saving')
  if (saveState.value === 'saved') return t('ui.saved')
  return t('ui.saveFailed')
})

function handleTreeNameUpdated(event: Event) {
  const name = (event as CustomEvent<{ name?: string }>).detail?.name
  if (typeof name === 'string') setTreeName(name)
}

onMounted(async () => {
  events.addEventListener('tree_name_updated', handleTreeNameUpdated)
  try {
    await fetchTreeName()
  } catch (error) {
    console.error('Fetch tree name error:', error)
  }
})

onUnmounted(() => {
  events.removeEventListener('tree_name_updated', handleTreeNameUpdated)
})

async function handleEditClick() {
  if (isBusy.value) return
  isBusy.value = true
  const ok = await acquireLock()
  isBusy.value = false
  if (!ok) {
    showToast(t('ui.lockedByOther'), 4000, 'error')
  }
}

async function handleDoneClick() {
  if (isBusy.value) return
  isBusy.value = true
  const ok = await releaseLock()
  isBusy.value = false
  if (!ok) {
    showToast(t('ui.connectionError'), 4000, 'error')
  }
}

async function handleRename(name: string) {
  isRenaming.value = true
  try {
    await renameTree(name)
    showRenameDialog.value = false
  } catch (error) {
    console.error('Rename error:', error)
    showToast(t('ui.saveFailed'), 4000, 'error')
  } finally {
    isRenaming.value = false
  }
}

async function handleExportJson() {
  if (isExporting.value) return
  isExporting.value = true
  try {
    await exportTreeJson(displayTitle.value)
  } catch (error) {
    console.error('Export error:', error)
    showToast(t('ui.exportFailed'), 4000, 'error')
  } finally {
    isExporting.value = false
  }
}

async function handleExportImage() {
  if (isExporting.value) return
  isExporting.value = true
  try {
    await exportTreeImage(displayTitle.value)
  } catch (error) {
    console.error('Export error:', error)
    showToast(t('ui.exportFailed'), 4000, 'error')
  } finally {
    isExporting.value = false
  }
}

async function handleLogout() {
  if (isBusy.value) return
  isBusy.value = true
  resetLockState()
  disconnect()
  await logout()
  isBusy.value = false
}
</script>

<template>
  <header class="app-header">
    <div class="brand">
      <span class="brand-mark"><BrandMark /></span>
      <button
        type="button"
        class="title-btn"
        :title="t('ui.renameTree')"
        :aria-label="t('ui.renameTree')"
        @click="showRenameDialog = true"
      >
        <span class="title">{{ displayTitle }}</span>
        <svg class="title-pencil" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M12 20h9" />
          <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
        </svg>
      </button>
      <span
        v-if="saveState !== 'idle'"
        class="save-status"
        :class="`save-${saveState}`"
        :title="saveLabel"
        role="status"
      >
        <span class="status-dot"></span>
        <span class="status-label">{{ saveLabel }}</span>
      </span>
      <span
        v-if="showOffline"
        class="connection-status"
        :title="t('ui.offlineHint')"
        role="status"
      >
        <span class="status-dot"></span>
        <span class="status-label">{{ t('ui.offline') }}</span>
      </span>
    </div>
    <div class="header-actions">
      <button
        v-if="!isEditing"
        class="btn-edit"
        :disabled="isBusy || isLockedByOther || !isConnected"
        :title="!isConnected ? t('ui.offlineHint') : undefined"
        @click="handleEditClick"
      >
        {{ isLockedByOther ? t('ui.someoneEditing') : t('ui.edit') }}
      </button>
      <button
        v-else
        class="btn-done"
        :disabled="isBusy"
        @click="handleDoneClick"
      >
        {{ t('ui.doneEditing') }}
      </button>
      <LanguageSwitcher />
      <button
        class="icon-btn toggle-btn"
        type="button"
        :title="t('ui.toggleOrientation')"
        :aria-label="t('ui.toggleOrientation')"
        @click="$emit('toggle-orientation')"
      >
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M17 1l4 4-4 4" />
          <path d="M3 11V9a4 4 0 0 1 4-4h14" />
          <path d="M7 23l-4-4 4-4" />
          <path d="M21 13v2a4 4 0 0 1-4 4H3" />
        </svg>
      </button>
      <AppMenu
        :auth-enabled="authEnabled"
        :disabled="isBusy || isExporting"
        @rename="showRenameDialog = true"
        @export-json="handleExportJson"
        @export-image="handleExportImage"
        @logout="handleLogout"
      />
    </div>
  </header>
  <TreeNameDialog
    :open="showRenameDialog"
    :current-name="displayTitle"
    :saving="isRenaming"
    @save="handleRename"
    @cancel="showRenameDialog = false"
  />
</template>

<style src="./AppHeader.css" scoped></style>
