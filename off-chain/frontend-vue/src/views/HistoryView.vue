<script setup lang="ts">
import {computed,ref,shallowRef,watch} from 'vue';
import {RouterLink} from 'vue-router';
import {useLab} from '../composables/lab.ts';
import type {History} from '../api/lifecycle.ts';
const {active,busy,history}=useLab();
const result=shallowRef<History|null>(null),filter=ref(''),page=ref(0),selected=ref<number|null>(null);
const names:Record<string,string>={CommitFunds:'Constitución de compromiso',Settlement:'Liquidación',Revision:'Revisión financiera',BeginClosing:'Inicio de cierre',RetireCommitment:'Retiro de compromiso',FinishClosing:'Cierre definitivo'};
const filtered=computed(()=>result.value?.entries.filter(e=>!filter.value||e.kind===filter.value)??[]);
const visible=computed(()=>filtered.value.slice(page.value*50,(page.value+1)*50));
const entry=computed(()=>result.value?.entries.find(e=>e.index===selected.value));
watch(active,()=>{result.value=null;filter.value='';page.value=0;selected.value=null;},{flush:'sync'});
watch(filter,()=>{page.value=0;selected.value=null;},{flush:'sync'});
async function load(){const v=active.value;if(!v||busy.value)return;result.value=null;page.value=0;selected.value=null;const r=await history(v);if(r&&active.value===v)result.value=r;}
function download(){const r=result.value,v=active.value;if(!r||!v)return;const url=URL.createObjectURL(new Blob([r.archive],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download=`${v.info.id}.json`;a.click();window.setTimeout(()=>URL.revokeObjectURL(url),1000);}
</script>
<template>
  <div v-if="active">
    <div class="page-head"><div><p class="eyebrow">Proyecto / {{ active.info.id }}</p><h1>Historial y trazabilidad</h1><p class="muted mt-2">Registro de operaciones e hipótesis, no constancia de transacciones reales.</p></div><button class="button-primary" :disabled="busy" @click="load">Consultar historial</button></div>
    <section class="panel p-5"><h2>Identidad del escenario</h2><dl class="technical mt-3"><dt>Raíz</dt><dd>{{ active.info.root }}</dd><dt>Cabeza observada</dt><dd>{{ active.info.head }}</dd><dt>Operaciones registradas</dt><dd>{{ active.info.operationCount }}</dd><dt v-if="active.info.parent">Rama de origen</dt><dd v-if="active.info.parent">{{ active.info.parent.id }} · {{ active.info.parent.operationCount }} operaciones</dd></dl><p v-if="!result" class="empty">Consultá el historial para obtener el archivo completo (hasta 16 MiB) y comprobar sus huellas. No se descarga automáticamente.</p></section>
    <section v-if="result" class="panel p-5 mt-5"><div class="section-head"><h2>Registro de operaciones</h2><button class="button-secondary" @click="download">Exportar archivo comprobado</button></div><p class="muted text-sm mt-2">Huella del archivo y cadena de operaciones comprobadas en el navegador. Esto no acredita firmas ni reemplaza la reconstrucción del estado por el servidor.</p><p class="mono break-anywhere text-xs mt-2">{{ result.digest }}</p><div class="mt-4"><label class="field-label" for="history-filter">Tipo de operación</label><select id="history-filter" v-model="filter" class="field"><option value="">Todas</option><option v-for="(name,kind) in names" :key="kind" :value="kind">{{ name }}</option></select></div><p v-if="!filtered.length" class="empty mt-4">No hay operaciones de este tipo.</p><div v-else class="overflow-x-auto mt-3" tabindex="0" role="region" aria-label="Registro de operaciones"><table class="participant-table"><thead><tr><th scope="col">#</th><th scope="col">Operación</th><th scope="col">Instante</th><th scope="col">Evidencia</th></tr></thead><tbody><tr v-for="e in visible" :key="e.head"><th scope="row">{{ e.index }}</th><td>{{ names[e.kind] }}</td><td>{{ e.at.$bigint }}</td><td><button class="button-secondary" :aria-pressed="selected===e.index" @click="selected=e.index">Ver operación {{ e.index }}</button></td></tr></tbody></table><div class="flex flex-wrap items-center gap-3 mt-4"><button class="button-secondary" :disabled="page===0" @click="page--;selected=null">Anterior</button><span class="muted text-sm">{{ page*50+1 }}–{{ Math.min((page+1)*50,filtered.length) }} de {{ filtered.length }}</span><button class="button-secondary" :disabled="(page+1)*50>=filtered.length" @click="page++;selected=null">Siguiente</button></div></div></section>
    <section v-if="entry" class="panel p-5 mt-5"><div class="section-head"><h2>Operación {{ entry.index }} · {{ names[entry.kind] }}</h2><button class="button-secondary" @click="selected=null">Cerrar detalle</button></div><dl class="technical mt-3"><dt>Huella</dt><dd>{{ entry.head }}</dd><dt>Instantánea resultante</dt><dd>{{ entry.snapshotId }}</dd></dl><pre class="technical-json">{{ JSON.stringify(entry.operation,null,2) }}</pre></section>
  </div>
  <section v-else class="panel p-6"><h1>Sin escenario activo</h1><RouterLink class="button-primary mt-4" to="/">Ir al laboratorio</RouterLink></section>
</template>
