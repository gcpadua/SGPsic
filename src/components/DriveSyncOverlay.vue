<script setup>
import { computed, onBeforeUnmount, onMounted } from 'vue'
import { format, parseISO } from 'date-fns'
import { useRoute, useRouter } from 'vue-router'
import { isDatabaseLocked, psychologistName } from '../services/database'
import {
  applyRemoteDatabase,
  cancelFlaggedUpload,
  checkRemoteDatabaseOnStartup,
  confirmFlaggedUpload,
  confirmFlaggedUploadModal,
  conflictModal,
  dismissSessionExpiredModal,
  isSyncing,
  keepLocalDatabaseAndSetFlag,
  reconnectAndVerifyDrive,
  sessionExpiredModalOpen,
  syncProgress,
} from '../services/googleDrive'

const route = useRoute()
const router = useRouter()

const circleRadius = 21
const circleCircumference = 2 * Math.PI * circleRadius

const circleDashOffset = computed(() => {
  const clamped = Math.min(100, Math.max(0, Number(syncProgress.value || 0)))
  return circleCircumference - (clamped / 100) * circleCircumference
})

function formatTimestamp(isoString) {
  if (!isoString) return 'Não disponível'
  try {
    return format(parseISO(isoString), 'dd/MM/yyyy HH:mm')
  } catch {
    return isoString
  }
}

async function handleApplyRemote() {
  await applyRemoteDatabase()
  if (route.path === '/welcome' && psychologistName.value) {
    await router.push('/')
  }
}

function handleBeforeUnload(event) {
  if (isSyncing.value) {
    event.preventDefault()
    event.returnValue = ''
    return ''
  }
}

onMounted(() => {
  window.addEventListener('beforeunload', handleBeforeUnload)
  checkRemoteDatabaseOnStartup()
})

onBeforeUnmount(() => {
  window.removeEventListener('beforeunload', handleBeforeUnload)
})
</script>

<template>
  <div v-if="isSyncing" class="sync-progress-overlay" role="status" aria-live="polite">
    <div class="sync-circle-wrapper">
      <svg class="sync-circle-svg" width="54" height="54" viewBox="0 0 54 54">
        <circle
          class="sync-circle-track"
          cx="27"
          cy="27"
          :r="circleRadius"
          fill="none"
          stroke-width="5"
        />
        <circle
          class="sync-circle-fill"
          cx="27"
          cy="27"
          :r="circleRadius"
          fill="none"
          stroke-width="5"
          :stroke-dasharray="circleCircumference"
          :stroke-dashoffset="circleDashOffset"
        />
      </svg>
      <span class="sync-percentage-text">{{ syncProgress }}%</span>
    </div>
    <div class="sync-label-group">
      <strong>Sincronizando com o Drive...</strong>
      <small style="color: var(--md-sys-color-on-surface-variant)">Não feche esta janela</small>
    </div>
  </div>

  <div v-if="conflictModal.open" class="modal-overlay">
    <div class="modal-card sync-conflict-card" @click.stop>
      <div class="card-section-header">
        <span class="material-symbols-outlined">cloud_sync</span>
        <h3>Bancos de dados fora de sincronia</h3>
      </div>
      <p class="greeting">
        O banco de dados no Google Drive é diferente do banco armazenado neste dispositivo.
        Compare os resumos abaixo e escolha como deseja prosseguir:
      </p>

      <div class="modal-body">
        <div class="conflict-summary-grid">
          <section v-if="conflictModal.localSummary" class="settings-card">
            <div class="card-section-header">
              <span class="material-symbols-outlined">computer</span>
              <h4>Banco Local (Dispositivo)</h4>
            </div>
            <p><strong>Psicóloga(o):</strong> {{ conflictModal.localSummary.psychologistName }}</p>
            <p><strong>Pacientes:</strong> {{ conflictModal.localSummary.patientsCount }}</p>
            <p><strong>Sessões:</strong> {{ conflictModal.localSummary.appointmentsCount }}</p>
            <p><strong>Sessões realizadas:</strong> {{ conflictModal.localSummary.completedCount }}</p>
            <p><strong>Prontuários preenchidos:</strong> {{ conflictModal.localSummary.filledNotesCount }}</p>
            <p><strong>Última modificação:</strong> {{ formatTimestamp(conflictModal.localSummary.updatedAt) }}</p>
          </section>

          <section v-if="conflictModal.remoteSummary" class="settings-card">
            <div class="card-section-header">
              <span class="material-symbols-outlined">cloud</span>
              <h4>Banco no Google Drive (Nuvem)</h4>
            </div>
            <p><strong>Psicóloga(o):</strong> {{ conflictModal.remoteSummary.psychologistName }}</p>
            <p><strong>Pacientes:</strong> {{ conflictModal.remoteSummary.patientsCount }}</p>
            <p><strong>Sessões:</strong> {{ conflictModal.remoteSummary.appointmentsCount }}</p>
            <p><strong>Sessões realizadas:</strong> {{ conflictModal.remoteSummary.completedCount }}</p>
            <p><strong>Prontuários preenchidos:</strong> {{ conflictModal.remoteSummary.filledNotesCount }}</p>
            <p><strong>Última modificação:</strong> {{ formatTimestamp(conflictModal.remoteSummary.updatedAt) }}</p>
          </section>
        </div>
      </div>

      <div class="row-actions modal-footer">
        <button type="button" class="btn-ghost" @click="keepLocalDatabaseAndSetFlag">
          Manter banco local e carregar normalmente
        </button>
        <button type="button" class="btn-primary" @click="handleApplyRemote">
          <span class="material-symbols-outlined" style="font-size: 18px">cloud_download</span>
          Baixar do Google Drive e apagar local
        </button>
      </div>
    </div>
  </div>

  <div v-if="sessionExpiredModalOpen && !isDatabaseLocked" class="modal-overlay">
    <div class="modal-card" @click.stop>
      <div class="card-section-header">
        <span class="material-symbols-outlined">lock_clock</span>
        <h3>Reconectar ao Google Drive</h3>
      </div>
      <p class="greeting">
        Sua sessão do Google Drive expirou. Conecte com o Google para sincronizar seus dados e verificar
        alterações feitas em outro dispositivo, ou continue acessando localmente sem sincronização por enquanto.
      </p>
      <div class="row-actions modal-footer">
        <button type="button" class="btn-ghost" @click="dismissSessionExpiredModal">
          Continuar sem sincronização
        </button>
        <button type="button" class="btn-primary" @click="reconnectAndVerifyDrive">
          <span class="material-symbols-outlined" style="font-size: 18px">cloud_sync</span>
          Conectar com Google e sincronizar
        </button>
      </div>
    </div>
  </div>

  <div v-if="confirmFlaggedUploadModal.open" class="modal-overlay">
    <div class="modal-card" @click.stop>
      <div class="card-section-header">
        <span class="material-symbols-outlined">cloud_upload</span>
        <h3>Confirmar envio para o Google Drive</h3>
      </div>
      <p class="greeting">
        Você optou anteriormente por manter o banco local que estava diferente da versão do Google Drive.
        Deseja realmente enviar o banco de dados atual para o Google Drive?
      </p>
      <div class="row-actions modal-footer">
        <button type="button" class="btn-ghost" @click="cancelFlaggedUpload">
          Não, cancelar sincronização
        </button>
        <button type="button" class="btn-primary" @click="confirmFlaggedUpload">
          Sim, enviar para o Google Drive
        </button>
      </div>
    </div>
  </div>
</template>
