<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue'
import { useI18n } from '../i18n'
import type { LocaleCode } from '../i18n'

defineProps<{
  authEnabled: boolean
  disabled?: boolean
}>()

const emit = defineEmits<{
  (e: 'toggle-orientation'): void
  (e: 'rename'): void
  (e: 'export-json'): void
  (e: 'export-image'): void
  (e: 'logout'): void
}>()

const { t, locale, setLocale, supportedLocales } = useI18n()
const isOpen = ref(false)
const menuRef = ref<HTMLElement | null>(null)

function toggle() {
  isOpen.value = !isOpen.value
}

function close() {
  isOpen.value = false
}

function selectLocale(code: LocaleCode) {
  setLocale(code)
}

function emitAction(action: 'toggle-orientation' | 'rename' | 'export-json' | 'export-image' | 'logout') {
  close()
  if (action === 'toggle-orientation') emit('toggle-orientation')
  else if (action === 'rename') emit('rename')
  else if (action === 'export-json') emit('export-json')
  else if (action === 'export-image') emit('export-image')
  else emit('logout')
}

function handleClickOutside(e: MouseEvent) {
  if (menuRef.value && !menuRef.value.contains(e.target as Node)) {
    isOpen.value = false
  }
}

function handleKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape') isOpen.value = false
}

onMounted(() => {
  document.addEventListener('click', handleClickOutside)
  document.addEventListener('keydown', handleKeydown)
})

onUnmounted(() => {
  document.removeEventListener('click', handleClickOutside)
  document.removeEventListener('keydown', handleKeydown)
})
</script>

<template>
  <div class="app-menu" ref="menuRef">
    <button
      class="menu-btn"
      type="button"
      :title="t('ui.menu')"
      :aria-label="t('ui.menu')"
      :aria-expanded="isOpen"
      aria-haspopup="menu"
      :disabled="disabled"
      @click="toggle"
    >
      <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true">
        <circle cx="5" cy="12" r="1.8" />
        <circle cx="12" cy="12" r="1.8" />
        <circle cx="19" cy="12" r="1.8" />
      </svg>
    </button>
    <ul v-if="isOpen" class="menu-dropdown" role="menu">
      <li role="none">
        <button type="button" class="menu-item" role="menuitem" @click="emitAction('toggle-orientation')">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M17 1l4 4-4 4" />
            <path d="M3 11V9a4 4 0 0 1 4-4h14" />
            <path d="M7 23l-4-4 4-4" />
            <path d="M21 13v2a4 4 0 0 1-4 4H3" />
          </svg>
          {{ t('ui.toggleOrientation') }}
        </button>
      </li>
      <li class="menu-language" role="none">
        <div class="language-label">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="9" />
            <path d="M3 12h18" />
            <path d="M12 3a14 14 0 0 1 0 18a14 14 0 0 1 0-18Z" />
          </svg>
          <span>{{ t('ui.language') }}</span>
        </div>
        <div class="language-segment" role="group" :aria-label="t('ui.language')">
          <button
            v-for="loc in supportedLocales"
            :key="loc.code"
            type="button"
            class="lang-option"
            :class="{ active: loc.code === locale }"
            :aria-pressed="loc.code === locale"
            :title="loc.label"
            @click="selectLocale(loc.code)"
          >
            {{ loc.code.toUpperCase() }}
          </button>
        </div>
      </li>
      <li class="menu-divider" role="separator"></li>
      <li role="none">
        <button type="button" class="menu-item" role="menuitem" @click="emitAction('rename')">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M12 20h9" />
            <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
          </svg>
          {{ t('ui.renameTree') }}
        </button>
      </li>
      <li role="none">
        <button type="button" class="menu-item" role="menuitem" @click="emitAction('export-image')">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <rect x="3" y="3" width="18" height="18" rx="2" />
            <circle cx="8.5" cy="8.5" r="1.5" />
            <path d="m21 15-5-5L5 21" />
          </svg>
          {{ t('ui.exportImage') }}
        </button>
      </li>
      <li role="none">
        <button type="button" class="menu-item" role="menuitem" @click="emitAction('export-json')">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <path d="m7 10 5 5 5-5" />
            <path d="M12 15V3" />
          </svg>
          {{ t('ui.exportJson') }}
        </button>
      </li>
      <li v-if="authEnabled" class="menu-divider" role="separator"></li>
      <li v-if="authEnabled" role="none">
        <button type="button" class="menu-item menu-item-danger" role="menuitem" @click="emitAction('logout')">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
            <path d="m16 17 5-5-5-5" />
            <path d="M21 12H9" />
          </svg>
          {{ t('ui.logout') }}
        </button>
      </li>
    </ul>
  </div>
</template>

<style src="./AppMenu.css" scoped></style>
