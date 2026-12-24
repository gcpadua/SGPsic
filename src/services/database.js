import initSqlJs from 'sql.js'
import wasmUrl from 'sql.js/dist/sql-wasm.wasm?url'
import { get, set, del } from 'idb-keyval'
import { ref } from 'vue'
import {
  createKeySlot,
  decryptDatabaseBinary,
  deriveGoogleSecretFromId,
  encryptDatabaseBinary,
  generateDekBytes,
  isEncryptedBinary,
  readEnvelopeHeader,
  sha256Hex,
  unwrapKeySlot,
} from './crypto'

const DB_STORAGE_KEY = 'sgpsic-lite-db'
const PSYCHOLOGIST_KEY = 'psychologist_name'
const DEFAULT_SESSION_VALUE_KEY = 'default_session_value'
const LAYOUT_MODE_KEY = 'layout_mode'
const SECURITY_ONBOARDING_KEY = 'security_onboarding_completed'

let SQL
let db
let activeDekBytes = null
let activeKeySlots = {
  passwordSlot: null,
  googleSlot: null,
}

export const psychologistName = ref(localStorage.getItem(PSYCHOLOGIST_KEY) || '')
export const defaultSessionValue = ref(localStorage.getItem(DEFAULT_SESSION_VALUE_KEY) || '')
export const layoutMode = ref(localStorage.getItem(LAYOUT_MODE_KEY) || 'auto')
export const hasCompletedSecurityOnboarding = ref(
  localStorage.getItem(SECURITY_ONBOARDING_KEY) === '1'
)
export const databaseVersion = ref(0)

export const isDatabaseEncrypted = ref(false)
export const isDatabaseLocked = ref(false)
export const hasGoogleKeySlot = ref(false)
export const googleKeyEmailHint = ref('')

let onDatabaseSavedCallback = null
let googleIdentityProvider = null

export function registerDriveSyncCallback(callback) {
  onDatabaseSavedCallback = callback
}

export function registerGoogleIdentityProvider(providerFn) {
  googleIdentityProvider = providerFn
}

function getCurrentGoogleIdentity() {
  if (typeof googleIdentityProvider === 'function') {
    return googleIdentityProvider() || { hasValidToken: false, userId: '', email: '' }
  }
  return { hasValidToken: false, userId: '', email: '' }
}

export function setPsychologistName(name) {
  const trimmed = (name || '').trim()
  psychologistName.value = trimmed
  if (trimmed) {
    localStorage.setItem(PSYCHOLOGIST_KEY, trimmed)
  } else {
    localStorage.removeItem(PSYCHOLOGIST_KEY)
  }
}

export function setDefaultSessionValue(value) {
  const normalized = value === null || value === undefined || value === '' ? '' : String(value).trim()
  defaultSessionValue.value = normalized
  if (normalized !== '') {
    localStorage.setItem(DEFAULT_SESSION_VALUE_KEY, normalized)
  } else {
    localStorage.removeItem(DEFAULT_SESSION_VALUE_KEY)
  }
}

export function setLayoutMode(mode) {
  const validModes = ['auto', 'desktop', 'mobile']
  const normalized = validModes.includes(mode) ? mode : 'auto'
  layoutMode.value = normalized
  localStorage.setItem(LAYOUT_MODE_KEY, normalized)
}

export function setSecurityOnboardingCompleted(completed) {
  const normalized = Boolean(completed)
  hasCompletedSecurityOnboarding.value = normalized
  if (normalized) {
    localStorage.setItem(SECURITY_ONBOARDING_KEY, '1')
  } else {
    localStorage.removeItem(SECURITY_ONBOARDING_KEY)
  }
}

