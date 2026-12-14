<script setup lang="ts">
import { ref } from 'vue'
import LanguageSwitcher from './LanguageSwitcher.vue'
import BrandMark from './BrandMark.vue'
import { useEditLock } from '../composables/useEditLock'
import { useSSE } from '../composables/useSSE'
import { useToast } from '../composables/useToast'
import { useAuth } from '../composables/useAuth'
import { useI18n } from '../i18n'

defineEmits<{ 'toggle-orientation': [] }>()
defineProps<{ title: string }>()

const { isLockedByOther, isEditing, acquireLock, releaseLock } = useEditLock()
const { isConnected, disconnect } = useSSE()
const { showToast } = useToast()
const { authEnabled, logout } = useAuth()
const { t } = useI18n()
const isBusy = ref(false)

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

async function handleLogout() {
  if (isBusy.value) return
  isBusy.value = true
  disconnect()
  await logout()
  isBusy.value = false
}
</script>

<template>
  <header class="app-header">
    <div class="brand">
      <span class="brand-mark"><BrandMark /></span>
      <span class="title">{{ title }}</span>
    </div>
    <div class="header-actions">
      <button
        v-if="!isEditing"
        class="btn-edit"
        :disabled="isBusy || isLockedByOther || !isConnected"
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
      <button
        v-if="authEnabled"
        class="icon-btn logout-btn"
        type="button"
        :title="t('ui.logout')"
        :aria-label="t('ui.logout')"
        :disabled="isBusy"
        @click="handleLogout"
      >
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
          <path d="M16 17l5-5-5-5" />
          <path d="M21 12H9" />
        </svg>
      </button>
    </div>
  </header>
</template>

<style src="./AppHeader.css" scoped></style>
