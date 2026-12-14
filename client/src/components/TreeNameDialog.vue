<script setup lang="ts">
import { ref, watch, nextTick, onMounted, onUnmounted } from 'vue'
import { useI18n } from '../i18n'

const props = defineProps<{
  open: boolean
  currentName: string
  saving?: boolean
}>()

const emit = defineEmits<{
  (e: 'save', name: string): void
  (e: 'cancel'): void
}>()

const { t } = useI18n()
const name = ref('')
const inputRef = ref<HTMLInputElement | null>(null)

watch(() => props.open, async (open) => {
  if (open) {
    name.value = props.currentName
    await nextTick()
    requestAnimationFrame(() => {
      inputRef.value?.focus()
      inputRef.value?.select()
    })
  }
})

function submit() {
  const trimmed = name.value.trim()
  if (!trimmed || props.saving) return
  emit('save', trimmed)
}

function handleKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape' && props.open) emit('cancel')
}

onMounted(() => document.addEventListener('keydown', handleKeydown))
onUnmounted(() => document.removeEventListener('keydown', handleKeydown))
</script>

<template>
  <Teleport to="body">
    <Transition name="dialog">
      <div v-if="open" class="dialog-overlay" @click.self="emit('cancel')">
        <div class="dialog-card" role="dialog" aria-modal="true" :aria-label="t('ui.renameTree')">
          <h2 class="dialog-title">{{ t('ui.renameTree') }}</h2>
          <form @submit.prevent="submit">
            <label class="dialog-label" for="tree-name-input">{{ t('ui.treeName') }}</label>
            <input
              id="tree-name-input"
              ref="inputRef"
              v-model="name"
              type="text"
              class="dialog-input"
              maxlength="100"
              :placeholder="t('ui.treeName')"
            />
            <div class="dialog-actions">
              <button type="button" class="dialog-btn dialog-cancel" @click="emit('cancel')">
                {{ t('ui.cancel') }}
              </button>
              <button type="submit" class="dialog-btn dialog-primary" :disabled="!name.trim() || saving">
                {{ saving ? t('ui.saving') : t('ui.save') }}
              </button>
            </div>
          </form>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style src="./TreeNameDialog.css" scoped></style>
