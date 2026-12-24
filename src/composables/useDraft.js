import { isRef, watch } from 'vue'

function toRawForm(source) {
  return JSON.parse(JSON.stringify(source))
}

export function hasDraft(key) {
  return Boolean(localStorage.getItem(key))
}

export function useDraft(key, state) {
  const saved = localStorage.getItem(key)

  if (saved) {
    const parsed = JSON.parse(saved)
    if (isRef(state)) {
      state.value = { ...state.value, ...parsed }
    } else {
      Object.assign(state, parsed)
    }
  }

  watch(
    state,
    (value) => {
      const raw = isRef(state) ? value : toRawForm(value)
      localStorage.setItem(key, JSON.stringify(toRawForm(raw)))
    },
    { deep: true }
  )
}

export function clearDraft(key) {
  localStorage.removeItem(key)
}
