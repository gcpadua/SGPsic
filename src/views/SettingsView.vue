<script setup>
import { computed, onMounted, ref } from 'vue'
import { format, parseISO } from 'date-fns'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { APP_ENV } from '../config/env'
import { generateRecoveryPassword } from '../services/crypto'
import {
  LOCAL_AI_MODEL_PRESETS,
  activeBackend,
  cachedModels,
  cancelModelDownload,
  clearLocalAiCache,
  configuredModelLabel,
  configuredModelResolution,
  customModelUrl,
  detectBrowserAiCapabilities,
  downloadLoadedBytes,
  downloadProgress,
  downloadTotalBytes,
  engineStatus,
  ensureConfiguredModelLoaded,
  formatBytes,
  hasOpfsSupport,
  hasWebGpuSupport,
  isConfiguredModelCached,
  isConfiguredModelLoaded,
  loadingStageLabel,
  localAiError,
  localAiFallbackNotice,
  normalizeGgufUrl,
  preferredBackend,
  refreshLocalAiCacheInfo,
  selectedModelPresetId,
  selectedPreset,
  setCustomModelUrl,
  setPreferredBackend,
  setSelectedModelPreset,
  stageElapsedSeconds,
  totalCachedBytes,
  unloadLocalAiModel,
  webGpuAdapterLabel,
} from '../services/localAi'
import {
  changeDatabaseEncryptionPassword,
  defaultSessionValue,
  disableDatabaseEncryption,
  enableDatabaseEncryption,
  exportDatabaseBinary,
  googleKeyEmailHint,
  hasGoogleKeySlot,
  isDatabaseEncrypted,
  isDatabaseLocked,
  layoutMode,
  lockDatabaseSession,
  psychologistName,
  resetDatabaseInstance,
  restoreDatabaseBinary,
  saveDefaultSessionValueToDb,
  saveLayoutModeToDb,
  savePsychologistNameToDb,
  setDefaultSessionValue,
  setLayoutMode,
  setPsychologistName,
  wipeDatabase,
} from '../services/database'
import {
  checkRemoteDatabaseOnStartup,
  connectGoogleDrive,
  disconnectGoogleDrive,
  googleUserEmail,
  googleUserId,
  isDriveConnected,
  isSyncing,
  lastSyncedAt,
  outOfSyncFlag,
  syncError,
  uploadDatabaseToDrive,
} from '../services/googleDrive'

const route = useRoute()
const router = useRouter()
const feedbackFormUrl = APP_ENV.feedbackFormUrl
const githubRepoUrl = APP_ENV.githubRepoUrl
const githubIssuesUrl = APP_ENV.githubIssuesUrl
const userNameInput = ref(psychologistName.value)
const defaultSessionInput = ref(defaultSessionValue.value)
const nameSavedMessage = ref('')
const defaultSessionSavedMessage = ref('')
const confirmStep = ref(false)
const confirmationText = ref('')
const expectedText = 'APAGAR BANCO DE DADOS'
const fileInput = ref(null)
const statusMessage = ref('')
const errorMessage = ref('')

// Local AI settings state
const customAiUrlInput = ref(customModelUrl.value)
const aiSavedMessage = ref('')
const isAiDownloading = computed(() => engineStatus.value === 'downloading')
const isAiLoading = computed(() => engineStatus.value === 'loading')
const isAiGenerating = computed(() => engineStatus.value === 'generating')
const isAiBusy = computed(
  () => isAiDownloading.value || isAiLoading.value || isAiGenerating.value
)
const customAiUrlPreview = computed(() => normalizeGgufUrl(customAiUrlInput.value))

// Encryption state
const encryptionPasswordInput = ref('')
const showEncryptionPassword = ref(false)
const generatedPasswordBanner = ref('')
const copiedPasswordFeedback = ref(false)
const encryptionStatusMessage = ref('')
const encryptionErrorMessage = ref('')
const isChangingPassword = ref(false)
const isEncryptionBusy = ref(false)

const usernameForAutofill = computed(() => psychologistName.value || 'SGPsic Lite')

async function updateUserName() {
  nameSavedMessage.value = ''
  if (!userNameInput.value.trim()) return
  await savePsychologistNameToDb(userNameInput.value.trim())
  userNameInput.value = psychologistName.value
  nameSavedMessage.value = 'Nome atualizado com sucesso.'
}

async function updateDefaultSessionValue() {
  defaultSessionSavedMessage.value = ''
  const value = defaultSessionInput.value === '' ? '' : Number(defaultSessionInput.value)
  await saveDefaultSessionValueToDb(value)
  defaultSessionInput.value = defaultSessionValue.value
  defaultSessionSavedMessage.value = 'Valor padrão atualizado com sucesso.'
}

