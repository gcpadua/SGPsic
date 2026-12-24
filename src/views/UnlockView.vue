<script setup>
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import {
  googleKeyEmailHint,
  hasGoogleKeySlot,
  psychologistName,
  resetDatabaseInstance,
  setDefaultSessionValue,
  setLayoutMode,
  setPsychologistName,
  unlockDatabaseWithPassword,
  wipeDatabase,
} from '../services/database'
import {
  disconnectGoogleDrive,
  dismissSessionExpiredModal,
  isDriveConnected,
  unlockWithGoogleAccount,
} from '../services/googleDrive'

const router = useRouter()
const password = ref('')
const showPassword = ref(false)
const isSubmitting = ref(false)
const errorMessage = ref('')
const showForgotConfirm = ref(false)
const confirmationText = ref('')
const expectedText = 'APAGAR BANCO DE DADOS'

const usernameForAutofill = computed(() => psychologistName.value || 'SGPsic Lite')

async function handleUnlock() {
  if (!password.value.trim()) return

  errorMessage.value = ''
  isSubmitting.value = true
  try {
    await unlockDatabaseWithPassword(password.value.trim())
    dismissSessionExpiredModal()
    await router.push('/')
  } catch (err) {
    errorMessage.value = err?.message || 'Senha incorreta. Tente novamente.'
  } finally {
    isSubmitting.value = false
  }
}

async function handleGoogleUnlock() {
  errorMessage.value = ''
  isSubmitting.value = true
  try {
    await unlockWithGoogleAccount()
    await router.push('/')
  } catch (err) {
    errorMessage.value = err?.message || 'Não foi possível desbloquear com a conta Google.'
  } finally {
    isSubmitting.value = false
  }
}

async function handleWipeAndReset() {
  if (confirmationText.value !== expectedText) return
  isSubmitting.value = true
  await wipeDatabase()
  disconnectGoogleDrive()
  setPsychologistName('')
  setDefaultSessionValue('')
  setLayoutMode('auto')
  localStorage.clear()
  resetDatabaseInstance()
  await router.push('/')
  isSubmitting.value = false
}
</script>

<template>
  <main class="welcome-page">
    <section class="welcome-card" style="width: min(480px, 100%)">
      <div class="welcome-hero-icon">
        <span class="material-symbols-outlined">lock</span>
      </div>
      <h1>Banco de Dados Protegido</h1>
      <p v-if="hasGoogleKeySlot" class="greeting">
        Escolha como deseja desbloquear os dados{{
          psychologistName ? ` de ${psychologistName}` : ''
        }}: conecte com o Google para <strong>desbloquear e sincronizar</strong> com o Google Drive, ou use sua senha para <strong>acessar localmente sem sincronização</strong>.
      </p>
      <p v-else class="greeting">
        Digite sua senha de acesso para desbloquear os dados locais{{
          psychologistName ? ` de ${psychologistName}` : ''
        }}{{ isDriveConnected ? ' (acesso sem sincronização automática até reconectar ao Google)' : '' }}.
      </p>

      <div v-if="hasGoogleKeySlot" class="unlock-google-box">
        <button
          type="button"
          class="btn-primary"
          style="width: 100%"
          :disabled="isSubmitting"
          @click="handleGoogleUnlock"
        >
          <span class="material-symbols-outlined" style="font-size: 18px">cloud_sync</span>
          <span>Conectar com Google para desbloquear e sincronizar</span>
        </button>
        <small v-if="googleKeyEmailHint" class="unlock-option-hint">
          Conta vinculada: {{ googleKeyEmailHint }}
        </small>
      </div>

      <div v-if="hasGoogleKeySlot" class="unlock-divider">
        <span>ou acesse sem sincronizar</span>
      </div>

      <form
        method="post"
        action="/unlock"
        style="display: grid; gap: 14px; text-align: left"
        @submit.prevent="handleUnlock"
      >
        <label>
          Profissional / Conta
          <input
            :value="usernameForAutofill"
            type="text"
            name="username"
            autocomplete="username"
            class="input"
            readonly
            style="background: var(--md-sys-color-surface-container-low); color: var(--md-sys-color-on-surface-variant)"
          />
        </label>

        <label>
          Senha de acesso
          <div class="password-field-wrapper">
            <input
              v-model="password"
              :type="showPassword ? 'text' : 'password'"
              name="password"
              autocomplete="current-password"
              placeholder="Digite sua senha de criptografia"
              class="input"
              required
              :autofocus="!hasGoogleKeySlot"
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

        <p v-if="errorMessage" class="error-text">
          <span class="material-symbols-outlined">error</span>
          {{ errorMessage }}
        </p>

        <button
          type="submit"
          :class="hasGoogleKeySlot ? 'btn-ghost' : 'btn-primary'"
          :disabled="isSubmitting || !password.trim()"
        >
          <span class="material-symbols-outlined" style="font-size: 18px">lock_open</span>
          <span>
            {{
              hasGoogleKeySlot || isDriveConnected
                ? 'Desbloquear com senha (sem sincronização)'
                : 'Desbloquear com senha'
            }}
          </span>
        </button>
      </form>

      <div style="border-top: 1px solid var(--md-sys-color-outline-variant); padding-top: 12px; margin-top: 4px">
        <button
          v-if="!showForgotConfirm"
          type="button"
          class="btn-discrete"
          style="width: 100%; justify-content: center; box-shadow: none"
          @click="showForgotConfirm = true"
        >
          <span class="material-symbols-outlined" style="font-size: 16px">help</span>
          Esqueci minha senha / Apagar banco e começar do zero
        </button>

        <div v-else class="danger-zone" style="text-align: left; padding: 16px">
          <div class="card-section-header" style="color: var(--md-sys-color-error)">
            <span class="material-symbols-outlined" style="color: var(--md-sys-color-error)">warning</span>
            <h4 style="color: var(--md-sys-color-error)">Apagar banco e recomeçar</h4>
          </div>
          <p class="greeting" style="font-size: 13px">
            Como a criptografia é local, sem a senha ou a conta Google vinculada não é possível recuperar os dados. Você pode apagar o banco atual para começar do zero.
          </p>
          <label>
            Digite "APAGAR BANCO DE DADOS" para confirmar
            <input v-model="confirmationText" type="text" placeholder="APAGAR BANCO DE DADOS" />
          </label>
          <div class="row-actions">
            <button type="button" class="btn-ghost btn-sm" @click="showForgotConfirm = false">
              Cancelar
            </button>
            <button
              type="button"
              class="btn-danger btn-sm"
              :disabled="confirmationText !== expectedText || isSubmitting"
              @click="handleWipeAndReset"
            >
              <span class="material-symbols-outlined" style="font-size: 16px">delete_forever</span>
              Apagar tudo e recomeçar
            </button>
          </div>
        </div>
      </div>
    </section>
  </main>
</template>
