<script setup>
import { computed, ref } from 'vue'
import { format, parseISO } from 'date-fns'
import { RouterLink, useRouter } from 'vue-router'
import { APP_ENV } from '../config/env'
import { generateRecoveryPassword } from '../services/crypto'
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
  await wipeDatabase()
  disconnectGoogleDrive()
  setPsychologistName('')
  setDefaultSessionValue('')
  setLayoutMode('auto')
  localStorage.clear()
  resetDatabaseInstance()
  await router.push('/')
}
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
