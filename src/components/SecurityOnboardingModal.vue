<script setup>
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'
import { generateRecoveryPassword } from '../services/crypto'
import {
  enableDatabaseEncryption,
  hasCompletedSecurityOnboarding,
  hasGoogleKeySlot,
  isDatabaseEncrypted,
  isDatabaseLocked,
  markSecurityOnboardingCompleted,
  psychologistName,
} from '../services/database'
import {
  confirmFlaggedUploadModal,
  conflictModal,
  connectGoogleDrive,
  googleUserEmail,
  googleUserId,
  isDriveConnected,
  isGoogleOAuthConfigured,
  isSyncing,
  sessionExpiredModalOpen,
} from '../services/googleDrive'

const route = useRoute()

const currentStep = ref(1)
const passwordInput = ref('')
const showPassword = ref(false)
const isEnablingEncryption = ref(false)
const encryptionSuccessMessage = ref('')
const encryptionErrorMessage = ref('')
const generatedPasswordBanner = ref('')
const copiedPasswordFeedback = ref(false)

const isConnectingDrive = ref(false)
const driveSuccessMessage = ref('')
const driveErrorMessage = ref('')

const usernameForAutofill = computed(() => psychologistName.value || 'SGPsic Lite')

const shouldShow = computed(() => {
  if (hasCompletedSecurityOnboarding.value) return false
  if (!psychologistName.value) return false
  if (isDatabaseLocked.value) return false
  if (route.path === '/welcome' || route.path === '/unlock') return false
  if (
    conflictModal.value.open ||
    sessionExpiredModalOpen.value ||
    confirmFlaggedUploadModal.value.open
  ) {
    return false
  }
  return true
})

function handleGeneratePassword() {
  const generated = generateRecoveryPassword()
  passwordInput.value = generated
  showPassword.value = true
  generatedPasswordBanner.value = generated
  copiedPasswordFeedback.value = false
  encryptionErrorMessage.value = ''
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
    copiedPasswordFeedback.value = false
  }
}

async function handleEnableEncryption() {
  encryptionSuccessMessage.value = ''
  encryptionErrorMessage.value = ''

  const pwd = passwordInput.value.trim()
  if (!pwd) {
    encryptionErrorMessage.value = 'Digite uma senha ou gere uma senha automática para continuar.'
    return
  }

  isEnablingEncryption.value = true
  try {
    await enableDatabaseEncryption({
      password: pwd,
      googleUserId: googleUserId.value,
      googleEmail: googleUserEmail.value,
    })
    encryptionSuccessMessage.value =
      'Senha criada e criptografia ativada com sucesso! Agora avance para configurar seus backups.'
    passwordInput.value = ''
    showPassword.value = false
  } catch (err) {
    encryptionErrorMessage.value = err?.message || 'Não foi possível ativar a criptografia.'
  } finally {
    isEnablingEncryption.value = false
  }
}

function goToDriveStep() {
  driveErrorMessage.value = ''
  currentStep.value = 2
}

function goBackToEncryptionStep() {
  encryptionErrorMessage.value = ''
  currentStep.value = 1
}

async function handleConnectDrive() {
  driveErrorMessage.value = ''
  driveSuccessMessage.value = ''
  isConnectingDrive.value = true
  try {
    await connectGoogleDrive()
    if (conflictModal.value.open) {
      await markSecurityOnboardingCompleted()
      return
    }
    if (isDriveConnected.value) {
      driveSuccessMessage.value = 'Google Drive conectado com sucesso! Seus backups automáticos estão ativos.'
    }
  } catch (err) {
    driveErrorMessage.value = err?.message || 'Não foi possível conectar ao Google Drive.'
  } finally {
    isConnectingDrive.value = false
  }
}

async function finishOnboarding() {
  await markSecurityOnboardingCompleted()
}
</script>

