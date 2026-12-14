<script setup lang="ts">
import { ref, watch, onMounted, onUnmounted } from 'vue'
import { useConfirm } from '../composables/useConfirm'

const { isOpen, options, resolveConfirm } = useConfirm()
const confirmBtn = ref<HTMLButtonElement | null>(null)

function handleKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape' && isOpen.value) {
    resolveConfirm(false)
  }
}

watch(isOpen, (open) => {
  if (open) {
    requestAnimationFrame(() => confirmBtn.value?.focus())
  }
})

onMounted(() => document.addEventListener('keydown', handleKeydown))
onUnmounted(() => document.removeEventListener('keydown', handleKeydown))
</script>

<template>
  <Teleport to="body">
    <Transition name="dialog">
      <div v-if="isOpen && options" class="dialog-overlay" @click.self="resolveConfirm(false)">
        <div class="dialog-card" role="alertdialog" aria-modal="true" :aria-label="options.title">
          <h2 class="dialog-title">{{ options.title }}</h2>
          <p class="dialog-message">{{ options.message }}</p>
          <div class="dialog-actions">
            <button type="button" class="dialog-btn dialog-cancel" @click="resolveConfirm(false)">
              {{ options.cancelLabel }}
            </button>
            <button
              ref="confirmBtn"
              type="button"
              class="dialog-btn"
              :class="options.danger ? 'dialog-danger' : 'dialog-primary'"
              @click="resolveConfirm(true)"
            >
              {{ options.confirmLabel }}
            </button>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style src="./ConfirmDialog.css" scoped></style>