const schema = `
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT
);

CREATE TABLE IF NOT EXISTS patients (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  phone TEXT,
  cpf TEXT,
  email TEXT,
  birthdate TEXT,
  is_minor INTEGER DEFAULT 0,
  responsible_name TEXT,
  responsible_cpf TEXT,
  responsible_birthdate TEXT,
  responsible_phone TEXT,
  responsible_email TEXT,
  session_value REAL
);

CREATE TABLE IF NOT EXISTS appointments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  patient_id INTEGER,
  datetime TEXT,
  duration_minutes INTEGER DEFAULT 60,
  session_value REAL,
  notes TEXT,
  status TEXT,
  FOREIGN KEY(patient_id) REFERENCES patients(id)
);
`

async function initializeSql() {
  if (!SQL) {
    const response = await fetch(wasmUrl)
    const wasmBinary = await response.arrayBuffer()
    SQL = await initSqlJs({ wasmBinary })
  }
}

function readSettingFromInstance(instance, key) {
  const statement = instance.prepare('SELECT value FROM settings WHERE key = ?')
  statement.bind([key])
  let value = ''
  if (statement.step()) {
    const row = statement.getAsObject()
    value = row.value || ''
  }
  statement.free()
  return value
}

function writeSettingToInstance(instance, key, value) {
  instance.run('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', [key, value])
}

function queryAllFromInstance(instance, sql) {
  const statement = instance.prepare(sql)
  const rows = []
  while (statement.step()) {
    rows.push(statement.getAsObject())
  }
  statement.free()
  return rows
}

function summarizeSqlInstance(instance) {
  const name = readSettingFromInstance(instance, PSYCHOLOGIST_KEY) || 'Não definido'
  const updatedAt = readSettingFromInstance(instance, 'db_updated_at') || ''
  const patientRows = queryAllFromInstance(instance, 'SELECT COUNT(*) AS count FROM patients')
  const appointmentRows = queryAllFromInstance(
    instance,
    "SELECT COUNT(*) AS count FROM appointments WHERE COALESCE(status, 'scheduled') NOT IN ('cancelled', 'cancelado')"
  )
  const completedRows = queryAllFromInstance(
    instance,
    "SELECT COUNT(*) AS count FROM appointments WHERE status IN ('completed', 'realizado')"
  )
  const notesRows = queryAllFromInstance(
    instance,
    "SELECT COUNT(*) AS count FROM appointments WHERE TRIM(COALESCE(notes, '')) <> ''"
  )

  return {
    psychologistName: name,
    updatedAt,
    patientsCount: Number(patientRows[0]?.count || 0),
    appointmentsCount: Number(appointmentRows[0]?.count || 0),
    completedCount: Number(completedRows[0]?.count || 0),
    filledNotesCount: Number(notesRows[0]?.count || 0),
  }
}

function serializeSqlInstanceFingerprintPayload(instance) {
  const settingsRows = queryAllFromInstance(
    instance,
    "SELECT key, value FROM settings WHERE key NOT IN ('db_updated_at', 'security_onboarding_completed') ORDER BY key"
  )
  const patientsRows = queryAllFromInstance(instance, 'SELECT * FROM patients ORDER BY id')
  const appointmentsRows = queryAllFromInstance(instance, 'SELECT * FROM appointments ORDER BY id')

  return JSON.stringify({
    settings: settingsRows,
    patients: patientsRows,
    appointments: appointmentsRows,
  })
}

