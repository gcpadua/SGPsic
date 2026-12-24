<script setup>
import { onMounted, ref, watch } from 'vue'
import { format, parseISO, subDays } from 'date-fns'
import { useRoute } from 'vue-router'
import { executeQuery, executeRun, saveDatabase } from '../services/database'

const route = useRoute()

function getDefaultStartDate() {
  return format(subDays(new Date(), 30), 'yyyy-MM-dd')
}

function getDefaultEndDate() {
  return format(new Date(), 'yyyy-MM-dd')
}

const patients = ref([])
const records = ref([])
const selectedPatientId = ref('')
const startDate = ref(getDefaultStartDate())
const endDate = ref(getDefaultEndDate())
const onlyUnfilledPast = ref(route.query.unfilled === '1')

const isModalOpen = ref(false)
const activeRecord = ref(null)
const notesInput = ref('')

function getInitial(name) {
  return (name || 'P').trim().charAt(0).toUpperCase()
}

async function loadPatients() {
  patients.value = await executeQuery('SELECT id, name FROM patients ORDER BY name COLLATE NOCASE')
}

async function loadRecords() {
  const conditions = ["COALESCE(a.status, 'scheduled') NOT IN ('cancelled', 'cancelado')"]
  const params = []

  if (selectedPatientId.value) {
    conditions.push('a.patient_id = ?')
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

  if (onlyUnfilledPast.value) {
    const nowIso = format(new Date(), "yyyy-MM-dd'T'HH:mm:ss")
    conditions.push('a.datetime <= ?')
    params.push(nowIso)
    conditions.push("TRIM(COALESCE(a.notes, '')) = ''")
  }

  const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''

  records.value = await executeQuery(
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
    ${whereClause}
    ORDER BY a.datetime DESC`,
    params
  )
}

function formatDateTime(isoString) {
  return format(parseISO(isoString), 'dd/MM/yyyy HH:mm')
}

function formatDateOnly(isoString) {
  return format(parseISO(isoString), 'dd/MM/yyyy')
}

function formatTimeOnly(isoString) {
  return format(parseISO(isoString), 'HH:mm')
}

function hasFilledNotes(record) {
  return Boolean(record.notes && record.notes.trim())
}

function openRecordModal(record) {
  activeRecord.value = record
  notesInput.value = record.notes || ''
  isModalOpen.value = true
}

function closeModal() {
  isModalOpen.value = false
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
  await loadRecords()
  closeModal()
}

function clearFilters() {
  selectedPatientId.value = ''
  startDate.value = getDefaultStartDate()
  endDate.value = getDefaultEndDate()
  onlyUnfilledPast.value = false
}

watch([selectedPatientId, startDate, endDate, onlyUnfilledPast], loadRecords)

onMounted(async () => {
  await loadPatients()
  await loadRecords()
})
</script>

<template>
  <section class="page">
    <div class="toolbar">
      <div>
        <h2>Prontuários</h2>
        <p class="page-header-subtitle">Consulte e registre evoluções clínicas das sessões.</p>
      </div>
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
          Data inicial
          <input v-model="startDate" type="date" />
        </label>

        <label>
          Data final
          <input v-model="endDate" type="date" />
        </label>
      </div>

      <div class="toolbar">
        <label class="checkbox-label">
          <input v-model="onlyUnfilledPast" type="checkbox" />
          <span>Apenas sessões passadas não preenchidas</span>
        </label>

        <div class="row-actions">
          <button type="button" class="btn-ghost btn-sm" @click="clearFilters">
            <span class="material-symbols-outlined" style="font-size: 17px">restart_alt</span>
            Limpar filtros
          </button>
        </div>
      </div>
    </section>

    <div v-if="records.length" class="table-wrapper">
      <table class="flat-table table-align-top records-table">
        <thead>
          <tr>
            <th class="records-col-meta">Sessão</th>
            <th class="records-col-notes">Observações (Prontuário)</th>
            <th class="records-col-actions">Ações</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="record in records" :key="record.id">
            <td class="records-col-meta">
              <div class="records-meta-stack">
                <div class="patient-cell">
                  <div class="avatar-circle sm">{{ getInitial(record.patient_name) }}</div>
                  <span class="records-patient-name">{{ record.patient_name }}</span>
                </div>
                <div class="records-meta-datetime">
                  <span class="material-symbols-outlined" style="font-size: 14px">calendar_today</span>
                  <span>{{ formatDateOnly(record.datetime) }} · {{ formatTimeOnly(record.datetime) }}</span>
                </div>
                <span :class="hasFilledNotes(record) ? 'status-filled' : 'status-pending'">
                  <span class="material-symbols-outlined" style="font-size: 14px">
                    {{ hasFilledNotes(record) ? 'task_alt' : 'pending_actions' }}
                  </span>
                  {{ hasFilledNotes(record) ? 'Preenchido' : 'Pendente' }}
                </span>
              </div>
            </td>
            <td class="record-preview records-col-notes">
              <div class="record-notes-box" :class="{ 'is-empty': !hasFilledNotes(record) }">
                {{ hasFilledNotes(record) ? record.notes : 'Sem prontuário preenchido.' }}
              </div>
            </td>
            <td class="records-col-actions">
              <div class="row-actions">
                <button
                  type="button"
                  class="btn-ghost btn-sm"
                  :title="hasFilledNotes(record) ? 'Editar prontuário' : 'Preencher prontuário'"
                  @click="openRecordModal(record)"
                >
                  <span class="material-symbols-outlined" style="font-size: 16px">edit_note</span>
                  {{ hasFilledNotes(record) ? 'Editar' : 'Preencher' }}
                </button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <div v-else class="empty-state">
      <div class="empty-state-icon">
        <span class="material-symbols-outlined">clinical_notes</span>
      </div>
      <h4>Nenhum prontuário encontrado</h4>
      <p>Nenhuma sessão encontrada para os filtros selecionados.</p>
    </div>

    <div v-if="isModalOpen && activeRecord" class="modal-overlay" @click="closeModal">
      <div class="modal-card" @click.stop>
        <div class="card-section-header">
          <span class="material-symbols-outlined">clinical_notes</span>
          <h3>Prontuário da sessão</h3>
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
              />
            </label>
          </div>

          <div class="row-actions modal-footer">
            <button type="button" class="btn-ghost" @click="closeModal">Cancelar</button>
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