async function selectLayoutMode(mode) {
  await saveLayoutModeToDb(mode)
}

function handleGeneratePassword() {
  encryptionErrorMessage.value = ''
  encryptionStatusMessage.value = ''
  const generated = generateRecoveryPassword()
  encryptionPasswordInput.value = generated
  generatedPasswordBanner.value = generated
  showEncryptionPassword.value = true
  copiedPasswordFeedback.value = false
}

async function copyGeneratedPassword() {
  if (!generatedPasswordBanner.value) return
  try {
    await navigator.clipboard.writeText(generatedPasswordBanner.value)
    copiedPasswordFeedback.value = true
    setTimeout(() => {
      copiedPasswordFeedback.value = false
    }, 2500)
  } catch {
    // Fallback ignored
  }
}

async function handleEnableOrUpdateEncryption() {
  encryptionErrorMessage.value = ''
  encryptionStatusMessage.value = ''

  const pwd = encryptionPasswordInput.value.trim()
  if (!pwd || pwd.length < 4) {
    encryptionErrorMessage.value = 'Digite uma senha de pelo menos 4 caracteres ou gere uma senha automática.'
    return
  }

  isEncryptionBusy.value = true
  try {
    if (!isDatabaseEncrypted.value) {
      await enableDatabaseEncryption({
        password: pwd,
        googleUserId: isDriveConnected.value ? googleUserId.value : '',
        googleEmail: isDriveConnected.value ? googleUserEmail.value : '',
      })
      encryptionStatusMessage.value = isDriveConnected.value
        ? 'Criptografia ativada com 2 chaves (sua senha + desbloqueio automático via conta Google).'
        : 'Criptografia ativada com senha. Guarde sua senha em local seguro!'
    } else {
      await changeDatabaseEncryptionPassword(pwd)
      encryptionStatusMessage.value = 'Senha de criptografia atualizada com sucesso.'
      isChangingPassword.value = false
    }
    encryptionPasswordInput.value = ''
  } catch (err) {
    encryptionErrorMessage.value = err?.message || 'Falha ao configurar a criptografia.'
  } finally {
    isEncryptionBusy.value = false
  }
}

async function handleDisableEncryption() {
  encryptionErrorMessage.value = ''
  encryptionStatusMessage.value = ''
  isEncryptionBusy.value = true
  try {
    await disableDatabaseEncryption()
    generatedPasswordBanner.value = ''
    isChangingPassword.value = false
    encryptionStatusMessage.value = 'Criptografia desativada. O banco agora está salvo sem senha.'
  } catch (err) {
    encryptionErrorMessage.value = err?.message || 'Falha ao desativar a criptografia.'
  } finally {
    isEncryptionBusy.value = false
  }
}

async function handleLockNow() {
  lockDatabaseSession()
  await router.push('/unlock')
}

function formatSyncTime(isoString) {
  if (!isoString) return 'Nunca sincronizado'
  try {
    return format(parseISO(isoString), 'dd/MM/yyyy HH:mm:ss')
  } catch {
    return isoString
  }
}

async function handleConnectDrive() {
  try {
    await connectGoogleDrive()
  } catch (err) {
    errorMessage.value = err?.message || 'Não foi possível conectar ao Google Drive.'
  }
}

async function handleManualSyncCheck() {
  await checkRemoteDatabaseOnStartup({ forceCheck: true })
}

async function handleManualUpload() {
  const binary = await exportDatabaseBinary()
  if (outOfSyncFlag.value) {
    await saveLayoutModeToDb(layoutMode.value)
    return
  }
  await uploadDatabaseToDrive(binary)
}

