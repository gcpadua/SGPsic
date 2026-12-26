import { computed, ref } from 'vue'
import { formatCurrency } from '../utils/formatters.js'

const STORAGE_PREFIX = 'sgpsic_local_ai_'
const PRESET_KEY = `${STORAGE_PREFIX}preset_id`
const CUSTOM_URL_KEY = `${STORAGE_PREFIX}custom_url`
const BACKEND_PREF_KEY = `${STORAGE_PREFIX}backend_pref`
const TONE_KEY = `${STORAGE_PREFIX}default_tone`
const INCLUDE_AMOUNT_KEY = `${STORAGE_PREFIX}include_amount`

export const DEFAULT_PRESET_ID = 'qwen25-1.5b-q2_k'

export const LOCAL_AI_MODEL_PRESETS = [
  {
    id: 'qwen25-1.5b-q2_k',
    label: 'Qwen 2.5 1.5B Instruct (Q2_K · ~753 MB)',
    shortLabel: 'Qwen 2.5 1.5B · Q2_K',
    badge: 'Padrão · Mais leve',
    description:
      'Menor download e menor consumo de memória. Recomendado para maior compatibilidade entre dispositivos.',
    sizeLabel: '~753 MB',
    approxSizeBytes: 753 * 1024 * 1024,
    url: 'https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF/resolve/main/qwen2.5-1.5b-instruct-q2_k.gguf',
  },
  {
    id: 'qwen25-1.5b-q3_k_m',
    label: 'Qwen 2.5 1.5B Instruct (Q3_K_M · ~924 MB)',
    shortLabel: 'Qwen 2.5 1.5B · Q3_K_M',
    badge: 'Equilibrado',
    description:
      'Boa fluidez em português com equilíbrio entre qualidade de texto e tamanho do arquivo.',
    sizeLabel: '~924 MB',
    approxSizeBytes: 924 * 1024 * 1024,
    url: 'https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF/resolve/main/qwen2.5-1.5b-instruct-q3_k_m.gguf',
  },
  {
    id: 'qwen25-1.5b-q4_0',
    label: 'Qwen 2.5 1.5B Instruct (Q4_0 · ~1,07 GB)',
    shortLabel: 'Qwen 2.5 1.5B · Q4_0',
    badge: '4-bit clássico',
    description:
      'Quantização 4-bit padrão com boa fidelidade de escrita em computadores e notebooks.',
    sizeLabel: '~1,07 GB',
    approxSizeBytes: Math.round(1.07 * 1024 * 1024 * 1024),
    url: 'https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF/resolve/main/qwen2.5-1.5b-instruct-q4_0.gguf',
  },
  {
    id: 'qwen25-1.5b-q4_k_m',
    label: 'Qwen 2.5 1.5B Instruct (Q4_K_M · ~1,12 GB)',
    shortLabel: 'Qwen 2.5 1.5B · Q4_K_M',
    badge: 'Melhor qualidade',
    description:
      'Quantização 4-bit de maior precisão para textos mais naturais em português.',
    sizeLabel: '~1,12 GB',
    approxSizeBytes: Math.round(1.12 * 1024 * 1024 * 1024),
    url: 'https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF/resolve/main/qwen2.5-1.5b-instruct-q4_k_m.gguf',
  },
  {
    id: 'custom',
    label: 'Modelo GGUF personalizado (URL do Hugging Face)',
    shortLabel: 'Modelo personalizado',
    badge: 'Personalizado',
    description:
      'Informe qualquer arquivo .gguf público (ex.: outro modelo Qwen no Hugging Face). Links /blob/ são convertidos automaticamente.',
    sizeLabel: 'Variável',
    approxSizeBytes: 0,
    url: '',
  },
]

export const WHATSAPP_TONE_PRESETS = [
  {
    id: 'professional',
    label: 'Profissional',
    instruction:
      'Tom profissional, educado, claro e respeitoso, adequado para comunicação de consultório de psicologia.',
  },
  {
    id: 'warm',
    label: 'Acolhedor',
    instruction:
      'Tom acolhedor, gentil, humano e próximo, mantendo o cuidado ético e profissional da psicologia.',
  },
  {
    id: 'payment',
    label: 'Lembrete gentil',
    instruction:
      'Tom delicado, cortês e transparente para enviar o fechamento/resumo das sessões e facilitar o acerto sem soar invasivo.',
  },
  {
    id: 'concise',
    label: 'Objetivo',
    instruction:
      'Tom breve, direto e gentil, com frases curtas e fáceis de ler no celular.',
  },
]

