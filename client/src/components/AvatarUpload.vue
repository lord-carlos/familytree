<script setup lang="ts">
import { ref, computed } from 'vue'
import AvatarCropper from './AvatarCropper.vue'
import { useI18n } from '../i18n'
import { useAuth } from '../composables/useAuth'
import { useToast } from '../composables/useToast'

const { t } = useI18n()
const { apiFetch } = useAuth()
const { showToast } = useToast()

const props = defineProps<{
  personId: string
  currentAvatar?: string
}>()

const emit = defineEmits<{
  (e: 'update:avatar', url: string): void
}>()

const showCropper = ref(false)
const imageSrc = ref('')
const isUploading = ref(false)
const localPreviewUrl = ref('')
const fileInputRef = ref<HTMLInputElement | null>(null)

const avatarUrl = computed(() => {
  if (localPreviewUrl.value) return localPreviewUrl.value
  if (!props.currentAvatar) return ''
  return props.currentAvatar
})

function triggerFilePicker() {
  if (isUploading.value) return
  fileInputRef.value?.click()
}

function handleFileSelect(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return

  const reader = new FileReader()
  reader.onload = (e) => {
    imageSrc.value = e.target?.result as string
    showCropper.value = true
  }
  reader.readAsDataURL(file)

  input.value = ''
}

async function handleCropConfirm(payload: { thumbnail: Blob; full: Blob }) {
  showCropper.value = false

  localPreviewUrl.value = URL.createObjectURL(payload.thumbnail)
  isUploading.value = true

  try {
    const formData = new FormData()
    formData.append('thumbnail', payload.thumbnail, 'thumbnail.webp')
    formData.append('full', payload.full, 'full.webp')

    const response = await apiFetch(`/api/images/${props.personId}`, {
      method: 'POST',
      body: formData,
    })

    if (!response.ok) throw new Error('Upload failed')

    const data = await response.json()
    URL.revokeObjectURL(localPreviewUrl.value)
    localPreviewUrl.value = data.thumbnailUrl
    emit('update:avatar', data.thumbnailUrl)
  } catch (error) {
    console.error('Upload error:', error)
    URL.revokeObjectURL(localPreviewUrl.value)
    localPreviewUrl.value = ''
    showToast(t('ui.uploadFailed'), 4500, 'error')
  } finally {
    isUploading.value = false
  }
}

function handleCropCancel() {
  showCropper.value = false
  imageSrc.value = ''
}
</script>

<template>
  <div class="avatar-upload">
    <button
      type="button"
      class="avatar-preview"
      :disabled="isUploading"
      :aria-label="t('ui.changePhoto')"
      @click="triggerFilePicker"
    >
      <img
        v-if="avatarUrl"
        :src="avatarUrl"
        alt=""
        class="avatar-image"
      />
      <div v-else class="avatar-placeholder">
        <svg viewBox="0 0 24 24" width="42" height="42" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <circle cx="12" cy="8" r="4" />
          <path d="M4 20c0-3.6 3.6-6 8-6s8 2.4 8 6" />
        </svg>
      </div>
      <div v-if="isUploading" class="avatar-loading-overlay">
        <div class="spinner"></div>
      </div>
      <span class="avatar-badge" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
          <circle cx="12" cy="13" r="4" />
        </svg>
      </span>
    </button>
    <input
      ref="fileInputRef"
      type="file"
      accept="image/*"
      class="file-input"
      @change="handleFileSelect"
    />

    <Teleport to="body">
      <AvatarCropper
        v-if="showCropper"
        :image-src="imageSrc"
        @confirm="handleCropConfirm"
        @cancel="handleCropCancel"
      />
    </Teleport>
  </div>
</template>

<style src="./AvatarUpload.css" scoped></style>
