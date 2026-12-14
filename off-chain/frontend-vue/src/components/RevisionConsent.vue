<script setup lang="ts">
import { ref, computed } from 'vue';
import { isId, formatAmount, amount, object } from '../api/contracts.ts';
import type { ScenarioInfo } from '../api/contracts.ts';
import { revisionOperation } from '../api/financial.ts';
import type { RevisionCommand, PreparedRevision, Consent } from '../api/financial.ts';
import { useLab } from '../composables/lab.ts';
const props = defineProps<{source:ScenarioInfo; command:RevisionCommand; prepared:PreparedRevision}>();
const emit = defineEmits<{cancel:[]}>();
const {busy, active, reconciliation, applyOperation} = useLab();
const consents = ref<Consent[]>(props.prepared.requiredParties.map(p=>({partyId:p,confirmed:false,actorId:'',grantId:''})));
const error = ref('');
const proposedLimits = computed(()=>{
  if(props.command.kind!=='Agreement')return [];
  const after=props.command.after;
  const groups=[{rows:after.categories,key:'categoryId',label:'Categoría'},{rows:after.needs,key:'needId',label:'Necesidad'}];
  return groups.flatMap(g=>Array.isArray(g.rows)?g.rows.map(row=>{const r=object(row);return {label:`${g.label} ${String(r[g.key])}`,limit:amount(r.limit),spent:amount(r.spent)};}):[]);
});
const ready = computed(()=>consents.value.every(c=>c.confirmed && (props.command.kind!=='Agreement'||(isId(c.actorId)&&isId(c.grantId)))) && active.value?.info.id===props.source.id && active.value?.info.head===props.source.head);
async function apply(){
  error.value='';
  try { if(!ready.value)return; await applyOperation(props.source,revisionOperation(props.command,props.prepared,consents.value)); emit('cancel'); }
  catch(e){ error.value=e instanceof Error?e.message:'No se pudo construir la operación.'; }
}
</script>
<template>
  <section class="panel p-5 mt-5" aria-label="Consentimientos hipotéticos">
    <h2>Revisión preparada · {{ command.targetId }}</h2>
    <p class="muted text-sm mt-2">Todavía no se aplicó ningún cambio. Confirmá cada consentimiento como hipótesis explícita del escenario.</p>
    <p class="mt-3 font-semibold break-anywhere">{{ command.kind === 'Agreement' ? 'Máximo general propuesto: ' + formatAmount(amount(command.after.totalLimit),'ARS-centavo') : command.kind==='Valuation' ? 'Valoración propuesta: '+formatAmount(amount(command.after.amount),'ARS-centavo') : 'Máximo autorizado propuesto: '+formatAmount(amount(command.after.limit),'ARS-centavo') }}</p>
    <div v-if="proposedLimits.length" class="overflow-x-auto mt-3" tabindex="0" role="region" aria-label="Límites propuestos"><table class="participant-table financial-table"><thead><tr><th scope="col">Ámbito propuesto</th><th scope="col">Máximo</th><th scope="col">Consumo conservado</th></tr></thead><tbody><tr v-for="r in proposedLimits" :key="r.label"><th scope="row">{{ r.label }}</th><td>{{ formatAmount(r.limit,'ARS-centavo') }}</td><td>{{ formatAmount(r.spent,'ARS-centavo') }}</td></tr></tbody></table></div>
    <div v-if="command.kind==='Agreement'" class="muted text-sm mt-3">Las facultades son las registradas al abrir el escenario. Consultá su definición exportada; el servidor verifica los identificadores ingresados. La confirmación no concede autoridad real.</div>
    <fieldset :disabled="busy" class="grid gap-4 mt-4"><legend class="field-label">Partes requeridas por el servidor</legend>
      <div v-for="(c,i) in consents" :key="c.partyId" class="panel p-4 grid gap-3">
        <p class="font-semibold break-anywhere">{{ c.partyId }}</p>
        <div v-if="command.kind==='Agreement'" class="grid gap-3 sm:grid-cols-2">
          <div><label :for="'actor-'+i" class="field-label">Representante (ID)</label><input :id="'actor-'+i" v-model="c.actorId" class="field w-full" maxlength="128" @input="c.confirmed=false"/></div>
          <div><label :for="'grant-'+i" class="field-label">Facultad (ID)</label><input :id="'grant-'+i" v-model="c.grantId" class="field w-full" maxlength="128" @input="c.confirmed=false"/></div>
        </div>
        <label class="flex gap-2 items-start text-sm"><input v-model="c.confirmed" type="checkbox" class="mt-1"/>Declaro el consentimiento hipotético de {{ c.partyId }} para esta revisión exacta.</label>
      </div>
    </fieldset>
    <details class="mt-4"><summary class="cursor-pointer text-sm">Contenido exacto y huella</summary><p class="mono break-anywhere text-xs mt-2">{{ prepared.intentDigest }}</p><pre class="technical-json mt-2">{{ JSON.stringify(command,null,2) }}</pre></details>
    <p v-if="error" role="alert" class="notice notice-error mt-3">{{ error }}</p>
    <div class="flex flex-wrap gap-2 mt-4"><button class="button-primary" :disabled="busy||!!reconciliation||!ready" @click="apply">Aplicar revisión hipotética</button><button class="button-secondary" :disabled="busy" @click="emit('cancel')">Cancelar preparación</button></div>
  </section>
</template>
