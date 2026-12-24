<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { addWeeks, format, parseISO } from 'date-fns'
import { useRouter } from 'vue-router'
import { executeQuery, saveDatabase } from '../services/database'
import { formatCurrency } from '../utils/formatters'

const router = useRouter()
const patients = ref([])
const searchQuery = ref('')
const isModalOpen = ref(false)
const selectedPatient = ref(null)

const multiScheduleForm = reactive({
  start_datetime: '',
  sessions_count: 4,
  duration_minutes: 60,
  session_value: '',
  notes: '',
})

const filteredPatients = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  if (!q) return patients.value
  return patients.value.filter(
    (p) =>
      (p.name && p.name.toLowerCase().includes(q)) ||
      (p.phone && p.phone.toLowerCase().includes(q)) ||
      (p.cpf && p.cpf.toLowerCase().includes(q)) ||
      (p.responsible_name && p.responsible_name.toLowerCase().includes(q))
  )
})

function getInitial(name) {
  return (name || 'P').trim().charAt(0).toUpperCase()
}

async function loadPatients() {
  patients.value = await executeQuery('SELECT * FROM patients ORDER BY name COLLATE NOCASE')
}

function addPatient() {
  router.push('/patients/new')
}

function editPatient(id) {
  router.push(`/patients/edit/${id}`)
}

function openMultiSchedule(patient) {
  selectedPatient.value = patient
  multiScheduleForm.start_datetime = format(new Date(), "yyyy-MM-dd'T'HH:00")
  multiScheduleForm.sessions_count = 4
  multiScheduleForm.duration_minutes = 60
  multiScheduleForm.session_value = patient.session_value ?? ''
  multiScheduleForm.notes = ''
  isModalOpen.value = true
}

function closeModal() {
  isModalOpen.value = false
  selectedPatient.value = null
}

async function saveMultiSchedule() {
  if (!selectedPatient.value || !multiScheduleForm.start_datetime) return

  const count = Math.max(1, Number(multiScheduleForm.sessions_count || 1))
  const baseDate = parseISO(multiScheduleForm.start_datetime)
  const duration = Number(multiScheduleForm.duration_minutes || 60)
  const sessionValue = multiScheduleForm.session_value === '' ? null : Number(multiScheduleForm.session_value)
  const notes = multiScheduleForm.notes.trim()

  for (let index = 0; index < count; index += 1) {
    const appointmentDate = addWeeks(baseDate, index)
    const isoDatetime = format(appointmentDate, "yyyy-MM-dd'T'HH:mm:ss")

    await executeQuery(
      'INSERT INTO appointments (patient_id, datetime, duration_minutes, session_value, notes, status) VALUES (?, ?, ?, ?, ?, ?)',
      [selectedPatient.value.id, isoDatetime, duration, sessionValue, notes, 'scheduled']
    )
  }

  await saveDatabase()
  closeModal()
}

onMounted(loadPatients)
</script>

<template>
  <section class="page">
    <div class="toolbar">
      <div>
        <h2>Pacientes</h2>
        <p class="page-header-subtitle">{{ patients.length }} paciente(s) cadastrado(s)</p>
      </div>
      <div class="toolbar-actions">
        <div v-if="patients.length" class="m3-search-bar">
          <span class="material-symbols-outlined">search</span>
          <input
            v-model="searchQuery"
            type="search"
            placeholder="Buscar nome, CPF ou telefone..."
          />
        </div>
        <button class="btn-primary" @click="addPatient">
          <span class="material-symbols-outlined">person_add</span>
          Adicionar paciente
        </button>
      </div>
    </div>

    <div v-if="filteredPatients.length" class="table-wrapper">
      <table class="flat-table">
        <thead>
          <tr>
            <th>Nome</th>
            <th>Telefone</th>
            <th>CPF</th>
            <th>Valor da sessão</th>
            <th>Ações</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="patient in filteredPatients" :key="patient.id">
            <td>
              <div class="patient-cell">
                <div class="avatar-circle sm">{{ getInitial(patient.name) }}</div>
                <div>
                  <span>{{ patient.name }}</span>
                  <span v-if="patient.is_minor" class="minor-badge">Menor</span>
                </div>
              </div>
            </td>
            <td>{{ patient.phone || patient.responsible_phone || '—' }}</td>
            <td>{{ patient.cpf || patient.responsible_cpf || '—' }}</td>
            <td>
              <strong>{{ formatCurrency(patient.session_value) }}</strong>
            </td>
            <td class="actions">
              <button class="btn-ghost btn-sm" @click="editPatient(patient.id)">
                <span class="material-symbols-outlined" style="font-size: 17px">edit</span>
                Editar
              </button>
              <button class="btn-ghost btn-sm" @click="openMultiSchedule(patient)">
                <span class="material-symbols-outlined" style="font-size: 17px">event_repeat</span>
                Multi-Agendar
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <div v-else class="empty-state">
      <div class="empty-state-icon">
        <span class="material-symbols-outlined">group</span>
      </div>
      <h4>{{ patients.length ? 'Nenhum paciente encontrado na busca' : 'Nenhum paciente cadastrado' }}</h4>
      <p>
        {{
          patients.length
            ? 'Tente ajustar o termo pesquisado.'
            : 'Cadastre seu primeiro paciente para começar a agendar sessões e registrar prontuários.'
        }}
      </p>
      <button v-if="!patients.length" class="btn-primary btn-sm" @click="addPatient">
        <span class="material-symbols-outlined" style="font-size: 18px">person_add</span>
        Cadastrar paciente
      </button>
    </div>

    <div v-if="isModalOpen && selectedPatient" class="modal-overlay" @click="closeModal">
      <div class="modal-card" @click.stop>
        <div class="card-section-header">
          <span class="material-symbols-outlined">event_repeat</span>
          <h3>Multi-Agendar: {{ selectedPatient.name }}</h3>
        </div>
        <p class="greeting">
          Agenda sessões no mesmo dia da semana, horário, valor e duração por várias semanas seguidas.
        </p>
        <form class="modal-form" @submit.prevent="saveMultiSchedule">
          <div class="modal-body">
            <label>
              Data e hora da primeira sessão
              <input v-model="multiScheduleForm.start_datetime" type="datetime-local" required />
            </label>

            <div class="form-row-2">
              <label>
                Quantidades de semanas a agendar
                <input v-model="multiScheduleForm.sessions_count" type="number" min="1" max="52" step="1" required />
              </label>

              <label>
                Duração (minutos)
                <input v-model="multiScheduleForm.duration_minutes" type="number" min="15" step="15" required />
              </label>
            </div>

            <label>
              Valor da sessão (R$)
              <input v-model="multiScheduleForm.session_value" type="number" min="0" step="0.01" placeholder="0,00" />
            </label>

            <label>
              Observações iniciais
              <textarea v-model="multiScheduleForm.notes" rows="3" placeholder="Notas da sessão (opcional)" />
            </label>
          </div>

          <div class="row-actions modal-footer">
            <button type="button" class="btn-ghost" @click="closeModal">Cancelar</button>
            <button type="submit" class="btn-primary">
              <span class="material-symbols-outlined" style="font-size: 18px">check</span>
              Agendar sessões
            </button>
          </div>
        </form>
      </div>
    </div>
  </section>
</template>
