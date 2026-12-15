<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import type { Datum } from 'family-chart'
import { useI18n } from '../i18n'
import {
  getPersonAvatar,
  getPersonField,
  getPersonFullName,
  getPersonInitials,
  getPersonLifespan,
  getPersonTone,
  getPersonYear,
  isRealPerson,
  type PersonTone,
} from '../utils/personDisplay'

const props = defineProps<{
  open: boolean
  people: Datum[]
  focusedId: string | null
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'select', personId: string): void
}>()

const { t } = useI18n()
const query = ref('')
const inputRef = ref<HTMLInputElement | null>(null)

interface SearchEntry {
  person: Datum
  name: string
  initials: string
  tone: PersonTone
  avatar: string
  lifespan: string
  focused: boolean
}

const results = computed<SearchEntry[]>(() => {
  const q = query.value.trim().toLowerCase()
  const entries: SearchEntry[] = []

  for (const person of props.people) {
    if (!isRealPerson(person)) continue
    const name = getPersonFullName(person)
    const birthYear = getPersonYear(getPersonField(person, 'birthday')) ?? ''
    const deathYear = getPersonYear(getPersonField(person, 'death date')) ?? ''
    const matches = !q
      || name.toLowerCase().includes(q)
      || birthYear.includes(q)
      || deathYear.includes(q)
    if (!matches) continue

    entries.push({
      person,
      name: name || '—',
      initials: getPersonInitials(person),
      tone: getPersonTone(person),
      avatar: getPersonAvatar(person),
      lifespan: getPersonLifespan(person),
      focused: person.id === props.focusedId,
    })
  }

  return entries
})

async function focusInput() {
  await nextTick()
  requestAnimationFrame(() => {
    inputRef.value?.focus()
    inputRef.value?.select()
  })
}

watch(() => props.open, (open) => {
  if (!open) return
  query.value = ''
  void focusInput()
})

function clearQuery() {
  query.value = ''
  inputRef.value?.focus()
}

function selectPerson(person: Datum) {
  emit('select', person.id)
  emit('close')
}

function handleKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape' && props.open) emit('close')
}

onMounted(() => document.addEventListener('keydown', handleKeydown))
onUnmounted(() => document.removeEventListener('keydown', handleKeydown))
</script>

<template>
  <Teleport to="body">
    <Transition name="sheet">
      <div v-if="open" class="sheet-overlay" @click.self="emit('close')">
        <div class="search-sheet" role="dialog" aria-modal="true" :aria-label="t('ui.searchPlaceholder')">
          <div class="sheet-handle" aria-hidden="true"></div>
          <div class="search-field">
            <svg class="search-icon" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.2-3.2" />
            </svg>
            <input
              ref="inputRef"
              v-model="query"
              type="text"
              class="search-input"
              :placeholder="t('ui.searchPlaceholder')"
              :aria-label="t('ui.searchPlaceholder')"
              autocomplete="off"
              autocapitalize="off"
              spellcheck="false"
              enterkeyhint="search"
            />
            <button
              v-if="query"
              type="button"
              class="search-clear"
              :aria-label="t('ui.close')"
              :title="t('ui.close')"
              @click="clearQuery"
            >
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true">
                <path d="M6 6l12 12M18 6 6 18" />
              </svg>
            </button>
          </div>

          <div class="search-results" role="listbox" :aria-label="t('ui.findPerson')">
            <p v-if="results.length === 0" class="search-empty">{{ t('ui.noSearchResults') }}</p>
            <button
              v-for="entry in results"
              :key="entry.person.id"
              type="button"
              class="search-result"
              :class="{ 'is-focused': entry.focused }"
              role="option"
              :aria-selected="entry.focused"
              @click="selectPerson(entry.person)"
            >
              <span class="result-avatar" :class="`tone-${entry.tone}`">
                <img v-if="entry.avatar" :src="entry.avatar" alt="" loading="lazy" />
                <span v-else class="avatar-initials">{{ entry.initials }}</span>
              </span>
              <span class="result-body">
                <span class="result-name">{{ entry.name }}</span>
                <span v-if="entry.lifespan" class="result-lifespan">{{ entry.lifespan }}</span>
              </span>
              <span v-if="entry.focused" class="result-focused" aria-hidden="true"></span>
            </button>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style src="./PersonSearchSheet.css" scoped></style>
