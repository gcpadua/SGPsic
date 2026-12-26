<script setup>
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { formatCurrency } from '../utils/formatters'
import {
  WHATSAPP_TONE_PRESETS,
  abortGeneration,
  activeBackend,
  buildOfficialSessionsBlock,
  buildStandardWhatsappMessage,
  cancelModelDownload,
  capabilitiesChecked,
  composeHybridMessage,
  configuredModelLabel,
  configuredModelResolution,
  defaultIncludeAmount,
  defaultWhatsappTone,
  detectBrowserAiCapabilities,
  downloadLoadedBytes,
  downloadProgress,
  downloadTotalBytes,
  engineStatus,
  formatBytes,
  generateHybridWhatsappMessage,
  generationPhase,
  hasWebGpuSupport,
  isConfiguredModelCached,
  isConfiguredModelLoaded,
  loadingStageLabel,
  localAiError,
  localAiFallbackNotice,
  preferredBackend,
  promptProgress,
  refreshLocalAiCacheInfo,
  selectedPreset,
  setDefaultIncludeAmount,
  setDefaultWhatsappTone,
  stageElapsedSeconds,
  tokensPerSecond,
} from '../services/localAi'

const props = defineProps({
  open: {
    type: Boolean,
    default: false,
  },
  patientName: {
    type: String,
    default: '',
  },
  phoneDisplay: {
    type: String,
    default: '',
  },
  resolvedPhone: {
    type: String,
    default: '',
  },
  greeting: {
    type: String,
    default: 'olá',
  },
  startLabel: {
    type: String,
    default: '',
  },
  endLabel: {
    type: String,
    default: '',
  },
  sessions: {
    type: Array,
    default: () => [],
  },
  totalAmount: {
    type: Number,
    default: 0,
  },
  psychologistName: {
    type: String,
    default: '',
  },
})

const emit = defineEmits(['close'])
const router = useRouter()

const messageText = ref('')
const includeAmount = ref(defaultIncludeAmount.value)
const selectedTone = ref(defaultWhatsappTone.value)
const customInstruction = ref('')
const copiedFeedback = ref(false)
const hasGeneratedWithAi = ref(false)
const hasManualEdit = ref(false)
const lastRawAiOutput = ref('')
const localActionError = ref('')

const isDownloading = computed(() => engineStatus.value === 'downloading')
const isLoadingModel = computed(() => engineStatus.value === 'loading')
const isGenerating = computed(() => engineStatus.value === 'generating')
const isBusy = computed(
  () => isDownloading.value || isLoadingModel.value || isGenerating.value
)

const progressBanner = computed(() => {
  if (isDownloading.value) {
    return {
      title: `Baixando modelo para o cache local... ${downloadProgress.value}%`,
      detail:
        downloadTotalBytes.value > 0
          ? `${formatBytes(downloadLoadedBytes.value)} / ${formatBytes(downloadTotalBytes.value)}`
          : '',
      hint: 'O arquivo fica salvo neste navegador para reutilização sem baixar de novo.',
      indeterminate: false,
      percent: downloadProgress.value,
    }
  }

  if (isLoadingModel.value) {
    return {
      title: loadingStageLabel.value || 'Carregando modelo na memória do navegador...',
      detail: stageElapsedSeconds.value > 0 ? `${stageElapsedSeconds.value}s` : '',
      hint: 'Na primeira vez (especialmente em CPU), o carregamento na memória pode levar alguns segundos.',
      indeterminate: true,
      percent: 45,
    }
  }

  if (isGenerating.value && generationPhase.value === 'prompting') {
    const hasPct = promptProgress.value > 0
    return {
      title: hasPct
        ? `Processando pedido na IA... ${promptProgress.value}%`
        : 'Preparando geração na IA local...',
      detail: stageElapsedSeconds.value > 0 ? `${stageElapsedSeconds.value}s` : '',
      hint: 'Aguarde — o texto começará a aparecer logo abaixo em instantes.',
      indeterminate: !hasPct,
      percent: hasPct ? promptProgress.value : 45,
    }
  }

  if (isGenerating.value) {
    return {
      title: 'Escrevendo mensagem...',
      detail: stageElapsedSeconds.value > 0 ? `${stageElapsedSeconds.value}s` : '',
      hint: '',
      indeterminate: true,
      percent: 45,
    }
  }

  return null
})

