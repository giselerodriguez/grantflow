<script setup lang="ts">
import { ref } from 'vue';
import { RouterLink } from 'vue-router';
import { useLab } from '../composables/lab.ts';
const { catalog, active, busy, refresh, select, createExample, importFile, exportActive } = useLab();
const id = ref('base'), label = ref('Proyecto de extensión'), digest = ref('');
const file = ref<File | null>(null);
function chooseFile(event: Event) { file.value = (event.target as HTMLInputElement).files?.[0] ?? null; }
function restore() { if (file.value) void importFile(file.value, digest.value); }
</script>
<template>
  <div class="page-head">
    <div><p class="eyebrow">Laboratorio / Proyectos</p><h1>Escenarios presupuestarios</h1><p class="muted mt-2">Cooperar no significa renunciar a la autonomía.</p></div>
    <button class="button-secondary" :disabled="busy" @click="refresh()">Actualizar catálogo</button>
  </div>
  <section class="panel p-5 mb-5">
    <div class="section-head"><div><h2>Catálogo de escenarios</h2><p class="muted text-sm mt-1">{{ catalog.length }} de 16 espacios temporales</p></div><button class="button-secondary" :disabled="busy || !active" @click="exportActive()">Exportar activo</button></div>
    <div v-if="catalog.length" class="mt-4 divide-list">
      <div v-for="item in catalog" :key="item.id" class="py-4 flex flex-wrap items-center justify-between gap-3">
        <div class="min-w-0"><p class="font-semibold break-anywhere">{{ item.label }}</p><p class="muted text-xs mt-1 break-anywhere">{{ item.id }} · {{ item.operationCount }} operaciones</p></div>
        <div class="flex items-center gap-2"><span v-if="active?.info.id === item.id" class="pill">Activo</span><button v-else class="button-secondary" :disabled="busy" @click="select(item.id)">Seleccionar</button><RouterLink v-if="active?.info.id === item.id" class="button-primary" to="/resumen">Ver resumen</RouterLink></div>
      </div>
    </div>
    <p v-else class="empty mt-4">Todavía no hay escenarios en este proceso. Creá un ejemplo o reconstruí un archivo existente.</p>
  </section>
  <div class="grid gap-5 xl:grid-cols-2">
    <section class="panel p-5"><h2>Crear ejemplo hipotético</h2><p class="muted text-sm mt-2">Usa la definición del servidor. No constituye fondos ni aplica operaciones.</p>
      <form class="grid gap-3 mt-4" @submit.prevent="createExample(id, label)">
        <div><label class="field-label" for="new-id">Identificador</label><input id="new-id" v-model="id" class="field w-full" required maxlength="128" :disabled="busy" /></div>
        <div><label class="field-label" for="new-label">Nombre del escenario</label><input id="new-label" v-model="label" class="field w-full" required maxlength="128" :disabled="busy" /></div>
        <button class="button-primary justify-self-start" :disabled="busy" type="submit">Crear ejemplo</button>
      </form>
    </section>
    <section class="panel p-5"><h2>Reconstruir escenario</h2><p class="muted text-sm mt-2">El laboratorio verifica las versiones, la huella y cada operación del archivo.</p>
      <form class="grid gap-3 mt-4" @submit.prevent="restore">
        <div><label class="field-label" for="archive">Archivo JSON (hasta 16 MiB)</label><input id="archive" class="field w-full" type="file" accept=".json,application/json" :disabled="busy" @change="chooseFile" /></div>
        <div><label class="field-label" for="digest">Huella lógica esperada (opcional)</label><input id="digest" v-model="digest" class="field w-full mono" maxlength="64" :disabled="busy" /></div>
        <button class="button-primary justify-self-start" type="submit" :disabled="busy || !file">Reconstruir</button>
      </form>
    </section>
  </div>
</template>
