<script setup lang="ts">
import ParticipantTable from '../components/ParticipantTable.vue';
import { RouterLink } from 'vue-router';
import { useLab } from '../composables/lab.ts';
const { active } = useLab();
</script>
<template>
  <div v-if="active">
    <div class="page-head"><div class="min-w-0"><p class="eyebrow">Proyecto / {{ active.info.id }}</p><h1>Participantes</h1><p class="muted mt-2">Identidades y roles derivados de los acuerdos, necesidades y compromisos de la instantánea.</p></div><span class="pill">{{ active.participants.length }} identidades</span></div>
    <ParticipantTable :participants="active.participants" />
  </div>
  <section v-else class="panel p-6"><h1>Sin escenario activo</h1><p class="muted my-4">Seleccioná un escenario para consultar sus participantes.</p><RouterLink class="button-primary" to="/">Ir al laboratorio</RouterLink></section>
</template>
