<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { RouterLink } from 'vue-router';
import { useLab } from '../composables/lab.ts';
import { formatAmount } from '../api/contracts.ts';
import { contribution, parseMoney } from '../api/financial.ts';
const {active,busy,reconciliation,applyOperation,refresh} = useLab();
const agreementId=ref(''), pesos=ref(''), at=ref('0'), until=ref(''), refundOwner=ref(''), confirmed=ref(false), error=ref('');
const agreement=computed(()=>active.value?.agreements.find(a=>a.agreementId===agreementId.value));
const preview=computed(()=>{try{return formatAmount(parseMoney(pesos.value),'ARS-centavo')}catch{return '—'}});
const editable=computed(()=>active.value?.phase==='Open' && active.value?.unitId==='ARS-centavo');
watch(active,v=>{agreementId.value=v?.agreements[0]?.agreementId??'';at.value=v?.context.at.$bigint??'0';pesos.value='';confirmed.value=false;error.value='';until.value=v?.agreements[0]?.validUntil.$bigint??'';refundOwner.value=v?.agreements[0]?.funderId??'';},{immediate:true});
watch(agreement,a=>{until.value=a?.validUntil.$bigint??'';refundOwner.value=a?.funderId??'';});
watch([agreementId,pesos,at,until,refundOwner],()=>{confirmed.value=false;});
async function submit(){const v=active.value,a=agreement.value;error.value='';if(!v||!a||!editable.value||busy.value)return;try{const operation=contribution(v,a,{at:at.value,until:until.value,amount:pesos.value,refundOwner:refundOwner.value,confirmed:confirmed.value});confirmed.value=false;await applyOperation(v.info,operation);}catch(e){error.value=e instanceof Error?e.message:'Comando inválido.';}}
</script>
<template>
  <div v-if="active">
    <div class="page-head"><div><p class="eyebrow">Proyecto / {{ active.info.id }}</p><h1>Compromisos</h1><p class="muted mt-2">Capital registrado en el escenario. Los máximos de un acuerdo no son fondos constituidos.</p></div><button class="button-secondary" :disabled="busy" @click="refresh()">Actualizar</button></div>
    <section class="panel p-5"><h2>Compromisos registrados</h2><p v-if="!active.commitments.length" class="empty mt-4">Todavía no se constituyeron compromisos.</p>
      <div v-else class="overflow-x-auto mt-4" tabindex="0" role="region" aria-label="Compromisos registrados"><table class="participant-table financial-table"><thead><tr><th scope="col">Compromiso / acuerdo</th><th scope="col">Capital</th><th scope="col">Desembolsado</th><th scope="col">Devuelto</th><th scope="col">Disponible</th><th scope="col">Titular / vigencia</th></tr></thead><tbody>
        <tr v-for="c in active.commitments" :key="c.commitmentId"><th scope="row"><p class="break-anywhere">{{ c.commitmentId }}</p><p class="muted text-xs">{{ c.agreementId }} · {{ c.funderId }}</p><span class="pill mt-1">{{ c.status==='Live'?'No retirado':'Retirado' }}</span></th><td>{{ formatAmount(c.capital,active.unitId) }}</td><td>{{ formatAmount(c.disbursed,active.unitId) }}</td><td>{{ formatAmount(c.returned,active.unitId) }}</td><td>{{ formatAmount(c.remaining,active.unitId) }}</td><td class="break-anywhere">{{ c.refundOwnerId }}<p class="muted text-xs">{{ c.validFrom.$bigint }} ≤ t &lt; {{ c.validUntil.$bigint }}</p></td></tr>
      </tbody></table></div>
    </section>
    <section class="panel p-5 mt-5"><h2>Constituir compromiso hipotético</h2><p class="muted text-sm mt-2">Ingresá pesos argentinos sin separadores de miles. La validación y el registro se realizan en SP.</p><p v-if="!editable" class="empty mt-4">El formulario requiere proyecto abierto y unidad ARS-centavo.</p>
      <form v-else class="mt-4 grid gap-4" @submit.prevent="submit"><fieldset :disabled="busy" class="grid gap-4 sm:grid-cols-2">
        <div><label for="fund-agreement" class="field-label">Acuerdo financiero</label><select id="fund-agreement" v-model="agreementId" class="field w-full" required><option v-for="a in active.agreements" :key="a.agreementId" :value="a.agreementId">{{ a.agreementId }} · {{ a.funderId }}</option></select></div>
        <div><label for="fund-amount" class="field-label">Importe en pesos</label><input id="fund-amount" v-model="pesos" class="field w-full" placeholder="3000000,00" inputmode="decimal" maxlength="81" required/></div>
        <div><label for="fund-owner" class="field-label">Titular de devolución (ID)</label><input id="fund-owner" v-model="refundOwner" class="field w-full" required maxlength="128"/></div>
        <div><label for="fund-at" class="field-label">Instante hipotético de constitución</label><input id="fund-at" v-model="at" class="field w-full" inputmode="numeric" required maxlength="78"/></div>
        <div><label for="fund-until" class="field-label">Vencimiento del compromiso (exclusivo)</label><input id="fund-until" v-model="until" class="field w-full" inputmode="numeric" required maxlength="78"/></div>
        <div class="panel p-3"><p class="muted text-xs">Importe a constituir</p><p class="font-bold break-anywhere tabular-nums">{{ preview }}</p><p class="muted text-xs">Financiador: {{ agreement?.funderId??'—' }}</p></div>
        <label class="flex gap-2 items-start sm:col-span-2 text-sm"><input v-model="confirmed" type="checkbox" class="mt-1"/>Declaro este aporte como hipótesis, no como dinero real ni promesa de pago.</label>
      </fieldset><p v-if="error" role="alert" class="notice notice-error">{{ error }}</p><button type="submit" class="button-primary justify-self-start" :disabled="busy||!!reconciliation||!confirmed||!agreement||preview==='—'">Constituir compromiso hipotético</button></form>
    </section>
  </div>
  <section v-else class="panel p-6"><h1>Sin escenario activo</h1><button class="button-secondary mt-4" :disabled="busy" @click="refresh()">Actualizar catálogo</button> <RouterLink class="button-primary mt-4" to="/">Ir al laboratorio</RouterLink></section>
</template>
