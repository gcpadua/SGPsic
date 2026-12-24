<script setup>
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue'
import { addDays, addMonths, endOfMonth, endOfWeek, format, isSameDay, isSameMonth, parseISO, startOfDay, startOfMonth, startOfWeek } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { useRoute } from 'vue-router'
import { executeQuery, executeRun, saveDatabase } from '../services/database'
import { formatCurrency } from '../utils/formatters'

const route = useRoute()
const mode = ref('week')
const selectedDate = ref(startOfDay(new Date()))
const patients = ref([])
const appointments = ref([])
const isModalOpen = ref(false)
const editingId = ref(null)
const timelineGridRef = ref(null)
const timelineHeight = 1440
const defaultFocusHour = 8

const scheduleForm = reactive({
  patient_id: '',
  datetime: '',
  duration_minutes: 60,
  session_value: '',
  notes: '',
  status: 'scheduled',
})

const periodTitle = computed(() => {
  if (mode.value === 'month') {
    const raw = format(selectedDate.value, "MMMM 'de' yyyy", { locale: ptBR })
    return raw.charAt(0).toUpperCase() + raw.slice(1)
  }

  if (mode.value === 'day') {
    return format(selectedDate.value, "dd 'de' MMMM 'de' yyyy", { locale: ptBR })
  }

  const weekStart = startOfWeek(selectedDate.value, { weekStartsOn: 0 })
  const weekEnd = endOfWeek(selectedDate.value, { weekStartsOn: 0 })
  return `${format(weekStart, 'dd/MM')} – ${format(weekEnd, 'dd/MM')}`
})

const dayColumns = computed(() => {
  if (mode.value === 'day') {
    return [selectedDate.value]
  }

  if (mode.value === 'week') {
    const first = startOfWeek(selectedDate.value, { weekStartsOn: 0 })
    return Array.from({ length: 7 }, (_, index) => addDays(first, index))
  }

  return []
})

const monthName = computed(() => format(selectedDate.value, 'MMMM yyyy', { locale: ptBR }))

const weekDayLabels = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']

const monthDays = computed(() => {
  if (mode.value !== 'month') return []
  const monthStart = startOfMonth(selectedDate.value)
  const gridStart = startOfWeek(monthStart, { weekStartsOn: 0 })
  return Array.from({ length: 35 }, (_, index) => addDays(gridStart, index))
})

const nowLine = computed(() => {
  const now = new Date()
  const minutes = now.getHours() * 60 + now.getMinutes()
  return minutes
})

function fillSessionValue() {
  const patient = patients.value.find((item) => item.id === Number(scheduleForm.patient_id))
  if (patient) {
    scheduleForm.session_value = patient.session_value ?? ''
  }
}

function resetForm() {
  scheduleForm.patient_id = route.query.patient || ''
  scheduleForm.datetime = format(new Date(), "yyyy-MM-dd'T'HH:00")
  scheduleForm.duration_minutes = 60
  scheduleForm.session_value = ''
  scheduleForm.notes = ''
  scheduleForm.status = 'scheduled'
  editingId.value = null
  fillSessionValue()
}

function openForNew(dateTimeValue) {
  resetForm()
  if (dateTimeValue) {
    scheduleForm.datetime = dateTimeValue
  }
  isModalOpen.value = true
}

function openForEdit(item) {
  editingId.value = item.id
  scheduleForm.patient_id = String(item.patient_id)
  scheduleForm.datetime = format(parseISO(item.datetime), "yyyy-MM-dd'T'HH:mm")
  scheduleForm.duration_minutes = item.duration_minutes || 60
  scheduleForm.session_value = item.session_value ?? ''
  scheduleForm.notes = item.notes || ''
  scheduleForm.status = item.status || 'scheduled'
  isModalOpen.value = true
}

function closeModal() {
  isModalOpen.value = false
}

function normalizeToQuarterHour(date) {
  const minutes = date.getMinutes()
  const snappedMinutes = Math.round(minutes / 15) * 15
  date.setMinutes(snappedMinutes, 0, 0)
  return date
}

function clickTimeline(event, day) {
  const rect = event.currentTarget.getBoundingClientRect()
  const y = event.clientY - rect.top
  const ratio = Math.max(0, Math.min(y / rect.height, 1))
  const totalMinutes = Math.round(ratio * 1440)
  const hour = Math.floor(totalMinutes / 60)
  const minute = totalMinutes % 60
  const date = new Date(day)
  date.setHours(hour, minute, 0, 0)
  normalizeToQuarterHour(date)
  openForNew(format(date, "yyyy-MM-dd'T'HH:mm"))
}

function clickMonthCell(day) {
  selectedDate.value = startOfDay(day)
  mode.value = 'day'
}

function getAppointmentStyle(item) {
  const date = parseISO(item.datetime)
  const minutes = date.getHours() * 60 + date.getMinutes()
  const duration = item.duration_minutes || 60
  return {
    top: `${minutes}px`,
    height: `${Math.max(duration, 34)}px`,
  }
}