function readStoredValue(key, fallback) {
  try {
    const val = localStorage.getItem(key)
    return val !== null ? val : fallback
  } catch {
    return fallback
  }
}

function writeStoredValue(key, value) {
  try {
    if (value === null || value === undefined || value === '') {
      localStorage.removeItem(key)
    } else {
      localStorage.setItem(key, String(value))
    }
  } catch {
    // Ignore storage quota errors
  }
}

const storedPreset = readStoredValue(PRESET_KEY, DEFAULT_PRESET_ID)
const validPresetIds = new Set(LOCAL_AI_MODEL_PRESETS.map((item) => item.id))

export const selectedModelPresetId = ref(
  validPresetIds.has(storedPreset) ? storedPreset : DEFAULT_PRESET_ID
)
export const customModelUrl = ref(readStoredValue(CUSTOM_URL_KEY, ''))
export const preferredBackend = ref(
  ['auto', 'cpu'].includes(readStoredValue(BACKEND_PREF_KEY, 'auto'))
    ? readStoredValue(BACKEND_PREF_KEY, 'auto')
    : 'auto'
)
export const defaultWhatsappTone = ref(
  WHATSAPP_TONE_PRESETS.some((item) => item.id === readStoredValue(TONE_KEY, 'professional'))
    ? readStoredValue(TONE_KEY, 'professional')
    : 'professional'
)
export const defaultIncludeAmount = ref(readStoredValue(INCLUDE_AMOUNT_KEY, '0') === '1')

// Runtime & capability reactive state
export const capabilitiesChecked = ref(false)
export const hasWebAssemblySupport = ref(typeof WebAssembly === 'object')
export const hasOpfsSupport = ref(Boolean(typeof navigator !== 'undefined' && navigator?.storage?.getDirectory))
export const hasWebGpuSupport = ref(false)
export const webGpuAdapterLabel = ref('')
export const isCrossOriginIsolatedEnv = ref(
  typeof window !== 'undefined' ? Boolean(window.crossOriginIsolated) : false
)

export const engineStatus = ref('idle') // idle | downloading | loading | ready | generating | error
export const activeBackend = ref('') // '' | 'webgpu' | 'cpu'
export const activeThreads = ref(1)
export const loadedModelUrl = ref('')
export const downloadProgress = ref(0)
export const downloadLoadedBytes = ref(0)
export const downloadTotalBytes = ref(0)
export const tokensPerSecond = ref(0)
export const cachedModels = ref([])
export const localAiError = ref('')
export const localAiFallbackNotice = ref('')

let wllamaInstance = null
let wllamaModulePromise = null
let downloadAbortController = null
let generationAbortController = null
let pendingLoadPromise = null

