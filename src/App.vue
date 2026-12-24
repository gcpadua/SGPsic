<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import AppUpdateBanner from './components/AppUpdateBanner.vue'
import DriveSyncOverlay from './components/DriveSyncOverlay.vue'
import SecurityOnboardingModal from './components/SecurityOnboardingModal.vue'
import MainLayout from './layouts/MainLayout.vue'
import { databaseVersion, psychologistName } from './services/database'

const route = useRoute()
const useMainLayout = computed(() => {
  if (route.meta.layout === 'none') return false
  if (!psychologistName.value) return false
  return true
})
</script>

<template>
  <MainLayout v-if="useMainLayout">
    <RouterView :key="databaseVersion" />
  </MainLayout>
  <RouterView v-else :key="databaseVersion" />
  <DriveSyncOverlay />
  <SecurityOnboardingModal />
  <AppUpdateBanner />
</template>
