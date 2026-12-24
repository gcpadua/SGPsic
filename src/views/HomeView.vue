<script setup>
import { computed } from 'vue'
import { psychologistName } from '../services/database'
import DashboardView from './DashboardView.vue'
import WelcomeView from './WelcomeView.vue'

const hasPsychologist = computed(() => Boolean(psychologistName.value))
</script>

<template>
  <DashboardView v-if="hasPsychologist" />
  <WelcomeView v-else />
</template>