const runtimeBadge = computed(() => {
  if (isConfiguredModelLoaded.value) {
    const backendText = activeBackend.value === 'webgpu' ? 'WebGPU' : 'CPU (WASM)'
    const speed = tokensPerSecond.value > 0 ? ` · ${tokensPerSecond.value} tok/s` : ''
    return {
      className: 'status-filled',
      icon: activeBackend.value === 'webgpu' ? 'bolt' : 'memory',
      text: `${backendText}${speed}`,
    }
  }
  if (isConfiguredModelCached.value) {
    return {
      className: 'status-filled',
      icon: 'offline_pin',
      text: `Em cache · ${configuredModelLabel.value}`,
    }
  }
  const accelText =
    preferredBackend.value !== 'cpu' && hasWebGpuSupport.value ? 'WebGPU' : 'CPU (WASM)'
  return {
    className: 'status-pending',
    icon: 'smart_toy',
    text: `${configuredModelLabel.value} (${selectedPreset.value.sizeLabel}) · ${accelText}`,
  }
})

const generateButtonLabel = computed(() => {
  if (isDownloading.value) return `Baixando modelo (${downloadProgress.value}%)...`
  if (isLoadingModel.value) return 'Carregando modelo...'
  if (isGenerating.value) return 'Gerando mensagem...'
  if (hasGeneratedWithAi.value) return 'Gerar outra versão'
  if (isConfiguredModelLoaded.value || isConfiguredModelCached.value) {
    return 'Gerar com IA local'
  }
  return `Baixar (${selectedPreset.value.sizeLabel}) e gerar com IA`
})

function buildCurrentStandardMessage() {
  return buildStandardWhatsappMessage({
    patientName: props.patientName,
    greeting: props.greeting,
    startLabel: props.startLabel,
    endLabel: props.endLabel,
    sessions: props.sessions,
    totalAmount: props.totalAmount,
    includeAmount: includeAmount.value,
  })
}

function resetToStandardMessage() {
  hasGeneratedWithAi.value = false
  hasManualEdit.value = false
  lastRawAiOutput.value = ''
  localActionError.value = ''
  messageText.value = buildCurrentStandardMessage()
}

function selectTone(toneId) {
  selectedTone.value = toneId
  setDefaultWhatsappTone(toneId)
}

function handleToggleIncludeAmount(event) {
  const checked = Boolean(event.target.checked)
  includeAmount.value = checked
  setDefaultIncludeAmount(checked)

  if (isGenerating.value || hasManualEdit.value) {
    return
  }

  if (hasGeneratedWithAi.value && lastRawAiOutput.value) {
    const officialBlock = buildOfficialSessionsBlock({
      startLabel: props.startLabel,
      endLabel: props.endLabel,
      sessions: props.sessions,
      totalAmount: props.totalAmount,
      includeAmount: checked,
    })
    messageText.value = composeHybridMessage(lastRawAiOutput.value, officialBlock, {
      isFinal: true,
      psychologistName: props.psychologistName,
    })
    return
  }

  messageText.value = buildCurrentStandardMessage()
}

function handleManualTextareaInput() {
  if (!isGenerating.value) {
    hasManualEdit.value = true
  }
}

async function handleGenerateWithAi() {
  localActionError.value = ''

  if (!configuredModelResolution.value.valid) {
    localActionError.value =
      configuredModelResolution.value.error ||
      'Configure um modelo GGUF válido em Configurações.'
    return
  }

  hasManualEdit.value = false
  lastRawAiOutput.value = ''

  try {
    const result = await generateHybridWhatsappMessage({
      patientName: props.patientName,
      psychologistName: props.psychologistName,
      greeting: props.greeting,
      startLabel: props.startLabel,
      endLabel: props.endLabel,
      sessions: props.sessions,
      totalAmount: props.totalAmount,
      includeAmount: includeAmount.value,
      toneId: selectedTone.value,
      customInstruction: customInstruction.value,
      onPartialMessage: (partial) => {
        if (partial) {
          messageText.value = partial
        }
      },
    })

    if (result?.message) {
      messageText.value = result.message
      lastRawAiOutput.value = result.rawOutput || ''
      hasGeneratedWithAi.value = true
    }
  } catch (err) {
    const isAbort =
      err?.name === 'AbortError' || err?.message?.toLowerCase().includes('abort')
    if (!isAbort) {
      localActionError.value =
        err?.message ||
        'Não foi possível gerar a mensagem com IA. Você pode usar ou editar o texto padrão abaixo.'
      if (!messageText.value.trim()) {
        messageText.value = buildCurrentStandardMessage()
      }
    }
  }
}

