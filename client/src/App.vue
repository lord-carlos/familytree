<script setup lang="ts">
import { ref, onMounted } from 'vue'
import FamilyChart from './components/FamilyChart.vue'
import AppHeader from './components/AppHeader.vue'
import Toast from './components/Toast.vue'
import ConfirmDialog from './components/ConfirmDialog.vue'
import Login from './components/Login.vue'
import BrandMark from './components/BrandMark.vue'
import { useAuth } from './composables/useAuth'
import { useI18n } from './i18n'

const pageTitle = import.meta.env.VITE_PAGE_TITLE || 'Family Tree'
const familyChartRef = ref<InstanceType<typeof FamilyChart>>()
const { isAuthenticated, isChecking, checkAuth } = useAuth()
const { t } = useI18n()

function handleToggleOrientation() {
  familyChartRef.value?.toggleOrientation()
}

onMounted(() => {
  checkAuth()
})
</script>

<template>
  <div v-if="isChecking" class="app loading-screen">
    <div class="loading-brand">
      <span class="brand-mark"><BrandMark /></span>
      <span class="loading-title">{{ pageTitle }}</span>
    </div>
    <div class="spinner" aria-hidden="true"></div>
    <p class="loading-text">{{ t('ui.loading') }}</p>
  </div>
  <Login v-else-if="!isAuthenticated" />
  <main v-else class="app">
    <AppHeader :title="pageTitle" @toggle-orientation="handleToggleOrientation" />
    <FamilyChart ref="familyChartRef" />
    <Toast />
    <ConfirmDialog />
  </main>
</template>

<style src="./App.css" scoped></style>