export function normalizeGgufUrl(rawUrl) {
  const trimmed = String(rawUrl || '').trim()
  if (!trimmed) {
    return { valid: false, url: '', error: 'Informe a URL de um arquivo .gguf.' }
  }

  let parsed
  try {
    parsed = new URL(trimmed)
  } catch {
    return { valid: false, url: '', error: 'URL inválida. Informe um link completo começando com https://.' }
  }

  const isLocalHttp =
    parsed.protocol === 'http:' &&
    (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
  if (parsed.protocol !== 'https:' && !isLocalHttp) {
    return { valid: false, url: '', error: 'A URL do modelo deve usar HTTPS.' }
  }

  // Convert Hugging Face /blob/<rev>/ links to direct /resolve/<rev>/ downloads
  if (parsed.hostname === 'huggingface.co' || parsed.hostname === 'www.huggingface.co') {
    parsed.pathname = parsed.pathname.replace(/^\/([^/]+\/[^/]+)\/blob\//, '/$1/resolve/')
    if (parsed.searchParams.get('download') === 'true') {
      parsed.searchParams.delete('download')
    }
  }

  const normalizedUrl = parsed.toString()
  if (!parsed.pathname.toLowerCase().endsWith('.gguf')) {
    return {
      valid: false,
      url: normalizedUrl,
      error: 'A URL precisa apontar diretamente para um arquivo com extensão .gguf.',
    }
  }

  return { valid: true, url: normalizedUrl, error: '' }
}

export const selectedPreset = computed(
  () =>
    LOCAL_AI_MODEL_PRESETS.find((item) => item.id === selectedModelPresetId.value) ||
    LOCAL_AI_MODEL_PRESETS[0]
)

export const configuredModelResolution = computed(() => {
  if (selectedModelPresetId.value === 'custom') {
    return normalizeGgufUrl(customModelUrl.value)
  }
  return {
    valid: true,
    url: selectedPreset.value.url,
    error: '',
  }
})

export const configuredModelUrl = computed(() => configuredModelResolution.value.url)

export const configuredModelLabel = computed(() => {
  if (selectedModelPresetId.value === 'custom') {
    const url = configuredModelUrl.value
    if (!url) return 'Modelo personalizado (não configurado)'
    const fileName = url.split('/').pop() || 'modelo.gguf'
    return fileName
  }
  return selectedPreset.value.shortLabel
})

export const isConfiguredModelCached = computed(() => {
  const targetUrl = configuredModelUrl.value
  if (!targetUrl) return false
  return cachedModels.value.some((entry) => entry.url === targetUrl && entry.valid)
})

export const isConfiguredModelLoaded = computed(
  () =>
    Boolean(configuredModelUrl.value) &&
    loadedModelUrl.value === configuredModelUrl.value &&
    (engineStatus.value === 'ready' || engineStatus.value === 'generating')
)

export const totalCachedBytes = computed(() =>
  cachedModels.value.reduce((acc, item) => acc + Number(item.size || 0), 0)
)

export function formatBytes(bytes) {
  const num = Number(bytes || 0)
  if (!Number.isFinite(num) || num <= 0) return '0 MB'
  if (num >= 1024 * 1024 * 1024) {
    return `${(num / (1024 * 1024 * 1024)).toFixed(2).replace('.', ',')} GB`
  }
  return `${Math.round(num / (1024 * 1024))} MB`
}

export function setSelectedModelPreset(presetId) {
  if (!validPresetIds.has(presetId)) return
  selectedModelPresetId.value = presetId
  writeStoredValue(PRESET_KEY, presetId)
  localAiError.value = ''
}

export function setCustomModelUrl(url) {
  const trimmed = String(url || '').trim()
  const normalized = normalizeGgufUrl(trimmed)
  customModelUrl.value = normalized.valid ? normalized.url : trimmed
  writeStoredValue(CUSTOM_URL_KEY, customModelUrl.value)
  localAiError.value = ''
}

export function setPreferredBackend(mode) {
  const normalized = mode === 'cpu' ? 'cpu' : 'auto'
  preferredBackend.value = normalized
  writeStoredValue(BACKEND_PREF_KEY, normalized)
}

export function setDefaultWhatsappTone(toneId) {
  if (!WHATSAPP_TONE_PRESETS.some((item) => item.id === toneId)) return
  defaultWhatsappTone.value = toneId
  writeStoredValue(TONE_KEY, toneId)
}

export function setDefaultIncludeAmount(include) {
  const normalized = Boolean(include)
  defaultIncludeAmount.value = normalized
  writeStoredValue(INCLUDE_AMOUNT_KEY, normalized ? '1' : '0')
}

export async function detectBrowserAiCapabilities() {
  hasWebAssemblySupport.value = typeof WebAssembly === 'object'
  hasOpfsSupport.value = Boolean(
    typeof navigator !== 'undefined' && navigator?.storage?.getDirectory
  )
  isCrossOriginIsolatedEnv.value =
    typeof window !== 'undefined' ? Boolean(window.crossOriginIsolated) : false

  let webGpuOk = false
  let adapterLabel = ''

  if (typeof navigator !== 'undefined' && navigator.gpu) {
    try {
      const adapter = await navigator.gpu.requestAdapter()
      if (adapter) {
        webGpuOk = true
        const info =
          adapter.info ||
          (typeof adapter.requestAdapterInfo === 'function'
            ? await adapter.requestAdapterInfo().catch(() => null)
            : null)
        if (info) {
          adapterLabel = [info.vendor, info.architecture, info.description]
            .filter(Boolean)
            .join(' · ')
        }
      }
    } catch {
      webGpuOk = false
    }
  }

  hasWebGpuSupport.value = webGpuOk
  webGpuAdapterLabel.value = adapterLabel
  capabilitiesChecked.value = true

  return {
    hasWebAssembly: hasWebAssemblySupport.value,
    hasOpfs: hasOpfsSupport.value,
    hasWebGpu: hasWebGpuSupport.value,
    webGpuAdapterLabel: webGpuAdapterLabel.value,
  }
}

async function loadWllamaLibrary() {
  if (!wllamaModulePromise) {
    wllamaModulePromise = Promise.all([
      import('@wllama/wllama'),
      import('@wllama/wllama/esm/wasm/wllama.wasm?url'),
    ]).then(([pkg, wasmMod]) => ({
      Wllama: pkg.Wllama,
      LoggerWithoutDebug: pkg.LoggerWithoutDebug,
      wasmUrl: wasmMod.default,
    }))
  }
  return wllamaModulePromise
}

async function getWllamaInstance() {
  if (wllamaInstance) return wllamaInstance
  const { Wllama, LoggerWithoutDebug, wasmUrl } = await loadWllamaLibrary()
  wllamaInstance = new Wllama(
    { default: wasmUrl },
    {
      allowOffline: true,
      suppressNativeLog: true,
      logger: LoggerWithoutDebug,
    }
  )
  return wllamaInstance
}

export async function refreshLocalAiCacheInfo() {
  try {
    const instance = await getWllamaInstance()
    const models = await instance.modelManager.getModels({ includeInvalid: true })
    cachedModels.value = models.map((model) => {
      const status = model.validate()
      const fileName = String(model.url || '').split('/').pop() || 'modelo.gguf'
      return {
        url: model.url,
        fileName,
        size: Number(model.size || 0),
        valid: status === 'valid',
      }
    })
  } catch {
    cachedModels.value = []
  }
  return cachedModels.value
}

export function cancelModelDownload() {
  if (downloadAbortController) {
    downloadAbortController.abort()
    downloadAbortController = null
  }
}

export function abortGeneration() {
  if (generationAbortController) {
    generationAbortController.abort()
    generationAbortController = null
  }
}

export async function unloadLocalAiModel() {
  abortGeneration()
  cancelModelDownload()

  if (wllamaInstance && wllamaInstance.isModelLoaded()) {
    try {
      await wllamaInstance.exit()
    } catch {
      // Ignore cleanup failures
    }
  }

  loadedModelUrl.value = ''
  activeBackend.value = ''
  activeThreads.value = 1
  tokensPerSecond.value = 0
  if (engineStatus.value !== 'error') {
    engineStatus.value = 'idle'
  }
}

export async function clearLocalAiCache() {
  await unloadLocalAiModel()
  localAiError.value = ''
  localAiFallbackNotice.value = ''
  downloadProgress.value = 0
  downloadLoadedBytes.value = 0
  downloadTotalBytes.value = 0

  try {
    const instance = await getWllamaInstance()
    await instance.cacheManager.clear()
  } catch (err) {
    localAiError.value = err?.message || 'Não foi possível limpar o cache dos modelos.'
  }

  await refreshLocalAiCacheInfo()
  engineStatus.value = 'idle'
}

export async function ensureConfiguredModelLoaded() {
  if (pendingLoadPromise) {
    return pendingLoadPromise
  }

  pendingLoadPromise = (async () => {
    localAiError.value = ''
    localAiFallbackNotice.value = ''

    const resolution = configuredModelResolution.value
    if (!resolution.valid || !resolution.url) {
      const msg = resolution.error || 'Selecione um modelo válido nas configurações.'
      localAiError.value = msg
      engineStatus.value = 'error'
      throw new Error(msg)
    }

    if (!capabilitiesChecked.value) {
      await detectBrowserAiCapabilities()
    }

    if (!hasWebAssemblySupport.value) {
      const msg = 'Este navegador não oferece suporte a WebAssembly para executar IA local.'
      localAiError.value = msg
      engineStatus.value = 'error'
      throw new Error(msg)
    }

    const targetUrl = resolution.url
    const wantWebGpu = preferredBackend.value !== 'cpu' && hasWebGpuSupport.value
    const desiredBackend = wantWebGpu ? 'webgpu' : 'cpu'

    const instance = await getWllamaInstance()

    // Already loaded with same URL and compatible backend preference
    if (
      instance.isModelLoaded() &&
      loadedModelUrl.value === targetUrl &&
      (preferredBackend.value === 'auto' || activeBackend.value === desiredBackend)
    ) {
      engineStatus.value = 'ready'
      return instance
    }

    // Unload previous model before loading a new one or switching backend
    if (instance.isModelLoaded()) {
      await instance.exit().catch(() => {})
      loadedModelUrl.value = ''
      activeBackend.value = ''
    }

    // Check cache first so UI knows if a network download is happening
    await refreshLocalAiCacheInfo()
    const alreadyCached = cachedModels.value.some(
      (entry) => entry.url === targetUrl && entry.valid
    )

    downloadAbortController = new AbortController()
    downloadLoadedBytes.value = 0
    downloadTotalBytes.value = selectedPreset.value.approxSizeBytes || 0
    downloadProgress.value = alreadyCached ? 100 : 0
    engineStatus.value = alreadyCached ? 'loading' : 'downloading'

    let model
    try {
      model = await instance.modelManager.getModelOrDownload(
        { url: targetUrl },
        {
          signal: downloadAbortController.signal,
          retries: 5,
          progressCallback: ({ loaded, total }) => {
            downloadLoadedBytes.value = Number(loaded || 0)
            downloadTotalBytes.value = Number(total || 0)
            if (total > 0) {
              downloadProgress.value = Math.min(100, Math.round((loaded / total) * 100))
            }
          },
        }
      )
    } catch (err) {
      downloadAbortController = null
      if (err?.name === 'AbortError' || err?.message?.toLowerCase().includes('abort')) {
        engineStatus.value = 'idle'
        throw err
      }
      const msg =
        'Não foi possível baixar o modelo GGUF. Verifique sua conexão ou a URL configurada.'
      localAiError.value = msg
      engineStatus.value = 'error'
      throw new Error(msg)
    } finally {
      downloadAbortController = null
    }

    await refreshLocalAiCacheInfo()
    engineStatus.value = 'loading'
    downloadProgress.value = 100

    const baseLoadParams = {
      n_ctx: 2048,
      reasoning: false,
    }

    let usedBackend = 'cpu'
    if (wantWebGpu && instance.isSupportWebGPU()) {
      try {
        await instance.loadModel(model, {
          ...baseLoadParams,
          n_gpu_layers: 99999,
        })
        usedBackend = 'webgpu'
      } catch (gpuErr) {
        await instance.exit().catch(() => {})
        localAiFallbackNotice.value =
          'WebGPU não pôde ser iniciado neste dispositivo. Alternado automaticamente para CPU (WebAssembly).'
        try {
          await instance.loadModel(model, {
            ...baseLoadParams,
            n_gpu_layers: 0,
          })
          usedBackend = 'cpu'
        } catch (cpuErr) {
          const msg =
            cpuErr?.message ||
            gpuErr?.message ||
            'Falha ao carregar o modelo na memória do navegador.'
          localAiError.value = msg
          engineStatus.value = 'error'
          throw new Error(msg)
        }
      }
    } else {
      try {
        await instance.loadModel(model, {
          ...baseLoadParams,
          n_gpu_layers: 0,
        })
        usedBackend = 'cpu'
      } catch (cpuErr) {
        const msg =
          cpuErr?.message || 'Falha ao carregar o modelo na memória do navegador.'
        localAiError.value = msg
        engineStatus.value = 'error'
        throw new Error(msg)
      }
    }

    loadedModelUrl.value = targetUrl
    activeBackend.value = usedBackend
    activeThreads.value = Math.max(1, Number(instance.getNumThreads() || 1))
    engineStatus.value = 'ready'
    return instance
  })()

  try {
    return await pendingLoadPromise
  } finally {
    pendingLoadPromise = null
  }
}

/**
 * Builds the deterministic session/amount block injected into WhatsApp messages
 * so dates, times, and financial values are never altered or hallucinated by the LLM.
 */
export function buildOfficialSessionsBlock({
  startLabel,
  endLabel,
  sessions = [],
  totalAmount = 0,
  includeAmount = false,
}) {
  const header = `Período: ${startLabel} a ${endLabel}`
  const sessionLines = sessions.length
    ? sessions.map((session, index) => `${index + 1}. ${session.formattedDateTime}`)
    : ['Nenhuma sessão registrada no período.']

  const lines = [header, ...sessionLines]
  if (includeAmount) {
    lines.push(`Valor total: ${formatCurrency(totalAmount)}`)
  }
  return lines.join('\n')
}

export function buildStandardWhatsappMessage({
  patientName,
  greeting,
  startLabel,
  endLabel,
  sessions = [],
  totalAmount = 0,
  includeAmount = false,
}) {
  const firstOrFullName = String(patientName || '').trim() || 'paciente'
  const lines = sessions.length
    ? sessions.map((session, index) => `${index + 1}. ${session.formattedDateTime}`)
    : ['Nenhuma sessão registrada no período.']

  const parts = [
    `Olá ${firstOrFullName}, ${greeting}! Segue o resumo das sessões de ${startLabel} a ${endLabel}:`,
    '',
    lines.join('\n'),
  ]

  if (includeAmount) {
    parts.push('', `Valor total: ${formatCurrency(totalAmount)}`)
  }

  return parts.join('\n')
}

const SESSIONS_MARKER = '{{SESSOES}}'
const MARKER_REGEX = /\{\{\s*sess[oõ]es\s*\}\}/gi

function sanitizeRawLlmText(raw) {
  let text = String(raw || '')
  // Defensively remove <think>...</think> blocks if user configures a reasoning model (e.g. Qwen3)
  text = text.replace(/<think>[\s\S]*?<\/think>/gi, '')
  text = text.replace(/<think>[\s\S]*$/gi, '')
  // Strip wrapping code fences or outer quotes sometimes emitted by small models
  text = text.replace(/^```[\w-]*\s*/i, '').replace(/\s*```$/i, '')
  text = text.replace(/^["“']+|["”']+$/g, '')
  // Collapse excessive blank lines
  text = text.replace(/\n{3,}/g, '\n\n')
  return text.trim()
}

export function composeHybridMessage(rawLlmOutput, officialSessionsBlock, { isFinal = false } = {}) {
  const cleaned = sanitizeRawLlmText(rawLlmOutput)
  if (!cleaned) {
    return isFinal ? officialSessionsBlock : ''
  }

  if (MARKER_REGEX.test(cleaned)) {
    MARKER_REGEX.lastIndex = 0
    let inserted = false
    const replaced = cleaned.replace(MARKER_REGEX, () => {
      if (inserted) return ''
      inserted = true
      return `\n\n${officialSessionsBlock}\n\n`
    })
    return replaced.replace(/\n{3,}/g, '\n\n').trim()
  }

  if (!isFinal) {
    // Avoid flashing partial marker characters like "{{SES" during streaming
    return cleaned.replace(/\{\{[^}]*$/g, '').trimEnd()
  }

  // Fallback if a small 2-bit model omitted {{SESSOES}}:
  // Place the official block cleanly between the opening paragraph and closing paragraph.
  const paragraphs = cleaned
    .split(/\n{2,}/)
    .map((part) => part.trim())
    .filter(Boolean)

  if (paragraphs.length >= 2) {
    return [paragraphs[0], officialSessionsBlock, ...paragraphs.slice(1)].join('\n\n')
  }

  return `${cleaned}\n\n${officialSessionsBlock}`
}

function getFirstName(fullName) {
  const trimmed = String(fullName || '').trim()
  if (!trimmed) return 'paciente'
  return trimmed.split(/\s+/)[0]
}

function buildHybridMessagesPrompt({
  patientName,
  psychologistName,
  greeting,
  sessionsCount,
  includeAmount,
  toneId,
  customInstruction,
}) {
  const tone =
    WHATSAPP_TONE_PRESETS.find((item) => item.id === toneId) || WHATSAPP_TONE_PRESETS[0]
  const patientFirstName = getFirstName(patientName)
  const trimmedPsychologist = String(psychologistName || '').trim()
  const trimmedExtra = String(customInstruction || '').trim()

  const systemPrompt = [
    'Você é um assistente de escrita em português do Brasil para psicólogos enviarem mensagens de WhatsApp aos pacientes.',
    'Regras obrigatórias:',
    '1. Escreva APENAS a mensagem pronta para enviar no WhatsApp, sem títulos, sem aspas, sem markdown e sem explicações.',
    `2. Coloque exatamente o marcador ${SESSIONS_MARKER} sozinho em uma linha no meio da mensagem. O sistema substituirá esse marcador automaticamente pela lista oficial de datas e valores.`,
    '3. NUNCA invente nem escreva datas, horários ou valores em reais — deixe tudo para o marcador.',
    '4. Escreva 1 frase curta de abertura antes do marcador e 1 frase curta de fechamento cordial depois do marcador.',
    '5. Mantenha a mensagem natural, ética, educada e breve.',
  ].join('\n')

  const userLines = [
    `Escreva uma mensagem de WhatsApp usando a saudação "${greeting}" para o paciente ${patientFirstName}.`,
    `Estilo desejado: ${tone.instruction}`,
    includeAmount
      ? `O marcador ${SESSIONS_MARKER} conterá o resumo de ${sessionsCount} sessão(ões) e o valor total correspondente.`
      : `O marcador ${SESSIONS_MARKER} conterá o resumo de ${sessionsCount} sessão(ões) do período.`,
  ]

  if (trimmedPsychologist) {
    userLines.push(`Se ficar natural no encerramento, assine brevemente como ${trimmedPsychologist}.`)
  }
  if (trimmedExtra) {
    userLines.push(`Observação extra do psicólogo para incluir com naturalidade: ${trimmedExtra}`)
  }

  userLines.push(
    '',
    'Formato esperado (exemplo de estrutura):',
    `Olá ${patientFirstName}, ${greeting}! Tudo bem? Segue o resumo das nossas sessões recentes:`,
    '',
    SESSIONS_MARKER,
    '',
    'Qualquer dúvida, fico à disposição.'
  )

  return [
    { role: 'system', content: systemPrompt },
    { role: 'user', content: userLines.join('\n') },
  ]
}

/**
 * Generates a WhatsApp message in Hybrid Mode:
 * The local LLM generates tailored opening/closing text while official dates & total amount
 * are deterministically injected via the {{SESSOES}} placeholder.
 * Note: Clinical session notes are NEVER passed to the prompt.
 */
export async function generateHybridWhatsappMessage({
  patientName,
  psychologistName = '',
  greeting,
  startLabel,
  endLabel,
  sessions = [],
  totalAmount = 0,
  includeAmount = false,
  toneId = 'professional',
  customInstruction = '',
  onPartialMessage = null,
}) {
  const instance = await ensureConfiguredModelLoaded()

  abortGeneration()
  generationAbortController = new AbortController()
  localAiError.value = ''
  tokensPerSecond.value = 0
  engineStatus.value = 'generating'

  const officialBlock = buildOfficialSessionsBlock({
    startLabel,
    endLabel,
    sessions,
    totalAmount,
    includeAmount,
  })

  const messages = buildHybridMessagesPrompt({
    patientName,
    psychologistName,
    greeting,
    sessionsCount: sessions.length,
    includeAmount,
    toneId,
    customInstruction,
  })

  let rawAccumulated = ''
  let generatedChunks = 0
  const startedAt = performance.now()

  try {
    const stream = await instance.createChatCompletion({
      messages,
      stream: true,
      abortSignal: generationAbortController.signal,
      temperature: 0.65,
      top_p: 0.9,
      top_k: 40,
      penalty_repeat: 1.1,
      max_tokens: 180,
      cache_prompt: true,
    })

    for await (const chunk of stream) {
      const delta = chunk?.choices?.[0]?.delta?.content
      if (delta) {
        rawAccumulated += delta
        generatedChunks += 1
        if (typeof onPartialMessage === 'function') {
          onPartialMessage(
            composeHybridMessage(rawAccumulated, officialBlock, { isFinal: false })
          )
        }
      }
      if (chunk?.timings?.predicted_per_second) {
        tokensPerSecond.value = Number(chunk.timings.predicted_per_second.toFixed(1))
      }
    }

    if (!tokensPerSecond.value && generatedChunks > 0) {
      const elapsedSec = Math.max(0.1, (performance.now() - startedAt) / 1000)
      tokensPerSecond.value = Number((generatedChunks / elapsedSec).toFixed(1))
    }

    const finalMessage = composeHybridMessage(rawAccumulated, officialBlock, { isFinal: true })
    engineStatus.value = 'ready'
    return {
      message: finalMessage,
      rawOutput: rawAccumulated,
    }
  } catch (err) {
    const isAborted =
      err?.name === 'AbortError' ||
      err?.message?.toLowerCase().includes('abort') ||
      generationAbortController?.signal?.aborted

    engineStatus.value = instance.isModelLoaded() ? 'ready' : 'idle'

    if (isAborted) {
      if (rawAccumulated.trim()) {
        return {
          message: composeHybridMessage(rawAccumulated, officialBlock, { isFinal: true }),
          rawOutput: rawAccumulated,
          aborted: true,
        }
      }
      throw err
    }

    const msg = err?.message || 'Erro durante a geração da mensagem com a IA local.'
    localAiError.value = msg
    throw new Error(msg)
  } finally {
    generationAbortController = null
  }
}
