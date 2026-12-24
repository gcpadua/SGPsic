<script setup>
import { computed, onBeforeUnmount, onMounted } from 'vue'
import { isSyncing } from '../services/googleDrive'
import {
  dismissUpdateBanner,
  isUpdateAvailable,
  isUpdateDismissed,
  reloadToLatestVersion,
  startVersionPolling,
} from '../services/versionCheck'

let stopPolling = null

const isVisible = computed(() => isUpdateAvailable.value && !isUpdateDismissed.value)

function handleUpdateNow() {
  if (isSyncing.value) return
  reloadToLatestVersion()
}

onMounted(() => {
  stopPolling = startVersionPolling()
})

onBeforeUnmount(() => {
  if (typeof stopPolling === 'function') {
    stopPolling()
  }
})
</script>

<template>
  <div
    v-if="isVisible"
    class="app-update-banner"
    role="status"
    aria-live="polite"
  >
    <div class="app-update-icon">
      <span class="material-symbols-outlined">system_update</span>
    </div>
    <div class="app-update-text">
      <strong>Nova versão do SGPsic disponível</strong>
      <small>
        {{
          isSyncing
            ? 'Aguarde a sincronização com o Google Drive finalizar para atualizar.'
            : 'Atualize a página para carregar as novidades e correções.'
        }}
      </small>
    </div>
    <div class="app-update-actions">
      <button type="button" class="btn-ghost btn-sm" @click="dismissUpdateBanner">
        Depois
      </button>
      <button
        type="button"
        class="btn-primary btn-sm"
        :disabled="isSyncing"
        @click="handleUpdateNow"
      >
        <span class="material-symbols-outlined" style="font-size: 16px">refresh</span>
        Atualizar agora
      </button>
    </div>
  </div>
</template>
