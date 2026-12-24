<script setup>
import { computed, onMounted, ref } from 'vue'
import { format, parseISO } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { RouterLink } from 'vue-router'
import { executeQuery, executeRun, saveDatabase } from '../services/database'
import { formatCurrency } from '../utils/formatters'

const todayAppointments = ref([])
const pendingRecords = ref([])

const isNotesModalOpen = ref(false)
const activeRecord = ref(null)
const notesInput = ref('')

const todayFormatted = computed(() => {
  const raw = format(new Date(), "EEEE, dd 'de' MMMM 'de' yyyy", { locale: ptBR })
  return raw.charAt(0).toUpperCase() + raw.slice(1)
})

const totalTodayCount = computed(() => todayAppointments.value.length)

const nextAppointment = computed(() => {
  const nowIso = format(new Date(), "yyyy-MM-dd'T'HH:mm:ss")
  return todayAppointments.value.find((item) => item.datetime >= nowIso) || null
})

const todaySummaryText = computed(() => {
  if (totalTodayCount.value === 0) {
    return 'Hoje você não tem sessões agendadas.'
  }
  if (totalTodayCount.value === 1) {
    return 'Hoje você tem 1 sessão agendada.'
  }
  return `Hoje você tem ${totalTodayCount.value} sessões agendadas.`
})

const nextAppointmentText = computed(() => {
  if (nextAppointment.value) {
    const time = format(parseISO(nextAppointment.value.datetime), 'HH:mm')
    return `Às ${time} com ${nextAppointment.value.patient_name}.`
  }
  if (totalTodayCount.value > 0) {
    return 'Todas as sessões de hoje já ocorreram.'
  }
  return 'Nenhuma próxima sessão programada para hoje.'
})

function formatTime(isoString) {
  return format(parseISO(isoString), 'HH:mm')
}

function formatDateTime(isoString) {
  return format(parseISO(isoString), 'dd/MM/yyyy HH:mm')
}

function isCompleted(status) {
  return status === 'completed' || status === 'realizado'
}

function formatStatus(status) {
  if (isCompleted(status)) return 'Realizado'
  return 'Agendado'
}

function getInitial(name) {
  return (name || 'P').trim().charAt(0).toUpperCase()
}

function openRecordModal(record) {
  activeRecord.value = record
  notesInput.value = record.notes || ''
  isNotesModalOpen.value = true
}

function closeRecordModal() {
  isNotesModalOpen.value = false
  activeRecord.value = null
  notesInput.value = ''
}

async function saveRecordNotes() {
  if (!activeRecord.value) return

  await executeRun('UPDATE appointments SET notes = ? WHERE id = ?', [
    notesInput.value.trim(),
    activeRecord.value.id,
  ])
  await saveDatabase()
  await loadDashboardData()
  closeRecordModal()
}

async function loadTodayAppointments() {
  const today = format(new Date(), 'yyyy-MM-dd')
  todayAppointments.value = await executeQuery(
    `SELECT
      a.id,
      a.patient_id,
      a.datetime,
      a.duration_minutes,
      a.session_value,
      a.status,
      p.name AS patient_name
    FROM appointments a
    INNER JOIN patients p ON p.id = a.patient_id
    WHERE a.datetime BETWEEN ? AND ?
      AND COALESCE(a.status, 'scheduled') NOT IN ('cancelled', 'cancelado')
    ORDER BY a.datetime ASC`,
    [`${today}T00:00:00`, `${today}T23:59:59`]
  )
}

async function loadPendingRecords() {
  const nowIso = format(new Date(), "yyyy-MM-dd'T'HH:mm:ss")
  pendingRecords.value = await executeQuery(
    `SELECT
      a.id,
      a.patient_id,
      a.datetime,
      a.duration_minutes,
      a.notes,
      a.status,
      p.name AS patient_name
    FROM appointments a
    INNER JOIN patients p ON p.id = a.patient_id
    WHERE a.datetime <= ?
      AND COALESCE(a.status, 'scheduled') NOT IN ('cancelled', 'cancelado')
      AND TRIM(COALESCE(a.notes, '')) = ''
    ORDER BY a.datetime DESC`,
    [nowIso]
  )
}

async function loadDashboardData() {
  await Promise.all([loadTodayAppointments(), loadPendingRecords()])
}

onMounted(loadDashboardData)
</script>

