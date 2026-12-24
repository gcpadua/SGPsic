<script setup>
import { ref } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import {
  isDatabaseLocked,
  psychologistName,
  restoreDatabaseBinary,
  savePsychologistNameToDb,
} from '../services/database'
import { connectGoogleDrive } from '../services/googleDrive'

const router = useRouter()
const name = ref('')
const isSubmitting = ref(false)
const fileInput = ref(null)
const statusMessage = ref('')
const errorMessage = ref('')

async function start() {
  if (!name.value.trim()) {
    return
  }

  isSubmitting.value = true
  await savePsychologistNameToDb(name.value.trim())
  await router.push('/')
  isSubmitting.value = false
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
  isSubmitting.value = true

  try {
    const buffer = await file.arrayBuffer()
    await restoreDatabaseBinary(new Uint8Array(buffer))

    if (isDatabaseLocked.value) {
      await router.push('/unlock')
      return
    }

    if (!psychologistName.value && name.value.trim()) {
      await savePsychologistNameToDb(name.value.trim())
    }

    if (psychologistName.value) {
      await router.push('/')
    } else {
      statusMessage.value = 'Banco restaurado. Digite seu nome para entrar.'
    }
  } catch {
    errorMessage.value = 'Falha ao restaurar o arquivo selecionado.'
  } finally {
    isSubmitting.value = false
  }
}

async function handleGoogleLogin() {
  statusMessage.value = ''
  errorMessage.value = ''
  isSubmitting.value = true
  try {
    await connectGoogleDrive()
  } catch (err) {
    errorMessage.value = err?.message || 'Falha ao conectar ao Google Drive.'
  } finally {
    isSubmitting.value = false
  }
}
</script>

<template>
  <main class="welcome-page">
    <section class="welcome-card">
      <div class="welcome-hero-icon">
        <span class="material-symbols-outlined">psychology</span>
      </div>
      <h1>Bem-vindo ao SGPsic</h1>
      <p class="greeting">
        Gestão de consultório de psicologia <strong>grátis para sempre</strong> e de
        <strong>código livre</strong>. Digite seu nome profissional para começar.
      </p>
      <ul class="welcome-highlights">
        <li>
          <span class="material-symbols-outlined">shield_person</span>
          <span>
            <strong>Seus dados ficam só nas suas mãos:</strong> tudo é salvo no seu dispositivo, sem
            acesso de terceiros.
          </span>
        </li>
        <li>
          <span class="material-symbols-outlined">cloud_sync</span>
          <span>
            <strong>Backup opcional no Google Drive:</strong> sincronize sua agenda e prontuários
            entre dispositivos na sua própria conta.
          </span>
        </li>
        <li>
          <span class="material-symbols-outlined">lock</span>
          <span>
            <strong>Criptografia opcional:</strong> proteja o banco de dados com senha ou
            desbloqueio pela sua conta Google.
          </span>
        </li>
      </ul>
      <form style="display: grid; gap: 12px; text-align: left" @submit.prevent="start">
        <label>
          Seu nome profissional
          <input
            v-model="name"
            type="text"
            placeholder="Ex.: Dra. Ana Silva"
            class="input"
            autofocus
          />
        </label>
        <p v-if="statusMessage" class="success-text">
          <span class="material-symbols-outlined">check_circle</span>
          {{ statusMessage }}
        </p>
        <p v-if="errorMessage" class="error-text">
          <span class="material-symbols-outlined">error</span>
          {{ errorMessage }}
        </p>
        <button
          type="submit"
          class="btn-primary"
          :disabled="isSubmitting || !name.trim()"
        >
          <span>Começar agora</span>
          <span class="material-symbols-outlined">arrow_forward</span>
        </button>
      </form>
      <div class="legal-footer-links">
        <RouterLink to="/privacy">Política de Privacidade</RouterLink>
        <span>·</span>
        <RouterLink to="/tos">Termos de Serviço</RouterLink>
      </div>
    </section>

    <div class="welcome-restore">
      <input
        ref="fileInput"
        type="file"
        accept=".sqlite,.db,.sqlite3,application/vnd.sqlite3,application/octet-stream"
        class="hidden-input"
        @change="handleRestoreFile"
      />
      <button type="button" class="btn-discrete" :disabled="isSubmitting" @click="handleGoogleLogin">
        <span class="material-symbols-outlined" style="font-size: 18px">cloud_sync</span>
        Conectar Google Drive
      </button>
      <button type="button" class="btn-discrete" :disabled="isSubmitting" @click="openRestorePicker">
        <span class="material-symbols-outlined" style="font-size: 18px">upload_file</span>
        Restaurar banco de dados
      </button>
    </div>
  </main>
</template>