function getAppointmentStatusClass(item) {
  if (item.status === 'completed' || item.status === 'realizado') return 'is-completed'
  if (item.status === 'cancelled' || item.status === 'cancelado') return 'is-cancelled'
  return ''
}

function filterAppointmentsByDay(day) {
  return appointments.value.filter((item) => isSameDay(parseISO(item.datetime), day))
}

function getPatientName(id) {
  const patient = patients.value.find((entry) => entry.id === id)
  return patient ? patient.name : 'Paciente'
}

async function loadPatients() {
  patients.value = await executeQuery('SELECT id, name, session_value FROM patients ORDER BY name COLLATE NOCASE')
}

async function loadAppointments() {
  let startDate = selectedDate.value
  let endDate = selectedDate.value

  if (mode.value === 'week') {
    startDate = startOfWeek(selectedDate.value, { weekStartsOn: 0 })
    endDate = endOfWeek(selectedDate.value, { weekStartsOn: 0 })
  }

  if (mode.value === 'month') {
    startDate = startOfWeek(startOfMonth(selectedDate.value), { weekStartsOn: 0 })
    endDate = endOfWeek(endOfMonth(selectedDate.value), { weekStartsOn: 0 })
  }

  const startIso = format(startDate, "yyyy-MM-dd'T'00:00:00")
  const endIso = format(endDate, "yyyy-MM-dd'T'23:59:59")

  appointments.value = await executeQuery(
    'SELECT * FROM appointments WHERE datetime BETWEEN ? AND ? ORDER BY datetime',
    [startIso, endIso]
  )
}

async function saveAppointment() {
  const isoDatetime = format(parseISO(scheduleForm.datetime), "yyyy-MM-dd'T'HH:mm:ss")
  const payload = [
    Number(scheduleForm.patient_id),
    isoDatetime,
    Number(scheduleForm.duration_minutes || 60),
    scheduleForm.session_value === '' ? null : Number(scheduleForm.session_value),
    scheduleForm.notes.trim(),
    scheduleForm.status,
  ]

  if (editingId.value) {
    await executeRun(
      'UPDATE appointments SET patient_id = ?, datetime = ?, duration_minutes = ?, session_value = ?, notes = ?, status = ? WHERE id = ?',
      [...payload, editingId.value]
    )
  } else {
    await executeRun(
      'INSERT INTO appointments (patient_id, datetime, duration_minutes, session_value, notes, status) VALUES (?, ?, ?, ?, ?, ?)',
      payload
    )
  }

  await saveDatabase()
  await loadAppointments()
  closeModal()
}

async function deleteAppointment() {
  if (!editingId.value) return
  await executeRun('DELETE FROM appointments WHERE id = ?', [editingId.value])
  await saveDatabase()
  await loadAppointments()
  closeModal()
}

async function cancelAppointment() {
  if (!editingId.value) return
  await executeRun('UPDATE appointments SET status = ? WHERE id = ?', ['cancelled', editingId.value])
  await saveDatabase()
  await loadAppointments()
  closeModal()
}

function movePeriod(direction) {
  if (mode.value === 'month') {
    selectedDate.value = addMonths(selectedDate.value, direction)
    return
  }

  if (mode.value === 'week') {
    selectedDate.value = addDays(selectedDate.value, direction * 7)
    return
  }

  selectedDate.value = addDays(selectedDate.value, direction)
}

function goToToday() {
  selectedDate.value = startOfDay(new Date())
}

async function scrollToFocusedHour() {
  await nextTick()
  if (timelineGridRef.value) {
    timelineGridRef.value.scrollTop = defaultFocusHour * 60
  }
}

watch(mode, (nextMode) => {
  if (nextMode !== 'month') {
    scrollToFocusedHour()
  }
})

watch([mode, selectedDate], loadAppointments)

onMounted(async () => {
  if (route.query.patient) {
    scheduleForm.patient_id = String(route.query.patient)
  }

  selectedDate.value = startOfDay(new Date())
  await loadPatients()
  resetForm()
  await loadAppointments()
  await scrollToFocusedHour()
})
</script>

