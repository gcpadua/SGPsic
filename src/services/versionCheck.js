import { ref } from 'vue'
import { APP_ENV } from '../config/env'

const MIN_CHECK_INTERVAL_MS = 60 * 1000
const PERIODIC_POLL_INTERVAL_MS = 5 * 60 * 1000
const INITIAL_CHECK_DELAY_MS = 5 * 1000

export const currentBuildVersion = APP_ENV.buildVersion
export const latestBuildVersion = ref('')
export const isUpdateAvailable = ref(false)
export const isUpdateDismissed = ref(false)

let lastCheckTimestamp = 0
let inFlightCheck = null

export async function checkForAppUpdate({ force = false } = {}) {
  if (!currentBuildVersion || typeof fetch !== 'function') return false
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return false

  const now = Date.now()
  if (!force && now - lastCheckTimestamp < MIN_CHECK_INTERVAL_MS) {
    return isUpdateAvailable.value
  }
  if (inFlightCheck) return inFlightCheck

  lastCheckTimestamp = now
  inFlightCheck = (async () => {
    try {
      const response = await fetch(`/version.json?t=${now}`, {
        cache: 'no-store',
        headers: {
          'Cache-Control': 'no-cache',
        },
      })
      if (!response.ok) return false

      const contentType = response.headers.get('content-type') || ''
      if (!contentType.includes('application/json')) return false

      const data = await response.json()
      const remoteVersion = String(data?.version || '').trim()

      if (remoteVersion && remoteVersion !== currentBuildVersion) {
        if (latestBuildVersion.value !== remoteVersion) {
          latestBuildVersion.value = remoteVersion
          isUpdateDismissed.value = false
        }
        isUpdateAvailable.value = true
        return true
      }

      return false
    } catch {
      return false
    } finally {
      inFlightCheck = null
    }
  })()

  return inFlightCheck
}

export function dismissUpdateBanner() {
  isUpdateDismissed.value = true
}

export function reloadToLatestVersion() {
  if (typeof window !== 'undefined') {
    window.location.reload()
  }
}

export function startVersionPolling() {
  if (typeof window === 'undefined' || !currentBuildVersion) {
    return () => {}
  }

  const handleVisibilityChange = () => {
    if (document.visibilityState === 'visible') {
      checkForAppUpdate()
    }
  }

  const handleFocus = () => {
    checkForAppUpdate()
  }

  const handleOnline = () => {
    checkForAppUpdate({ force: true })
  }

  const handlePreloadError = () => {
    isUpdateAvailable.value = true
    isUpdateDismissed.value = false
  }

  const initialTimer = setTimeout(() => {
    checkForAppUpdate({ force: true })
  }, INITIAL_CHECK_DELAY_MS)

  const pollTimer = setInterval(() => {
    if (document.visibilityState === 'visible') {
      checkForAppUpdate()
    }
  }, PERIODIC_POLL_INTERVAL_MS)

  document.addEventListener('visibilitychange', handleVisibilityChange)
  window.addEventListener('focus', handleFocus)
  window.addEventListener('online', handleOnline)
  window.addEventListener('vite:preloadError', handlePreloadError)

  return () => {
    clearTimeout(initialTimer)
    clearInterval(pollTimer)
    document.removeEventListener('visibilitychange', handleVisibilityChange)
    window.removeEventListener('focus', handleFocus)
    window.removeEventListener('online', handleOnline)
    window.removeEventListener('vite:preloadError', handlePreloadError)
  }
}
