<script setup lang="ts">
import {computed,nextTick,reactive,ref,watch} from 'vue';
import DraftFields from './DraftFields.vue';
import DraftSteps from './DraftSteps.vue';
import {fieldId,inspectFields,rowList} from '../api/draft-form.ts';
import type {DraftIssue} from '../api/draft-form.ts';
import {object} from '../api/contracts.ts';
import type {Obj} from '../api/contracts.ts';
import type {Catalog,FinancialObservation} from '../api/financial-institutional.ts';
import {newTermsDraft,termsCommand,termsSteps,rateFromDecimal,initialRateIssue} from '../api/financial-terms-form.ts';
import {draftKey,draftStore} from '../api/financial-draft-storage.ts';
const props=defineProps<{principal:string;workspace:string;observation:FinancialObservation;actors:Catalog['configureActors'];busy:boolean;disabled:boolean}>();
const emit=defineEmits<{submit:[command:Obj];cancel:[]}>();
const steps=computed(()=>termsSteps(props.actors)),titles=computed(()=>[...steps.value.map(s=>s.title),'Revisión']);
const draft=reactive(newTermsDraft(props.actors)),step=ref(0),confirmed=ref(false),issue=ref<DraftIssue|null>(null),heading=ref<HTMLElement|null>(null);
const denomination=computed(()=>({unitId:'cuantos presupuestarios'}));
const refs=computed(()=>({agreements:[...props.observation.agreements,...rowList(draft.agreements).map(object)].map(x=>String(x.agreementId)).filter(Boolean),needs:rowList(draft.needs).map(x=>String(object(x).needId)).filter(Boolean),categories:[...new Set(rowList(draft.needs).map(x=>String(object(x).categoryId)).filter(Boolean))]}));
const decimal=ref(''),savedMessage=ref('');
const storage=()=>draftStore(sessionStorage,draftKey(props.principal,props.workspace,String(props.observation.capital.projectId),'terms',String(props.observation.capital.lastAt)),steps.value.flatMap(s=>s.fields));
function saveDraft(){try{storage().save(draft);savedMessage.value='Borrador recuperable durante una hora en esta pestaña. No se envió ninguna operación.';}catch(e){savedMessage.value=e instanceof Error?e.message:'No se pudo guardar el borrador.';}}
function restoreDraft(){try{const saved=storage().restore();if(!saved){savedMessage.value='No hay un borrador vigente para este proyecto e identidad.';return;}Object.assign(draft,saved);step.value=0;savedMessage.value='Borrador recuperado. Revisá vigencias y condiciones antes de confirmar.';}catch{savedMessage.value='No se pudo recuperar el borrador.';}}
function discardDraft(){try{storage().clear();savedMessage.value='Borrador guardado eliminado.';}catch{savedMessage.value='No se pudo eliminar el borrador guardado.';}}
function convert(){try{Object.assign(object(draft.rate),rateFromDecimal(decimal.value,String(props.observation.capital.Q)));issue.value=null;}catch(e){issue.value={path:'$.rate',message:e instanceof Error?e.message:'Equivalencia inválida.'};}}
const start=computed(()=>new Date(Number(props.observation.capital.lastAt)).toLocaleString('es-AR'));
function changed(){confirmed.value=false;issue.value=null;}
watch(draft,changed,{flush:'sync'});
async function go(i:number){if(props.busy||props.disabled||i<0||i>steps.value.length)return;if(i>step.value){for(let j=step.value;j<i;j++){const x=inspectFields(steps.value[j].fields,draft,'$')??(j===0?initialRateIssue(object(draft.rate),String(props.observation.capital.Q)):null);if(x){await showIssue(x);return;}}}step.value=i;confirmed.value=false;await nextTick();heading.value?.focus();}
async function showIssue(x:DraftIssue){const name=/^\$\.([A-Za-z]+)/.exec(x.path)?.[1],index=steps.value.findIndex(s=>s.fields.some(f=>f.key===name));if(index>=0)step.value=index;issue.value=x;confirmed.value=false;await nextTick();document.getElementById(fieldId(x.path))?.focus();}
async function submit(){if(props.disabled||props.busy||!confirmed.value||step.value!==steps.value.length)return;
 const field=inspectFields(steps.value.flatMap(s=>s.fields),draft,'$');if(field){await showIssue(field);return;}
 try{const command=termsCommand(props.workspace,props.observation,draft,props.actors,Date.now());confirmed.value=false;emit('submit',command);}catch(e){await showIssue({path:'$',message:e instanceof Error?e.message:'Configuración inválida.'});}
}
</script>
<template>
 <form class="panel p-4 md:p-6 grid gap-4" @submit.prevent="submit">
  <DraftSteps :titles="titles" :step="step" :locked="busy||disabled" @go="go"/>
  <div><h2 ref="heading" tabindex="-1">{{steps[step]?.title??'Revisión de condiciones iniciales'}}</h2><p class="muted text-sm mt-2">{{steps[step]?.help??'Se registrará el conjunto de condiciones en una única transacción. Después sólo se admiten las revisiones previstas por el protocolo.'}}</p></div>
  <p class="muted text-sm">Inicio de las versiones iniciales: {{start}} (apertura registrada). Importe presupuestario en cuantos; Q={{observation.capital.Q}}. Las fechas de vencimiento son independientes.</p>
  <div class="panel p-3"><h3 class="font-semibold">Acuerdo de apertura (no editable)</h3><p v-for="a in observation.agreements" :key="String(a.agreementId)" class="text-sm break-anywhere">{{a.agreementId}} · {{a.funderId}} · límite {{a.totalLimit}} cuantos</p></div>
  <p v-if="issue" role="alert" class="notice notice-error">{{issue.message}}</p>
  <datalist id="draft-ref-agreements"><option v-for="x in refs.agreements" :key="x" :value="x"/></datalist><datalist id="draft-ref-needs"><option v-for="x in refs.needs" :key="x" :value="x"/></datalist><datalist id="draft-ref-categories"><option v-for="x in refs.categories" :key="x" :value="x"/></datalist>
  <div class="flex flex-wrap gap-2"><button type="button" class="button-secondary" :disabled="busy||disabled" @click="saveDraft">Guardar borrador en esta pestaña</button><button type="button" class="button-secondary" :disabled="busy||disabled" @click="restoreDraft">Recuperar borrador</button><button type="button" class="button-secondary" :disabled="busy||disabled" @click="discardDraft">Eliminar borrador guardado</button></div><p class="muted text-xs">Opcional: conserva los datos sin enviar durante una hora, en esta pestaña y para la misma identidad y proyecto. No usar en equipos compartidos. No es un recibo ni se envía automáticamente.</p><p v-if="savedMessage" role="status" class="muted text-sm">{{savedMessage}}</p>
  <fieldset :disabled="busy||disabled" class="min-w-0">
   <div v-if="step===0" class="panel p-3 mb-4 grid gap-2"><label class="field-label" for="rate-decimal">Equivalencia: una unidad del activo equivale a cuántas unidades monetarias menores</label><div class="flex flex-wrap gap-2"><input id="rate-decimal" v-model="decimal" class="field" inputmode="decimal" maxlength="40" placeholder="Ej. 1,5"/><button type="button" class="button-secondary" @click="convert">Calcular relación exacta</button></div><p class="muted text-xs">Se completa p/q sin redondeo. Si no es compatible con Q, no se cambia la relación.</p></div>
   <DraftFields v-if="step<steps.length" :fields="steps[step].fields" :data="draft" prefix="$" :denomination="denomination" :pesos="false" :issue="issue" @change="changed"/>
   <div v-else class="grid gap-3"><section v-for="s in steps" :key="s.title" class="panel p-3"><h3 class="font-semibold mb-2">{{s.title}}</h3><DraftFields :fields="s.fields" :data="draft" prefix="$" :denomination="denomination" :pesos="false" readonly/></section><label class="flex gap-2 items-start"><input v-model="confirmed" type="checkbox"/>Confirmo las condiciones y sus referencias. No representan una acreditación de capital ni una transferencia externa. Si el resultado queda incierto, consultaré el recibo sin reenviar.</label></div>
  </fieldset>
  <div class="flex flex-wrap gap-2"><button type="button" class="button-secondary" :disabled="busy||disabled||step===0" @click="go(step-1)">Anterior</button><button v-if="step<steps.length" type="button" class="button-primary" :disabled="busy||disabled" @click="go(step+1)">Siguiente</button><button v-else type="submit" class="button-primary" :disabled="busy||disabled||!confirmed">Registrar condiciones</button><button type="button" class="button-secondary" :disabled="busy" @click="emit('cancel')">Cancelar borrador</button></div>
 </form>
</template>
