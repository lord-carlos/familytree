<script setup lang="ts">
import { computed, onMounted, onUnmounted } from 'vue'
import type { Datum } from 'family-chart'
import { useI18n } from '../i18n'
import {
  getPersonAvatar,
  getPersonField,
  getPersonFullName,
  getPersonInitials,
  getPersonTone,
  isRealPerson,
  type PersonTone,
} from '../utils/personDisplay'

const props = defineProps<{
  open: boolean
  person: Datum | null
  allPeople: Datum[]
  canEdit: boolean
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'select-relative', personId: string): void
  (e: 'edit-person', personId: string): void
}>()

const { t } = useI18n()

const displayName = computed(() => props.person ? getPersonFullName(props.person) || '—' : '')
const avatar = computed(() => props.person ? getPersonAvatar(props.person, true) : '')
const initials = computed(() => props.person ? getPersonInitials(props.person) : '?')
const tone = computed<PersonTone>(() => props.person ? getPersonTone(props.person) : 'neutral')
const birthday = computed(() => props.person ? getPersonField(props.person, 'birthday') : '')
const deathDate = computed(() => props.person ? getPersonField(props.person, 'death date') : '')
const hasDates = computed(() => Boolean(birthday.value || deathDate.value))

interface RelativeChip {
  id: string
  name: string
  initials: string
  tone: PersonTone
  avatar: string
}

const peopleById = computed(() => {
  const map = new Map<string, Datum>()
  for (const person of props.allPeople) {
    if (isRealPerson(person)) map.set(person.id, person)
  }
  return map
})

function resolveRelatives(ids: string[] | undefined): RelativeChip[] {
  const chips: RelativeChip[] = []
  const seen = new Set<string>()
  for (const id of ids ?? []) {
    if (seen.has(id)) continue
    seen.add(id)
    const relative = peopleById.value.get(id)
    if (!relative) continue
    chips.push({
      id: relative.id,
      name: getPersonFullName(relative) || '—',
      initials: getPersonInitials(relative),
      tone: getPersonTone(relative),
      avatar: getPersonAvatar(relative),
    })
  }
  return chips
}

const parents = computed(() => resolveRelatives(props.person?.rels?.parents))
const spouses = computed(() => resolveRelatives(props.person?.rels?.spouses))
const children = computed(() => resolveRelatives(props.person?.rels?.children))

const relationGroups = computed(() => [
  { key: 'parents', label: t('ui.parents'), people: parents.value },
  { key: 'spouses', label: t('ui.spouses'), people: spouses.value },
  { key: 'children', label: t('ui.children'), people: children.value },
].filter(group => group.people.length > 0))

function handleKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape' && props.open) emit('close')
}

onMounted(() => document.addEventListener('keydown', handleKeydown))
onUnmounted(() => document.removeEventListener('keydown', handleKeydown))
</script>

<template>
  <Teleport to="body">
    <Transition name="sheet">
      <div v-if="open && person" class="sheet-overlay" @click.self="emit('close')">
        <div class="profile-sheet" role="dialog" aria-modal="true" :aria-label="displayName">
          <div class="sheet-handle" aria-hidden="true"></div>
          <button
            type="button"
            class="profile-close"
            :aria-label="t('ui.close')"
            :title="t('ui.close')"
            @click="emit('close')"
          >
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>

          <div class="profile-scroll">
            <div class="profile-hero">
              <div class="profile-avatar" :class="`tone-${tone}`">
                <img v-if="avatar" :src="avatar" :alt="displayName" />
                <span v-else class="profile-initials">{{ initials }}</span>
              </div>
              <h2 class="profile-name">{{ displayName }}</h2>
            </div>

            <div v-if="hasDates" class="profile-dates">
              <div v-if="birthday" class="date-row">
                <span class="date-label">{{ t('fields.birthday') }}</span>
                <span class="date-value">{{ birthday }}</span>
              </div>
              <div v-if="deathDate" class="date-row">
                <span class="date-label">{{ t('fields.death date') }}</span>
                <span class="date-value">{{ deathDate }}</span>
              </div>
            </div>
            <p v-else class="profile-no-dates">{{ t('ui.noDetailsYet') }}</p>

            <div v-if="relationGroups.length > 0" class="profile-relations">
              <section v-for="group in relationGroups" :key="group.key" class="relation-group">
                <h3 class="relation-title">{{ group.label }}</h3>
                <div class="relation-chips">
                  <button
                    v-for="relative in group.people"
                    :key="relative.id"
                    type="button"
                    class="relation-chip"
                    @click="emit('select-relative', relative.id)"
                  >
                    <span class="chip-avatar" :class="`tone-${relative.tone}`">
                      <img v-if="relative.avatar" :src="relative.avatar" alt="" loading="lazy" />
                      <span v-else>{{ relative.initials }}</span>
                    </span>
                    <span class="chip-name">{{ relative.name }}</span>
                  </button>
                </div>
              </section>
            </div>
          </div>

          <div class="profile-footer">
            <button
              type="button"
              class="edit-btn"
              :disabled="!canEdit"
              @click="person && emit('edit-person', person.id)"
            >
              <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M12 20h9" />
                <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
              </svg>
              {{ t('ui.editPerson') }}
            </button>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style src="./PersonProfileSheet.css" scoped></style>
