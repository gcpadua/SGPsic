<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { format, parseISO, subMonths } from 'date-fns'
import { useRouter } from 'vue-router'
import * as XLSX from 'xlsx'
import WhatsappMessageModal from '../components/WhatsappMessageModal.vue'
import { executeQuery, psychologistName } from '../services/database'
import { formatCurrency } from '../utils/formatters'

const router = useRouter()
const summaryMode = ref('financial')
const patients = ref([])
const selectedPatientId = ref('')
const startDate = ref(format(subMonths(new Date(), 1), 'yyyy-MM-dd'))
const endDate = ref(format(new Date(), 'yyyy-MM-dd'))
const financialRows = ref([])
const evolutionRows = ref([])

const phoneAlertModal = ref({
  open: false,
  patientId: null,
  patientName: '',
  rawPhone: '',
})

const whatsappModal = ref({
  open: false,
  patientName: '',
  phoneDisplay: '',
  resolvedPhone: '',
  greeting: 'bom dia',
  startLabel: '',
  endLabel: '',
  sessions: [],
  totalAmount: 0,
})

const hasActiveRows = computed(() =>
  summaryMode.value === 'financial' ? financialRows.value.length > 0 : evolutionRows.value.length > 0
)

const totalFinancialSessions = computed(() =>
  financialRows.value.reduce((acc, row) => acc + Number(row.total_sessions || 0), 0)
)

const totalCompletedSessions = computed(() =>
  financialRows.value.reduce((acc, row) => acc + Number(row.completed_sessions || 0), 0)
)

const totalFinancialAmount = computed(() =>
  financialRows.value.reduce((acc, row) => acc + Number(row.total_amount || 0), 0)
)

function getInitial(name) {
  return (name || 'P').trim().charAt(0).toUpperCase()
}

function formatDateTime(isoString) {
  return format(parseISO(isoString), 'dd/MM/yyyy HH:mm')
}

function formatFilterDate(dateString) {
  if (!dateString) return 'início'
  try {
    return format(parseISO(dateString), 'dd/MM/yyyy')
  } catch {
    return dateString
  }
}

function getDayGreeting() {
  const hour = new Date().getHours()
  if (hour < 12) return 'bom dia'
  if (hour < 18) return 'boa tarde'
  return 'boa noite'
}

function resolveWhatsappPhone(rawPhone) {
  let digits = String(rawPhone || '').replace(/\D/g, '')
  if (!digits) {
    return { valid: false, reason: 'missing' }
  }
  if (digits.startsWith('0') && (digits.length === 11 || digits.length === 12)) {
    digits = digits.slice(1)
  }
  if (digits.startsWith('55') && (digits.length === 12 || digits.length === 13)) {
    return { valid: true, phone: digits }
  }
  if (digits.length === 10 || digits.length === 11) {
    return { valid: true, phone: `55${digits}` }
  }
  return { valid: false, reason: 'no_ddd' }
}

function handleSendWhatsapp(row) {
  const rawPhone = (row.phone || row.responsible_phone || '').trim()
  const resolved = resolveWhatsappPhone(rawPhone)

  if (!resolved.valid) {
    phoneAlertModal.value = {
      open: true,
      patientId: row.id,
      patientName: row.name,
      rawPhone,
    }
    return
  }

  // Only pass administrative fields (never clinical session notes)
  const patientSessions = evolutionRows.value
    .filter((session) => Number(session.patient_id) === Number(row.id))
    .map((session) => ({
      id: session.id,
      formattedDateTime: formatDateTime(session.datetime),
      statusLabel: formatStatusLabel(session.status),
    }))

  whatsappModal.value = {
    open: true,
    patientName: row.name,
    phoneDisplay: rawPhone,
    resolvedPhone: resolved.phone,
    greeting: getDayGreeting(),
    startLabel: formatFilterDate(startDate.value),
    endLabel: formatFilterDate(endDate.value),
    sessions: patientSessions,
    totalAmount: Number(row.total_amount || 0),
  }
}

