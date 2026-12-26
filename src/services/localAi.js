import { computed, ref } from 'vue'
import { formatCurrency } from '../utils/formatters.js'

const STORAGE_PREFIX = 'sgpsic_local_ai_'
const PRESET_KEY = `${STORAGE_PREFIX}preset_id`
const CUSTOM_URL_KEY = `${STORAGE_PREFIX}custom_url`
const BACKEND_PREF_KEY = `${STORAGE_PREFIX}backend_pref`
const TONE_KEY = `${STORAGE_PREFIX}default_tone`
const INCLUDE_AMOUNT_KEY = `${STORAGE_PREFIX}include_amount`

export const DEFAULT_PRESET_ID = 'qwen25-1.5b-q4_k_m'

export const LOCAL_AI_MODEL_PRESETS = [
  {
    id: 'qwen25-1.5b-q4_k_m',
    label: 'Qwen 2.5 1.5B Instruct (Q4_K_M · ~1,12 GB)',
    shortLabel: 'Qwen 2.5 1.5B · Q4_K_M',
    badge: 'Padrão · Recomendado',
    description:
      'Melhor equilíbrio entre português natural, fidelidade e velocidade. Evita os erros comuns da versão 2-bit.',
    sizeLabel: '~1,12 GB',
    approxSizeBytes: Math.round(1.12 * 1024 * 1024 * 1024),
    url: 'https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF/resolve/main/qwen2.5-1.5b-instruct-q4_k_m.gguf',
  },
  {
    id: 'qwen25-3b-q4_k_m',
    label: 'Qwen 2.5 3B Instruct (Q4_K_M · ~1,93 GB)',
    shortLabel: 'Qwen 2.5 3B · Q4_K_M',
    badge: 'Alta qualidade PT-BR',
    description:
      'Modelo maior com redação bem mais natural em português. Recomendado para computadores com 8 GB+ de RAM ou WebGPU.',
    sizeLabel: '~1,93 GB',
    approxSizeBytes: Math.round(1.93 * 1024 * 1024 * 1024),
    url: 'https://huggingface.co/Qwen/Qwen2.5-3B-Instruct-GGUF/resolve/main/qwen2.5-3b-instruct-q4_k_m.gguf',
  },
  {
    id: 'qwen25-1.5b-q3_k_m',
    label: 'Qwen 2.5 1.5B Instruct (Q3_K_M · ~924 MB)',
    shortLabel: 'Qwen 2.5 1.5B · Q3_K_M',
    badge: 'Compacto',
    description:
      'Download intermediário com qualidade aceitável para dispositivos com menos memória.',
    sizeLabel: '~924 MB',
    approxSizeBytes: 924 * 1024 * 1024,
    url: 'https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF/resolve/main/qwen2.5-1.5b-instruct-q3_k_m.gguf',
  },
  {
    id: 'qwen25-1.5b-q2_k',
    label: 'Qwen 2.5 1.5B Instruct (Q2_K · ~753 MB)',
    shortLabel: 'Qwen 2.5 1.5B · Q2_K',
    badge: 'Ultra-leve',
    description:
      'Menor arquivo (2-bit), mas pode inventar palavras ou cometer deslizes de português.',
    sizeLabel: '~753 MB',
    approxSizeBytes: 753 * 1024 * 1024,
    url: 'https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF/resolve/main/qwen2.5-1.5b-instruct-q2_k.gguf',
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
export const loadingStageLabel = ref('')
export const generationPhase = ref('idle') // idle | prompting | streaming
export const promptProgress = ref(0)
export const stageElapsedSeconds = ref(0)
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
let stageTimerId = null

function startStageTimer() {
  stopStageTimer()
  stageElapsedSeconds.value = 0
  stageTimerId = setInterval(() => {
    stageElapsedSeconds.value += 1
  }, 1000)
}

function stopStageTimer() {
  if (stageTimerId) {
    clearInterval(stageTimerId)
    stageTimerId = null
  }
}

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
  stopStageTimer()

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
  loadingStageLabel.value = ''
  generationPhase.value = 'idle'
  promptProgress.value = 0
  stageElapsedSeconds.value = 0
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
    startStageTimer()

    const baseLoadParams = {
      n_ctx: 1024,
      reasoning: false,
    }

    let usedBackend = 'cpu'
    if (wantWebGpu && instance.isSupportWebGPU()) {
      loadingStageLabel.value = 'Carregando modelo na memória (WebGPU)...'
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
        loadingStageLabel.value = 'Carregando modelo na memória (CPU WebAssembly)...'
        try {
          await instance.loadModel(model, {
            ...baseLoadParams,
            n_gpu_layers: 0,
          })
          usedBackend = 'cpu'
        } catch (cpuErr) {
          stopStageTimer()
          loadingStageLabel.value = ''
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
      loadingStageLabel.value = 'Carregando modelo na memória (CPU WebAssembly)...'
      try {
        await instance.loadModel(model, {
          ...baseLoadParams,
          n_gpu_layers: 0,
        })
        usedBackend = 'cpu'
      } catch (cpuErr) {
        stopStageTimer()
        loadingStageLabel.value = ''
        const msg =
          cpuErr?.message || 'Falha ao carregar o modelo na memória do navegador.'
        localAiError.value = msg
        engineStatus.value = 'error'
        throw new Error(msg)
      }
    }

    stopStageTimer()
    loadingStageLabel.value = ''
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
    ...lines,
  ]

  if (includeAmount) {
    parts.push(`Valor total: ${formatCurrency(totalAmount)}`)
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
  // Strip stray leading punctuation (e.g. "!Olá" from small quantized models)
  text = text.replace(/^[!¡?¿:;,.\-–—•*#\s]+/, '')
  return text.trim()
}

function collapseParagraph(text) {
  return String(text || '')
    .replace(/\s*\n+\s*/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim()
}

function stripClosingArtifacts(text, psychologistName = '') {
  const lines = String(text || '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)

  if (!lines.length) return ''

  // Remove stray session-count fragments occasionally echoed right after {{SESSOES}} (e.g. "1 sessão")
  while (lines.length > 0 && /^\d+\s+sess(?:ão|ao|ões|oes)[.,:;\-–—\s]*$/i.test(lines[0])) {
    lines.shift()
  }

  const normalizedPsych = String(psychologistName || '').trim().toLowerCase()
  while (lines.length > 1) {
    const last = lines[lines.length - 1]
    const lastLower = last.toLowerCase().replace(/[.,!]+$/, '')
    const matchesPsychName =
      normalizedPsych &&
      (lastLower === normalizedPsych ||
        lastLower.endsWith(normalizedPsych) ||
        normalizedPsych.startsWith(lastLower))
    const isGenericSignoff =
      /^(atenciosamente|abra[cç]os?|um abra[cç]o|att\.?|cordialmente)[,.:!\s]*$/i.test(last)

    if (matchesPsychName || isGenericSignoff) {
      lines.pop()
      continue
    }
    break
  }

  return collapseParagraph(lines.join(' ')).replace(
    /^\d+\s+sess(?:ão|ao|ões|oes)[.,:;\-–—\s]+/i,
    ''
  )
}

export function composeHybridMessage(
  rawLlmOutput,
  officialSessionsBlock,
  { isFinal = false, psychologistName = '' } = {}
) {
  const cleaned = sanitizeRawLlmText(rawLlmOutput)
  if (!cleaned) {
    return isFinal ? officialSessionsBlock : ''
  }

  MARKER_REGEX.lastIndex = 0
  const markerMatch = MARKER_REGEX.exec(cleaned)
  if (markerMatch) {
    const beforeRaw = cleaned.slice(0, markerMatch.index)
    const afterRaw = cleaned
      .slice(markerMatch.index + markerMatch[0].length)
      .replace(MARKER_REGEX, '')

    const opening = collapseParagraph(beforeRaw)
    const closing = isFinal
      ? stripClosingArtifacts(afterRaw, psychologistName)
      : collapseParagraph(afterRaw)

    return [opening, officialSessionsBlock, closing].filter(Boolean).join('\n')
  }

  if (!isFinal) {
    // Avoid flashing partial marker characters like "{{SES" during streaming
    return collapseParagraph(cleaned.replace(/\{\{[^}]*$/g, ''))
  }

  // Fallback if a small model omitted {{SESSOES}}:
  // Place the official block cleanly between the first sentence/paragraph and the closing sentence.
  const paragraphs = cleaned
    .split(/\n+/)
    .map((part) => part.trim())
    .filter(Boolean)

  if (paragraphs.length >= 2) {
    const opening = collapseParagraph(paragraphs[0])
    const closing = stripClosingArtifacts(paragraphs.slice(1).join('\n'), psychologistName)
    return [opening, officialSessionsBlock, closing].filter(Boolean).join('\n')
  }

  return [collapseParagraph(cleaned), officialSessionsBlock].filter(Boolean).join('\n')
}

function getFirstName(fullName) {
  const trimmed = String(fullName || '').trim()
  if (!trimmed) return 'paciente'
  return trimmed.split(/\s+/)[0]
}

function buildHybridMessagesPrompt({
  patientName,
  greeting,
  sessionsCount,
  includeAmount,
  toneId,
  customInstruction,
}) {
  const tone =
    WHATSAPP_TONE_PRESETS.find((item) => item.id === toneId) || WHATSAPP_TONE_PRESETS[0]
  const patientFirstName = getFirstName(patientName)
  const trimmedExtra = String(customInstruction || '').trim()

  const isSingleSession = Number(sessionsCount || 0) === 1

  const systemPrompt = [
    'Você redige mensagens curtas e naturais de WhatsApp em português do Brasil para consultório de psicologia.',
    'Regras estritas:',
    '1. Retorne apenas a mensagem pronta, sem aspas, sem markdown e sem explicações.',
    `2. Escreva EXATAMENTE 3 linhas: linha 1 = saudação e frase curta de abertura; linha 2 = apenas ${SESSIONS_MARKER}; linha 3 = uma frase curta de encerramento cordial.`,
    '3. NÃO coloque linhas em branco entre frases e NÃO assine com nome de psicólogo no final.',
    '4. NÃO escreva datas, horários, quantidades de sessões nem valores em reais — o sistema preencherá tudo no marcador.',
  ].join('\n')

  const userLines = [
    `Paciente: ${patientFirstName}. Saudação: "${greeting}".`,
    `Estilo: ${tone.instruction}`,
    `Número: ${isSingleSession ? 'use singular (da nossa sessão)' : 'use plural (das nossas sessões)'}${
      includeAmount ? ' e considere que o bloco inclui o valor total.' : '.'
    }`,
  ]

  if (trimmedExtra) {
    userLines.push(`Incluir com naturalidade: ${trimmedExtra}`)
  }

  userLines.push(
    'Exemplo exato de formato:',
    isSingleSession
      ? `Olá ${patientFirstName}, ${greeting}! Tudo bem? Segue o resumo da nossa sessão:`
      : `Olá ${patientFirstName}, ${greeting}! Tudo bem? Segue o resumo das nossas sessões:`,
    SESSIONS_MARKER,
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
  promptProgress.value = 0
  generationPhase.value = 'prompting'
  engineStatus.value = 'generating'
  startStageTimer()

  const officialBlock = buildOfficialSessionsBlock({
    startLabel,
    endLabel,
    sessions,
    totalAmount,
    includeAmount,
  })

  const messages = buildHybridMessagesPrompt({
    patientName,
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
      return_progress: true,
      abortSignal: generationAbortController.signal,
      temperature: 0.35,
      top_p: 0.85,
      top_k: 40,
      penalty_repeat: 1.08,
      max_tokens: 110,
      cache_prompt: true,
    })

    for await (const chunk of stream) {
      if (chunk?.prompt_progress?.total > 0) {
        const pct = Math.round(
          (Number(chunk.prompt_progress.processed || 0) / Number(chunk.prompt_progress.total)) *
            100
        )
        promptProgress.value = Math.min(100, Math.max(0, pct))
      }

      const delta = chunk?.choices?.[0]?.delta?.content
      if (delta) {
        if (generationPhase.value !== 'streaming') {
          generationPhase.value = 'streaming'
          promptProgress.value = 100
        }
        rawAccumulated += delta
        generatedChunks += 1
        if (typeof onPartialMessage === 'function') {
          onPartialMessage(
            composeHybridMessage(rawAccumulated, officialBlock, {
              isFinal: false,
              psychologistName,
            })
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

    const finalMessage = composeHybridMessage(rawAccumulated, officialBlock, {
      isFinal: true,
      psychologistName,
    })
    engineStatus.value = 'ready'
    generationPhase.value = 'idle'
    stopStageTimer()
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
    generationPhase.value = 'idle'
    stopStageTimer()

    if (isAborted) {
      if (rawAccumulated.trim()) {
        return {
          message: composeHybridMessage(rawAccumulated, officialBlock, {
            isFinal: true,
            psychologistName,
          }),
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
    stopStageTimer()
  }
}
