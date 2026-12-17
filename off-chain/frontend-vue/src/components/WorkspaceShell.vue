<script setup lang="ts">
import { RouterLink } from 'vue-router';
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
const props=withDefaults(defineProps<{mode:string;navKey:string;busy?:boolean;navigation?:boolean;home?:boolean}>(),{navigation:true,busy:false,home:false});
const dark = ref(window.matchMedia('(prefers-color-scheme: dark)').matches);
watch(dark, v => document.documentElement.classList.toggle('dark', v), { immediate: true });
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
  if (!mobile.value || event.button !== 0 || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey || !(event.target instanceof Element) || !event.target.closest('a,button:not(:disabled)')) return;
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
watch(() => props.navKey, async () => { closeMenu(false); await nextTick(); skip(); });
onMounted(() => { mobileQuery.addEventListener('change', resizeMenu); });
onBeforeUnmount(() => { mobileQuery.removeEventListener('change', resizeMenu); closeMenu(false); });
</script>
<template>
  <a href="#contenido" class="skip-link" @click.prevent="skip">Ir al contenido</a>
  <header class="topbar flex items-center justify-between gap-3 px-5">
    <div class="flex items-center gap-2 min-w-0">
      <button v-if="mobile && navigation!==false" ref="menuButton" class="menu-toggle" type="button" aria-label="Abrir menú de navegación" aria-haspopup="dialog" aria-controls="workspace-navigation" :aria-expanded="menuOpen" @click="openMenu">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
      </button>
    <component :is="home?RouterLink:'div'" v-bind="home?{to:'/','aria-label':'GrantFlow, inicio'}:{}" class="flex items-center gap-3 brand">
      <svg width="30" height="30" viewBox="0 0 32 32" fill="none" aria-hidden="true"><rect x="1" y="1" width="30" height="30" rx="8" stroke="currentColor"/><path d="M8 9h16M8 16h10M8 23h16M20 13l4 3-4 3" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
      <span>GrantFlow</span>
    </component>
    </div>
    <div class="topbar-actions flex items-center gap-3 flex-wrap justify-end">
      <span class="mode-label">{{mode}}</span><slot name="actions"/>
      <button class="theme-button" type="button" :aria-pressed="dark" @click="dark = !dark">{{ dark ? 'Tema claro' : 'Tema oscuro' }}</button>
    </div>
  </header>
  <div :class="navigation!==false?'app-grid':''">
    <component v-if="navigation!==false" :is="mobile ? 'dialog' : 'aside'" id="workspace-navigation" ref="drawer" class="sidebar" :class="mobile ? 'mobile-drawer' : 'p-4'" :aria-labelledby="mobile ? 'drawer-title' : undefined" @cancel="cancelMenu" @close="syncMenu" @click="backdropClick">
      <div :class="mobile ? 'drawer-inner' : undefined">
      <div class="drawer-heading">
        <p id="drawer-title" class="eyebrow">Espacio de trabajo</p>
        <button v-if="mobile" class="drawer-close" type="button" aria-label="Cerrar menú de navegación" autofocus @click="closeMenu()">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
        </button>
      </div>
      <slot name="selector"/>
      <nav aria-label="Navegación principal" class="flex flex-col gap-1" @click="navigateMenu"><slot name="navigation"/></nav>
      <slot name="sidebar-footer"/>
      </div>
    </component>
    <main id="contenido" tabindex="-1" class="content p-4 md:p-8" :aria-busy="busy">
      <slot/>
    </main>
  </div>
</template>