function closeWhatsappModal() {
  whatsappModal.value.open = false
}

function closePhoneAlertModal() {
  phoneAlertModal.value = {
    open: false,
    patientId: null,
    patientName: '',
    rawPhone: '',
  }
}

function goToEditPatient() {
  const id = phoneAlertModal.value.patientId
  closePhoneAlertModal()
  if (id) {
    router.push(`/patients/edit/${id}`)
  }
}

function formatStatusLabel(status) {
  if (status === 'completed' || status === 'realizado') return 'Realizado'
  if (status === 'cancelled' || status === 'cancelado') return 'Cancelado'
  return 'Agendado'
}

async function loadPatients() {
  patients.value = await executeQuery('SELECT id, name FROM patients ORDER BY name COLLATE NOCASE')
}

async function loadSummary() {
  const conditions = ["COALESCE(a.status, 'scheduled') NOT IN ('cancelled', 'cancelado')"]
  const params = []

  if (selectedPatientId.value) {
    conditions.push('p.id = ?')
    params.push(Number(selectedPatientId.value))
  }

  if (startDate.value) {
    conditions.push('a.datetime >= ?')
    params.push(`${startDate.value}T00:00:00`)
  }

  if (endDate.value) {
    conditions.push('a.datetime <= ?')
    params.push(`${endDate.value}T23:59:59`)
  }

  const whereClause = `WHERE ${conditions.join(' AND ')}`

  financialRows.value = await executeQuery(
    `SELECT
      p.id,
      p.name,
      p.phone,
      p.responsible_phone,
      COUNT(a.id) AS total_sessions,
      SUM(CASE WHEN a.status IN ('completed', 'realizado') THEN 1 ELSE 0 END) AS completed_sessions,
      COALESCE(
        SUM(CASE WHEN a.status IN ('completed', 'realizado') THEN a.session_value ELSE 0 END),
        0
      ) AS total_amount
    FROM patients p
    INNER JOIN appointments a ON a.patient_id = p.id
    ${whereClause}
    GROUP BY p.id, p.name, p.phone, p.responsible_phone
    ORDER BY p.name COLLATE NOCASE`,
    params
  )

  evolutionRows.value = await executeQuery(
    `SELECT
      a.id,
      a.patient_id,
      a.datetime,
      a.duration_minutes,
      a.session_value,
      a.notes,
      a.status,
      p.name AS patient_name
    FROM appointments a
    INNER JOIN patients p ON p.id = a.patient_id
    ${whereClause}
    ORDER BY p.name COLLATE NOCASE, a.datetime ASC`,
    params
  )
}

function exportToExcel() {
  const workbook = XLSX.utils.book_new()

  if (summaryMode.value === 'financial') {
    const sheetData = financialRows.value.map((row) => ({
      Paciente: row.name,
      'Total de Sessões': Number(row.total_sessions || 0),
      'Sessões Realizadas': Number(row.completed_sessions || 0),
      'Total Recebido (R$)': Number(row.total_amount || 0),
    }))

    const worksheet = XLSX.utils.json_to_sheet(sheetData)
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Resumo Financeiro')
    XLSX.writeFile(workbook, `resumo-financeiro-${startDate.value || 'inicio'}-${endDate.value || 'fim'}.xlsx`)
    return
  }

  const sheetData = evolutionRows.value.map((row) => ({
    'Data e Hora': formatDateTime(row.datetime),
    Paciente: row.patient_name,
    'Duração (min)': Number(row.duration_minutes || 60),
    Status: formatStatusLabel(row.status),
    'Evolução / Prontuário': row.notes && row.notes.trim() ? row.notes.trim() : 'Sem prontuário preenchido',
  }))

  const worksheet = XLSX.utils.json_to_sheet(sheetData)
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Evolução de Pacientes')
  XLSX.writeFile(workbook, `evolucao-pacientes-${startDate.value || 'inicio'}-${endDate.value || 'fim'}.xlsx`)
}

