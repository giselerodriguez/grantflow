<script setup lang="ts">
import { computed } from 'vue';
import type { Obj } from '../api/contracts.ts';
import type { DraftPreview } from '../api/client.ts';
import { childRecord, rowList, draftSteps } from '../api/draft-form.ts';
import { displayDraftAmount, pesosEnabled } from '../api/draft-presentation.ts';
import DraftFields from './DraftFields.vue';

const props = defineProps<{ snapshot: Obj; preview: DraftPreview }>();
const denomination = computed(() => childRecord(props.snapshot.denomination));
const money = (raw: unknown) => displayDraftAmount(String(raw), denomination.value);
const records = (raw: unknown) => rowList(raw).map(childRecord);
function windowText(raw: unknown) {
  const w = childRecord(raw);
  return `[${w.validFrom}, ${w.validUntil})`;
}
</script>
<template>
  <section class="panel p-4 grid gap-4 min-w-0" aria-labelledby="draft-preview-heading">
    <h3 id="draft-preview-heading">Previsualización validada · simulación hipotética</h3>
    <p>{{ preview.info.label }} · {{ preview.info.id }}</p>
    <p class="muted text-sm">Estos términos corresponden a la copia exacta preparada por el servidor. {{ preview.scope==='InstitutionalHypothetical' ? 'Confirmar registra un escenario durable' : 'Confirmar crea un escenario temporal' }}, no concede autoridad efectiva ni constituye fondos.</p>
    <div class="grid gap-2 sm:grid-cols-2">
      <div class="panel p-3">Capital constituido: <strong>{{ money(preview.preview.totals.capital.$bigint) }}</strong></div>
      <div class="panel p-3">Demanda económica: <strong>{{ money(preview.preview.economicDemand.$bigint) }}</strong></div>
    </div>
    <p class="text-sm">{{ preview.preview.needs }} necesidades · {{ preview.preview.agreements }} acuerdos · {{ preview.preview.archiveBytes }} bytes de archivo</p>
    <p class="text-sm">Moneda: {{ denomination.currencyId }} · Unidad: {{ denomination.unitId }} · Génesis: {{ snapshot.at }} · Proyecto: {{ windowText(snapshot.projectWindow) }}</p>
    <p class="muted text-xs">Las vigencias son instantes hipotéticos [inicio inclusive, fin exclusivo). Los límites no son aportes ni cobertura factible.</p>
    <h4 class="font-semibold">Necesidades: valoración y autorización independientes</h4>
    <p v-if="!records(snapshot.needs).length" class="muted text-sm">Sin necesidades declaradas.</p>
    <article v-for="(n,i) in records(snapshot.needs)" :key="i" class="panel p-3 grid gap-2 break-anywhere">
      <h5 class="font-semibold">{{ n.needId }} · {{ n.categoryId }}</h5>
      <p class="text-sm">Beneficiario: {{ n.beneficiaryId }} · Destinatario: {{ n.recipientId }}</p>
      <p class="text-sm">Cobertura: {{ n.coverage === 'FULL_REQUIRED' ? 'Íntegra requerida' : 'Parcial permitida' }}</p>
      <div class="grid gap-2 sm:grid-cols-2">
        <div><p class="font-medium">Valoración: {{ money(childRecord(n.valuation).amount) }}</p><p class="text-sm">Autoridad: {{ n.valuationAuthorityId }} · Vigencia: {{ windowText(childRecord(n.valuation).window) }}</p></div>
        <div><p class="font-medium">Máximo autorizado: {{ money(childRecord(n.authorization).limit) }}</p><p class="text-sm">Autoridad: {{ n.authorizationAuthorityId }} · Vigencia: {{ windowText(childRecord(n.authorization).window) }}</p></div>
      </div>
    </article>
    <h4 class="font-semibold">Acuerdos: límites acumulados</h4>
    <p v-if="!records(snapshot.agreements).length" class="muted text-sm">Sin acuerdos declarados.</p>
    <article v-for="(a,i) in records(snapshot.agreements)" :key="i" class="panel p-3 grid gap-2 break-anywhere">
      <h5 class="font-semibold">{{ a.agreementId }} · Financiador: {{ a.funderId }}</h5>
      <p>Límite total: <strong>{{ money(a.totalLimit) }}</strong> · Vigencia: {{ windowText(a.window) }}</p>
      <p class="font-medium text-sm">Por categoría</p>
      <ul class="text-sm"><li v-for="(c,j) in records(a.categories)" :key="j">{{ c.categoryId }}: {{ money(c.limit) }}</li></ul>
      <p class="font-medium text-sm">Por necesidad</p>
      <p v-if="!records(a.needs).length" class="muted text-sm">Sin límites particulares declarados.</p>
      <ul class="text-sm"><li v-for="(n,j) in records(a.needs)" :key="j">{{ n.needId }}: {{ money(n.limit) }}</li></ul>
    </article>
    <details v-for="index in [0,1,4]" :key="index" class="panel p-3">
      <summary class="font-semibold cursor-pointer">{{ draftSteps[index].title }} · términos preparados</summary>
      <div class="mt-3"><DraftFields :fields="draftSteps[index].fields" :data="snapshot" prefix="$.prepared" :denomination="denomination" :pesos="pesosEnabled(denomination)" readonly /></div>
    </details>
    <p class="muted text-xs break-anywhere">Raíz económica: {{ preview.info.root }}</p>
    <p class="muted text-xs break-anywhere">Huella del borrador: {{ preview.draftDigest }}</p>
  </section>
</template>