function syncSettingsBetweenLocalAndDb(instance) {
  let shouldSave = false

  const storedDbName = readSettingFromInstance(instance, PSYCHOLOGIST_KEY)
  const localName = localStorage.getItem(PSYCHOLOGIST_KEY) || ''
  if (storedDbName && !localName) {
    setPsychologistName(storedDbName)
  } else if (localName && storedDbName !== localName) {
    setPsychologistName(localName)
    writeSettingToInstance(instance, PSYCHOLOGIST_KEY, localName)
    shouldSave = true
  }

  const storedDefaultValue = readSettingFromInstance(instance, DEFAULT_SESSION_VALUE_KEY)
  const localDefaultValue = localStorage.getItem(DEFAULT_SESSION_VALUE_KEY) || ''
  if (storedDefaultValue !== '' && localDefaultValue === '') {
    setDefaultSessionValue(storedDefaultValue)
  } else if (localDefaultValue !== '' && storedDefaultValue !== localDefaultValue) {
    setDefaultSessionValue(localDefaultValue)
    writeSettingToInstance(instance, DEFAULT_SESSION_VALUE_KEY, localDefaultValue)
    shouldSave = true
  }

  const storedLayoutMode = readSettingFromInstance(instance, LAYOUT_MODE_KEY)
  const localLayoutMode = localStorage.getItem(LAYOUT_MODE_KEY) || ''
  if (storedLayoutMode && !localLayoutMode) {
    setLayoutMode(storedLayoutMode)
  } else if (localLayoutMode && storedLayoutMode !== localLayoutMode) {
    setLayoutMode(localLayoutMode)
    writeSettingToInstance(instance, LAYOUT_MODE_KEY, localLayoutMode)
    shouldSave = true
  }

  const storedOnboarding = readSettingFromInstance(instance, SECURITY_ONBOARDING_KEY)
  const localOnboarding = localStorage.getItem(SECURITY_ONBOARDING_KEY) || ''
  if (storedOnboarding === '1' && localOnboarding !== '1') {
    setSecurityOnboardingCompleted(true)
  } else if (localOnboarding === '1' && storedOnboarding !== '1') {
    setSecurityOnboardingCompleted(true)
    writeSettingToInstance(instance, SECURITY_ONBOARDING_KEY, '1')
    shouldSave = true
  }

  return shouldSave
}

async function persistToIndexedDb(instance) {
  const plainBinary = instance.export()

  if (isDatabaseEncrypted.value && activeDekBytes) {
    const summary = summarizeSqlInstance(instance)
    const fingerprintHash = await sha256Hex(serializeSqlInstanceFingerprintPayload(instance))
    const encryptedBinary = await encryptDatabaseBinary(
      plainBinary,
      activeDekBytes,
      activeKeySlots,
      {
        ...summary,
        fingerprintHash,
      }
    )
    await set(DB_STORAGE_KEY, encryptedBinary)
    return encryptedBinary
  }

  await set(DB_STORAGE_KEY, plainBinary)
  return plainBinary
}

export async function loadDatabase() {
  if (db && !isDatabaseLocked.value) {
    return db
  }

  await initializeSql()
  const binary = await get(DB_STORAGE_KEY)

  if (binary) {
    if (isEncryptedBinary(binary)) {
      const header = readEnvelopeHeader(binary)
      isDatabaseEncrypted.value = true
      hasGoogleKeySlot.value = Boolean(header?.googleSlot)
      googleKeyEmailHint.value = header?.googleSlot?.emailHint || ''

      if (header?.summary?.psychologistName && !localStorage.getItem(PSYCHOLOGIST_KEY)) {
        setPsychologistName(header.summary.psychologistName)
      }

      if (!activeDekBytes) {
        const googleIdentity = getCurrentGoogleIdentity()
        if (googleIdentity.hasValidToken && googleIdentity.userId && header?.googleSlot) {
          try {
            const googleSecret = await deriveGoogleSecretFromId(googleIdentity.userId)
            activeDekBytes = await unwrapKeySlot(header.googleSlot, googleSecret)
            activeKeySlots = {
              passwordSlot: header.passwordSlot || null,
              googleSlot: header.googleSlot || null,
            }
          } catch {
            activeDekBytes = null
          }
        }
      }

      if (!activeDekBytes) {
        isDatabaseLocked.value = true
        return null
      }

      try {
        const plainBinary = await decryptDatabaseBinary(binary, activeDekBytes)
        db = new SQL.Database(plainBinary)
        db.exec(schema)
        isDatabaseLocked.value = false
        const shouldSave = syncSettingsBetweenLocalAndDb(db)
        if (shouldSave) {
          await persistToIndexedDb(db)
        }
        return db
      } catch {
        activeDekBytes = null
        isDatabaseLocked.value = true
        return null
      }
    }

    isDatabaseEncrypted.value = false
    isDatabaseLocked.value = false
    hasGoogleKeySlot.value = false
    googleKeyEmailHint.value = ''

    db = new SQL.Database(binary)
    db.exec(schema)
    const shouldSave = syncSettingsBetweenLocalAndDb(db)
    if (shouldSave) {
      await persistToIndexedDb(db)
    }
    return db
  }

  isDatabaseEncrypted.value = false
  isDatabaseLocked.value = false
  hasGoogleKeySlot.value = false
  googleKeyEmailHint.value = ''

  db = new SQL.Database()
  db.exec(schema)
  const currentName = localStorage.getItem(PSYCHOLOGIST_KEY) || ''
  if (currentName) {
    setPsychologistName(currentName)
    writeSettingToInstance(db, PSYCHOLOGIST_KEY, currentName)
  }
  const currentDefaultValue = localStorage.getItem(DEFAULT_SESSION_VALUE_KEY) || ''
  if (currentDefaultValue !== '') {
    setDefaultSessionValue(currentDefaultValue)
    writeSettingToInstance(db, DEFAULT_SESSION_VALUE_KEY, currentDefaultValue)
  }
  const currentLayoutMode = localStorage.getItem(LAYOUT_MODE_KEY) || 'auto'
  setLayoutMode(currentLayoutMode)
  writeSettingToInstance(db, LAYOUT_MODE_KEY, currentLayoutMode)
  await persistToIndexedDb(db)
  return db
}