<template>
  <section class="page">
    <div class="toolbar">
      <div>
        <h2>Painel</h2>
        <p class="page-header-subtitle">{{ todayFormatted }}</p>
      </div>
      <div class="toolbar-actions">
        <RouterLink to="/patients/new" class="btn-ghost">
          <span class="material-symbols-outlined">person_add</span>
          Novo paciente
        </RouterLink>
        <RouterLink to="/agenda" class="btn-primary">
          <span class="material-symbols-outlined">calendar_add_on</span>
          Abrir agenda
        </RouterLink>
      </div>
    </div>

    <div class="dashboard-summary-grid">
      <section class="settings-card kpi-card">
        <div class="kpi-icon">
          <span class="material-symbols-outlined">today</span>
        </div>
        <div class="kpi-content">
          <h3>Resumo de hoje</h3>
          <p class="summary-highlight">{{ todaySummaryText }}</p>
        </div>
      </section>

      <section class="settings-card kpi-card">
        <div class="kpi-icon secondary">
          <span class="material-symbols-outlined">schedule</span>
        </div>
        <div class="kpi-content">
          <h3>Próximo atendimento</h3>
          <p class="summary-highlight">{{ nextAppointmentText }}</p>
        </div>
      </section>
    </div>

    <section class="settings-card">
      <div class="card-section-header">
        <span class="material-symbols-outlined">event_list</span>
        <h3>Sessões de hoje</h3>
      </div>

      <div v-if="todayAppointments.length" class="table-wrapper">
        <table class="flat-table">
          <thead>
            <tr>
              <th>Horário</th>
              <th>Paciente</th>
              <th>Duração</th>
              <th>Valor</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="appointment in todayAppointments" :key="appointment.id">
              <td>
                <strong>{{ formatTime(appointment.datetime) }}</strong>
              </td>
              <td>
                <div class="patient-cell">
                  <div class="avatar-circle sm">{{ getInitial(appointment.patient_name) }}</div>
                  <span>{{ appointment.patient_name }}</span>
                </div>
              </td>
              <td>{{ appointment.duration_minutes || 60 }} min</td>
              <td>{{ formatCurrency(appointment.session_value) }}</td>
              <td>
                <span :class="isCompleted(appointment.status) ? 'status-filled' : 'status-pending'">
                  <span class="material-symbols-outlined" style="font-size: 15px">
                    {{ isCompleted(appointment.status) ? 'check_circle' : 'schedule' }}
                  </span>
                  {{ formatStatus(appointment.status) }}
                </span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div v-else class="empty-state">
        <div class="empty-state-icon">
          <span class="material-symbols-outlined">event_available</span>
        </div>
        <h4>Nenhuma sessão agendada para hoje</h4>
        <p>Sua agenda de hoje está livre. Você pode agendar novos atendimentos na Agenda.</p>
        <RouterLink to="/agenda" class="btn-ghost btn-sm">Ir para a Agenda</RouterLink>
      </div>
    </section>

    <section class="settings-card">
      <div class="toolbar">
        <div class="card-section-header">
          <span
            class="material-symbols-outlined"
            :style="{ color: pendingRecords.length ? 'var(--md-sys-color-warning)' : 'var(--md-sys-color-tertiary)' }"
          >
            {{ pendingRecords.length ? 'pending_actions' : 'task_alt' }}
          </span>
          <div>
            <h3>Prontuários pendentes de preenchimento</h3>
            <p class="greeting">
              {{
                pendingRecords.length
                  ? `Você tem ${pendingRecords.length} sessão(ões) passada(s) sem prontuário preenchido. Por favor, preencha os prontuários abaixo para manter as evoluções em dia.`
                  : 'Parabéns! Todas as sessões passadas já possuem prontuário preenchido.'
              }}
            </p>
          </div>
        </div>
        <RouterLink v-if="pendingRecords.length" to="/records?unfilled=1" class="btn-ghost btn-sm">
          <span class="material-symbols-outlined" style="font-size: 17px">clinical_notes</span>
          Ver em Prontuários
        </RouterLink>
      </div>

      <div v-if="pendingRecords.length" class="table-wrapper">
        <table class="flat-table">
          <thead>
            <tr>
              <th>Data e hora</th>
              <th>Paciente</th>
              <th>Duração</th>
              <th>Situação</th>
              <th>Ações</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="record in pendingRecords" :key="record.id">
              <td>
                <strong>{{ formatDateTime(record.datetime) }}</strong>
              </td>
              <td>
                <div class="patient-cell">
                  <div class="avatar-circle sm">{{ getInitial(record.patient_name) }}</div>
                  <span>{{ record.patient_name }}</span>
                </div>
              </td>
              <td>{{ record.duration_minutes || 60 }} min</td>
              <td>
                <span class="status-pending">
                  <span class="material-symbols-outlined" style="font-size: 15px">pending_actions</span>
                  Prontuário pendente
                </span>
              </td>
              <td class="actions">
                <button type="button" class="btn-primary btn-sm" @click="openRecordModal(record)">
                  <span class="material-symbols-outlined" style="font-size: 16px">edit_note</span>
                  Preencher prontuário
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <div v-if="isNotesModalOpen && activeRecord" class="modal-overlay" @click="closeRecordModal">
      <div class="modal-card" @click.stop>
        <div class="card-section-header">
          <span class="material-symbols-outlined">clinical_notes</span>
          <h3>Preencher prontuário da sessão</h3>
        </div>
        <p class="greeting">
          {{ activeRecord.patient_name }} · {{ formatDateTime(activeRecord.datetime) }}
        </p>
        <form class="modal-form" @submit.prevent="saveRecordNotes">
          <div class="modal-body">
            <label>
              Observações (Prontuário)
              <textarea
                v-model="notesInput"
                rows="8"
                placeholder="Registre a evolução e observações da sessão..."
                required
              />
            </label>
          </div>

          <div class="row-actions modal-footer">
            <button type="button" class="btn-ghost" @click="closeRecordModal">Cancelar</button>
            <button type="submit" class="btn-primary">
              <span class="material-symbols-outlined" style="font-size: 18px">save</span>
              Salvar prontuário
            </button>
          </div>
        </form>
      </div>
    </div>
  </section>
</template>
