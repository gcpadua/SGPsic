<script setup>
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { clearDraft, hasDraft, useDraft } from '../composables/useDraft'
import { defaultSessionValue, executeQuery, saveDatabase } from '../services/database'

const route = useRoute()
const router = useRouter()
const isEdit = computed(() => Boolean(route.params.id))
const form = ref({
  name: '',
  phone: '',
  cpf: '',
  email: '',
  birthdate: '',
  is_minor: false,
  responsible_name: '',
  responsible_cpf: '',
  responsible_birthdate: '',
  responsible_phone: '',
  responsible_email: '',
  session_value: isEdit.value ? '' : defaultSessionValue.value,
})
const formError = ref('')
const draftKey = computed(() => (isEdit.value ? `patient-form-${route.params.id}` : 'patient-form-new'))
const hasInitialDraft = hasDraft(draftKey.value)

useDraft(draftKey.value, form)

const formTitle = computed(() => (isEdit.value ? 'Editar paciente' : 'Novo paciente'))

function validate() {
  if (!form.value.name.trim()) {
    return 'Nome é obrigatório.'
  }

  if (!form.value.is_minor) {
    if (!form.value.phone.trim()) return 'Telefone é obrigatório para maiores de idade.'
    if (!form.value.cpf.trim()) return 'CPF é obrigatório para maiores de idade.'
  } else {
    if (!form.value.responsible_name.trim()) return 'Nome do responsável é obrigatório.'
    if (!form.value.responsible_cpf.trim()) return 'CPF do responsável é obrigatório.'
    if (!form.value.responsible_phone.trim()) return 'Telefone do responsável é obrigatório.'
  }

  return ''
}

async function loadPatient() {
  if (!isEdit.value) {
    if (!hasInitialDraft && form.value.session_value === '' && defaultSessionValue.value !== '') {
      form.value.session_value = defaultSessionValue.value
    }
    return
  }

  if (hasInitialDraft) return

  const rows = await executeQuery('SELECT * FROM patients WHERE id = ?', [Number(route.params.id)])
  const patient = rows[0]
  if (!patient) return

  form.value = {
    ...form.value,
    ...patient,
    is_minor: Boolean(patient.is_minor),
    session_value: patient.session_value ?? '',
  }
}

async function savePatient() {
  formError.value = validate()
  if (formError.value) return

  const payload = [
    form.value.name.trim(),
    form.value.phone.trim(),
    form.value.cpf.trim(),
    form.value.email.trim(),
    form.value.birthdate || null,
    form.value.is_minor ? 1 : 0,
    form.value.responsible_name.trim(),
    form.value.responsible_cpf.trim(),
    form.value.responsible_birthdate || null,
    form.value.responsible_phone.trim(),
    form.value.responsible_email.trim(),
    form.value.session_value === '' ? null : Number(form.value.session_value),
  ]

  if (isEdit.value) {
    await executeQuery(
      `UPDATE patients SET
      name = ?, phone = ?, cpf = ?, email = ?, birthdate = ?, is_minor = ?,
      responsible_name = ?, responsible_cpf = ?, responsible_birthdate = ?,
      responsible_phone = ?, responsible_email = ?, session_value = ?
      WHERE id = ?`,
      [...payload, Number(route.params.id)]
    )
  } else {
    await executeQuery(
      `INSERT INTO patients (
      name, phone, cpf, email, birthdate, is_minor, responsible_name, responsible_cpf,
      responsible_birthdate, responsible_phone, responsible_email, session_value
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      payload
    )
  }

  await saveDatabase()
  clearDraft(draftKey.value)
  await router.push('/patients')
}

onMounted(loadPatient)
</script>

<template>
  <section class="page">
    <div class="toolbar">
      <div>
        <h2>{{ formTitle }}</h2>
        <p class="page-header-subtitle">
          Os dados digitados são salvos automaticamente como rascunho neste navegador.
        </p>
      </div>
      <button type="button" class="btn-ghost" @click="router.push('/patients')">
        <span class="material-symbols-outlined">arrow_back</span>
        Voltar
      </button>
    </div>

    <form class="form-grid" @submit.prevent="savePatient">
      <section class="settings-card">
        <div class="card-section-header">
          <span class="material-symbols-outlined">person</span>
          <h3>Dados Pessoais</h3>
        </div>

        <label>
          Nome completo *
          <input v-model="form.name" type="text" placeholder="Nome completo do paciente" required />
        </label>

        <label class="checkbox-label">
          <input v-model="form.is_minor" type="checkbox" />
          <span>Paciente menor de idade (exige responsável legal)</span>
        </label>

        <div class="form-row-2">
          <label>
            {{ form.is_minor ? 'Telefone' : 'Telefone *' }}
            <input v-model="form.phone" type="text" placeholder="(00) 00000-0000" :required="!form.is_minor" />
          </label>

          <label>
            {{ form.is_minor ? 'CPF' : 'CPF *' }}
            <input v-model="form.cpf" type="text" placeholder="000.000.000-00" :required="!form.is_minor" />
          </label>
        </div>

        <div class="form-row-2">
          <label>
            E-mail
            <input v-model="form.email" type="email" placeholder="email@dominio.com" />
          </label>

          <label>
            Data de nascimento
            <input v-model="form.birthdate" type="date" />
          </label>
        </div>
      </section>

      <section v-if="form.is_minor" class="settings-card">
        <div class="card-section-header">
          <span class="material-symbols-outlined">family_restroom</span>
          <h3>Responsável Legal</h3>
        </div>

        <label>
          Nome do responsável *
          <input v-model="form.responsible_name" type="text" placeholder="Nome completo do responsável" required />
        </label>

        <div class="form-row-2">
          <label>
            CPF do responsável *
            <input v-model="form.responsible_cpf" type="text" placeholder="000.000.000-00" required />
          </label>

          <label>
            Telefone do responsável *
            <input v-model="form.responsible_phone" type="text" placeholder="(00) 00000-0000" required />
          </label>
        </div>

        <div class="form-row-2">
          <label>
            E-mail do responsável
            <input v-model="form.responsible_email" type="email" placeholder="email@dominio.com" />
          </label>

          <label>
            Nascimento do responsável
            <input v-model="form.responsible_birthdate" type="date" />
          </label>
        </div>
      </section>

      <section class="settings-card">
        <div class="card-section-header">
          <span class="material-symbols-outlined">payments</span>
          <h3>Configuração Financeira</h3>
        </div>

        <label>
          Valor da sessão (R$)
          <input v-model="form.session_value" type="number" step="0.01" min="0" placeholder="0,00" />
        </label>
      </section>

      <p v-if="formError" class="error-text">
        <span class="material-symbols-outlined">error</span>
        {{ formError }}
      </p>

      <div class="row-actions">
        <button type="button" class="btn-ghost" @click="router.push('/patients')">Cancelar</button>
        <button type="submit" class="btn-primary">
          <span class="material-symbols-outlined">save</span>
          Salvar paciente
        </button>
      </div>
    </form>
  </section>
</template>