export async function unlockDatabaseWithPassword(password) {
  await initializeSql()
  const binary = await get(DB_STORAGE_KEY)
  if (!binary || !isEncryptedBinary(binary)) {
    isDatabaseLocked.value = false
    return loadDatabase()
  }

  const header = readEnvelopeHeader(binary)
  if (!header?.passwordSlot) {
    throw new Error('Este banco não possui um slot de senha configurado.')
  }

  const dekBytes = await unwrapKeySlot(header.passwordSlot, password)
  const plainBinary = await decryptDatabaseBinary(binary, dekBytes)

  if (db) {
    db.close()
  }
  db = new SQL.Database(plainBinary)
  db.exec(schema)

  activeDekBytes = dekBytes
  activeKeySlots = {
    passwordSlot: header.passwordSlot,
    googleSlot: header.googleSlot || null,
  }
  isDatabaseEncrypted.value = true
  isDatabaseLocked.value = false
  hasGoogleKeySlot.value = Boolean(header.googleSlot)
  googleKeyEmailHint.value = header.googleSlot?.emailHint || ''

  const restoredName = readSettingFromInstance(db, PSYCHOLOGIST_KEY)
  if (restoredName) {
    setPsychologistName(restoredName)
  }
  const restoredDefaultValue = readSettingFromInstance(db, DEFAULT_SESSION_VALUE_KEY)
  setDefaultSessionValue(restoredDefaultValue)
  const restoredLayoutMode = readSettingFromInstance(db, LAYOUT_MODE_KEY)
  if (restoredLayoutMode) {
    setLayoutMode(restoredLayoutMode)
  }
  const restoredOnboarding = readSettingFromInstance(db, SECURITY_ONBOARDING_KEY)
  if (restoredOnboarding === '1') {
    setSecurityOnboardingCompleted(true)
  }

  const googleIdentity = getCurrentGoogleIdentity()
  if (googleIdentity.hasValidToken && googleIdentity.userId && !activeKeySlots.googleSlot) {
    const googleSecret = await deriveGoogleSecretFromId(googleIdentity.userId)
    activeKeySlots.googleSlot = await createKeySlot(activeDekBytes, googleSecret, {
      emailHint: googleIdentity.email || '',
    })
    hasGoogleKeySlot.value = true
    googleKeyEmailHint.value = googleIdentity.email || ''
    await persistToIndexedDb(db)
  }

  databaseVersion.value += 1
  return db
}