function handleStopOrCancel() {
  if (isGenerating.value) {
    abortGeneration()
    return
  }
  if (isDownloading.value) {
    cancelModelDownload()
  }
}

async function handleCopyMessage() {
  const text = messageText.value.trim()
  if (!text) return
  try {
    await navigator.clipboard.writeText(text)
    copiedFeedback.value = true
    setTimeout(() => {
      copiedFeedback.value = false
    }, 2200)
  } catch {
    // Ignore clipboard error
  }
}

function handleOpenWhatsapp() {
  const text = messageText.value.trim()
  if (!text || !props.resolvedPhone) return
  const whatsappUrl = `https://wa.me/${props.resolvedPhone}?text=${encodeURIComponent(text)}`
  window.open(whatsappUrl, '_blank', 'noopener,noreferrer')
}

function handleClose() {
  if (isGenerating.value) {
    abortGeneration()
  }
  emit('close')
}

async function goToAiSettings() {
  handleClose()
  await router.push('/settings#local-ai-settings')
}

watch(
  () => props.open,
  async (isOpen) => {
    if (!isOpen) return
    includeAmount.value = defaultIncludeAmount.value
    selectedTone.value = defaultWhatsappTone.value
    customInstruction.value = ''
    copiedFeedback.value = false
    resetToStandardMessage()

    if (!capabilitiesChecked.value) {
      await detectBrowserAiCapabilities()
    }
    await refreshLocalAiCacheInfo()
  }
)
</script>

