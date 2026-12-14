<script setup lang="ts">
import { computed } from 'vue';
import { RouterLink } from 'vue-router';
import { useLab } from '../composables/lab.ts';
import MetricCard from '../components/MetricCard.vue';
const { active, busy, refresh, exportActive } = useLab();
const phases = { Open: 'Abierto', Closing: 'En cierre', Closed: 'Cerrado' };
const metrics = computed(() => {
  const v = active.value;
  if (!v) return [];
  return [
    { label: 'Capital constituido', amount: v.totals.capital },
    { label: 'Desembolsado', amount: v.totals.disbursed },
    { label: 'Devuelto', amount: v.totals.returned },
    { label: 'Disponible', amount: v.totals.remaining },
    { label: 'Demanda pendiente', amount: v.economicDemand },
    { label: 'Exceso histórico', amount: v.historicalExcess },
  ];
});
</script>
<template>
  <div v-if="active">
    <div class="page-head"><div class="min-w-0"><p class="eyebrow">Proyecto / {{ active.info.id }}</p><h1 class="break-anywhere">{{ active.info.label }}</h1><p class="muted mt-2">{{ active.projectId }} · {{ active.profile }}</p></div><span class="pill">{{ phases[active.phase] }}</span></div>
    <section aria-labelledby="financial-title"><h2 id="financial-title" class="mb-3">Estado financiero registrado</h2><div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-3"><MetricCard v-for="m in metrics" :key="m.label" :label="m.label" :amount="m.amount" :unit="active.unitId" /></div></section>
    <div class="grid gap-5 mt-5 xl:grid-cols-2">
      <section class="panel p-5"><h2>Composición del proyecto</h2><dl class="divide-list mt-3"><div class="stat"><dt>Necesidades</dt><dd>{{ active.counts.needs }}</dd></div><div class="stat"><dt>Acuerdos</dt><dd>{{ active.counts.agreements }}</dd></div><div class="stat"><dt>Compromisos</dt><dd>{{ active.counts.commitments }}</dd></div><div class="stat"><dt>Operaciones registradas</dt><dd>{{ active.info.operationCount }}</dd></div></dl></section>
      <section class="panel p-5"><h2>Proyección matemática</h2><p class="muted mt-3">Todavía no se realiza un cálculo de AE desde esta vista. Las asignaciones y su déficit proyectado estarán disponibles en el módulo de simulación.</p><p class="mt-4 text-sm font-medium">Sin datos proyectados inventados.</p></section>
    </div>
    <section class="panel p-5 mt-5"><div class="section-head"><h2>Procedencia y versiones</h2><div class="flex flex-wrap gap-2"><button class="button-secondary" :disabled="busy" @click="refresh()">Actualizar</button><button class="button-primary" :disabled="busy" @click="exportActive()">Exportar JSON</button></div></div><dl class="technical mt-4"><dt>Cabeza del registro</dt><dd>{{ active.info.head }}</dd><dt>Raíz del escenario</dt><dd>{{ active.info.root }}</dd><dt>Instantánea financiera</dt><dd>{{ active.snapshotId }}</dd></dl></section>
  </div>
  <section v-else class="panel p-6"><p class="eyebrow">Resumen financiero</p><h1 class="mt-2">Sin escenario activo</h1><p class="muted my-4">Seleccioná o reconstruí un escenario para consultar su estado.</p><RouterLink class="button-primary" to="/">Ir al laboratorio</RouterLink></section>
</template>
