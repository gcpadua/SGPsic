<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { format, parseISO } from 'date-fns'
import { executeQuery, executeRun, saveDatabase } from '../services/database'
import { formatCurrency } from '../utils/formatters'

const patients = ref([])
const sessions = ref([])
const selectedPatientId = ref('')
const startDate = ref('')
const endDate = ref('')
const selectedIds = ref([])
const openStatusDropdownId = ref(null)

const isNotesModalOpen = ref(false)
const activeSession = ref(null)
const notesInput = ref('')

const confirmModal = ref({
  open: false,
  action: '',
  targetIds: [],
  singleLabel: '',
})

const statusOptions = [
  { value: 'scheduled', label: 'Agendado', icon: 'schedule', color: 'var(--md-sys-color-warning)' },
  { value: 'completed', label: 'Realizado', icon: 'check_circle', color: 'var(--md-sys-color-tertiary)' },
  { value: 'cancelled', label: 'Cancelado', icon: 'cancel', color: 'var(--md-sys-color-error)' },
]

const isAllSelected = computed(() => {
  if (!sessions.value.length) return false
  return sessions.value.every((session) => selectedIds.value.includes(session.id))
})

function getInitial(name) {
  return (name || 'P').trim().charAt(0).toUpperCase()
}

async function loadPatients() {
  patients.value = await executeQuery('SELECT id, name FROM patients ORDER BY name COLLATE NOCASE')
}