export async function unlockDatabaseWithGoogleIdentity(googleUserId, googleEmail = '') {
  await initializeSql()
  const binary = await get(DB_STORAGE_KEY)
  if (!binary || !isEncryptedBinary(binary)) {
    isDatabaseLocked.value = false
    return loadDatabase()
  }

  const header = readEnvelopeHeader(binary)
  if (!header?.googleSlot) {
    throw new Error(
      'Este banco criptografado ainda não foi vinculado a uma conta Google. Desbloqueie com sua senha primeiro.'
    )
  }

  const googleSecret = await deriveGoogleSecretFromId(googleUserId)
  const dekBytes = await unwrapKeySlot(header.googleSlot, googleSecret)
  const plainBinary = await decryptDatabaseBinary(binary, dekBytes)

  if (db) {
    db.close()
  }
  db = new SQL.Database(plainBinary)
  db.exec(schema)

  activeDekBytes = dekBytes
  activeKeySlots = {
    passwordSlot: header.passwordSlot || null,
    googleSlot: header.googleSlot,
  }
  isDatabaseEncrypted.value = true
  isDatabaseLocked.value = false
  hasGoogleKeySlot.value = true
  googleKeyEmailHint.value = header.googleSlot?.emailHint || googleEmail || ''

  const restoredName = readSettingFromInstance(db, PSYCHOLOGIST_KEY)
  if (restoredName) {
    setPsychologistName(restoredName)
  }
  const restoredDefaultValue = readSettingFromInstance(db, DEFAULT_SESSION_VALUE_KEY)
  setDefaultSessionValue(restoredDefaultValue)
  const restoredLayoutMode = readSettingFromInstance(db, LAYOUT_MODE_KEY)
  if (restoredLayoutMode) {
    setLayoutMode(restoredLayoutMode)
  }
  const restoredOnboarding = readSettingFromInstance(db, SECURITY_ONBOARDING_KEY)
  if (restoredOnboarding === '1') {
    setSecurityOnboardingCompleted(true)
  }

  databaseVersion.value += 1
  return db
}

export async function enableDatabaseEncryption({ password, googleUserId = '', googleEmail = '' }) {
  const trimmedPassword = (password || '').trim()
  if (!trimmedPassword) {
    throw new Error('A senha é obrigatória para criptografar o banco de dados.')
  }

  const instance = await loadDatabase()
  if (!instance) {
    throw new Error('O banco de dados precisa estar desbloqueado.')
  }

  const dekBytes = generateDekBytes()
  const passwordSlot = await createKeySlot(dekBytes, trimmedPassword)
  let googleSlot = null

  if (googleUserId) {
    const googleSecret = await deriveGoogleSecretFromId(googleUserId)
    googleSlot = await createKeySlot(dekBytes, googleSecret, {
      emailHint: googleEmail || '',
    })
  }

  activeDekBytes = dekBytes
  activeKeySlots = {
    passwordSlot,
    googleSlot,
  }
  isDatabaseEncrypted.value = true
  isDatabaseLocked.value = false
  hasGoogleKeySlot.value = Boolean(googleSlot)
  googleKeyEmailHint.value = googleEmail || ''

  await saveDatabase()
}

export async function changeDatabaseEncryptionPassword(newPassword) {
  const trimmedPassword = (newPassword || '').trim()
  if (!trimmedPassword) {
    throw new Error('Digite uma nova senha válida.')
  }
  if (!isDatabaseEncrypted.value || !activeDekBytes) {
    throw new Error('A criptografia não está ativa ou o banco está bloqueado.')
  }

  activeKeySlots.passwordSlot = await createKeySlot(activeDekBytes, trimmedPassword)
  await saveDatabase()
}

export async function bindGoogleIdentityToEncryptedDatabase(googleUserId, googleEmail = '') {
  if (!googleUserId) return false
  if (!isDatabaseEncrypted.value || isDatabaseLocked.value || !activeDekBytes) return false

  const googleSecret = await deriveGoogleSecretFromId(googleUserId)
  activeKeySlots.googleSlot = await createKeySlot(activeDekBytes, googleSecret, {
    emailHint: googleEmail || '',
  })
  hasGoogleKeySlot.value = true
  googleKeyEmailHint.value = googleEmail || ''
  await saveDatabase({ skipDriveSync: true })
  return true
}

