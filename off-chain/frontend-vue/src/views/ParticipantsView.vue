<script setup lang="ts">
import { computed, ref } from 'vue';
import { RouterLink } from 'vue-router';
import { useLab } from '../composables/lab.ts';
const { active } = useLab();
const query = ref('');
const filtered = computed(() => {
  const term = query.value.trim().toLocaleLowerCase('es-AR');
  return (active.value?.participants ?? []).filter(p => !term || p.id.toLocaleLowerCase('es-AR').includes(term) || p.roles.some(r => r.role.toLocaleLowerCase('es-AR').includes(term) || r.scopes.some(s => s.toLocaleLowerCase('es-AR').includes(term))));
});
</script>
<template>
  <div v-if="active">
    <div class="page-head"><div class="min-w-0"><p class="eyebrow">Proyecto / {{ active.info.id }}</p><h1>Participantes</h1><p class="muted mt-2">Identidades y roles derivados de los acuerdos, necesidades y compromisos de la instantánea.</p></div><span class="pill">{{ active.participants.length }} identidades</span></div>
    <section class="panel p-5">
      <div class="section-head"><div><h2>Relaciones económicas registradas</h2><p class="muted text-sm mt-1">Una identidad puede asumir varios roles, cada uno con su ámbito.</p></div><div><label class="field-label" for="participant-filter">Buscar por identidad, rol o ámbito</label><input id="participant-filter" v-model="query" class="field w-full" maxlength="128" /></div></div>
      <div v-if="filtered.length" class="overflow-x-auto mt-4" tabindex="0" role="region" aria-label="Participantes del proyecto">
        <table class="participant-table"><thead><tr><th scope="col">Identidad</th><th scope="col">Rol y ámbito registrado</th></tr></thead><tbody>
          <tr v-for="p in filtered" :key="p.id"><th scope="row" class="mono break-anywhere">{{ p.id }}</th><td><div v-for="r in p.roles" :key="r.role" class="mb-3 last:mb-0"><span class="pill">{{ r.role }}</span><p class="muted text-xs mt-1 break-anywhere">{{ r.scopes.join(' · ') }}</p></div></td></tr>
        </tbody></table>
      </div>
      <p v-else class="empty mt-4">No hay identidades que coincidan con la búsqueda.</p>
      <p class="muted text-xs mt-4">Esta vista no es un padrón institucional ni una lista completa de facultades. No infiere identidades jurídicas, autoridad efectiva ni vigencia de consentimientos; las políticas privadas de revisión y cierre no se exponen en la instantánea de lectura.</p>
    </section>
  </div>
  <section v-else class="panel p-6"><h1>Sin escenario activo</h1><p class="muted my-4">Seleccioná un escenario para consultar sus participantes.</p><RouterLink class="button-primary" to="/">Ir al laboratorio</RouterLink></section>
</template>