<template>
  <section class="page agenda-page">
    <div class="toolbar">
      <div class="toolbar-actions">
        <h2>Agenda</h2>
        <button class="btn-ghost btn-sm" @click="goToToday">Hoje</button>
        <div class="toolbar-actions" style="gap: 4px">
          <button class="btn-ghost btn-sm" aria-label="Período anterior" @click="movePeriod(-1)">
            <span class="material-symbols-outlined" style="font-size: 18px">chevron_left</span>
          </button>
          <button class="btn-ghost btn-sm" aria-label="Próximo período" @click="movePeriod(1)">
            <span class="material-symbols-outlined" style="font-size: 18px">chevron_right</span>
          </button>
        </div>
        <strong style="font-size: 15px">{{ periodTitle }}</strong>
      </div>

      <div class="toolbar-actions">
        <div class="segmented-group">
          <button class="btn-ghost" :class="{ active: mode === 'day' }" @click="mode = 'day'">Dia</button>
          <button class="btn-ghost" :class="{ active: mode === 'week' }" @click="mode = 'week'">Semana</button>
          <button class="btn-ghost" :class="{ active: mode === 'month' }" @click="mode = 'month'">Mês</button>
        </div>
        <button class="btn-primary btn-sm" @click="openForNew()">
          <span class="material-symbols-outlined" style="font-size: 18px">add</span>
          Nova sessão
        </button>
      </div>
    </div>

    <div
      v-if="mode !== 'month'"
      ref="timelineGridRef"
      class="timeline-grid"
      :style="{ '--timeline-height': `${timelineHeight}px` }"
    >
      <div
        v-for="day in dayColumns"
        :key="day.toISOString()"
        class="timeline-day"
        :class="{ 'is-today': isSameDay(day, new Date()) }"
      >
        <header>
          <span>{{ weekDayLabels[day.getDay()] }}, {{ format(day, 'dd/MM') }}</span>
          <span v-if="isSameDay(day, new Date())" class="today-badge">Hoje</span>
        </header>
        <div class="timeline-body" @click="clickTimeline($event, day)">
          <div v-for="h in 24" :key="h" class="hour-line" :style="{ top: `${(h - 1) * 60}px` }">
            <span>{{ String(h - 1).padStart(2, '0') }}:00</span>
          </div>
          <div
            v-if="isSameDay(day, new Date())"
            class="now-line"
            :style="{ top: `${nowLine}px` }"
          />
          <article
            v-for="appointment in filterAppointmentsByDay(day)"
            :key="appointment.id"
            class="appointment-box"
            :class="getAppointmentStatusClass(appointment)"
            :style="getAppointmentStyle(appointment)"
            @click.stop="openForEdit(appointment)"
          >
            <strong>{{ getPatientName(appointment.patient_id) }}</strong>
            <small>{{ format(parseISO(appointment.datetime), 'HH:mm') }} · {{ appointment.duration_minutes || 60 }} min</small>
            <small>{{ formatCurrency(appointment.session_value) }}</small>
          </article>
        </div>
      </div>
    </div>

    <div v-else class="month-calendar">
      <header class="month-header">{{ monthName }}</header>
      <div class="month-weekdays">
        <span v-for="label in weekDayLabels" :key="label">{{ label }}</span>
      </div>
      <div class="month-grid">
        <button
          v-for="day in monthDays"
          :key="day.toISOString()"
          class="month-cell"
          :class="{
            active: isSameDay(day, selectedDate),
            'outside-month': !isSameMonth(day, selectedDate),
          }"
          @click="clickMonthCell(day)"
        >
          <span class="month-day-number">{{ format(day, 'dd') }}</span>
          <span v-if="filterAppointmentsByDay(day).length" class="month-session-pill">
            {{ filterAppointmentsByDay(day).length }}<span class="month-pill-suffix"> sessão(ões)</span>
          </span>
          <small v-else class="month-free-label" style="color: var(--md-sys-color-outline)">Livre</small>
        </button>
      </div>
    </div>

    <div v-if="isModalOpen" class="modal-overlay" @click="closeModal">
      <div class="modal-card" @click.stop>
        <div class="card-section-header">
          <span class="material-symbols-outlined">event</span>
          <h3>{{ editingId ? 'Editar sessão' : 'Nova sessão' }}</h3>
        </div>
        <form class="modal-form" @submit.prevent="saveAppointment">
          <div class="modal-body">
            <label>
              Paciente
              <select v-model="scheduleForm.patient_id" required @change="fillSessionValue">
                <option value="" disabled>Selecione um paciente</option>
                <option v-for="patient in patients" :key="patient.id" :value="String(patient.id)">
                  {{ patient.name }}
                </option>
              </select>
            </label>

            <div class="form-row-2">
              <label>
                Data e hora
                <input v-model="scheduleForm.datetime" type="datetime-local" required />
              </label>

              <label>
                Duração (minutos)
                <input v-model="scheduleForm.duration_minutes" type="number" min="15" step="15" />
              </label>
            </div>

            <div class="form-row-2">
              <label>
                Valor da sessão (R$)
                <input v-model="scheduleForm.session_value" type="number" min="0" step="0.01" />
              </label>

              <label>
                Status
                <select v-model="scheduleForm.status">
                  <option value="scheduled">Agendado</option>
                  <option value="completed">Realizado</option>
                  <option value="cancelled">Cancelado</option>
                </select>
              </label>
            </div>

            <label>
              Observações / Prontuário
              <textarea v-model="scheduleForm.notes" rows="3" placeholder="Notas da sessão" />
            </label>
          </div>

          <div class="row-actions modal-footer">
            <button type="button" class="btn-ghost" @click="closeModal">Fechar</button>
            <button v-if="editingId" type="button" class="btn-ghost btn-danger-tonal" @click="cancelAppointment">
              Cancelar sessão
            </button>
            <button v-if="editingId" type="button" class="btn-danger" @click="deleteAppointment">
              Excluir
            </button>
            <button type="submit" class="btn-primary">
              <span class="material-symbols-outlined" style="font-size: 18px">save</span>
              Salvar
            </button>
          </div>
        </form>
      </div>
    </div>
  </section>
</template>
