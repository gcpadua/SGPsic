import { ref } from 'vue'
import { APP_ENV } from '../config/env'
import {
  bindGoogleIdentityToEncryptedDatabase,
  computeDatabaseFingerprint,
  exportDatabaseBinary,
  inspectDatabaseSummary,
  isDatabaseEncrypted,
  isDatabaseLocked,
  registerDriveSyncCallback,
  registerGoogleIdentityProvider,
  restoreDatabaseBinary,
  unlockDatabaseWithGoogleIdentity,
} from './database'

export const GOOGLE_OAUTH_CONFIG = {
  client_id: APP_ENV.googleClientId,
  scope: 'https://www.googleapis.com/auth/drive.file',
}

export const isGoogleOAuthConfigured = Boolean(GOOGLE_OAUTH_CONFIG.client_id)

const DRIVE_TOKEN_KEY = 'google_drive_access_token'
const DRIVE_EXPIRY_KEY = 'google_drive_token_expiry'
const DRIVE_CONNECTED_KEY = 'google_drive_connected'
const DRIVE_OUT_OF_SYNC_FLAG_KEY = 'google_drive_out_of_sync_flag'
const DRIVE_LAST_SYNCED_KEY = 'google_drive_last_synced_at'
const DRIVE_LAST_FINGERPRINT_KEY = 'google_drive_last_fingerprint'
const DRIVE_USER_ID_KEY = 'google_drive_user_id'
const DRIVE_USER_EMAIL_KEY = 'google_drive_user_email'

const ACTIVE_DB_FILENAME = 'sgpsic_database.sqlite'
const OLD_DB_FILENAME = 'sgpsic_database.sqlite.old'

export const isDriveConnected = ref(localStorage.getItem(DRIVE_CONNECTED_KEY) === '1')
export const isSyncing = ref(false)
export const syncProgress = ref(0)
export const syncError = ref('')
export const lastSyncedAt = ref(localStorage.getItem(DRIVE_LAST_SYNCED_KEY) || '')
export const outOfSyncFlag = ref(localStorage.getItem(DRIVE_OUT_OF_SYNC_FLAG_KEY) === '1')
export const sessionExpiredModalOpen = ref(false)
export const googleUserId = ref(localStorage.getItem(DRIVE_USER_ID_KEY) || '')
export const googleUserEmail = ref(localStorage.getItem(DRIVE_USER_EMAIL_KEY) || '')

export const conflictModal = ref({
  open: false,
  localSummary: null,
  remoteSummary: null,
  remoteBinary: null,
})

export const confirmFlaggedUploadModal = ref({
  open: false,
  pendingBinary: null,
})

let queuedBinaryForUpload = null
let hasCheckedStartupSync = false
let hasVerifiedRemoteSync = false

function getStoredValidToken() {
  const token = localStorage.getItem(DRIVE_TOKEN_KEY) || ''
  const expiry = Number(localStorage.getItem(DRIVE_EXPIRY_KEY) || 0)
  if (token && expiry > Date.now()) {
    return token
  }
  return ''
}

function saveToken(accessToken, expiresInSeconds) {
  const expiry = Date.now() + Math.max(60, Number(expiresInSeconds || 3600) - 60) * 1000
  localStorage.setItem(DRIVE_TOKEN_KEY, accessToken)
  localStorage.setItem(DRIVE_EXPIRY_KEY, String(expiry))
  localStorage.setItem(DRIVE_CONNECTED_KEY, '1')
  isDriveConnected.value = true
}

function saveGoogleUserIdentity(id, email = '') {
  const normalizedId = String(id || '').trim()
  const normalizedEmail = String(email || '').trim()
  if (normalizedId) {
    googleUserId.value = normalizedId
    localStorage.setItem(DRIVE_USER_ID_KEY, normalizedId)
  }
  if (normalizedEmail) {
    googleUserEmail.value = normalizedEmail
    localStorage.setItem(DRIVE_USER_EMAIL_KEY, normalizedEmail)
  }
}

