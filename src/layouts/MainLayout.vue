<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { layoutMode, psychologistName } from '../services/database'
import { isDriveConnected } from '../services/googleDrive'

const route = useRoute()
const isSidebarOpen = ref(false)
const viewportWidth = ref(typeof window !== 'undefined' ? window.innerWidth : 1200)
const isAutoMobile = ref(false)

function detectBrowserMobileMode() {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return false
  }

  const ua = navigator.userAgent || ''
  const hasMobileUaToken = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile/i.test(ua)
  const uaDataMobile =
    navigator.userAgentData && typeof navigator.userAgentData.mobile === 'boolean'
      ? navigator.userAgentData.mobile
      : null

  const isTouchDevice = navigator.maxTouchPoints > 1 && window.matchMedia('(pointer: coarse)').matches
  const requestedDesktopSite =
    isTouchDevice && !hasMobileUaToken && uaDataMobile !== true && window.innerWidth >= 960

  if (requestedDesktopSite) {
    return false
  }

  if (uaDataMobile === true || hasMobileUaToken) {
    return true
  }

  return viewportWidth.value <= 960
}

function updateViewport() {
  viewportWidth.value = window.innerWidth
  isAutoMobile.value = detectBrowserMobileMode()
}

const isMobileLayout = computed(() => {
  if (layoutMode.value === 'mobile') return true
  if (layoutMode.value === 'desktop') return false
  return isAutoMobile.value
})

const greeting = computed(() => {
  const hour = new Date().getHours()
  if (hour < 12) return 'Bom dia'
  if (hour < 18) return 'Boa tarde'
  return 'Boa noite'
})

const userInitial = computed(() => {
  const trimmed = (psychologistName.value || '').trim()
  return trimmed ? trimmed.charAt(0).toUpperCase() : 'P'
})

const navItems = [
  { to: '/', label: 'Painel', icon: 'space_dashboard' },
  { to: '/patients', label: 'Pacientes', icon: 'group' },
  { to: '/agenda', label: 'Agenda', icon: 'calendar_month' },
  { to: '/sessions', label: 'Sessões', icon: 'event_available' },
  { to: '/records', label: 'Prontuários', icon: 'clinical_notes' },
  { to: '/summary', label: 'Resumo', icon: 'monitoring' },
  { to: '/settings', label: 'Configurações', icon: 'settings' },
]

function isNavItemActive(itemTo) {
  if (itemTo === '/') {
    return route.path === '/'
  }
  return route.path.startsWith(itemTo)
}

const currentPageTitle = computed(() => {
  if (route.path === '/patients/new') return 'Novo paciente'
  if (route.path.startsWith('/patients/edit')) return 'Editar paciente'
  const matched = navItems.find((item) => isNavItemActive(item.to))
  return matched ? matched.label : 'Painel'
})

function toggleSidebar() {
  isSidebarOpen.value = !isSidebarOpen.value
}

function closeSidebar() {
  isSidebarOpen.value = false
}

watch(
  () => route.fullPath,
  () => {
    closeSidebar()
  }
)

watch(isMobileLayout, (mobile) => {
  if (!mobile) {
    closeSidebar()
  }
})

onMounted(() => {
  updateViewport()
  window.addEventListener('resize', updateViewport)
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', updateViewport)
})
</script>

<template>
  <div class="app-shell" :class="{ 'is-mobile': isMobileLayout, 'is-desktop': !isMobileLayout }">
    <header class="mobile-topbar">
      <button type="button" class="hamburger-btn" aria-label="Abrir menu" @click="toggleSidebar">
        <span class="material-symbols-outlined">menu</span>
      </button>
      <span class="mobile-page-title">{{ currentPageTitle }}</span>
    </header>

    <div v-if="isSidebarOpen" class="sidebar-backdrop" @click="closeSidebar" />

    <aside class="sidebar" :class="{ open: isSidebarOpen }">
      <div class="sidebar-header">
        <div class="brand-group">
          <div class="brand-icon">
            <span class="material-symbols-outlined">psychology</span>
          </div>
          <div>
            <h1 class="brand">SGPsic Lite</h1>
            <div class="brand-subtitle">Gestão Clínica</div>
          </div>
        </div>
        <button type="button" class="sidebar-close-btn" aria-label="Fechar menu" @click="closeSidebar">
          <span class="material-symbols-outlined">close</span>
        </button>
      </div>

      <div class="user-profile-card">
        <div class="avatar-circle">{{ userInitial }}</div>
        <div class="user-profile-info">
          <span class="user-greeting-label">{{ greeting }},</span>
          <span class="user-name-label">{{ psychologistName }}</span>
        </div>
      </div>

      <nav class="sidebar-nav">
        <RouterLink
          v-for="item in navItems"
          :key="item.to"
          :to="item.to"
          class="nav-link"
          :class="{ active: isNavItemActive(item.to) }"
          @click="closeSidebar"
        >
          <span class="material-symbols-outlined">{{ item.icon }}</span>
          <span>{{ item.label }}</span>
        </RouterLink>
      </nav>

      <div class="sidebar-footer">
        <RouterLink
          to="/settings"
          class="drive-pill"
          :class="isDriveConnected ? 'connected' : 'disconnected'"
          @click="closeSidebar"
        >
          <span class="material-symbols-outlined" style="font-size: 16px">
            {{ isDriveConnected ? 'cloud_done' : 'cloud_off' }}
          </span>
          <span>{{ isDriveConnected ? 'Drive sincronizado' : 'Backup local' }}</span>
        </RouterLink>
      </div>
    </aside>

    <main class="content">
      <slot />
    </main>
  </div>
</template>