export async function disableDatabaseEncryption() {
  const instance = await loadDatabase()
  if (!instance) {
    throw new Error('Desbloqueie o banco antes de desativar a criptografia.')
  }

  activeDekBytes = null
  activeKeySlots = {
    passwordSlot: null,
    googleSlot: null,
  }
  isDatabaseEncrypted.value = false
  isDatabaseLocked.value = false
  hasGoogleKeySlot.value = false
  googleKeyEmailHint.value = ''

  await saveDatabase()
}

export function lockDatabaseSession() {
  if (!isDatabaseEncrypted.value) return
  if (db) {
    db.close()
    db = null
  }
  activeDekBytes = null
  isDatabaseLocked.value = true
}

export async function savePsychologistNameToDb(name) {
  setPsychologistName(name)
  const instance = await loadDatabase()
  if (!instance) return
  writeSettingToInstance(instance, PSYCHOLOGIST_KEY, psychologistName.value)
  await saveDatabase()
}

export async function saveDefaultSessionValueToDb(value) {
  setDefaultSessionValue(value)
  const instance = await loadDatabase()
  if (!instance) return
  writeSettingToInstance(instance, DEFAULT_SESSION_VALUE_KEY, defaultSessionValue.value)
  await saveDatabase()
}

export async function saveLayoutModeToDb(mode) {
  setLayoutMode(mode)
  const instance = await loadDatabase()
  if (!instance) return
  writeSettingToInstance(instance, LAYOUT_MODE_KEY, layoutMode.value)
  await saveDatabase()
}

export async function markSecurityOnboardingCompleted() {
  setSecurityOnboardingCompleted(true)
  const instance = await loadDatabase()
  if (!instance) return
  writeSettingToInstance(instance, SECURITY_ONBOARDING_KEY, '1')
  await saveDatabase({ skipDriveSync: true })
}

export async function saveDatabase(options = {}) {
  const instance = await loadDatabase()
  if (!instance) return null
  writeSettingToInstance(instance, 'db_updated_at', new Date().toISOString())
  const binary = await persistToIndexedDb(instance)
  if (!options.skipDriveSync && typeof onDatabaseSavedCallback === 'function') {
    onDatabaseSavedCallback(binary)
  }
  return binary
}

export async function exportDatabaseBinary() {
  if (isDatabaseLocked.value) {
    const raw = await get(DB_STORAGE_KEY)
    return raw
  }
  const instance = await loadDatabase()
  if (!instance) {
    return get(DB_STORAGE_KEY)
  }
  const currentName = localStorage.getItem(PSYCHOLOGIST_KEY) || psychologistName.value || ''
  if (currentName) {
    writeSettingToInstance(instance, PSYCHOLOGIST_KEY, currentName)
  }
  const currentDefaultValue =
    localStorage.getItem(DEFAULT_SESSION_VALUE_KEY) || defaultSessionValue.value || ''
  if (currentDefaultValue !== '') {
    writeSettingToInstance(instance, DEFAULT_SESSION_VALUE_KEY, currentDefaultValue)
  }
  const currentLayoutMode = localStorage.getItem(LAYOUT_MODE_KEY) || layoutMode.value || 'auto'
  writeSettingToInstance(instance, LAYOUT_MODE_KEY, currentLayoutMode)
  if (localStorage.getItem(SECURITY_ONBOARDING_KEY) === '1' || hasCompletedSecurityOnboarding.value) {
    writeSettingToInstance(instance, SECURITY_ONBOARDING_KEY, '1')
  }
  return persistToIndexedDb(instance)
}

