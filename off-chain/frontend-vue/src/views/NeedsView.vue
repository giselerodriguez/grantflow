<script setup lang="ts">
import { computed, ref, shallowRef, watch } from 'vue';
import { RouterLink } from 'vue-router';
import { useLab } from '../composables/lab.ts';
import { formatAmount } from '../api/contracts.ts';
import { moneyInput, needRevision, displayResidual } from '../api/financial.ts';
import type { RevisionCommand, PreparedRevision } from '../api/financial.ts';
import type { ScenarioInfo } from '../api/contracts.ts';
import RevisionConsent from '../components/RevisionConsent.vue';
const {active,busy,prepareRevision,refresh}=useLab();
const target=ref(''), kind=ref<'Valuation'|'Authorization'>('Valuation'), at=ref('0'), value=ref(''), error=ref('');
const prepared=shallowRef<{source:ScenarioInfo;command:RevisionCommand;prepared:PreparedRevision}|null>(null);
const selected=computed(()=>active.value?.needs.find(n=>n.id===target.value));
const editable=computed(()=>active.value?.phase==='Open'&&active.value?.unitId==='ARS-centavo');
watch(active,v=>{prepared.value=null;target.value=v?.needs[0]?.id??'';at.value=v?.context.at.$bigint??'0';error.value='';},{immediate:true});
watch([selected,kind],()=>{const n=selected.value;value.value=n?moneyInput(kind.value==='Valuation'?n.valuation:n.authorization.limit):'';},{immediate:true});
async function prepare(){const v=active.value,n=selected.value;error.value='';if(!v||!n||!editable.value||busy.value)return;try{const command=needRevision(v,n,kind.value,at.value,value.value),result=await prepareRevision(v.info,command);if(result&&active.value?.info.id===v.info.id&&active.value.info.head===v.info.head)prepared.value={source:v.info,command,prepared:result};}catch(e){error.value=e instanceof Error?e.message:'Comando inválido.';}}
</script>
<template>
  <div v-if="active"><div class="page-head"><div><p class="eyebrow">Proyecto / {{ active.info.id }}</p><h1>Necesidades</h1><p class="muted mt-2">Valoraciones vigentes, pagos históricos y máximos autorizados independientes.</p></div><button class="button-secondary" :disabled="busy" @click="refresh()">Actualizar</button></div>
    <section class="panel p-5"><h2>Necesidades registradas</h2><p v-if="!active.needs.length" class="empty mt-4">No hay necesidades registradas.</p><div v-else class="overflow-x-auto mt-4" tabindex="0" role="region" aria-label="Necesidades"><table class="participant-table financial-table"><thead><tr><th scope="col">Necesidad / categoría</th><th scope="col">Valoración</th><th scope="col">Pagado / pendiente</th><th scope="col">Máximo autorizado</th><th scope="col">Versiones y vigencias</th></tr></thead><tbody>
      <tr v-for="n in active.needs" :key="n.id"><th scope="row"><p>{{ n.id }}</p><p class="muted text-xs">{{ n.categoryId }} · {{ n.coverage==='FULL_REQUIRED'?'Cobertura íntegra':'Cobertura parcial' }}</p><p class="muted text-xs">Beneficiario: {{ n.beneficiaryId }} · Destino: {{ n.recipientId }}</p></th><td>{{ formatAmount(n.valuation,active.unitId) }}<p v-if="BigInt(n.paid.$bigint)>BigInt(n.valuation.$bigint)" class="text-gf-warning text-xs">Exceso histórico</p></td><td>{{ formatAmount(n.paid,active.unitId) }}<p class="muted text-xs">Pendiente: {{ formatAmount(displayResidual(n.valuation,n.paid),active.unitId) }}</p></td><td>{{ formatAmount(n.authorization.limit,active.unitId) }}<p v-if="n.authorization.valuationVersion.$bigint!==n.valuationRecord.version.$bigint||n.authorization.valuationEvidenceId!==n.valuationRecord.evidenceId" class="text-gf-warning text-xs">Vinculada a valoración anterior</p></td><td class="text-xs"><p>V {{ n.valuationRecord.version.$bigint }} · [{{ n.valuationRecord.validFrom.$bigint }}, {{ n.valuationRecord.validUntil.$bigint }})</p><p>A {{ n.authorization.version.$bigint }} · [{{ n.authorization.validFrom.$bigint }}, {{ n.authorization.validUntil.$bigint }})</p></td></tr>
    </tbody></table></div></section>
    <RevisionConsent v-if="prepared" v-bind="prepared" @cancel="prepared=null"/>
    <section v-else class="panel p-5 mt-5"><h2>Preparar revisión</h2><p class="muted text-sm mt-2">La valoración y la autorización se revisan por separado. Se conserva la fecha de vencimiento anterior; una valoración nueva no renueva automáticamente la autorización.</p><p v-if="!editable" class="empty mt-4">El formulario requiere proyecto abierto y unidad ARS-centavo.</p>
      <form v-else class="grid gap-4 mt-4" @submit.prevent="prepare"><fieldset :disabled="busy" class="grid gap-4 sm:grid-cols-2"><div><label for="need-target" class="field-label">Necesidad</label><select id="need-target" v-model="target" class="field w-full" required><option v-for="n in active.needs" :key="n.id" :value="n.id">{{ n.id }}</option></select></div><div><label for="need-kind" class="field-label">Tipo de revisión</label><select id="need-kind" v-model="kind" class="field w-full"><option value="Valuation">Valoración</option><option value="Authorization">Autorización</option></select></div><div><label for="need-value" class="field-label">Nuevo importe en pesos</label><input id="need-value" v-model="value" class="field w-full" inputmode="decimal" maxlength="81" required/></div><div><label for="need-at" class="field-label">Instante hipotético</label><input id="need-at" v-model="at" class="field w-full" inputmode="numeric" maxlength="78" required/></div></fieldset><p v-if="error" role="alert" class="notice notice-error">{{ error }}</p><button type="submit" class="button-primary justify-self-start" :disabled="busy||!selected">Preparar y verificar requisitos</button></form>
    </section>
  </div><section v-else class="panel p-6"><h1>Sin escenario activo</h1><button class="button-secondary mt-4" :disabled="busy" @click="refresh()">Actualizar catálogo</button> <RouterLink class="button-primary mt-4" to="/">Ir al laboratorio</RouterLink></section>
</template>