<template>
  <div v-if="shouldShow" class="modal-overlay" role="dialog" aria-modal="true" aria-labelledby="onboarding-title">
    <div class="modal-card onboarding-modal-card" @click.stop>
      <div class="onboarding-stepper">
        <div class="onboarding-step-pill" :class="{ active: currentStep === 1, completed: currentStep > 1 || isDatabaseEncrypted }">
          <span class="onboarding-step-num">
            <span v-if="isDatabaseEncrypted" class="material-symbols-outlined" style="font-size: 14px">check</span>
            <template v-else>1</template>
          </span>
          <span>Senha e Criptografia</span>
        </div>
        <div class="onboarding-step-divider" />
        <div class="onboarding-step-pill" :class="{ active: currentStep === 2, completed: isDriveConnected }">
          <span class="onboarding-step-num">
            <span v-if="isDriveConnected" class="material-symbols-outlined" style="font-size: 14px">check</span>
            <template v-else>2</template>
          </span>
          <span>Backup no Google Drive</span>
        </div>
      </div>

      <!-- STEP 1: ENCRYPTION / PASSWORD -->
      <template v-if="currentStep === 1">
        <div class="card-section-header">
          <span class="material-symbols-outlined">enhanced_encryption</span>
          <h3 id="onboarding-title">Proteja os dados dos seus pacientes com uma senha</h3>
        </div>

        <div class="modal-body">
          <p class="greeting">
            Antes de continuar, recomendamos criar uma senha de acesso para criptografar seu banco de dados clínico.
          </p>

          <ul class="onboarding-reasons-list">
            <li>
              <span class="material-symbols-outlined">verified_user</span>
              <span>
                <strong>Sigilo profissional (CFP e LGPD):</strong> prontuários, CPFs e histórico clínico ficam criptografados (AES-256) tanto no navegador quanto nos arquivos de backup.
              </span>
            </li>
            <li>
              <span class="material-symbols-outlined">devices</span>
              <span>
                <strong>Segurança em qualquer situação:</strong> se outra pessoa usar o computador, ou em caso de perda do aparelho, ninguém conseguirá ler seus registros sem sua senha ou sua conta Google.
              </span>
            </li>
            <li>
              <span class="material-symbols-outlined">key</span>
              <span>
                <strong>Controle total nas suas mãos:</strong> como o SGPsic não envia dados para servidores de terceiros, guarde sua senha em local seguro (ou salve no gerenciador de senhas do navegador).
              </span>
            </li>
          </ul>

          <div v-if="generatedPasswordBanner" class="recovery-password-banner">
            <strong>
              <span class="material-symbols-outlined" style="font-size: 17px; vertical-align: text-bottom">warning</span>
              Guarde esta senha em local seguro!
            </strong>
            <p>
              Você vai precisar dela caso acesse sem conexão com o Google ou troque de dispositivo:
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

          <div v-if="isDatabaseEncrypted" class="success-text">
            <span class="material-symbols-outlined">lock</span>
            <span>
              {{
                encryptionSuccessMessage ||
                'A criptografia por senha já está ativada neste dispositivo. Você pode avançar para o passo de backup.'
              }}
            </span>
          </div>

          <form
            v-else
            method="post"
            action="/"
            class="onboarding-form"
            @submit.prevent="handleEnableEncryption"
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
              Crie uma senha de acesso para criptografar os dados
              <div class="password-field-wrapper">
                <input
                  v-model="passwordInput"
                  :type="showPassword ? 'text' : 'password'"
                  name="password"
                  autocomplete="new-password"
                  placeholder="Digite uma senha forte ou gere uma automática"
                  required
                />
                <button
                  type="button"
                  class="password-toggle-btn"
                  :aria-label="showPassword ? 'Ocultar senha' : 'Mostrar senha'"
                  @click="showPassword = !showPassword"
                >
                  <span class="material-symbols-outlined">
                    {{ showPassword ? 'visibility_off' : 'visibility' }}
                  </span>
                </button>
              </div>
            </label>

            <p v-if="encryptionErrorMessage" class="error-text">
              <span class="material-symbols-outlined">error</span>
              {{ encryptionErrorMessage }}
            </p>

            <div class="row-actions">
              <button
                type="button"
                class="btn-ghost btn-sm"
                :disabled="isEnablingEncryption"
                @click="handleGeneratePassword"
              >
                <span class="material-symbols-outlined" style="font-size: 16px">key</span>
                Gerar senha segura
              </button>
              <button
                type="submit"
                class="btn-primary btn-sm"
                :disabled="isEnablingEncryption || !passwordInput.trim()"
              >
                <span class="material-symbols-outlined" style="font-size: 16px">lock</span>
                {{ isEnablingEncryption ? 'Criptografando...' : 'Criar senha e criptografar' }}
              </button>
            </div>
          </form>

          <p class="onboarding-footnote">
            Esta orientação aparece apenas uma vez. Você sempre poderá ativar ou alterar a senha em <strong>Configurações</strong>.
          </p>
        </div>

        <div class="row-actions modal-footer onboarding-footer">
          <button type="button" class="btn-ghost" :disabled="isEnablingEncryption" @click="finishOnboarding">
            Configurar depois
          </button>
          <button
            type="button"
            :class="isDatabaseEncrypted ? 'btn-primary' : 'btn-ghost'"
            :disabled="isEnablingEncryption"
            @click="goToDriveStep"
          >
            <span>{{ isDatabaseEncrypted ? 'Próximo: Backup no Google Drive' : 'Próximo passo' }}</span>
            <span class="material-symbols-outlined" style="font-size: 18px">arrow_forward</span>
          </button>
        </div>
      </template>

      <!-- STEP 2: GOOGLE DRIVE BACKUP -->
      <template v-else>
        <div class="card-section-header">
          <span class="material-symbols-outlined">cloud_sync</span>
          <h3 id="onboarding-title">Ative o backup automático no Google Drive</h3>
        </div>

        <div class="modal-body">
          <p class="greeting">
            Conecte sua conta pessoal do Google para manter uma cópia de segurança automática sempre que você atualizar pacientes, agenda ou prontuários.
          </p>

          <ul class="onboarding-reasons-list">
            <li>
              <span class="material-symbols-outlined">backup</span>
              <span>
                <strong>Proteção contra perda de dados:</strong> como os dados ficam no seu navegador, limpar o cache, trocar de computador ou perder o celular pode apagá-los. O Google Drive mantém seu backup sempre atualizado.
              </span>
            </li>
            <li>
              <span class="material-symbols-outlined">sync</span>
              <span>
                <strong>Sincronize entre dispositivos:</strong> acesse o consultório no computador, notebook ou celular com tudo sincronizado na sua própria nuvem.
              </span>
            </li>
            <li>
              <span class="material-symbols-outlined">shield_lock</span>
              <span>
                <strong>Privacidade e desbloqueio prático:</strong> o SGPsic só tem acesso aos arquivos que ele mesmo cria (nunca vê seus outros arquivos do Drive). Se você ativou a criptografia, o backup já sobe criptografado e sua conta Google desbloqueia o app automaticamente.
              </span>
            </li>
          </ul>

          <div v-if="isDriveConnected" class="success-text">
            <span class="material-symbols-outlined">cloud_done</span>
            <span>
              {{
                driveSuccessMessage ||
                'Seu Google Drive já está conectado! Seus backups automáticos estão ativos.'
              }}
              <template v-if="isDatabaseEncrypted && hasGoogleKeySlot">
                Sua conta Google também foi vinculada para desbloqueio rápido.
              </template>
            </span>
          </div>

          <div v-else-if="!isGoogleOAuthConfigured" class="onboarding-notice">
            <span class="material-symbols-outlined">info</span>
            <span>A sincronização com o Google Drive não está configurada nesta instância. Você pode fazer backups manuais (.sqlite) em Configurações.</span>
          </div>

          <div v-else class="onboarding-drive-action">
            <button
              type="button"
              class="btn-primary"
              :disabled="isConnectingDrive || isSyncing"
              @click="handleConnectDrive"
            >
              <span class="material-symbols-outlined" style="font-size: 18px">add_to_drive</span>
              {{ isConnectingDrive ? 'Conectando...' : 'Conectar com Google Drive' }}
            </button>
          </div>

          <p v-if="driveErrorMessage" class="error-text">
            <span class="material-symbols-outlined">error</span>
            {{ driveErrorMessage }}
          </p>

          <p class="onboarding-footnote">
            Você também pode conectar, desconectar ou exportar backups manuais (.sqlite) a qualquer momento em <strong>Configurações</strong>.
          </p>
        </div>

        <div class="row-actions modal-footer onboarding-footer">
          <button type="button" class="btn-ghost" :disabled="isConnectingDrive" @click="goBackToEncryptionStep">
            <span class="material-symbols-outlined" style="font-size: 18px">arrow_back</span>
            Voltar
          </button>
          <button
            type="button"
            :class="isDriveConnected ? 'btn-primary' : 'btn-ghost'"
            :disabled="isConnectingDrive"
            @click="finishOnboarding"
          >
            <span v-if="isDriveConnected" class="material-symbols-outlined" style="font-size: 18px">check</span>
            <span>{{ isDriveConnected ? 'Concluir e usar o SGPsic' : 'Agora não, concluir' }}</span>
          </button>
        </div>
      </template>
    </div>
  </div>
</template>