export async function restoreDatabaseBinary(binary, options = {}) {
  await initializeSql()

  if (isEncryptedBinary(binary)) {
    const header = readEnvelopeHeader(binary)
    let unwrappedDek = null

    if (activeDekBytes) {
      try {
        await decryptDatabaseBinary(binary, activeDekBytes)
        unwrappedDek = activeDekBytes
      } catch {
        unwrappedDek = null
      }
    }

    if (!unwrappedDek && options.password && header?.passwordSlot) {
      try {
        unwrappedDek = await unwrapKeySlot(header.passwordSlot, options.password)
      } catch {
        unwrappedDek = null
      }
    }

    if (!unwrappedDek && header?.googleSlot) {
      const googleIdentity = getCurrentGoogleIdentity()
      if (googleIdentity.hasValidToken && googleIdentity.userId) {
        try {
          const googleSecret = await deriveGoogleSecretFromId(googleIdentity.userId)
          unwrappedDek = await unwrapKeySlot(header.googleSlot, googleSecret)
        } catch {
          unwrappedDek = null
        }
      }
    }

    if (unwrappedDek) {
      const plainBinary = await decryptDatabaseBinary(binary, unwrappedDek)
      const nextDb = new SQL.Database(plainBinary)
      nextDb.exec(schema)
      if (db) {
        db.close()
      }
      db = nextDb
      activeDekBytes = unwrappedDek
      activeKeySlots = {
        passwordSlot: header.passwordSlot || null,
        googleSlot: header.googleSlot || null,
      }
      isDatabaseEncrypted.value = true
      isDatabaseLocked.value = false
      hasGoogleKeySlot.value = Boolean(header.googleSlot)
      googleKeyEmailHint.value = header.googleSlot?.emailHint || ''

      const restoredName = readSettingFromInstance(db, PSYCHOLOGIST_KEY)
      if (restoredName) {
        setPsychologistName(restoredName)
      }
      const restoredDefaultValue = readSettingFromInstance(db, DEFAULT_SESSION_VALUE_KEY)
      setDefaultSessionValue(restoredDefaultValue)
      const restoredLayoutMode = readSettingFromInstance(db, LAYOUT_MODE_KEY)
      if (restoredLayoutMode) {
        setLayoutMode(restoredLayoutMode)
      }
      const restoredOnboarding = readSettingFromInstance(db, SECURITY_ONBOARDING_KEY)
      if (restoredOnboarding === '1') {
        setSecurityOnboardingCompleted(true)
      }

      const savedBinary = await persistToIndexedDb(db)
      databaseVersion.value += 1
      if (!options.skipDriveSync && typeof onDatabaseSavedCallback === 'function') {
        onDatabaseSavedCallback(savedBinary)
      }
      return { locked: false }
    }

    if (db) {
      db.close()
      db = null
    }
    activeDekBytes = null
    activeKeySlots = {
      passwordSlot: header?.passwordSlot || null,
      googleSlot: header?.googleSlot || null,
    }
    isDatabaseEncrypted.value = true
    isDatabaseLocked.value = true
    hasGoogleKeySlot.value = Boolean(header?.googleSlot)
    googleKeyEmailHint.value = header?.googleSlot?.emailHint || ''

    if (header?.summary?.psychologistName) {
      setPsychologistName(header.summary.psychologistName)
    }

    const view = binary instanceof Uint8Array ? binary : new Uint8Array(binary)
    await set(DB_STORAGE_KEY, view)
    databaseVersion.value += 1
    return { locked: true }
  }

  const nextDb = new SQL.Database(binary)
  nextDb.exec(schema)
  if (db) {
    db.close()
  }
  db = nextDb
  activeDekBytes = null
  activeKeySlots = {
    passwordSlot: null,
    googleSlot: null,
  }
  isDatabaseEncrypted.value = false
  isDatabaseLocked.value = false
  hasGoogleKeySlot.value = false
  googleKeyEmailHint.value = ''

  const restoredName = readSettingFromInstance(db, PSYCHOLOGIST_KEY)
  if (restoredName) {
    setPsychologistName(restoredName)
  }
  const restoredDefaultValue = readSettingFromInstance(db, DEFAULT_SESSION_VALUE_KEY)
  setDefaultSessionValue(restoredDefaultValue)
  const restoredLayoutMode = readSettingFromInstance(db, LAYOUT_MODE_KEY)
  if (restoredLayoutMode) {
    setLayoutMode(restoredLayoutMode)
  }
  const restoredOnboarding = readSettingFromInstance(db, SECURITY_ONBOARDING_KEY)
  if (restoredOnboarding === '1') {
    setSecurityOnboardingCompleted(true)
  }
  const savedBinary = await persistToIndexedDb(db)
  databaseVersion.value += 1
  if (!options.skipDriveSync && typeof onDatabaseSavedCallback === 'function') {
    onDatabaseSavedCallback(savedBinary)
  }
  return { locked: false }
}

