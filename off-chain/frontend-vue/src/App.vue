<script setup lang="ts">
import { onMounted, ref, watch } from 'vue';
import { RouterLink, RouterView } from 'vue-router';
import { useLab } from './composables/lab.ts';
const { catalog, active, busy, error, notice, refresh, select } = useLab();
const dark = ref(window.matchMedia('(prefers-color-scheme: dark)').matches);
watch(dark, v => document.documentElement.classList.toggle('dark', v), { immediate: true });
const pending = ['Comparación', 'Historial', 'Recuperación y cierre'];
function choose(event: Event) { void select((event.target as HTMLSelectElement).value); }
function skip() { document.getElementById('contenido')?.focus(); }
onMounted(refresh);
</script>
<template>
  <a href="#contenido" class="skip-link" @click.prevent="skip">Ir al contenido</a>
  <header class="topbar flex items-center justify-between gap-3 px-5">
    <RouterLink to="/" class="flex items-center gap-3 brand" aria-label="GrantFlow, inicio">
      <svg width="30" height="30" viewBox="0 0 32 32" fill="none" aria-hidden="true"><rect x="1" y="1" width="30" height="30" rx="8" stroke="currentColor"/><path d="M8 9h16M8 16h10M8 23h16M20 13l4 3-4 3" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
      <span>GrantFlow</span>
    </RouterLink>
    <div class="flex items-center gap-3 flex-wrap justify-end">
      <span class="mode-label">Hipotético · nominal</span>
      <button class="theme-button" type="button" :aria-pressed="dark" @click="dark = !dark">{{ dark ? 'Tema claro' : 'Tema oscuro' }}</button>
    </div>
  </header>
  <div class="app-grid">
    <aside class="sidebar p-4">
      <p class="eyebrow mb-3">Espacio de trabajo</p>
      <label for="scenario-select" class="field-label">Escenario activo</label>
      <select id="scenario-select" class="field w-full mb-3" :value="active?.info.id ?? ''" :disabled="busy || !catalog.length" @change="choose">
        <option value="" disabled>Seleccioná un escenario</option>
        <option v-for="item in catalog" :key="item.id" :value="item.id">{{ item.label }} ({{ item.id }})</option>
      </select>
      <nav aria-label="Navegación principal" class="flex flex-col gap-1">
        <RouterLink class="nav-item" to="/">Laboratorio de proyectos</RouterLink>
        <RouterLink class="nav-item" to="/resumen">Resumen financiero</RouterLink>
        <RouterLink class="nav-item" to="/participantes">Participantes</RouterLink>
        <RouterLink class="nav-item" to="/necesidades">Necesidades</RouterLink>
        <RouterLink class="nav-item" to="/acuerdos">Acuerdos</RouterLink>
        <RouterLink class="nav-item" to="/compromisos">Compromisos</RouterLink>
        <RouterLink class="nav-item" to="/simulacion">Simulación</RouterLink>
        <p class="eyebrow mt-5 mb-1">Próximos incrementos</p>
        <span v-for="item in pending" :key="item" class="nav-item nav-pending" aria-disabled="true">{{ item }}</span>
      </nav>
      <p class="text-xs muted mt-7">Catálogo temporal · Exportá los escenarios antes de apagar el servidor.</p>
      <p class="text-xs muted mt-3">CORE-07B4 · Simulación y liquidaciones</p>
    </aside>
    <main id="contenido" tabindex="-1" class="content p-4 md:p-8" :aria-busy="busy">
      <div v-if="error" role="alert" class="notice notice-error mb-4">{{ error }}</div>
      <div v-else-if="notice" role="status" class="notice mb-4">{{ notice }}</div>
      <p v-if="busy" role="status" class="muted text-sm mb-3">Consultando el laboratorio…</p>
      <RouterView />
    </main>
  </div>
</template>
