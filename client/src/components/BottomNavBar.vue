<script setup lang="ts">
import { useI18n } from '../i18n'

defineProps<{
  focusedPersonName?: string | null
  personCount?: number
}>()

const emit = defineEmits<{
  (e: 'open-search'): void
  (e: 'open-profile'): void
  (e: 'recenter'): void
}>()

const { t } = useI18n()
</script>

<template>
  <nav class="bottom-nav" :aria-label="t('ui.findPerson')">
    <button
      type="button"
      class="nav-btn nav-search"
      :title="t('ui.findPerson')"
      :aria-label="t('ui.findPerson')"
      @click="emit('open-search')"
    >
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <circle cx="11" cy="11" r="7" />
        <path d="m20 20-3.2-3.2" />
      </svg>
      <span class="nav-label">{{ t('ui.findPerson') }}</span>
      <span v-if="personCount && personCount > 0" class="nav-count">{{ personCount }}</span>
    </button>

    <template v-if="focusedPersonName">
      <span class="nav-divider" aria-hidden="true"></span>
      <button
        type="button"
        class="nav-btn nav-profile"
        :title="t('ui.viewProfile')"
        :aria-label="t('ui.viewProfile')"
        @click="emit('open-profile')"
      >
        <span class="nav-dot" aria-hidden="true"></span>
        <span class="nav-profile-name">{{ focusedPersonName }}</span>
        <svg class="nav-info-icon" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
          <path d="M12 11v5" />
          <path d="M12 8h.01" />
        </svg>
      </button>
    </template>

    <button
      type="button"
      class="nav-btn nav-recenter"
      :title="t('ui.recenter')"
      :aria-label="t('ui.recenter')"
      @click="emit('recenter')"
    >
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="7" />
        <circle cx="12" cy="12" r="2.5" />
        <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
      </svg>
    </button>
  </nav>
</template>

<style src="./BottomNavBar.css" scoped></style>