<template>
  <div v-if="open" class="modal-overlay" @click="handleClose">
    <div class="modal-card whatsapp-modal-card" @click.stop>
      <div class="whatsapp-modal-header">
        <div class="card-section-header">
          <span class="material-symbols-outlined">chat</span>
          <div>
            <h3>Mensagem para WhatsApp</h3>
            <p class="greeting whatsapp-recipient-meta">
              <strong>{{ patientName }}</strong>
              <span v-if="phoneDisplay"> · {{ phoneDisplay }}</span>
              <span> · {{ sessions.length }} sessão(ões) ({{ startLabel }} a {{ endLabel }})</span>
            </p>
          </div>
        </div>
        <button
          type="button"
          class="whatsapp-modal-close"
          aria-label="Fechar"
          @click="handleClose"
        >
          <span class="material-symbols-outlined">close</span>
        </button>
      </div>

      <div class="modal-body whatsapp-modal-body">
        <div class="whatsapp-options-bar">
          <label class="checkbox-inline whatsapp-amount-toggle">
            <input
              type="checkbox"
              :checked="includeAmount"
              :disabled="isGenerating"
              @change="handleToggleIncludeAmount"
            />
            <span>
              Incluir valor total na mensagem
              <strong>({{ formatCurrency(totalAmount) }})</strong>
            </span>
          </label>
        </div>

        <div class="ai-assistant-box">
          <div class="ai-assistant-header">
            <div class="card-section-header">
              <span class="material-symbols-outlined" style="font-size: 20px">auto_awesome</span>
              <h4>Assistente de redação (IA Local)</h4>
            </div>
            <span :class="runtimeBadge.className" class="ai-status-pill">
              <span class="material-symbols-outlined" style="font-size: 14px">
                {{ runtimeBadge.icon }}
              </span>
              {{ runtimeBadge.text }}
            </span>
          </div>

          <p class="greeting ai-privacy-note">
            Roda 100% no seu navegador, sem enviar dados para servidores externos. As datas e o valor são inseridos automaticamente pelo sistema para evitar erros.
          </p>

          <div class="ai-tone-row">
            <span class="ai-field-label">Tom da mensagem:</span>
            <div class="ai-tone-chips">
              <button
                v-for="tone in WHATSAPP_TONE_PRESETS"
                :key="tone.id"
                type="button"
                class="btn-ghost btn-sm ai-tone-chip"
                :class="{ active: selectedTone === tone.id }"
                :disabled="isBusy"
                @click="selectTone(tone.id)"
              >
                {{ tone.label }}
              </button>
            </div>
          </div>

          <label class="ai-extra-input-label">
            Instrução opcional para a IA (não inclua dados clínicos sensíveis)
            <input
              v-model="customInstruction"
              type="text"
              maxlength="160"
              :disabled="isBusy"
              placeholder="Ex.: agradecer pela confiança ou mencionar pagamento via PIX"
            />
          </label>

          <div v-if="progressBanner" class="ai-progress-block" role="status" aria-live="polite">
            <div class="ai-progress-header">
              <strong>{{ progressBanner.title }}</strong>
              <span v-if="progressBanner.detail">{{ progressBanner.detail }}</span>
            </div>
            <div class="ai-progress-track">
              <div
                class="ai-progress-fill"
                :class="{ indeterminate: progressBanner.indeterminate }"
                :style="{ width: progressBanner.indeterminate ? '45%' : `${progressBanner.percent}%` }"
              />
            </div>
            <p v-if="progressBanner.hint" class="ai-progress-hint">
              {{ progressBanner.hint }}
            </p>
          </div>

          <p v-if="localAiFallbackNotice" class="greeting ai-fallback-note">
            <span class="material-symbols-outlined" style="font-size: 16px">info</span>
            {{ localAiFallbackNotice }}
          </p>

          <p v-if="localActionError || localAiError" class="error-text">
            <span class="material-symbols-outlined">error</span>
            {{ localActionError || localAiError }}
          </p>

          <div class="row-actions ai-action-row">
            <button
              v-if="!isBusy"
              type="button"
              class="btn-primary btn-sm"
              @click="handleGenerateWithAi"
            >
              <span class="material-symbols-outlined" style="font-size: 17px">
                {{ isConfiguredModelCached || isConfiguredModelLoaded ? 'auto_awesome' : 'download' }}
              </span>
              {{ generateButtonLabel }}
            </button>

            <button
              v-else
              type="button"
              class="btn-ghost btn-danger-tonal btn-sm"
              :disabled="isLoadingModel"
              @click="handleStopOrCancel"
            >
              <span class="material-symbols-outlined" style="font-size: 17px">stop_circle</span>
              {{ isDownloading ? 'Cancelar download' : isGenerating ? 'Parar geração' : 'Carregando...' }}
            </button>

            <button
              type="button"
              class="btn-ghost btn-sm"
              :disabled="isBusy"
              @click="resetToStandardMessage"
            >
              <span class="material-symbols-outlined" style="font-size: 17px">restart_alt</span>
              Usar texto padrão
            </button>

            <button
              type="button"
              class="btn-ghost btn-sm"
              :disabled="isBusy"
              @click="goToAiSettings"
            >
              <span class="material-symbols-outlined" style="font-size: 17px">tune</span>
              Trocar modelo
            </button>
          </div>
        </div>

        <label class="whatsapp-editor-label">
          <div class="whatsapp-editor-header">
            <span>Mensagem (editável antes de enviar)</span>
            <span class="greeting whatsapp-char-count">{{ messageText.length }} caracteres</span>
          </div>
          <textarea
            v-model="messageText"
            rows="8"
            class="whatsapp-message-textarea"
            :readonly="isGenerating"
            placeholder="Digite ou gere a mensagem que será aberta no WhatsApp..."
            @input="handleManualTextareaInput"
          />
        </label>
      </div>

      <div class="row-actions modal-footer whatsapp-modal-footer">
        <button type="button" class="btn-ghost" @click="handleClose">
          Fechar
        </button>
        <div class="row-actions">
          <button
            type="button"
            class="btn-ghost"
            :disabled="!messageText.trim() || isGenerating"
            @click="handleCopyMessage"
          >
            <span class="material-symbols-outlined" style="font-size: 18px">
              {{ copiedFeedback ? 'check' : 'content_copy' }}
            </span>
            {{ copiedFeedback ? 'Copiada!' : 'Copiar texto' }}
          </button>
          <button
            type="button"
            class="btn-primary"
            :disabled="!messageText.trim() || isGenerating"
            @click="handleOpenWhatsapp"
          >
            <span class="material-symbols-outlined" style="font-size: 18px">send</span>
            Abrir no WhatsApp
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
