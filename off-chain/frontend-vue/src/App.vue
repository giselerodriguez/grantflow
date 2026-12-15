<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { RouterLink, RouterView, useRoute } from 'vue-router';
import { useLab } from './composables/lab.ts';
const { institutional,pendingKey,recoveryResult,receiptAbsent,reconcileDurable,catalog, active, busy, error, notice, refresh, select, reconciliation, refreshedAfterWrite, acknowledgeReconciliation } = useLab();
const dark = ref(window.matchMedia('(prefers-color-scheme: dark)').matches);
watch(dark, v => document.documentElement.classList.toggle('dark', v), { immediate: true });
function choose(event: Event) { void select((event.target as HTMLSelectElement).value); }
function skip() { document.getElementById('contenido')?.focus(); }
// Un único menú y selector: cambia el contenedor, no el estado del laboratorio.
const mobileQuery = window.matchMedia('(max-width: 800px)');
const mobile = ref(mobileQuery.matches);
const menuOpen = ref(false);
const drawer = ref<HTMLElement | null>(null);
const menuButton = ref<HTMLButtonElement | null>(null);
function openMenu() {
  if (!mobile.value || !(drawer.value instanceof HTMLDialogElement) || drawer.value.open) return;
  drawer.value.showModal();
  menuOpen.value = true;
}
function closeMenu(restoreFocus = true) {
  const panel = drawer.value;
  if (!(panel instanceof HTMLDialogElement) || !panel.open) return;
  panel.close();
  menuOpen.value = false;
  if (restoreFocus) menuButton.value?.focus();
}
function syncMenu(event: Event) {
  if (event.currentTarget === drawer.value && drawer.value instanceof HTMLDialogElement) {
    menuOpen.value = drawer.value.open;
  }
}
function cancelMenu(event: Event) { event.preventDefault(); closeMenu(); }
function backdropClick(event: MouseEvent) {
  if (event.target !== drawer.value || !(drawer.value instanceof HTMLDialogElement)) return;
  const rect = drawer.value.getBoundingClientRect();
  if (event.clientX < rect.left || event.clientX >= rect.right || event.clientY < rect.top || event.clientY >= rect.bottom) closeMenu();
}
function navigateMenu(event: MouseEvent) {
  // También cierra al volver a elegir la ruta activa; no intercepta enlaces modificados.
  if (!mobile.value || event.button !== 0 || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey || !(event.target instanceof Element) || !event.target.closest('a')) return;
  closeMenu(false);
  void nextTick().then(skip);
}
function resizeMenu(event: MediaQueryListEvent) {
  const focusInside = drawer.value?.contains(document.activeElement);
  const focusOnTrigger = document.activeElement === menuButton.value;
  closeMenu(false);
  mobile.value = event.matches;
  if (focusInside || focusOnTrigger) void nextTick().then(() => { if (mobile.value) menuButton.value?.focus(); else skip(); });
}
const route = useRoute();
watch(() => route.path, async () => { closeMenu(false); await nextTick(); skip(); });
onMounted(() => { mobileQuery.addEventListener('change', resizeMenu); void refresh(); });
onBeforeUnmount(() => { mobileQuery.removeEventListener('change', resizeMenu); closeMenu(false); });
</script>
<template>
  <a href="#contenido" class="skip-link" @click.prevent="skip">Ir al contenido</a>
  <header class="topbar flex items-center justify-between gap-3 px-5">
    <div class="flex items-center gap-2 min-w-0">
      <button v-if="mobile" ref="menuButton" class="menu-toggle" type="button" aria-label="Abrir menú de navegación" aria-haspopup="dialog" aria-controls="workspace-navigation" :aria-expanded="menuOpen" @click="openMenu">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
      </button>
    <RouterLink to="/" class="flex items-center gap-3 brand" aria-label="GrantFlow, inicio">
      <svg width="30" height="30" viewBox="0 0 32 32" fill="none" aria-hidden="true"><rect x="1" y="1" width="30" height="30" rx="8" stroke="currentColor"/><path d="M8 9h16M8 16h10M8 23h16M20 13l4 3-4 3" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
      <span>GrantFlow</span>
    </RouterLink>
    </div>
    <div class="topbar-actions flex items-center gap-3 flex-wrap justify-end">
      <span class="mode-label">Hipotético · {{ institutional ? 'institucional' : 'nominal' }}</span>
      <button class="theme-button" type="button" :aria-pressed="dark" @click="dark = !dark">{{ dark ? 'Tema claro' : 'Tema oscuro' }}</button>
    </div>
  </header>
  <div class="app-grid">
    <component :is="mobile ? 'dialog' : 'aside'" id="workspace-navigation" ref="drawer" class="sidebar" :class="mobile ? 'mobile-drawer' : 'p-4'" :aria-labelledby="mobile ? 'drawer-title' : undefined" @cancel="cancelMenu" @close="syncMenu" @click="backdropClick">
      <div :class="mobile ? 'drawer-inner' : undefined">
      <div class="drawer-heading">
        <p id="drawer-title" class="eyebrow">Espacio de trabajo</p>
        <button v-if="mobile" class="drawer-close" type="button" aria-label="Cerrar menú de navegación" autofocus @click="closeMenu()">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
        </button>
      </div>
      <label for="scenario-select" class="field-label">Escenario activo</label>
      <select id="scenario-select" class="field w-full mb-3" :value="active?.info.id ?? ''" :disabled="busy || !catalog.length" @change="choose">
        <option value="" disabled>Seleccioná un escenario</option>
        <option v-if="active && !catalog.some(i=>i.id===active?.info.id)" :value="active.info.id">{{ active.info.label }} (fuera de página)</option>
        <option v-for="item in catalog" :key="item.id" :value="item.id">{{ item.label }} ({{ item.id }})</option>
      </select>
      <nav aria-label="Navegación principal" class="flex flex-col gap-1" @click="navigateMenu">
        <RouterLink class="nav-item" to="/">Laboratorio de proyectos</RouterLink>
        <RouterLink class="nav-item" to="/resumen">Resumen financiero</RouterLink>
        <RouterLink class="nav-item" to="/participantes">Participantes</RouterLink>
        <RouterLink class="nav-item" to="/necesidades">Necesidades</RouterLink>
        <RouterLink class="nav-item" to="/acuerdos">Acuerdos</RouterLink>
        <RouterLink class="nav-item" to="/compromisos">Compromisos</RouterLink>
        <RouterLink class="nav-item" to="/simulacion">Simulación</RouterLink>
        <RouterLink class="nav-item" to="/comparacion">Comparación</RouterLink>
        <RouterLink class="nav-item" to="/historial">Historial</RouterLink>
        <RouterLink class="nav-item" to="/cierre">Recuperación y cierre</RouterLink>
      </nav>
      <p class="text-xs muted mt-7">{{ institutional ? 'Catálogo durable · Workspace autorizado' : 'Catálogo temporal · Exportá los escenarios antes de apagar el servidor.' }}</p>
      <p class="text-xs muted mt-3">{{ institutional ? 'CORE-08F2 · Laboratorio' : 'CORE-07B6B · Aceptación local' }}</p>
      </div>
    </component>
    <main id="contenido" tabindex="-1" class="content p-4 md:p-8" :aria-busy="busy">
      <section v-if="reconciliation" class="notice notice-error mb-4" aria-labelledby="reconciliation-title">
        <h2 id="reconciliation-title">Reconciliación requerida</h2>
        <p role="alert" class="mt-2">{{ reconciliation }}</p>
        <p v-if="!pendingKey" class="mt-2 text-sm">Las escrituras están bloqueadas. Podés consultar el catálogo, el resumen y el historial para comprobar qué sucedió. No reenvíes el comando anterior.</p>
        <p v-if="pendingKey" class="mt-2 text-sm">Consultá el acuse con la clave original. No se creará otra solicitud. La ausencia de acuse no demuestra rollback.</p>
        <div v-if="pendingKey" class="flex flex-wrap gap-2 mt-3"><button class="button-secondary" :disabled="busy" @click="reconcileDurable()">Consultar acuse</button><button v-if="receiptAbsent" class="button-secondary" :disabled="busy" @click="reconcileDurable(true)">Reenviar explícitamente la solicitud exacta</button></div>
        <div v-else class="flex flex-wrap gap-2 mt-3">
          <button type="button" class="button-secondary" :disabled="busy" @click="refresh()">Actualizar para reconciliar</button>
          <button type="button" class="button-secondary" :disabled="busy || !refreshedAfterWrite" @click="acknowledgeReconciliation()">Revisé el estado y reconozco el resultado</button>
        </div>
      </section>
      <pre v-if="recoveryResult" class="technical-json mb-4" role="status">{{ recoveryResult }}</pre>
      <div v-if="error && error!==reconciliation" role="alert" class="notice notice-error mb-4">{{ error }}</div>
      <div v-else-if="notice" role="status" class="notice mb-4">{{ notice }}</div>
      <p v-if="busy" role="status" class="muted text-sm mb-3">Consultando el laboratorio…</p>
      <RouterView />
    </main>
  </div>
</template>
