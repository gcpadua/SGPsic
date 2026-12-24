import { createRouter, createWebHistory } from 'vue-router'
import HomeView from '../views/HomeView.vue'
import WelcomeView from '../views/WelcomeView.vue'
import UnlockView from '../views/UnlockView.vue'
import PatientsListView from '../views/PatientsListView.vue'
import PatientFormView from '../views/PatientFormView.vue'
import AgendaView from '../views/AgendaView.vue'
import SessionsView from '../views/SessionsView.vue'
import RecordsView from '../views/RecordsView.vue'
import SummaryView from '../views/SummaryView.vue'
import SettingsView from '../views/SettingsView.vue'
import PrivacyView from '../views/PrivacyView.vue'
import TermsView from '../views/TermsView.vue'
import { APP_ENV } from '../config/env'
import { isDatabaseLocked, loadDatabase, psychologistName } from '../services/database'

const DEFAULT_TITLE = 'SGPsic Lite — Gestão Clínica Local-First para Consultórios de Psicologia'

function getSiteOrigin() {
  if (APP_ENV.siteUrl) return APP_ENV.siteUrl
  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin.replace(/\/+$/, '')
  }
  return ''
}

const routes = [
  {
    path: '/',
    name: 'dashboard',
    component: HomeView,
    meta: { canonicalPath: '/', title: DEFAULT_TITLE },
  },
  {
    path: '/welcome',
    name: 'welcome',
    component: WelcomeView,
    meta: { layout: 'none', canonicalPath: '/', title: DEFAULT_TITLE },
  },
  { path: '/unlock', name: 'unlock', component: UnlockView, meta: { layout: 'none' } },
  {
    path: '/privacy',
    name: 'privacy',
    component: PrivacyView,
    meta: {
      public: true,
      canonicalPath: '/privacy',
      title: 'Política de Privacidade — SGPsic Lite',
    },
  },
  {
    path: '/tos',
    name: 'tos',
    component: TermsView,
    meta: {
      public: true,
      canonicalPath: '/tos',
      title: 'Termos de Serviço — SGPsic Lite',
    },
  },
  { path: '/patients', name: 'patients', component: PatientsListView },
  { path: '/patients/new', name: 'patients-new', component: PatientFormView },
  { path: '/patients/edit/:id', name: 'patients-edit', component: PatientFormView },
  { path: '/agenda', name: 'agenda', component: AgendaView },
  { path: '/sessions', name: 'sessions', component: SessionsView },
  { path: '/records', name: 'records', component: RecordsView },
  { path: '/summary', name: 'summary', component: SummaryView },
  { path: '/settings', name: 'settings', component: SettingsView },
]

const router = createRouter({
  history: createWebHistory(),
  routes,
})

router.beforeEach(async (to) => {
  if (to.meta.public) {
    if (localStorage.getItem('psychologist_name') || psychologistName.value) {
      await loadDatabase()
    }
    return true
  }

  await loadDatabase()

  if (isDatabaseLocked.value) {
    if (to.path !== '/unlock') {
      return '/unlock'
    }
    return true
  }

  const hasName = Boolean(localStorage.getItem('psychologist_name') || psychologistName.value)

  if (to.path === '/unlock') {
    return '/'
  }

  if (!hasName && to.path !== '/' && to.path !== '/welcome') {
    return '/'
  }

  if (hasName && to.path === '/welcome') {
    return '/'
  }

  return true
})

router.afterEach((to) => {
  if (typeof document === 'undefined') return

  document.title = to.meta.title || DEFAULT_TITLE

  const origin = getSiteOrigin()
  if (!origin) return

  const path = to.meta.canonicalPath || (to.path === '/' ? '/' : to.path)
  const canonicalUrl = `${origin}${path}`
  let link = document.querySelector('link[rel="canonical"]')
  if (!link) {
    link = document.createElement('link')
    link.setAttribute('rel', 'canonical')
    document.head.appendChild(link)
  }
  link.setAttribute('href', canonicalUrl)
})

export default router
