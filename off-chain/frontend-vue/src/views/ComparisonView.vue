<script setup lang="ts">
import {computed,ref,shallowRef,watch} from 'vue';
import {RouterLink} from 'vue-router';
import {useLab} from '../composables/lab.ts';
import {formatAmount} from '../api/contracts.ts';
import {comparisonRequest,formatDifference} from '../api/lifecycle.ts';
import type {Comparison} from '../api/lifecycle.ts';
const {active,catalog,busy,compare,refresh}=useLab();
const otherId=ref(''),at=ref('0'),selection=ref<string[]>([]),error=ref('');
const result=shallowRef<Comparison|null>(null);
const branches=computed(()=>catalog.value.filter(i=>i.id!==active.value?.info.id&&i.root===active.value?.info.root));
const other=computed(()=>branches.value.find(i=>i.id===otherId.value));
const fullNeeds=computed(()=>active.value?.needs.filter(n=>n.coverage==='FULL_REQUIRED')??[]);
function clear(){result.value=null;error.value='';}
watch(active,v=>{otherId.value='';at.value=v?.context.at.$bigint??'0';selection.value=[];clear();},{immediate:true,flush:'sync'});
watch([other,at,selection],clear,{deep:true,flush:'sync'});
async function calculate(){const v=active.value,o=other.value;if(!v||!o||busy.value)return;clear();try{const request=comparisonRequest(v,o,at.value,selection.value),r=await compare(v,o,request);if(r&&active.value===v&&other.value===o&&at.value===request.at.$bigint&&JSON.stringify(selection.value)===JSON.stringify(request.selection))result.value=r;}catch(e){error.value=e instanceof Error?e.message:'Consulta inválida.';}}
function download(){if(!result.value)return;const url=URL.createObjectURL(new Blob([result.value.record],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='comparacion.json';a.click();window.setTimeout(()=>URL.revokeObjectURL(url),1000);}
</script>
<template>
  <div v-if="active">
    <div class="page-head"><div><p class="eyebrow">Laboratorio / {{ active.info.id }}</p><h1>Comparación de escenarios</h1><p class="muted mt-2">Evaluá dos ramas del mismo origen, con un instante y selección comunes.</p></div><button class="button-secondary" :disabled="busy" @click="refresh()">Actualizar catálogo</button></div>
    <section class="panel p-5"><h2>Alternativas de financiación</h2><p v-if="!branches.length" class="empty mt-3">No hay otra rama compatible. Bifurcá este escenario en el <RouterLink class="underline" to="/">laboratorio de proyectos</RouterLink>.</p>
      <form v-else class="grid gap-4 mt-4" @submit.prevent="calculate"><fieldset :disabled="busy" class="grid gap-4"><div class="grid gap-4 sm:grid-cols-2"><div><label class="field-label">Escenario de referencia</label><p class="font-semibold break-anywhere">{{ active.info.label }} ({{ active.info.id }})</p></div><div><label for="compare-other" class="field-label">Escenario alternativo</label><select id="compare-other" v-model="otherId" class="field w-full" required><option value="" disabled>Seleccioná otra rama</option><option v-for="b in branches" :key="b.id" :value="b.id">{{ b.label }} ({{ b.id }})</option></select></div></div><div><label for="compare-at" class="field-label">Instante hipotético común</label><input id="compare-at" v-model="at" class="field" inputmode="numeric" maxlength="78" required/><p class="muted text-xs mt-1">No debe preceder al reloj registrado de ninguna rama.</p></div><div v-if="fullNeeds.length"><p class="field-label">Selección íntegra explícita</p><label v-for="n in fullNeeds" :key="n.id" class="flex gap-2 my-2"><input v-model="selection" type="checkbox" :value="n.id"/>{{ n.id }}</label></div><p class="muted text-sm">{{ selection.length?'Solo se evalúa la selección íntegra indicada.':'Se evalúan necesidades divisibles; las demás conservan su demanda.' }} La consulta no reserva ni desembolsa fondos.</p></fieldset><button type="submit" class="button-primary justify-self-start" :disabled="busy||!other">Comparar escenarios</button></form><p v-if="error" role="alert" class="notice notice-error mt-3">{{ error }}</p>
    </section>
    <section v-if="result" class="panel p-5 mt-5"><div class="section-head"><h2>Resultado diferencial</h2><button class="button-secondary" @click="download">Exportar comparación</button></div><p class="muted mt-2 text-sm">Prefijo común: {{ result.commonPrefix.operationCount }} operaciones. Diferencia = alternativa − referencia. Las valoraciones y demandas pueden ser distintas.</p><div class="overflow-x-auto mt-4"><table class="participant-table financial-table"><thead><tr><th scope="col">Indicador</th><th scope="col">{{ result.left.info.label }}</th><th scope="col">{{ result.right.info.label }}</th><th scope="col">Diferencia</th></tr></thead><tbody><tr v-for="r in result.rows" :key="r.label"><th scope="row">{{ r.label }}</th><td>{{ r.left===null?'No comparable':formatAmount(r.left,active.unitId) }}</td><td>{{ r.right===null?'No comparable':formatAmount(r.right,active.unitId) }}</td><td>{{ formatDifference(r.difference,active.unitId) }}</td></tr><tr><th scope="row">Estado de proyección</th><td>{{ result.left.projectionStatus }}</td><td>{{ result.right.projectionStatus }}</td><td>—</td></tr></tbody></table></div><p v-if="!result.left.projected||!result.right.projected" class="notice mt-4">Una proyección no tiene resultado comparable. No se interpreta como una asignación de cero.</p><details class="mt-4"><summary class="cursor-pointer">Identidades de las instantáneas comparadas</summary><dl class="technical mt-3"><dt>Prefijo común</dt><dd>{{ result.commonPrefix.head }}</dd><dt>Referencia</dt><dd>{{ result.left.info.head }}</dd><dt>Alternativa</dt><dd>{{ result.right.info.head }}</dd></dl></details></section>
  </div>
  <section v-else class="panel p-6"><h1>Sin escenario activo</h1><RouterLink class="button-primary mt-4" to="/">Ir al laboratorio</RouterLink></section>
</template>