export async function fetchGoogleDriveUserIdentity(token) {
  if (!token) return { userId: googleUserId.value, email: googleUserEmail.value }

  try {
    const aboutRes = await fetch(
      'https://www.googleapis.com/drive/v3/about?fields=user(permissionId,emailAddress,displayName)',
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    )

    if (aboutRes.ok) {
      const data = await aboutRes.json()
      const permId = data?.user?.permissionId || ''
      const email = data?.user?.emailAddress || ''
      if (permId) {
        saveGoogleUserIdentity(permId, email)
        return { userId: permId, email }
      }
    }
  } catch {
    // Fallback to tokeninfo below
  }

  try {
    const infoRes = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(token)}`
    )
    if (infoRes.ok) {
      const info = await infoRes.json()
      const sub = info?.sub || info?.email || ''
      const email = info?.email || ''
      if (sub) {
        saveGoogleUserIdentity(sub, email)
        return { userId: sub, email }
      }
    }
  } catch {
    // Ignore network error
  }

  return { userId: googleUserId.value, email: googleUserEmail.value }
}

export function setOutOfSyncFlag(value) {
  outOfSyncFlag.value = Boolean(value)
  if (value) {
    localStorage.setItem(DRIVE_OUT_OF_SYNC_FLAG_KEY, '1')
  } else {
    localStorage.removeItem(DRIVE_OUT_OF_SYNC_FLAG_KEY)
  }
}

function updateLastSyncedTimestamp(fingerprint = '') {
  const iso = new Date().toISOString()
  lastSyncedAt.value = iso
  localStorage.setItem(DRIVE_LAST_SYNCED_KEY, iso)
  if (fingerprint) {
    localStorage.setItem(DRIVE_LAST_FINGERPRINT_KEY, fingerprint)
  }
}

function ensureGsiScriptLoaded() {
  return new Promise((resolve, reject) => {
    if (typeof window !== 'undefined' && window.google?.accounts?.oauth2) {
      resolve()
      return
    }

    const existing = document.querySelector('script[src="https://accounts.google.com/gsi/client"]')
    if (existing) {
      let attempts = 0
      const timer = setInterval(() => {
        attempts += 1
        if (window.google?.accounts?.oauth2) {
          clearInterval(timer)
          resolve()
        } else if (attempts > 50) {
          clearInterval(timer)
          reject(new Error('Google Identity Services indisponível.'))
        }
      }, 100)
      return
    }

    const script = document.createElement('script')
    script.src = 'https://accounts.google.com/gsi/client'
    script.async = true
    script.defer = true
    script.onload = () => resolve()
    script.onerror = () => reject(new Error('Falha ao carregar Google Identity Services.'))
    document.head.appendChild(script)
  })
}

export async function requestGoogleAccessToken(promptMode = '') {
  if (!GOOGLE_OAUTH_CONFIG.client_id) {
    throw new Error(
      'Integração com Google Drive não configurada. Defina VITE_GOOGLE_CLIENT_ID nas variáveis de ambiente.'
    )
  }

  await ensureGsiScriptLoaded()

  return new Promise((resolve, reject) => {
    const tokenClient = window.google.accounts.oauth2.initTokenClient({
      client_id: GOOGLE_OAUTH_CONFIG.client_id,
      scope: GOOGLE_OAUTH_CONFIG.scope,
      callback: async (response) => {
        if (response.error || !response.access_token) {
          reject(new Error(response.error_description || response.error || 'Falha na autenticação Google.'))
          return
        }
        saveToken(response.access_token, response.expires_in)
        await fetchGoogleDriveUserIdentity(response.access_token)
        resolve(response.access_token)
      },
      error_callback: (err) => {
        reject(new Error(err?.message || 'Autenticação cancelada.'))
      },
    })

    tokenClient.requestAccessToken({ prompt: promptMode })
  })
}

async function getValidAccessToken(allowInteractive = true) {
  const existing = getStoredValidToken()
  if (existing) {
    if (!googleUserId.value) {
      await fetchGoogleDriveUserIdentity(existing)
    }
    return existing
  }
  if (!allowInteractive) {
    return ''
  }
  return requestGoogleAccessToken('')
}

export async function connectGoogleDrive() {
  syncError.value = ''
  const token = await requestGoogleAccessToken('consent')
  const identity = await fetchGoogleDriveUserIdentity(token)

  if (isDatabaseEncrypted.value && !isDatabaseLocked.value && identity.userId) {
    await bindGoogleIdentityToEncryptedDatabase(identity.userId, identity.email)
  }

  await checkRemoteDatabaseOnStartup({ forceCheck: true, uploadIfRemoteMissing: true })
}

export async function unlockWithGoogleAccount() {
  syncError.value = ''
  sessionExpiredModalOpen.value = false
  const token = await requestGoogleAccessToken('')
  const identity = await fetchGoogleDriveUserIdentity(token)
  if (!identity.userId) {
    throw new Error('Não foi possível obter o identificador da sua conta Google.')
  }
  await unlockDatabaseWithGoogleIdentity(identity.userId, identity.email)
  await checkRemoteDatabaseOnStartup({ forceCheck: true })
}

export function disconnectGoogleDrive() {
  localStorage.removeItem(DRIVE_TOKEN_KEY)
  localStorage.removeItem(DRIVE_EXPIRY_KEY)
  localStorage.removeItem(DRIVE_CONNECTED_KEY)
  localStorage.removeItem(DRIVE_OUT_OF_SYNC_FLAG_KEY)
  localStorage.removeItem(DRIVE_LAST_FINGERPRINT_KEY)
  localStorage.removeItem(DRIVE_USER_ID_KEY)
  localStorage.removeItem(DRIVE_USER_EMAIL_KEY)
  isDriveConnected.value = false
  googleUserId.value = ''
  googleUserEmail.value = ''
  outOfSyncFlag.value = false
  sessionExpiredModalOpen.value = false
  hasVerifiedRemoteSync = false
  syncError.value = ''
}

export async function reconnectAndVerifyDrive() {
  syncError.value = ''
  sessionExpiredModalOpen.value = false
  const token = await requestGoogleAccessToken('')
  const identity = await fetchGoogleDriveUserIdentity(token)
  if (isDatabaseEncrypted.value && !isDatabaseLocked.value && identity.userId) {
    await bindGoogleIdentityToEncryptedDatabase(identity.userId, identity.email)
  }
  await checkRemoteDatabaseOnStartup({ forceCheck: true })
}

export function dismissSessionExpiredModal() {
  sessionExpiredModalOpen.value = false
}

async function listDriveDatabaseFiles(token) {
  const query = encodeURIComponent(
    `(name = '${ACTIVE_DB_FILENAME}' or name = '${OLD_DB_FILENAME}') and trashed = false`
  )
  const url = `https://www.googleapis.com/drive/v3/files?q=${query}&fields=files(id,name,modifiedTime,size)&orderBy=modifiedTime desc`
  const response = await fetch(url, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  })

  if (!response.ok) {
    throw new Error('Falha ao consultar arquivos no Google Drive.')
  }

  const data = await response.json()
  return Array.isArray(data.files) ? data.files : []
}

