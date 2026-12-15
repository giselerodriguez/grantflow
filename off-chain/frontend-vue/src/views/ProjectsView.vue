<script setup lang="ts">
import { ref, watch } from 'vue';
import { RouterLink } from 'vue-router';
import { useLab } from '../composables/lab.ts';
const { institutional,pageState,page,catalog, active, busy, reconciliation, refresh, select, createExample, importFile, exportActive, forkActive, removeActive } = useLab();
const id = ref('base'), label = ref('Proyecto de extensión'), digest = ref('');
const file = ref<File | null>(null);
const branchId = ref('alternativa'), branchLabel = ref('Alternativa'), confirmRemove = ref(false);
watch(() => [active.value?.info.id, active.value?.info.head], () => { confirmRemove.value = false; });
function remove() { if (confirmRemove.value) { confirmRemove.value = false; void removeActive(); } }
function chooseFile(event: Event) { file.value = (event.target as HTMLInputElement).files?.[0] ?? null; }
function restore() { if (file.value) void importFile(file.value, digest.value); }
</script>
<template>
  <div class="page-head">
    <div><p class="eyebrow">Laboratorio / Proyectos</p><h1>Escenarios presupuestarios</h1><p class="muted mt-2">Cooperar no significa renunciar a la autonomía.</p></div>
    <div class="flex flex-wrap gap-2"><RouterLink class="button-primary" to="/nuevo-proyecto">Crear proyecto propio</RouterLink><button class="button-secondary" :disabled="busy" @click="refresh()">Actualizar catálogo</button></div>
  </div>
  <section class="panel p-5 mb-5">
    <div class="section-head"><div><h2>Catálogo de escenarios</h2><p class="muted text-sm mt-1">{{ catalog.length }} {{ institutional ? 'escenarios en esta página' : 'de 16 espacios temporales' }}</p></div><button class="button-secondary" :disabled="busy || !active" @click="exportActive()">Exportar activo</button></div>
    <div v-if="catalog.length" class="mt-4 divide-list">
      <div v-for="item in catalog" :key="item.id" class="py-4 flex flex-wrap items-center justify-between gap-3">
        <div class="min-w-0"><p class="font-semibold break-anywhere">{{ item.label }}</p><p class="muted text-xs mt-1 break-anywhere">{{ item.id }} · {{ item.operationCount }} operaciones</p><p v-if="item.parent" class="muted text-xs mt-1 break-anywhere">Rama de {{ item.parent.id }} · {{ item.parent.operationCount }} operaciones compartidas al bifurcar</p></div>
        <div class="flex items-center gap-2"><span v-if="active?.info.id === item.id" class="pill">Activo</span><button v-else class="button-secondary" :disabled="busy" @click="select(item.id)">Seleccionar</button><RouterLink v-if="active?.info.id === item.id" class="button-primary" to="/resumen">Ver resumen</RouterLink></div>
      </div>
    </div>
    <p v-else class="empty mt-4">No hay escenarios en esta página. Creá un proyecto propio, un ejemplo o reconstruí un archivo existente.</p>
    <div v-if="institutional" class="flex gap-3 mt-4"><button class="button-secondary" :disabled="busy||!pageState.previous" @click="page('previous')">Anterior</button><button class="button-secondary" :disabled="busy||!pageState.next" @click="page('next')">Siguiente</button></div>
  </section>
  <section v-if="active" class="panel p-5 mb-5">
    <div class="section-head"><div><h2>Administrar escenario activo</h2><p class="muted text-sm mt-1 break-anywhere">{{ active.info.label }} · {{ active.info.id }}</p></div></div>
    <div class="grid gap-5 mt-4 xl:grid-cols-2">
      <form class="grid gap-3" @submit.prevent="forkActive(branchId, branchLabel)">
        <p class="text-sm font-medium">Crear una alternativa independiente</p>
        <p class="muted text-xs">Conserva las operaciones previas. No modifica el origen ni duplica fondos reales.</p>
        <div><label class="field-label" for="branch-id">Identificador de la rama</label><input id="branch-id" v-model="branchId" class="field w-full" required maxlength="128" :disabled="busy" /></div>
        <div><label class="field-label" for="branch-name">Nombre de la rama</label><input id="branch-name" v-model="branchLabel" class="field w-full" required maxlength="128" :disabled="busy" /></div>
        <button class="button-primary justify-self-start" type="submit" :disabled="busy || !!reconciliation || (!institutional && catalog.length >= 16)">Bifurcar escenario</button>
      </form>
      <div class="grid gap-3 content-start">
        <p class="text-sm font-medium">Retirar del catálogo</p>
        <p class="muted text-sm">{{ institutional ? 'El retiro es irreversible y conserva historial e identidad reservada.' : 'Exportá el escenario si querés conservarlo.' }} Quitar una rama no recupera capital ni cierra el proyecto.</p>
        <button class="button-secondary justify-self-start" :disabled="busy" @click="exportActive()">Exportar antes de retirar</button>
        <label class="flex items-start gap-2 text-sm"><input v-model="confirmRemove" type="checkbox" class="mt-1" :disabled="busy" />Confirmo que quiero quitar este escenario del catálogo.</label>
        <button class="button-secondary justify-self-start" :disabled="busy || !!reconciliation || !confirmRemove" @click="remove">Quitar escenario</button>
      </div>
    </div>
  </section>
  <div class="grid gap-5 xl:grid-cols-2">
    <section class="panel p-5"><h2>Crear ejemplo hipotético</h2><p class="muted text-sm mt-2">Usa la definición del servidor. No constituye fondos ni aplica operaciones.</p>
      <form class="grid gap-3 mt-4" @submit.prevent="createExample(id, label)">
        <div><label class="field-label" for="new-id">Identificador</label><input id="new-id" v-model="id" class="field w-full" required maxlength="128" :disabled="busy" /></div>
        <div><label class="field-label" for="new-label">Nombre del escenario</label><input id="new-label" v-model="label" class="field w-full" required maxlength="128" :disabled="busy" /></div>
        <button class="button-primary justify-self-start" :disabled="busy || !!reconciliation" type="submit">Crear ejemplo</button>
      </form>
    </section>
    <section class="panel p-5"><h2>Reconstruir escenario</h2><p class="muted text-sm mt-2">El laboratorio verifica las versiones, la huella y cada operación del archivo.</p>
      <form class="grid gap-3 mt-4" @submit.prevent="restore">
        <div><label class="field-label" for="archive">Archivo JSON (hasta 16 MiB)</label><input id="archive" class="field w-full" type="file" accept=".json,application/json" :disabled="busy" @change="chooseFile" /></div>
        <div><label class="field-label" for="digest">Huella lógica esperada (opcional)</label><input id="digest" v-model="digest" class="field w-full mono" maxlength="64" :disabled="busy" /></div>
        <button class="button-primary justify-self-start" type="submit" :disabled="busy || !!reconciliation || !file">Reconstruir</button>
      </form>
    </section>
  </div>
</template>