export async function inspectDatabaseSummary(binary) {
  if (!binary) {
    return {
      psychologistName: 'Não definido',
      updatedAt: '',
      patientsCount: 0,
      appointmentsCount: 0,
      completedCount: 0,
      filledNotesCount: 0,
    }
  }

  if (isEncryptedBinary(binary)) {
    const header = readEnvelopeHeader(binary)
    if (header?.summary) {
      return {
        psychologistName: header.summary.psychologistName || 'Banco criptografado',
        updatedAt: header.summary.updatedAt || '',
        patientsCount: Number(header.summary.patientsCount || 0),
        appointmentsCount: Number(header.summary.appointmentsCount || 0),
        completedCount: Number(header.summary.completedCount || 0),
        filledNotesCount: Number(header.summary.filledNotesCount || 0),
      }
    }
    return {
      psychologistName: 'Protegido por criptografia',
      updatedAt: '',
      patientsCount: 0,
      appointmentsCount: 0,
      completedCount: 0,
      filledNotesCount: 0,
    }
  }

  await initializeSql()
  const tempDb = new SQL.Database(binary)
  tempDb.exec(schema)
  const summary = summarizeSqlInstance(tempDb)
  tempDb.close()
  return summary
}

export async function computeDatabaseFingerprint(binary) {
  if (!binary) return ''

  if (isEncryptedBinary(binary)) {
    const header = readEnvelopeHeader(binary)
    if (header?.summary?.fingerprintHash) {
      return header.summary.fingerprintHash
    }
    return sha256Hex(binary)
  }

  await initializeSql()
  const tempDb = new SQL.Database(binary)
  tempDb.exec(schema)
  const payload = serializeSqlInstanceFingerprintPayload(tempDb)
  tempDb.close()

  return sha256Hex(payload)
}

export async function executeQuery(sql, params = []) {
  const instance = await loadDatabase()
  if (!instance) return []
  const statement = instance.prepare(sql)
  statement.bind(params)

  const rows = []
  while (statement.step()) {
    rows.push(statement.getAsObject())
  }

  statement.free()
  return rows
}

export async function executeRun(sql, params = []) {
  const instance = await loadDatabase()
  if (!instance) return
  instance.run(sql, params)
}

export async function wipeDatabase() {
  if (db) {
    db.close()
    db = null
  }
  activeDekBytes = null
  activeKeySlots = {
    passwordSlot: null,
    googleSlot: null,
  }
  isDatabaseEncrypted.value = false
  isDatabaseLocked.value = false
  hasGoogleKeySlot.value = false
  googleKeyEmailHint.value = ''
  setSecurityOnboardingCompleted(false)
  await del(DB_STORAGE_KEY)
}

export function resetDatabaseInstance() {
  if (db) {
    db.close()
  }
  db = null
  SQL = null
  activeDekBytes = null
  activeKeySlots = {
    passwordSlot: null,
    googleSlot: null,
  }
  isDatabaseEncrypted.value = false
  isDatabaseLocked.value = false
  hasGoogleKeySlot.value = false
  googleKeyEmailHint.value = ''
}