async function downloadDriveFileBinary(token, fileId) {
  const response = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  })

  if (!response.ok) {
    throw new Error('Falha ao baixar banco de dados do Google Drive.')
  }

  const buffer = await response.arrayBuffer()
  return new Uint8Array(buffer)
}

async function deleteDriveFile(token, fileId) {
  const response = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}`, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  })

  if (!response.ok && response.status !== 404) {
    throw new Error('Falha ao remover arquivo antigo no Google Drive.')
  }
}

async function renameDriveFile(token, fileId, newName) {
  const response = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}`, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ name: newName }),
  })

  if (!response.ok) {
    throw new Error('Falha ao renomear arquivo anterior no Google Drive.')
  }
}

function buildMultipartBody(metadata, binary, boundary) {
  const encoder = new TextEncoder()
  const preamble = encoder.encode(
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(
      metadata
    )}\r\n--${boundary}\r\nContent-Type: application/vnd.sqlite3\r\n\r\n`
  )
  const epilogue = encoder.encode(`\r\n--${boundary}--`)
  const combined = new Uint8Array(preamble.length + binary.length + epilogue.length)
  combined.set(preamble, 0)
  combined.set(binary, preamble.length)
  combined.set(epilogue, preamble.length + binary.length)
  return combined
}

async function createDriveDatabaseFile(token, binary) {
  const boundary = `sgpsic_boundary_${Date.now()}`
  const body = buildMultipartBody(
    {
      name: ACTIVE_DB_FILENAME,
      mimeType: 'application/vnd.sqlite3',
    },
    binary,
    boundary
  )

  const response = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,modifiedTime',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body,
    }
  )

  if (!response.ok) {
    throw new Error('Falha ao enviar novo banco de dados para o Google Drive.')
  }

  return response.json()
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

export async function uploadDatabaseToDrive(binaryInput) {
  if (!isDriveConnected.value) return

  if (isSyncing.value) {
    queuedBinaryForUpload = binaryInput
    return
  }

  isSyncing.value = true
  syncProgress.value = 8
  syncError.value = ''

  try {
    const binary = binaryInput || (await exportDatabaseBinary())
    const token = await getValidAccessToken(true)
    sessionExpiredModalOpen.value = false
    syncProgress.value = 18

    const files = await listDriveDatabaseFiles(token)
    const oldFiles = files.filter((file) => file.name === OLD_DB_FILENAME)
    const activeFiles = files.filter((file) => file.name === ACTIVE_DB_FILENAME)
    syncProgress.value = 34

    if (!hasVerifiedRemoteSync && activeFiles.length > 0) {
      const latestRemote = activeFiles[0]
      const remoteBinary = await downloadDriveFileBinary(token, latestRemote.id)
      const [localFingerprint, remoteFingerprint] = await Promise.all([
        computeDatabaseFingerprint(binary),
        computeDatabaseFingerprint(remoteBinary),
      ])
      const lastKnownFingerprint = localStorage.getItem(DRIVE_LAST_FINGERPRINT_KEY) || ''

      if (
        remoteFingerprint !== localFingerprint &&
        (!lastKnownFingerprint || remoteFingerprint !== lastKnownFingerprint)
      ) {
        const [localSummary, remoteSummary] = await Promise.all([
          inspectDatabaseSummary(binary),
          inspectDatabaseSummary(remoteBinary),
        ])

        if (!remoteSummary.updatedAt && latestRemote.modifiedTime) {
          remoteSummary.updatedAt = latestRemote.modifiedTime
        }

        hasVerifiedRemoteSync = true
        conflictModal.value = {
          open: true,
          localSummary,
          remoteSummary,
          remoteBinary,
        }
        return
      }
      hasVerifiedRemoteSync = true
    }

    for (const oldFile of oldFiles) {
      await deleteDriveFile(token, oldFile.id)
    }
    syncProgress.value = 56

    if (activeFiles.length > 0) {
      const [latestActive, ...extraActives] = activeFiles
      await renameDriveFile(token, latestActive.id, OLD_DB_FILENAME)
      for (const extra of extraActives) {
        await deleteDriveFile(token, extra.id)
      }
    }
    syncProgress.value = 76

    await createDriveDatabaseFile(token, binary)
    const uploadedFingerprint = await computeDatabaseFingerprint(binary)
    hasVerifiedRemoteSync = true
    syncProgress.value = 100
    updateLastSyncedTimestamp(uploadedFingerprint)
    await delay(350)
  } catch (err) {
    syncError.value = err?.message || 'Erro ao sincronizar com o Google Drive.'
  } finally {
    isSyncing.value = false
    syncProgress.value = 0

    if (queuedBinaryForUpload) {
      const nextBinary = queuedBinaryForUpload
      queuedBinaryForUpload = null
      await uploadDatabaseToDrive(nextBinary)
    }
  }
}

export async function checkRemoteDatabaseOnStartup(options = {}) {
  if (!isDriveConnected.value) return
  if (hasCheckedStartupSync && !options.forceCheck) return
  hasCheckedStartupSync = true

  try {
    const token = await getValidAccessToken(Boolean(options.forceCheck))
    if (!token) {
      sessionExpiredModalOpen.value = true
      return
    }

    sessionExpiredModalOpen.value = false
    const files = await listDriveDatabaseFiles(token)
    const activeFile = files.find((file) => file.name === ACTIVE_DB_FILENAME)

    if (!activeFile) {
      hasVerifiedRemoteSync = true
      if (options.uploadIfRemoteMissing && !outOfSyncFlag.value) {
        const localBinary = await exportDatabaseBinary()
        await uploadDatabaseToDrive(localBinary)
      }
      return
    }

    const remoteBinary = await downloadDriveFileBinary(token, activeFile.id)
    const localBinary = await exportDatabaseBinary()

    const [localFingerprint, remoteFingerprint] = await Promise.all([
      computeDatabaseFingerprint(localBinary),
      computeDatabaseFingerprint(remoteBinary),
    ])

    hasVerifiedRemoteSync = true

    if (localFingerprint !== remoteFingerprint) {
      const [localSummary, remoteSummary] = await Promise.all([
        inspectDatabaseSummary(localBinary),
        inspectDatabaseSummary(remoteBinary),
      ])

      if (!remoteSummary.updatedAt && activeFile.modifiedTime) {
        remoteSummary.updatedAt = activeFile.modifiedTime
      }

      conflictModal.value = {
        open: true,
        localSummary,
        remoteSummary,
        remoteBinary,
      }
    } else {
      setOutOfSyncFlag(false)
      updateLastSyncedTimestamp(remoteFingerprint)
    }
  } catch (err) {
    syncError.value = err?.message || 'Não foi possível verificar o banco no Google Drive.'
  }
}

export async function applyRemoteDatabase() {
  const remoteBinary = conflictModal.value.remoteBinary
  if (!remoteBinary) return

  const remoteFingerprint = await computeDatabaseFingerprint(remoteBinary)
  await restoreDatabaseBinary(remoteBinary, { skipDriveSync: true })
  hasVerifiedRemoteSync = true
  setOutOfSyncFlag(false)
  updateLastSyncedTimestamp(remoteFingerprint)
  conflictModal.value = {
    open: false,
    localSummary: null,
    remoteSummary: null,
    remoteBinary: null,
  }
}

export function keepLocalDatabaseAndSetFlag() {
  setOutOfSyncFlag(true)
  conflictModal.value = {
    open: false,
    localSummary: null,
    remoteSummary: null,
    remoteBinary: null,
  }
}

export async function confirmFlaggedUpload() {
  const pendingBinary = confirmFlaggedUploadModal.value.pendingBinary
  confirmFlaggedUploadModal.value = {
    open: false,
    pendingBinary: null,
  }
  setOutOfSyncFlag(false)
  await uploadDatabaseToDrive(pendingBinary)
}

export function cancelFlaggedUpload() {
  confirmFlaggedUploadModal.value = {
    open: false,
    pendingBinary: null,
  }
}

function handleDatabaseSaved(binary) {
  if (!isDriveConnected.value) return

  if (outOfSyncFlag.value) {
    confirmFlaggedUploadModal.value = {
      open: true,
      pendingBinary: binary,
    }
    return
  }

  uploadDatabaseToDrive(binary)
}

registerDriveSyncCallback(handleDatabaseSaved)
registerGoogleIdentityProvider(() => ({
  isConnected: isDriveConnected.value,
  hasValidToken: Boolean(getStoredValidToken()),
  userId: googleUserId.value,
  email: googleUserEmail.value,
}))