async function loadSessions() {
  const conditions = []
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

  const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''

  sessions.value = await executeQuery(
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
    ORDER BY a.datetime DESC`,
    params
  )

  const validIds = new Set(sessions.value.map((item) => item.id))
  selectedIds.value = selectedIds.value.filter((id) => validIds.has(id))
}

function formatDateTime(isoString) {
  return format(parseISO(isoString), 'dd/MM/yyyy HH:mm')
}

function normalizeStatus(status) {
  if (status === 'completed' || status === 'realizado') return 'completed'
  if (status === 'cancelled' || status === 'cancelado') return 'cancelled'
  return 'scheduled'
}

function isCompleted(session) {
  return normalizeStatus(session.status) === 'completed'
}

function isCancelled(session) {
  return normalizeStatus(session.status) === 'cancelled'
}

function formatStatusLabel(status) {
  const norm = normalizeStatus(status)
  if (norm === 'completed') return 'Realizado'
  if (norm === 'cancelled') return 'Cancelado'
  return 'Agendado'
}

function toggleStatusDropdown(sessionId) {
  openStatusDropdownId.value = openStatusDropdownId.value === sessionId ? null : sessionId
}

function closeStatusDropdown() {
  openStatusDropdownId.value = null
}

async function selectSessionStatus(session, nextStatus) {
  closeStatusDropdown()
  if (normalizeStatus(session.status) === nextStatus) return

  await executeRun('UPDATE appointments SET status = ? WHERE id = ?', [nextStatus, session.id])
  await saveDatabase()
  await loadSessions()
}

function hasFilledNotes(session) {
  return Boolean(session.notes && session.notes.trim())
}

function toggleSelection(id) {
  if (selectedIds.value.includes(id)) {
    selectedIds.value = selectedIds.value.filter((entry) => entry !== id)
  } else {
    selectedIds.value = [...selectedIds.value, id]
  }
}

function toggleSelectAll() {
  if (isAllSelected.value) {
    selectedIds.value = []
  } else {
    selectedIds.value = sessions.value.map((item) => item.id)
  }
}

function clearSelection() {
  selectedIds.value = []
}

function clearFilters() {
  selectedPatientId.value = ''
  startDate.value = ''
  endDate.value = ''
}

function openNotesModal(session) {
  activeSession.value = session
  notesInput.value = session.notes || ''
  isNotesModalOpen.value = true
}

function closeNotesModal() {
  isNotesModalOpen.value = false
  activeSession.value = null
  notesInput.value = ''
}

async function saveSessionNotes() {
  if (!activeSession.value) return

  await executeRun('UPDATE appointments SET notes = ? WHERE id = ?', [
    notesInput.value.trim(),
    activeSession.value.id,
  ])
  await saveDatabase()
  await loadSessions()
  closeNotesModal()
}

function openDeleteConfirm(session) {
  confirmModal.value = {
    open: true,
    action: 'delete',
    targetIds: [session.id],
    singleLabel: `${session.patient_name} (${formatDateTime(session.datetime)})`,
  }
}

function openBatchCompleteConfirm() {
  if (!selectedIds.value.length) return
  confirmModal.value = {
    open: true,
    action: 'complete',
    targetIds: [...selectedIds.value],
    singleLabel: '',
  }
}

function openBatchDeleteConfirm() {
  if (!selectedIds.value.length) return
  confirmModal.value = {
    open: true,
    action: 'delete',
    targetIds: [...selectedIds.value],
    singleLabel: '',
  }
}

function closeConfirmModal() {
  confirmModal.value = {
    open: false,
    action: '',
    targetIds: [],
    singleLabel: '',
  }
}

async function executeConfirmedAction() {
  const { action, targetIds } = confirmModal.value
  if (!targetIds.length) return

  if (action === 'complete') {
    for (const id of targetIds) {
      await executeRun('UPDATE appointments SET status = ? WHERE id = ?', ['completed', id])
    }
  } else if (action === 'delete') {
    for (const id of targetIds) {
      await executeRun('DELETE FROM appointments WHERE id = ?', [id])
    }
  }

  await saveDatabase()
  clearSelection()
  closeConfirmModal()
  await loadSessions()
}

watch([selectedPatientId, startDate, endDate], loadSessions)

onMounted(async () => {
  window.addEventListener('click', closeStatusDropdown)
  await loadPatients()
  await loadSessions()
})

onBeforeUnmount(() => {
  window.removeEventListener('click', closeStatusDropdown)
})
</script>

<template>
  <section class="page">
    <div class="toolbar">
      <div>
        <h2>Sessões</h2>
        <p class="page-header-subtitle">Gerencie o histórico de agendamentos, presenças e prontuários.</p>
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
        <span class="greeting">{{ sessions.length }} sessão(ões) encontrada(s)</span>
        <div class="row-actions">
          <button type="button" class="btn-ghost btn-sm" @click="clearFilters">
            <span class="material-symbols-outlined" style="font-size: 17px">filter_alt_off</span>
            Limpar filtros
          </button>
        </div>
      </div>
    </section>

    <section v-if="selectedIds.length" class="settings-card batch-toolbar">
      <div class="card-section-header">
        <span class="material-symbols-outlined">checklist</span>
        <strong>{{ selectedIds.length }} sessão(ões) selecionada(s)</strong>
      </div>
      <div class="row-actions">
        <button type="button" class="btn-primary btn-sm" @click="openBatchCompleteConfirm">
          <span class="material-symbols-outlined" style="font-size: 17px">done_all</span>
          Marcar selecionadas como realizadas
        </button>
        <button type="button" class="btn-danger btn-sm" @click="openBatchDeleteConfirm">
          <span class="material-symbols-outlined" style="font-size: 17px">delete</span>
          Excluir selecionadas
        </button>
        <button type="button" class="btn-ghost btn-sm" @click="clearSelection">
          Limpar seleção
        </button>
      </div>
    </section>

    <div v-if="sessions.length" class="table-wrapper" style="padding-bottom: 84px">
      <table class="flat-table table-align-top sessions-table">
        <thead>
          <tr>
            <th class="checkbox-cell">
              <input
                type="checkbox"
                :checked="isAllSelected"
                aria-label="Selecionar todas as sessões"
                @change="toggleSelectAll"
              />
            </th>
            <th>Data e hora</th>
            <th>Paciente</th>
            <th>Valor</th>
            <th>Status</th>
            <th>Prontuário</th>
            <th>Ações</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="session in sessions" :key="session.id">
            <td class="checkbox-cell">
              <input
                type="checkbox"
                :checked="selectedIds.includes(session.id)"
                aria-label="Selecionar sessão"
                @change="toggleSelection(session.id)"
              />
            </td>
            <td>
              <strong>{{ formatDateTime(session.datetime) }}</strong>
            </td>
            <td>
              <div class="patient-cell">
                <div class="avatar-circle sm">{{ getInitial(session.patient_name) }}</div>
                <span>{{ session.patient_name }}</span>
              </div>
            </td>
            <td>{{ formatCurrency(session.session_value) }}</td>
            <td>
              <div class="status-dropdown-container" @click.stop>
                <button
                  type="button"
                  class="status-pill-btn"
                  :class="
                    isCompleted(session)
                      ? 'status-filled'
                      : isCancelled(session)
                        ? 'status-cancelled'
                        : 'status-pending'
                  "
                  aria-haspopup="listbox"
                  :aria-expanded="openStatusDropdownId === session.id"
                  @click="toggleStatusDropdown(session.id)"
                >
                  <span class="status-pill-label">
                    <span class="material-symbols-outlined" style="font-size: 15px">
                      {{ isCompleted(session) ? 'check_circle' : isCancelled(session) ? 'cancel' : 'schedule' }}
                    </span>
                    <span>{{ formatStatusLabel(session.status) }}</span>
                  </span>
                  <span class="material-symbols-outlined" style="font-size: 16px">expand_more</span>
                </button>

                <div
                  v-if="openStatusDropdownId === session.id"
                  class="status-dropdown-menu"
                  role="listbox"
                >
                  <button
                    v-for="option in statusOptions"
                    :key="option.value"
                    type="button"
                    class="status-dropdown-item"
                    :class="{ active: normalizeStatus(session.status) === option.value }"
                    role="option"
                    :aria-selected="normalizeStatus(session.status) === option.value"
                    @click="selectSessionStatus(session, option.value)"
                  >
                    <span class="material-symbols-outlined" :style="{ fontSize: '15px', color: option.color }">
                      {{ option.icon }}
                    </span>
                    <span>{{ option.label }}</span>
                  </button>
                </div>
              </div>
            </td>
            <td class="record-preview">
              {{ hasFilledNotes(session) ? session.notes : 'Pendente' }}
            </td>
            <td>
              <div class="row-actions">
                <button type="button" class="btn-ghost btn-sm" @click="openNotesModal(session)">
                  <span class="material-symbols-outlined" style="font-size: 16px">edit_note</span>
                  {{ hasFilledNotes(session) ? 'Editar prontuário' : 'Preencher prontuário' }}
                </button>
                <button type="button" class="btn-ghost btn-danger-tonal btn-sm" @click="openDeleteConfirm(session)">
                  <span class="material-symbols-outlined" style="font-size: 16px">delete</span>
                  Excluir
                </button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <div v-else class="empty-state">
      <div class="empty-state-icon">
        <span class="material-symbols-outlined">event_busy</span>
      </div>
      <h4>Nenhuma sessão encontrada</h4>
      <p>Não há sessões registradas para os filtros selecionados.</p>
    </div>

    <div v-if="isNotesModalOpen && activeSession" class="modal-overlay" @click="closeNotesModal">
      <div class="modal-card" @click.stop>
        <div class="card-section-header">
          <span class="material-symbols-outlined">clinical_notes</span>
          <h3>Prontuário da sessão</h3>
        </div>
        <p class="greeting">
          {{ activeSession.patient_name }} · {{ formatDateTime(activeSession.datetime) }}
        </p>
        <form class="modal-form" @submit.prevent="saveSessionNotes">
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
            <button type="button" class="btn-ghost" @click="closeNotesModal">Cancelar</button>
            <button type="submit" class="btn-primary">
              <span class="material-symbols-outlined" style="font-size: 18px">save</span>
              Salvar prontuário
            </button>
          </div>
        </form>
      </div>
    </div>

    <div v-if="confirmModal.open" class="modal-overlay" @click="closeConfirmModal">
      <div class="modal-card" @click.stop>
        <div class="card-section-header">
          <span class="material-symbols-outlined">
            {{ confirmModal.action === 'complete' ? 'task_alt' : 'warning' }}
          </span>
          <h3>
            {{ confirmModal.action === 'complete' ? 'Confirmar conclusão' : 'Confirmar exclusão' }}
          </h3>
        </div>
        <p v-if="confirmModal.action === 'complete' && confirmModal.singleLabel">
          Deseja marcar a sessão de <strong>{{ confirmModal.singleLabel }}</strong> como realizada?
        </p>
        <p v-else-if="confirmModal.action === 'complete'">
          Deseja marcar as <strong>{{ confirmModal.targetIds.length }}</strong> sessões selecionadas como realizadas?
        </p>
        <p v-else-if="confirmModal.action === 'delete' && confirmModal.singleLabel">
          Tem certeza que deseja excluir a sessão de <strong>{{ confirmModal.singleLabel }}</strong>?
        </p>
        <p v-else>
          Tem certeza que deseja excluir as <strong>{{ confirmModal.targetIds.length }}</strong> sessões selecionadas?
        </p>

        <div class="row-actions modal-footer">
          <button type="button" class="btn-ghost" @click="closeConfirmModal">Cancelar</button>
          <button
            type="button"
            :class="confirmModal.action === 'delete' ? 'btn-danger' : 'btn-primary'"
            @click="executeConfirmedAction"
          >
            {{ confirmModal.action === 'delete' ? 'Confirmar exclusão' : 'Confirmar conclusão' }}
          </button>
        </div>
      </div>
    </div>
  </section>
</template>