watch([summaryMode, selectedPatientId, startDate, endDate], loadSummary)

onMounted(async () => {
  await loadPatients()
  await loadSummary()
})
</script>

<template>
  <section class="page">
    <div class="toolbar">
      <div>
        <h2>Resumo</h2>
        <p class="page-header-subtitle">Relatórios financeiros, evolução clínica e exportação para Excel.</p>
      </div>
      <div class="segmented-group">
        <button
          type="button"
          class="btn-ghost"
          :class="{ active: summaryMode === 'financial' }"
          @click="summaryMode = 'financial'"
        >
          Financeiro
        </button>
        <button
          type="button"
          class="btn-ghost"
          :class="{ active: summaryMode === 'evolution' }"
          @click="summaryMode = 'evolution'"
        >
          Evolução de pacientes
        </button>
      </div>
    </div>

    <div v-if="summaryMode === 'financial'" class="dashboard-summary-grid">
      <section class="settings-card kpi-card">
        <div class="kpi-icon">
          <span class="material-symbols-outlined">event_note</span>
        </div>
        <div class="kpi-content">
          <h3>Total de sessões</h3>
          <p class="summary-highlight">{{ totalFinancialSessions }} sessão(ões)</p>
        </div>
      </section>

      <section class="settings-card kpi-card">
        <div class="kpi-icon secondary">
          <span class="material-symbols-outlined">task_alt</span>
        </div>
        <div class="kpi-content">
          <h3>Sessões realizadas</h3>
          <p class="summary-highlight">{{ totalCompletedSessions }} realizada(s)</p>
        </div>
      </section>

      <section class="settings-card kpi-card">
        <div class="kpi-icon tertiary">
          <span class="material-symbols-outlined">payments</span>
        </div>
        <div class="kpi-content">
          <h3>Total recebido</h3>
          <p class="summary-highlight">{{ formatCurrency(totalFinancialAmount) }}</p>
        </div>
      </section>
    </div>

    <section class="settings-card">
      <div class="filters-grid">
        <label>
          Paciente
          <select v-model="selectedPatientId">
            <option value="">Todos os pacientes</option>
            <option v-for="patient in patients" :key="patient.id" :value="String(patient.id)">
              {{ patient.name }}
            </option>
          </select>
        </label>

        <label>
          Início
          <input v-model="startDate" type="date" />
        </label>

        <label>
          Fim
          <input v-model="endDate" type="date" />
        </label>
      </div>

      <div class="toolbar">
        <span class="greeting">
          {{
            summaryMode === 'financial'
              ? `Total no período: ${totalFinancialSessions} sessão(ões) · ${formatCurrency(totalFinancialAmount)}`
              : `${evolutionRows.length} sessão(ões) encontrada(s)`
          }}
        </span>
        <div class="row-actions">
          <button type="button" class="btn-ghost btn-sm" @click="loadSummary">
            <span class="material-symbols-outlined" style="font-size: 17px">refresh</span>
            Atualizar
          </button>
          <button
            type="button"
            class="btn-primary btn-sm"
            :disabled="!hasActiveRows"
            @click="exportToExcel"
          >
            <span class="material-symbols-outlined" style="font-size: 17px">download</span>
            Exportar Excel (.xlsx)
          </button>
        </div>
      </div>
    </section>

    <div v-if="summaryMode === 'financial'">
      <div v-if="financialRows.length" class="table-wrapper">
        <table class="flat-table">
          <thead>
            <tr>
              <th>Paciente</th>
              <th>Total de sessões</th>
              <th>Sessões realizadas</th>
              <th>Total recebido</th>
              <th>Ações</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in financialRows" :key="row.id">
              <td>
                <div class="patient-cell">
                  <div class="avatar-circle sm">{{ getInitial(row.name) }}</div>
                  <span>{{ row.name }}</span>
                </div>
              </td>
              <td>{{ row.total_sessions }}</td>
              <td>{{ row.completed_sessions }}</td>
              <td>
                <strong>{{ formatCurrency(row.total_amount) }}</strong>
              </td>
              <td class="actions">
                <button
                  type="button"
                  class="btn-ghost btn-sm"
                  @click="handleSendWhatsapp(row)"
                >
                  <span class="material-symbols-outlined" style="font-size: 17px">chat</span>
                  Enviar WhatsApp
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <div v-else class="empty-state">
        <div class="empty-state-icon">
          <span class="material-symbols-outlined">monitoring</span>
        </div>
        <h4>Nenhum registro financeiro</h4>
        <p>Nenhum registro financeiro encontrado para o período selecionado.</p>
      </div>
    </div>

    <div v-else>
      <div v-if="evolutionRows.length" class="table-wrapper">
        <table class="flat-table">
          <thead>
            <tr>
              <th>Data e hora</th>
              <th>Paciente</th>
              <th>Duração</th>
              <th>Status</th>
              <th>Evolução / Prontuário</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in evolutionRows" :key="row.id">
              <td>
                <strong>{{ formatDateTime(row.datetime) }}</strong>
              </td>
              <td>
                <div class="patient-cell">
                  <div class="avatar-circle sm">{{ getInitial(row.patient_name) }}</div>
                  <span>{{ row.patient_name }}</span>
                </div>
              </td>
              <td>{{ row.duration_minutes || 60 }} min</td>
              <td>
                <span :class="row.status === 'completed' || row.status === 'realizado' ? 'status-filled' : 'status-pending'">
                  <span class="material-symbols-outlined" style="font-size: 15px">
                    {{ row.status === 'completed' || row.status === 'realizado' ? 'check_circle' : 'schedule' }}
                  </span>
                  {{ formatStatusLabel(row.status) }}
                </span>
              </td>
              <td class="record-preview">
                {{ row.notes && row.notes.trim() ? row.notes : 'Sem prontuário preenchido.' }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <div v-else class="empty-state">
        <div class="empty-state-icon">
          <span class="material-symbols-outlined">clinical_notes</span>
        </div>
        <h4>Nenhum registro de evolução</h4>
        <p>Nenhum registro de evolução encontrado para o período selecionado.</p>
      </div>
    </div>

    <WhatsappMessageModal
      :open="whatsappModal.open"
      :patient-name="whatsappModal.patientName"
      :phone-display="whatsappModal.phoneDisplay"
      :resolved-phone="whatsappModal.resolvedPhone"
      :greeting="whatsappModal.greeting"
      :start-label="whatsappModal.startLabel"
      :end-label="whatsappModal.endLabel"
      :sessions="whatsappModal.sessions"
      :total-amount="whatsappModal.totalAmount"
      :psychologist-name="psychologistName"
      @close="closeWhatsappModal"
    />

    <div v-if="phoneAlertModal.open" class="modal-overlay" @click="closePhoneAlertModal">
      <div class="modal-card" @click.stop>
        <div class="card-section-header">
          <span class="material-symbols-outlined" style="color: var(--md-sys-color-warning)">phone_callback</span>
          <h3>Telefone sem DDD ou inválido</h3>
        </div>
        <p class="greeting">
          O telefone cadastrado para <strong>{{ phoneAlertModal.patientName }}</strong>
          ({{ phoneAlertModal.rawPhone || 'não informado' }}) está sem o código de área (DDD).
        </p>
        <p class="greeting">
          Por favor, edite o contato do paciente e informe o número completo com DDD (ex.: <code>(31) 99699-2229</code>) para continuar e enviar a mensagem pelo WhatsApp.
        </p>
        <div class="row-actions modal-footer">
          <button type="button" class="btn-ghost" @click="closePhoneAlertModal">
            Cancelar
          </button>
          <button type="button" class="btn-primary" @click="goToEditPatient">
            <span class="material-symbols-outlined" style="font-size: 18px">edit</span>
            Editar contato do paciente
          </button>
        </div>
      </div>
    </div>
  </section>
</template>
