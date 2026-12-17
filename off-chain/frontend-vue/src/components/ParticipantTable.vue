<script setup lang="ts">
import { computed, ref } from 'vue';
import type { Participant } from '../api/contracts.ts';
const props=defineProps<{participants:Participant[]}>();
const query=ref('');
const filtered=computed(()=>{const term=query.value.trim().toLocaleLowerCase('es-AR');return props.participants.filter(p=>!term||p.id.toLocaleLowerCase('es-AR').includes(term)||p.roles.some(r=>r.role.toLocaleLowerCase('es-AR').includes(term)||r.scopes.some(s=>s.toLocaleLowerCase('es-AR').includes(term))));});
</script>
<template>
  <section class="panel p-5">
      <div class="section-head"><div><h2>Relaciones económicas registradas</h2><p class="muted text-sm mt-1">Una identidad puede asumir varios roles, cada uno con su ámbito.</p></div><div><label class="field-label" for="participant-filter">Buscar por identidad, rol o ámbito</label><input id="participant-filter" v-model="query" class="field w-full" maxlength="128" /></div></div>
      <div v-if="filtered.length" class="overflow-x-auto mt-4" tabindex="0" role="region" aria-label="Participantes del proyecto">
        <table class="participant-table"><thead><tr><th scope="col">Identidad</th><th scope="col">Rol y ámbito registrado</th></tr></thead><tbody>
          <tr v-for="p in filtered" :key="p.id"><th scope="row" class="mono break-anywhere">{{ p.id }}</th><td><div v-for="r in p.roles" :key="r.role" class="mb-3 last:mb-0"><span class="pill">{{ r.role }}</span><p class="muted text-xs mt-1 break-anywhere">{{ r.scopes.join(' · ') }}</p></div></td></tr>
        </tbody></table>
      </div>
      <p v-else class="empty mt-4">No hay identidades que coincidan con la búsqueda.</p>
      <p class="muted text-xs mt-4">Esta vista no es un padrón institucional ni una lista completa de facultades. No infiere identidades jurídicas, autoridad efectiva ni vigencia de consentimientos. Sólo proyecta los roles visibles de acuerdos, necesidades y compromisos.</p>
  </section>
</template>