async function downloadDatabase() {
  statusMessage.value = ''
  errorMessage.value = ''
  const binary = await exportDatabaseBinary()
  const blob = new Blob([binary], { type: 'application/vnd.sqlite3' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = 'sgpsic-lite-backup.sqlite'
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

function openRestorePicker() {
  statusMessage.value = ''
  errorMessage.value = ''
  if (fileInput.value) {
    fileInput.value.value = ''
    fileInput.value.click()
  }
}

async function handleRestoreFile(event) {
  const file = event.target.files?.[0]
  if (!file) return

  statusMessage.value = ''
  errorMessage.value = ''

  try {
    const buffer = await file.arrayBuffer()
    await restoreDatabaseBinary(new Uint8Array(buffer))
    if (isDatabaseLocked.value) {
      await router.push('/unlock')
      return
    }
    userNameInput.value = psychologistName.value
    defaultSessionInput.value = defaultSessionValue.value
    statusMessage.value = 'Banco de dados restaurado com sucesso.'
  } catch {
    errorMessage.value = 'Falha ao restaurar o arquivo selecionado.'
  }
}

function beginDelete() {
  confirmStep.value = true
}

async function wipeAll() {
  await unloadLocalAiModel()
  await wipeDatabase()
  disconnectGoogleDrive()
  setPsychologistName('')
  setDefaultSessionValue('')
  setLayoutMode('auto')
  localStorage.clear()
  resetDatabaseInstance()
  await router.push('/')
}

function handleSelectAiPreset(presetId) {
  aiSavedMessage.value = ''
  setSelectedModelPreset(presetId)
}

function handleSaveCustomAiUrl() {
  aiSavedMessage.value = ''
  setCustomModelUrl(customAiUrlInput.value)
  customAiUrlInput.value = customModelUrl.value
  if (configuredModelResolution.value.valid) {
    aiSavedMessage.value = 'URL do modelo personalizado salva.'
  }
}

function handleSelectAiBackend(mode) {
  aiSavedMessage.value = ''
  setPreferredBackend(mode)
}

async function handleDownloadOrLoadAiModel() {
  aiSavedMessage.value = ''
  if (selectedModelPresetId.value === 'custom') {
    setCustomModelUrl(customAiUrlInput.value)
    customAiUrlInput.value = customModelUrl.value
  }
  try {
    await ensureConfiguredModelLoaded()
    const backendLabel = activeBackend.value === 'webgpu' ? 'WebGPU' : 'CPU (WebAssembly)'
    aiSavedMessage.value = `Modelo pronto na memória usando ${backendLabel}.`
  } catch (err) {
    const isAbort =
      err?.name === 'AbortError' || err?.message?.toLowerCase().includes('abort')
    if (isAbort) {
      aiSavedMessage.value = 'Download cancelado. Você pode continuar depois de onde parou.'
    }
  }
}

async function handleUnloadAiModel() {
  aiSavedMessage.value = ''
  await unloadLocalAiModel()
  aiSavedMessage.value = 'Modelo descarregado da memória (o arquivo continua salvo no cache local).'
}

async function handleClearAiCache() {
  aiSavedMessage.value = ''
  await clearLocalAiCache()
  aiSavedMessage.value = 'Cache local de modelos limpo com sucesso.'
}

onMounted(async () => {
  await detectBrowserAiCapabilities()
  await refreshLocalAiCacheInfo()
  if (route.hash === '#local-ai-settings') {
    const target = document.getElementById('local-ai-settings')
    target?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
})
</script>

<template>
  <section class="page">
    <div class="toolbar">
      <div>
        <h2>Configurações</h2>
        <p class="page-header-subtitle">Personalize suas preferências, aparência, criptografia e sincronização de dados.</p>
      </div>
    </div>

    <div class="dashboard-summary-grid">
      <section class="settings-card">
        <div class="card-section-header">
          <span class="material-symbols-outlined">badge</span>
          <h3>Informações do usuário</h3>
        </div>
        <form class="form-grid" @submit.prevent="updateUserName">
          <label>
            Nome da psicóloga(o)
            <input v-model="userNameInput" type="text" placeholder="Nome da psicóloga(o)" required />
          </label>
          <p v-if="nameSavedMessage" class="success-text">
            <span class="material-symbols-outlined">check_circle</span>
            {{ nameSavedMessage }}
          </p>
          <div class="row-actions">
            <button type="submit" class="btn-primary" :disabled="!userNameInput.trim()">
              <span class="material-symbols-outlined" style="font-size: 18px">save</span>
              Salvar nome
            </button>
          </div>
        </form>
      </section>

      <section class="settings-card">
        <div class="card-section-header">
          <span class="material-symbols-outlined">payments</span>
          <h3>Valor padrão da sessão</h3>
        </div>
        <form class="form-grid" @submit.prevent="updateDefaultSessionValue">
          <label>
            Valor padrão para novos pacientes (R$)
            <input
              v-model="defaultSessionInput"
              type="number"
              min="0"
              step="0.01"
              placeholder="0,00"
            />
          </label>
          <p v-if="defaultSessionSavedMessage" class="success-text">
            <span class="material-symbols-outlined">check_circle</span>
            {{ defaultSessionSavedMessage }}
          </p>
          <div class="row-actions">
            <button type="submit" class="btn-primary">
              <span class="material-symbols-outlined" style="font-size: 18px">save</span>
              Salvar valor padrão
            </button>
          </div>
        </form>
      </section>
    </div>

    <!-- Database Encryption Card -->
    <section class="settings-card">
      <div class="card-section-header">
        <span class="material-symbols-outlined">enhanced_encryption</span>
        <h3>Criptografia do Banco de Dados (AES-256-GCM)</h3>
      </div>
      <p class="greeting">
        Proteja seu banco de dados com criptografia de 2 chaves: uma <strong>senha de acesso/recuperação</strong>
        (que pode ser salva pelo gerenciador de senhas do navegador) e uma <strong>chave vinculada à sua conta Google</strong>
        para desbloqueio automático enquanto estiver conectado ao Google Drive.
      </p>

      <div style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap">
        <strong>Status da criptografia:</strong>
        <span :class="isDatabaseEncrypted ? 'status-filled' : 'status-pending'">
          <span class="material-symbols-outlined" style="font-size: 15px">
            {{ isDatabaseEncrypted ? 'lock' : 'lock_open' }}
          </span>
          {{ isDatabaseEncrypted ? 'Ativada (Protegido por senha)' : 'Desativada' }}
        </span>
      </div>

      <div v-if="isDatabaseEncrypted" class="key-slots-grid">
        <div class="key-slot-item">
          <div class="card-section-header">
            <span class="material-symbols-outlined" style="font-size: 18px">key</span>
            <h4>Chave 1: Senha de Acesso</h4>
          </div>
          <span class="status-filled">
            <span class="material-symbols-outlined" style="font-size: 14px">check_circle</span>
            Configurada (solicita quando deslogado)
          </span>
        </div>

        <div class="key-slot-item">
          <div class="card-section-header">
            <span class="material-symbols-outlined" style="font-size: 18px">account_circle</span>
            <h4>Chave 2: Identidade Google</h4>
          </div>
          <span :class="hasGoogleKeySlot ? 'status-filled' : 'status-pending'">
            <span class="material-symbols-outlined" style="font-size: 14px">
              {{ hasGoogleKeySlot ? 'verified_user' : 'info' }}
            </span>
            {{
              hasGoogleKeySlot
                ? `Vinculada${googleKeyEmailHint ? ` (${googleKeyEmailHint})` : ''} — Desbloqueio automático`
                : 'Conecte o Google Drive para ativar desbloqueio automático'
            }}
          </span>
        </div>
      </div>

      <div v-if="generatedPasswordBanner" class="recovery-password-banner">
        <strong>
          <span class="material-symbols-outlined" style="font-size: 17px; vertical-align: text-bottom">warning</span>
          Guarde esta senha em local seguro!
        </strong>
        <p>
          Esta é a sua senha de recuperação caso você seja desconectado do Google ou acesse o aplicativo sem conexão com a internet:
        </p>
        <div class="recovery-password-code">
          <span>{{ generatedPasswordBanner }}</span>
          <button type="button" class="btn-ghost btn-sm" @click="copyGeneratedPassword">
            <span class="material-symbols-outlined" style="font-size: 16px">
              {{ copiedPasswordFeedback ? 'check' : 'content_copy' }}
            </span>
            {{ copiedPasswordFeedback ? 'Copiada!' : 'Copiar senha' }}
          </button>
        </div>
      </div>

      <form
        v-if="!isDatabaseEncrypted || isChangingPassword"
        method="post"
        action="/settings"
        class="form-grid"
        @submit.prevent="handleEnableOrUpdateEncryption"
      >
        <input
          :value="usernameForAutofill"
          type="text"
          name="username"
          autocomplete="username"
          style="position: absolute; opacity: 0; pointer-events: none; width: 0; height: 0"
          tabindex="-1"
          aria-hidden="true"
        />

        <label>
          {{ isDatabaseEncrypted ? 'Nova senha de criptografia' : 'Defina uma senha para o banco de dados' }}
          <div class="password-field-wrapper">
            <input
              v-model="encryptionPasswordInput"
              :type="showEncryptionPassword ? 'text' : 'password'"
              name="password"
              autocomplete="new-password"
              placeholder="Digite uma senha ou clique em Gerar senha automática"
              required
            />
            <button
              type="button"
              class="password-toggle-btn"
              :aria-label="showEncryptionPassword ? 'Ocultar senha' : 'Mostrar senha'"
              @click="showEncryptionPassword = !showEncryptionPassword"
            >
              <span class="material-symbols-outlined">
                {{ showEncryptionPassword ? 'visibility_off' : 'visibility' }}
              </span>
            </button>
          </div>
        </label>

        <div class="row-actions">
          <button type="button" class="btn-ghost" :disabled="isEncryptionBusy" @click="handleGeneratePassword">
            <span class="material-symbols-outlined" style="font-size: 18px">key</span>
            Gerar senha de recuperação automática
          </button>
          <button
            type="submit"
            class="btn-primary"
            :disabled="isEncryptionBusy || !encryptionPasswordInput.trim()"
          >
            <span class="material-symbols-outlined" style="font-size: 18px">lock</span>
            {{ isDatabaseEncrypted ? 'Salvar nova senha' : 'Ativar criptografia' }}
          </button>
          <button
            v-if="isDatabaseEncrypted && isChangingPassword"
            type="button"
            class="btn-ghost"
            @click="isChangingPassword = false"
          >
            Cancelar
          </button>
        </div>
      </form>

      <div v-else class="row-actions">
        <button type="button" class="btn-primary" @click="handleLockNow">
          <span class="material-symbols-outlined" style="font-size: 18px">lock</span>
          Bloquear banco agora
        </button>
        <button type="button" class="btn-ghost" @click="isChangingPassword = true">
          <span class="material-symbols-outlined" style="font-size: 18px">password</span>
          Alterar senha
        </button>
        <button
          type="button"
          class="btn-ghost btn-danger-tonal"
          :disabled="isEncryptionBusy"
          @click="handleDisableEncryption"
        >
          <span class="material-symbols-outlined" style="font-size: 18px">no_encryption</span>
          Desativar criptografia
        </button>
      </div>

      <p v-if="encryptionStatusMessage" class="success-text">
        <span class="material-symbols-outlined">check_circle</span>
        {{ encryptionStatusMessage }}
      </p>
      <p v-if="encryptionErrorMessage" class="error-text">
        <span class="material-symbols-outlined">error</span>
        {{ encryptionErrorMessage }}
      </p>
    </section>

    <section class="settings-card">
      <div class="card-section-header">
        <span class="material-symbols-outlined">devices</span>
        <h3>Modo de exibição</h3>
      </div>
      <p class="greeting">
        Escolha se o layout deve ser adaptado automaticamente pelo navegador ou forçado para computador ou celular.
      </p>
      <div>
        <div class="segmented-group">
          <button
            type="button"
            class="btn-ghost"
            :class="{ active: layoutMode === 'auto' }"
            @click="selectLayoutMode('auto')"
          >
            Automático
          </button>
          <button
            type="button"
            class="btn-ghost"
            :class="{ active: layoutMode === 'desktop' }"
            @click="selectLayoutMode('desktop')"
          >
            Computador (Desktop)
          </button>
          <button
            type="button"
            class="btn-ghost"
            :class="{ active: layoutMode === 'mobile' }"
            @click="selectLayoutMode('mobile')"
          >
            Celular (Mobile)
          </button>
        </div>
      </div>
    </section>

    <section class="settings-card">
      <div class="card-section-header">
        <span class="material-symbols-outlined">cloud_sync</span>
        <h3>Sincronização com Google Drive</h3>
      </div>
      <p class="greeting">
        Sincronize automaticamente o banco de dados no seu Google Drive pessoal a cada alteração.
      </p>
      <div style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap">
        <strong>Status:</strong>
        <span :class="isDriveConnected ? 'status-filled' : 'status-pending'">
          <span class="material-symbols-outlined" style="font-size: 15px">
            {{ isDriveConnected ? 'cloud_done' : 'cloud_off' }}
          </span>
          {{ isDriveConnected ? 'Conectado ao Google Drive' : 'Desconectado' }}
        </span>
      </div>
      <p v-if="isDriveConnected" class="greeting">
        Última sincronização: {{ formatSyncTime(lastSyncedAt) }}
      </p>
      <p v-if="outOfSyncFlag" class="error-text">
        <span class="material-symbols-outlined">warning</span>
        Atenção: O banco local está marcado como fora de sincronia com o Google Drive. Na próxima alteração, será solicitada confirmação antes do envio.
      </p>
      <p v-if="syncError" class="error-text">
        <span class="material-symbols-outlined">error</span>
        {{ syncError }}
      </p>

      <div class="row-actions">
        <button
          v-if="!isDriveConnected"
          type="button"
          class="btn-primary"
          :disabled="isSyncing"
          @click="handleConnectDrive"
        >
          <span class="material-symbols-outlined" style="font-size: 18px">add_to_drive</span>
          Conectar com Google Drive
        </button>
        <template v-else>
          <button
            type="button"
            class="btn-primary"
            :disabled="isSyncing"
            @click="handleManualUpload"
          >
            <span class="material-symbols-outlined" style="font-size: 18px">cloud_upload</span>
            Enviar banco atual para o Drive
          </button>
          <button
            type="button"
            class="btn-ghost"
            :disabled="isSyncing"
            @click="handleManualSyncCheck"
          >
            <span class="material-symbols-outlined" style="font-size: 18px">sync</span>
            Verificar banco na nuvem
          </button>
          <button
            type="button"
            class="btn-ghost btn-danger-tonal"
            :disabled="isSyncing"
            @click="disconnectGoogleDrive"
          >
            <span class="material-symbols-outlined" style="font-size: 18px">link_off</span>
            Desconectar Google Drive
          </button>
        </template>
      </div>
    </section>

    <section id="local-ai-settings" class="settings-card">
      <div class="card-section-header">
        <span class="material-symbols-outlined">auto_awesome</span>
        <h3>Assistente de Mensagens WhatsApp (IA Local)</h3>
      </div>
      <p class="greeting">
        Gere mensagens personalizadas e cordiais para enviar no WhatsApp diretamente no seu navegador usando
        <strong>llama.cpp (WebGPU com fallback para CPU via WebAssembly)</strong>. Nenhum dado de paciente sai do seu dispositivo, e as datas e valores são sempre inseridos automaticamente pelo sistema.
      </p>

      <div class="ai-badge-row">
        <span :class="hasWebGpuSupport ? 'status-filled' : 'status-pending'">
          <span class="material-symbols-outlined" style="font-size: 15px">
            {{ hasWebGpuSupport ? 'bolt' : 'memory' }}
          </span>
          {{
            hasWebGpuSupport
              ? `WebGPU disponível${webGpuAdapterLabel ? ` (${webGpuAdapterLabel})` : ''}`
              : 'WebGPU indisponível · Fallback CPU (WASM)'
          }}
        </span>

        <span :class="isConfiguredModelLoaded ? 'status-filled' : isConfiguredModelCached ? 'status-filled' : 'status-pending'">
          <span class="material-symbols-outlined" style="font-size: 15px">
            {{ isConfiguredModelLoaded ? 'check_circle' : isConfiguredModelCached ? 'offline_pin' : 'cloud_download' }}
          </span>
          {{
            isConfiguredModelLoaded
              ? `Carregado (${activeBackend === 'webgpu' ? 'WebGPU' : 'CPU WASM'})`
              : isConfiguredModelCached
                ? `Em cache local (${configuredModelLabel})`
                : `Não baixado (${selectedPreset.sizeLabel})`
          }}
        </span>

        <span v-if="cachedModels.length" class="status-filled">
          <span class="material-symbols-outlined" style="font-size: 15px">hard_drive</span>
          Cache OPFS: {{ cachedModels.length }} arquivo(s) · {{ formatBytes(totalCachedBytes) }}
        </span>
      </div>

      <p v-if="!hasOpfsSupport" class="greeting ai-fallback-note">
        <span class="material-symbols-outlined" style="font-size: 16px">info</span>
        Seu navegador não expõe OPFS neste contexto; o download pode não persistir entre sessões.
      </p>

      <div class="ai-model-grid">
        <button
          v-for="preset in LOCAL_AI_MODEL_PRESETS"
          :key="preset.id"
          type="button"
          class="ai-model-option"
          :class="{ active: selectedModelPresetId === preset.id }"
          :disabled="isAiBusy"
          @click="handleSelectAiPreset(preset.id)"
        >
          <div class="ai-model-option-top">
            <strong>{{ preset.shortLabel }}</strong>
            <span class="ai-model-badge">{{ preset.badge }}</span>
          </div>
          <span class="ai-model-size">{{ preset.sizeLabel }}</span>
          <p class="ai-model-desc">{{ preset.description }}</p>
        </button>
      </div>

      <div v-if="selectedModelPresetId === 'custom'" class="form-grid ai-custom-url-box">
        <label>
          URL do arquivo GGUF (ex.: link do Hugging Face)
          <input
            v-model="customAiUrlInput"
            type="url"
            :disabled="isAiBusy"
            placeholder="https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF/blob/main/qwen2.5-1.5b-instruct-q2_k.gguf"
          />
        </label>
        <p
          v-if="customAiUrlInput.trim() && customAiUrlPreview.valid && customAiUrlPreview.url !== customAiUrlInput.trim()"
          class="greeting"
        >
          Link convertido automaticamente para download direto: <code>{{ customAiUrlPreview.url }}</code>
        </p>
        <p v-if="customAiUrlInput.trim() && !customAiUrlPreview.valid" class="error-text">
          <span class="material-symbols-outlined">error</span>
          {{ customAiUrlPreview.error }}
        </p>
        <div class="row-actions">
          <button
            type="button"
            class="btn-primary btn-sm"
            :disabled="isAiBusy || !customAiUrlPreview.valid"
            @click="handleSaveCustomAiUrl"
          >
            <span class="material-symbols-outlined" style="font-size: 17px">save</span>
            Salvar URL do modelo
          </button>
        </div>
      </div>

      <div class="ai-backend-selector">
        <span class="ai-field-label">Modo de execução:</span>
        <div class="segmented-group">
          <button
            type="button"
            class="btn-ghost"
            :class="{ active: preferredBackend === 'auto' }"
            :disabled="isAiBusy"
            @click="handleSelectAiBackend('auto')"
          >
            Automático (WebGPU → CPU)
          </button>
          <button
            type="button"
            class="btn-ghost"
            :class="{ active: preferredBackend === 'cpu' }"
            :disabled="isAiBusy"
            @click="handleSelectAiBackend('cpu')"
          >
            Forçar CPU (WebAssembly)
          </button>
        </div>
      </div>

      <div v-if="isAiDownloading || isAiLoading" class="ai-progress-block" role="status" aria-live="polite">
        <div class="ai-progress-header">
          <strong>
            {{
              isAiDownloading
                ? `Baixando modelo... ${downloadProgress}%`
                : loadingStageLabel || 'Carregando modelo na memória...'
            }}
          </strong>
          <span v-if="isAiDownloading && downloadTotalBytes > 0">
            {{ formatBytes(downloadLoadedBytes) }} / {{ formatBytes(downloadTotalBytes) }}
          </span>
          <span v-else-if="isAiLoading && stageElapsedSeconds > 0">
            {{ stageElapsedSeconds }}s
          </span>
        </div>
        <div class="ai-progress-track">
          <div
            class="ai-progress-fill"
            :class="{ indeterminate: isAiLoading }"
            :style="{ width: isAiLoading ? '45%' : `${downloadProgress}%` }"
          />
        </div>
        <p v-if="isAiLoading" class="ai-progress-hint">
          Na primeira vez (especialmente em CPU), carregar os pesos do modelo na memória pode levar alguns segundos.
        </p>
      </div>

      <p v-if="localAiFallbackNotice" class="greeting ai-fallback-note">
        <span class="material-symbols-outlined" style="font-size: 16px">info</span>
        {{ localAiFallbackNotice }}
      </p>
      <p v-if="aiSavedMessage" class="success-text">
        <span class="material-symbols-outlined">check_circle</span>
        {{ aiSavedMessage }}
      </p>
      <p v-if="localAiError" class="error-text">
        <span class="material-symbols-outlined">error</span>
        {{ localAiError }}
      </p>

      <div class="row-actions">
        <button
          v-if="!isAiBusy"
          type="button"
          class="btn-primary"
          :disabled="!configuredModelResolution.valid"
          @click="handleDownloadOrLoadAiModel"
        >
          <span class="material-symbols-outlined" style="font-size: 18px">
            {{ isConfiguredModelCached ? 'play_arrow' : 'download' }}
          </span>
          {{
            isConfiguredModelLoaded
              ? 'Recarregar modelo na memória'
              : isConfiguredModelCached
                ? 'Carregar modelo em cache'
                : `Baixar e carregar modelo (${selectedPreset.sizeLabel})`
          }}
        </button>

        <button
          v-else-if="isAiDownloading"
          type="button"
          class="btn-ghost btn-danger-tonal"
          @click="cancelModelDownload"
        >
          <span class="material-symbols-outlined" style="font-size: 18px">cancel</span>
          Cancelar download
        </button>

        <button
          v-else-if="isAiLoading"
          type="button"
          class="btn-primary"
          disabled
        >
          <span class="material-symbols-outlined" style="font-size: 18px">hourglass_top</span>
          Carregando na memória...
        </button>

        <button
          v-if="isConfiguredModelLoaded && !isAiBusy"
          type="button"
          class="btn-ghost"
          @click="handleUnloadAiModel"
        >
          <span class="material-symbols-outlined" style="font-size: 18px">memory</span>
          Liberar memória (RAM/VRAM)
        </button>

        <button
          v-if="cachedModels.length && !isAiBusy"
          type="button"
          class="btn-ghost btn-danger-tonal"
          @click="handleClearAiCache"
        >
          <span class="material-symbols-outlined" style="font-size: 18px">delete_sweep</span>
          Limpar cache de modelos
        </button>
      </div>

      <p class="greeting" style="font-size: 12px">
        Dica: o modelo fica salvo apenas neste navegador (~1,12 GB no padrão Q4_K_M ou ~1,93 GB no Qwen 2.5 3B). Em celulares com pouca memória RAM, você pode continuar usando a mensagem padronizada instantânea sem baixar nenhum modelo.
      </p>
    </section>

    <div class="dashboard-summary-grid">
      <section class="settings-card">
        <div class="card-section-header">
          <span class="material-symbols-outlined">database</span>
          <h3>Exportar banco de dados</h3>
        </div>
        <p class="greeting">Baixe uma cópia completa do banco de dados SQLite local para backup.</p>
        <div class="row-actions">
          <button type="button" class="btn-primary" @click="downloadDatabase">
            <span class="material-symbols-outlined" style="font-size: 18px">download</span>
            Exportar Banco (.sqlite)
          </button>
        </div>
      </section>

      <section class="settings-card">
        <div class="card-section-header">
          <span class="material-symbols-outlined">policy</span>
          <h3>Documentos legais</h3>
        </div>
        <p class="greeting">Consulte a Política de Privacidade e os Termos de Serviço da aplicação.</p>
        <div class="row-actions">
          <RouterLink to="/privacy" class="btn-ghost legal-link">Política de Privacidade</RouterLink>
          <RouterLink to="/tos" class="btn-ghost legal-link">Termos de Serviço</RouterLink>
        </div>
      </section>
    </div>

    <section class="danger-zone">
      <div class="card-section-header" style="color: var(--md-sys-color-error)">
        <span class="material-symbols-outlined" style="color: var(--md-sys-color-error)">warning</span>
        <h3 style="color: var(--md-sys-color-error)">Zona de perigo</h3>
      </div>

      <div class="confirm-block">
        <p class="greeting">Restaurar um banco de dados substituirá todos os dados atuais pelo arquivo selecionado.</p>
        <input
          ref="fileInput"
          type="file"
          accept=".sqlite,.db,.sqlite3,application/vnd.sqlite3,application/octet-stream"
          class="hidden-input"
          @change="handleRestoreFile"
        />
        <div class="row-actions">
          <button type="button" class="btn-ghost btn-danger-tonal" @click="openRestorePicker">
            <span class="material-symbols-outlined" style="font-size: 18px">upload_file</span>
            Restaurar Banco
          </button>
        </div>
        <p v-if="statusMessage" class="success-text">
          <span class="material-symbols-outlined">check_circle</span>
          {{ statusMessage }}
        </p>
        <p v-if="errorMessage" class="error-text">
          <span class="material-symbols-outlined">error</span>
          {{ errorMessage }}
        </p>
      </div>

      <p class="greeting">Apagar o banco remove permanentemente todos os dados locais deste navegador.</p>
      <div class="row-actions">
        <button type="button" class="btn-danger" @click="beginDelete">
          <span class="material-symbols-outlined" style="font-size: 18px">delete_forever</span>
          Apagar Banco
        </button>
      </div>

      <div v-if="confirmStep" class="confirm-block">
        <label>
          Digite "APAGAR BANCO DE DADOS" para confirmar
          <input v-model="confirmationText" type="text" placeholder="APAGAR BANCO DE DADOS" />
        </label>
        <div class="row-actions">
          <button type="button" class="btn-danger" :disabled="confirmationText !== expectedText" @click="wipeAll">
            Confirmar exclusão
          </button>
        </div>
      </div>
    </section>

    <section v-if="feedbackFormUrl || githubRepoUrl" class="settings-card">
      <div class="card-section-header">
        <span class="material-symbols-outlined">feedback</span>
        <h3>Suporte, Feedback e Código-Fonte</h3>
      </div>
      <p class="greeting">
        Encontrou algum problema, tem alguma dúvida ou gostaria de sugerir uma melhoria? Envie sua mensagem sem precisar de conta técnica.
      </p>
      <div class="row-actions">
        <a
          v-if="feedbackFormUrl"
          :href="feedbackFormUrl"
          target="_blank"
          rel="noopener noreferrer"
          class="btn-primary legal-link"
        >
          <span class="material-symbols-outlined" style="font-size: 18px">rate_review</span>
          Enviar feedback ou relatar erro
        </a>
        <a
          v-if="githubRepoUrl"
          :href="githubRepoUrl"
          target="_blank"
          rel="noopener noreferrer"
          class="btn-ghost legal-link"
        >
          <span class="material-symbols-outlined" style="font-size: 18px">code</span>
          Repositório no GitHub
        </a>
        <a
          v-if="githubIssuesUrl"
          :href="githubIssuesUrl"
          target="_blank"
          rel="noopener noreferrer"
          class="btn-ghost legal-link"
        >
          <span class="material-symbols-outlined" style="font-size: 18px">bug_report</span>
          Issues no GitHub
        </a>
      </div>
    </section>
  </section>
</template>
