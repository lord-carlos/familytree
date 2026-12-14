<script setup lang="ts">
import { ref } from 'vue'
import BrandMark from './BrandMark.vue'
import { useAuth } from '../composables/useAuth'
import { useI18n } from '../i18n'

const pageTitle = import.meta.env.VITE_PAGE_TITLE || 'Family Tree'
const { login } = useAuth()
const { t } = useI18n()

const password = ref('')
const error = ref('')
const isLoading = ref(false)

async function handleSubmit() {
  if (!password.value || isLoading.value) return
  error.value = ''
  isLoading.value = true
  const result = await login(password.value)
  isLoading.value = false
  if (!result.success) {
    if (result.error === 'Wrong password') {
      error.value = t('auth.wrongPassword')
    } else if (result.error === 'Network error') {
      error.value = t('auth.networkError')
    } else {
      error.value = result.error || t('ui.loginFailed')
    }
    password.value = ''
  }
}

function clearError() {
  if (error.value) error.value = ''
}
</script>

<template>
  <div class="login-screen">
    <div class="login-brand">
      <span class="brand-mark"><BrandMark /></span>
      <span class="brand-title">{{ pageTitle }}</span>
    </div>
    <div class="login-card">
      <h1 class="login-title">{{ t('auth.title') }}</h1>
      <form class="login-form" @submit.prevent="handleSubmit">
        <input
          v-model="password"
          type="password"
          class="login-input"
          :class="{ 'has-error': error }"
          :placeholder="t('auth.password')"
          :aria-label="t('auth.password')"
          :aria-invalid="!!error"
          autocomplete="current-password"
          autofocus
          @input="clearError"
        />
        <button type="submit" class="login-button" :disabled="isLoading || !password">
          {{ isLoading ? t('auth.loading') : t('auth.submit') }}
        </button>
      </form>
      <p v-if="error" class="login-error" role="alert">{{ error }}</p>
    </div>
  </div>
</template>

<style src="./Login.css" scoped></style>
