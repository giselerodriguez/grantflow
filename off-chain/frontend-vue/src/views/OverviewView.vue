<script setup lang="ts">
import { computed } from 'vue';
import { RouterLink } from 'vue-router';
import { useLab } from '../composables/lab.ts';
import MetricCard from '../components/MetricCard.vue';
import { capitalSegments, chartShare, formatAmount } from '../api/contracts.ts';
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
    { label: 'Valoración vigente total', amount: v.budget },
    { label: 'Demanda pendiente', amount: v.economicDemand },
    { label: 'Exceso histórico', amount: v.historicalExcess },
  ];
});
const segments = computed(() => active.value ? capitalSegments(active.value.totals) : { disbursed: 0, returned: 0, remaining: 0 });
</script>
<template>
  <div v-if="active">
    <div class="page-head"><div class="min-w-0"><p class="eyebrow">Proyecto / {{ active.info.id }}</p><h1 class="break-anywhere">{{ active.info.label }}</h1><p class="muted mt-2">{{ active.projectId }} · {{ active.profile }}</p></div><span class="pill">{{ phases[active.phase] }}</span></div>
    <section aria-labelledby="financial-title"><h2 id="financial-title" class="mb-3">Estado financiero registrado</h2><div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-3"><MetricCard v-for="m in metrics" :key="m.label" :label="m.label" :amount="m.amount" :unit="active.unitId" /></div></section>
    <div class="grid gap-5 mt-5 xl:grid-cols-2">
      <section class="panel p-5"><h2>Conservación del capital</h2><p class="muted text-sm mt-1">Importes registrados, no proyecciones.</p>
        <svg viewBox="0 0 1000 36" preserveAspectRatio="none" class="w-full h-7 mt-5" role="img" aria-label="Distribución del capital constituido">
          <rect width="1000" height="36" class="chart-track" />
          <rect :width="segments.disbursed" height="36" class="chart-disbursed" />
          <rect :x="segments.disbursed" :width="segments.returned" height="36" class="chart-returned" />
          <rect :x="segments.disbursed + segments.returned" :width="segments.remaining" height="36" class="chart-remaining" />
        </svg>
        <dl class="divide-list mt-3">
          <div class="stat"><dt><span class="chart-key key-disbursed"></span>Desembolsado</dt><dd class="break-anywhere">{{ formatAmount(active.totals.disbursed, active.unitId) }}</dd></div>
          <div class="stat"><dt><span class="chart-key key-returned"></span>Devuelto</dt><dd class="break-anywhere">{{ formatAmount(active.totals.returned, active.unitId) }}</dd></div>
          <div class="stat"><dt><span class="chart-key key-remaining"></span>Disponible</dt><dd class="break-anywhere">{{ formatAmount(active.totals.remaining, active.unitId) }}</dd></div>
        </dl>
      </section>
      <section class="panel p-5"><h2>Cobertura histórica por necesidad</h2><p class="muted text-sm mt-1">Pagos registrados frente a la valoración vigente. Los excesos no se ocultan en los importes.</p>
        <p v-if="!active.needs.length" class="empty mt-4">No hay necesidades registradas.</p>
        <div v-for="n in active.needs" :key="n.id" class="mt-4">
          <p class="font-medium break-anywhere">{{ n.id }}</p>
          <p class="muted text-xs break-anywhere tabular-nums">{{ formatAmount(n.paid, active.unitId) }} pagados / {{ formatAmount(n.valuation, active.unitId) }}</p>
          <svg viewBox="0 0 1000 24" preserveAspectRatio="none" class="w-full h-3 mt-2" aria-hidden="true"><rect width="1000" height="24" class="chart-track"/><rect :width="chartShare(n.paid, n.valuation)" height="24" class="chart-disbursed"/></svg>
          <p v-if="n.valuation.$bigint === '0'" class="muted text-xs mt-1">Sin base de valoración para calcular cobertura.</p>
          <p v-if="BigInt(n.paid.$bigint) > BigInt(n.valuation.$bigint)" class="text-gf-warning text-xs mt-1">Exceso histórico sobre valoración.</p>
        </div>
      </section>
    </div>
    <div class="grid gap-5 mt-5 xl:grid-cols-2">
      <section class="panel p-5"><h2>Composición del proyecto</h2><dl class="divide-list mt-3"><div class="stat"><dt>Necesidades</dt><dd>{{ active.counts.needs }}</dd></div><div class="stat"><dt>Acuerdos</dt><dd>{{ active.counts.agreements }}</dd></div><div class="stat"><dt>Compromisos</dt><dd>{{ active.counts.commitments }}</dd></div><div class="stat"><dt>Operaciones registradas</dt><dd>{{ active.info.operationCount }}</dd></div></dl></section>
      <section class="panel p-5"><h2>Proyección matemática</h2><p class="muted mt-3">Las asignaciones verificadas y su déficit proyectado se consultan mediante una acción explícita.</p><p class="mt-4 text-sm font-medium">El estado registrado no implica capacidad adicional de gasto.</p><RouterLink to="/simulacion" class="button-primary mt-4">Ir a simulación</RouterLink></section>
    </div>
    <section class="panel p-5 mt-5"><div class="section-head"><h2>Procedencia y versiones</h2><div class="flex flex-wrap gap-2"><button class="button-secondary" :disabled="busy" @click="refresh()">Actualizar</button><button class="button-primary" :disabled="busy" @click="exportActive()">Exportar JSON</button></div></div><dl class="technical mt-4"><dt>Cabeza del registro</dt><dd>{{ active.info.head }}</dd><dt>Raíz del escenario</dt><dd>{{ active.info.root }}</dd><dt>Instantánea financiera</dt><dd>{{ active.snapshotId }}</dd></dl></section>
  </div>
  <section v-else class="panel p-6"><p class="eyebrow">Resumen financiero</p><h1 class="mt-2">Sin escenario activo</h1><p class="muted my-4">Seleccioná o reconstruí un escenario para consultar su estado.</p><RouterLink class="button-primary" to="/">Ir al laboratorio</RouterLink></section>
</template>
