<script setup lang="ts">
import {computed,nextTick,onBeforeUnmount,onMounted,reactive,ref,shallowRef,watch} from 'vue';
import {createFinancialClient} from './api/financial-institutional.ts';
import type {Catalog,FinancialObservation} from './api/financial-institutional.ts';
import type {Pending} from './api/institutional-journal.ts';
import {indexedJournal} from './api/institutional-journal.ts';
import {object} from './api/contracts.ts';
import WorkspaceShell from './components/WorkspaceShell.vue';
import DraftFields from './components/DraftFields.vue';
import DraftSteps from './components/DraftSteps.vue';
import MetricCard from './components/MetricCard.vue';
import FinancialCapitalEditor from './components/FinancialCapitalEditor.vue';
import type {CapitalMode} from './api/financial-capital-form.ts';
import FinancialTermsEditor from './components/FinancialTermsEditor.vue';
import type {Obj} from './api/contracts.ts';
import {openingSteps,openingIssue,newOpeningDraft} from './api/financial-opening-form.ts';
import type {DraftIssue} from './api/draft-form.ts';
import {draftKey,draftStore} from './api/financial-draft-storage.ts';
import {fieldId} from './api/draft-form.ts';
const props=defineProps<{principal:string;workspace:string;blocked:boolean}>();
const client=createFinancialClient({...props,journal:indexedJournal()});
const page=shallowRef<Catalog|null>(null),detail=shallowRef<FinancialObservation|null>(null),pending=shallowRef<Pending|null>(null);
const selected=ref(''),busy=ref(false),error=ref(''),message=ref(''),showOpen=ref(false),confirmed=ref(false),journalOK=ref(false),cursor=ref<string|null>(null);
const previous=ref<(string|null)[]>([]);
const draft=reactive(newOpeningDraft()),step=ref(0),issue=ref<DraftIssue|null>(null),heading=ref<HTMLElement|null>(null);
const section=ref('projects'),showTerms=ref(false),capitalMode=ref<CapitalMode|null>(null);let disposed=false;onBeforeUnmount(()=>{disposed=true;});
const nav=[{key:'projects',label:'Proyectos'},{key:'overview',label:'Resumen financiero'},{key:'needs',label:'Necesidades'},{key:'agreements',label:'Acuerdos'},{key:'commitments',label:'Compromisos'}];
const steps=computed(()=>openingSteps(page.value?.configureActors??[]));
const titles=computed(()=>[...steps.value.map(s=>s.title),'Revisión']);
const openingDraftMessage=ref('');
const openingStorage=()=>draftStore(sessionStorage,draftKey(props.principal,props.workspace,'','opening','1'),steps.value.flatMap(s=>s.fields));
function saveOpening(){try{openingStorage().save(draft);openingDraftMessage.value='Borrador recuperable durante una hora en esta pestaña. No enviado.';}catch(e){openingDraftMessage.value=e instanceof Error?e.message:'No se pudo guardar el borrador.';}}
function restoreOpening(){try{const saved=openingStorage().restore();if(!saved){openingDraftMessage.value='No hay borrador vigente.';return;}Object.assign(draft,saved);step.value=0;openingDraftMessage.value='Borrador recuperado. Revisá los datos antes de confirmar.';}catch{openingDraftMessage.value='No se pudo recuperar el borrador.';}}
function discardOpening(){try{openingStorage().clear();openingDraftMessage.value='Borrador guardado eliminado.';}catch{openingDraftMessage.value='No se pudo eliminar el borrador guardado.';}}
const denomination=computed(()=>({unitId:draft.unitId}));
function changed(){confirmed.value=false;issue.value=null;}
watch(draft,changed,{flush:'sync'});
function navigate(key:string){if(busy.value||showOpen.value||showTerms.value||capitalMode.value||props.blocked||key!=='projects'&&!detail.value)return;section.value=key;}
async function go(index:number){if(busy.value||props.blocked||index<0||index>steps.value.length)return;step.value=index;confirmed.value=false;await nextTick();heading.value?.focus();}
async function showIssue(problem:DraftIssue){issue.value=problem;const index=steps.value.findIndex(s=>s.fields.some(f=>problem.path==='$.'+f.key));if(index>=0)step.value=index;await nextTick();document.getElementById(fieldId(problem.path))?.focus();}
function cancelOpen(){if(busy.value)return;showOpen.value=false;confirmed.value=false;issue.value=null;Object.assign(draft,newOpeningDraft());}
const canOpen=computed(()=>!!page.value?.ownReceipt&&!!page.value.configureActors.length&&!page.value.configureOverflow&&journalOK.value&&!pending.value);
const canConfigure=computed(()=>canOpen.value&&detail.value?.capital.phase==='Open'&&detail.value.capital.head==='0'&&detail.value.terms.termsReady===false);
const canCapital=computed(()=>!!page.value?.ownReceipt&&journalOK.value&&!pending.value&&detail.value?.terms.termsReady===true&&detail.value?.capital.phase==='Open');
function registerCapital(command:Obj){const mode=capitalMode.value;if(!mode||!canCapital.value||props.blocked||command.workspaceId!==props.workspace||command.projectId!==selected.value)return;void work(async()=>{await refreshPending();if(disposed||props.blocked||!canCapital.value)throw Error('Actualizá el estado y la sesión.');try{if(mode==='accredit'){await client.accredit(command);message.value='Evidencia acreditada. No se registró capital.';}else{await client.applyIncome(command);message.value='Ingreso incorporado al compromiso. Sin transferencia externa.';}capitalMode.value=null;syncObservation(await client.observe(selected.value));}finally{await refreshPending();}});}
const phase=(v:unknown)=>v==='Open'?'Abierto':v==='Closing'?'En cierre':'Cerrado';
const dt=(v:string)=>{const n=Number(v);return Number.isSafeInteger(n)&&n<=8640000000000000?new Date(n).toLocaleString('es-AR'):v+' ms UTC';};
async function refreshPending(){journalOK.value=false;pending.value=await client.pending();journalOK.value=true;}
async function work(fn:()=>Promise<void>){if(busy.value||props.blocked)return;busy.value=true;error.value='';message.value='';try{await fn();}catch(e){error.value=e instanceof Error?e.message:'Operación no confirmada.';}finally{busy.value=false;}}
async function load(after:string|null){showTerms.value=false;capitalMode.value=null;detail.value=null;selected.value='';section.value='projects';page.value=null;page.value=await client.listProjects(after);cursor.value=after;}
function refresh(){void work(async()=>{try{await refreshPending();}finally{await load(cursor.value);}});}
function next(){const n=page.value?.next;if(!n)return;void work(async()=>{const old=cursor.value;await load(n);if(previous.value.length>=128)previous.value.shift();previous.value.push(old);});}
function back(){if(!previous.value.length)return;void work(async()=>{await load(previous.value.at(-1)??null);previous.value.pop();});}
function refreshDetail(){void work(async()=>{try{syncObservation(await client.observe(selected.value));}catch(e){detail.value=null;selected.value='';section.value='projects';throw e;}});}
function inspect(j:string){void work(async()=>{detail.value=null;selected.value=j;detail.value=await client.observe(j);section.value='overview';});}
function openForm(){openingDraftMessage.value='';Object.assign(draft,newOpeningDraft());section.value='projects';step.value=0;issue.value=null;draft.openerId=page.value?.configureActors.length===1?page.value.configureActors[0].actorId:'';confirmed.value=false;showOpen.value=true;}
function open(){if(props.blocked||step.value!==steps.value.length||!confirmed.value)return;const problem=openingIssue(props.workspace,draft,page.value?.configureActors??[],Date.now());if(problem){void showIssue(problem);return;}const snapshot={...draft};void work(async()=>{await refreshPending();if(disposed||!canOpen.value||!confirmed.value||props.blocked||!page.value?.configureActors.some(a=>a.actorId===snapshot.openerId))throw Error('Revisá la facultad de configuración y confirmá los datos.');try{await client.open(snapshot);try{openingStorage().clear();}catch{}message.value='Proyecto constituido. Sin aporte ni transferencia de activos.';showOpen.value=false;confirmed.value=false;Object.assign(draft,newOpeningDraft());previous.value=[];await load(null);selected.value=snapshot.projectId;detail.value=await client.observe(snapshot.projectId);section.value='overview';}finally{await refreshPending();}});}
function syncObservation(obs:FinancialObservation){detail.value=obs;if(page.value)page.value={...page.value,items:page.value.items.map(p=>p.projectId===obs.capital.projectId?{...p,head:String(obs.capital.head),termsReady:obs.terms.termsReady===true}:p)};}
function configure(command:Obj){if(!showTerms.value||!canConfigure.value||props.blocked||command.projectId!==selected.value||command.workspaceId!==props.workspace)return;void work(async()=>{await refreshPending();if(disposed||props.blocked||!canConfigure.value||!page.value?.configureActors.some(a=>a.actorId===command.openerId))throw Error('Revisá la facultad de configuración y el estado del proyecto.');try{await client.configure(command);try{sessionStorage.removeItem(draftKey(props.principal,props.workspace,selected.value,'terms',String(detail.value?.capital.lastAt)));}catch{}showTerms.value=false;message.value='Condiciones económicas registradas. Sin acreditación ni transferencia de activos.';syncObservation(await client.observe(selected.value));}finally{await refreshPending();}});}
function reconcile(){void work(async()=>{try{const r=await client.reconcile();if(r?.status==='Confirmed'){message.value='Operación confirmada mediante recibo. No se reenvió la mutación.';showOpen.value=false;showTerms.value=false;capitalMode.value=null;confirmed.value=false;if(selected.value)syncObservation(await client.observe(selected.value));else await load(cursor.value);}else if(r?.status==='NotObserved')message.value='No se observó el recibo. Esto no demuestra que la operación no ocurrió. Se conserva la solicitud; no se reenvía.';else if(r?.status==='Conflict')error.value='El recibo no corresponde al comando registrado. Contactá al operador; no se reenvía.';else message.value='No hay una operación pendiente.';}finally{await refreshPending();}});}
onMounted(refresh);watch(()=>props.blocked,(blocked)=>{if(!blocked&&!page.value&&!busy.value)refresh();});
</script>
<template>
 <WorkspaceShell mode="Contabilidad institucional · SP-PostgreSQL" :nav-key="section" :busy="busy">
  <template #actions><slot name="actions"/></template>
  <template #selector><p class="field-label">Proyecto activo</p><p class="panel p-3 mb-3 break-anywhere">{{blocked?'Sesión no comprobada':selected||'Sin proyecto seleccionado'}}</p></template>
  <template #navigation><button v-for="item in nav" :key="item.key" type="button" class="nav-item text-left" :class="section===item.key?'router-link-exact-active':''" :aria-current="section===item.key?'page':undefined" :disabled="blocked||busy||showOpen||showTerms||!!capitalMode||(item.key!=='projects'&&!detail)" @click="navigate(item.key)">{{item.label}}</button></template>
  <template #sidebar-footer><p class="text-xs muted mt-7">Registro institucional · No transferencia externa de activos.</p></template>
  <slot name="session"/>
 <section v-show="!blocked" :inert="blocked" class="grid gap-4" aria-label="Proyectos institucionales">
  <div v-if="section==='projects'" class="page-head"><div><p class="eyebrow">Espacio institucional</p><h1>Proyectos</h1><p class="muted text-sm">Seleccioná un proyecto para consultar su financiación.</p></div><div class="flex gap-2 flex-wrap"><button class="button-secondary" :disabled="busy||showOpen" @click="refresh">Actualizar</button><button v-if="canOpen" class="button-primary" :disabled="busy||showOpen" @click="openForm">Constituir proyecto</button></div></div>
  <p v-if="busy" role="status">Consultando GrantFlow…</p><p v-if="error" class="notice notice-error" role="alert">{{error}}</p><p v-if="message" class="panel p-3" role="status">{{message}}</p>
  <section v-if="pending" class="panel p-4 grid gap-2"><h3 class="font-semibold">Operación pendiente de confirmación</h3><p class="muted text-sm break-anywhere">Referencia: {{pending.key}}. No vuelvas a enviar esta operación. El registro exacto permanece en este navegador.</p><button class="button-primary justify-self-start" :disabled="busy" @click="reconcile">Consultar recibo</button></section>
  <p v-if="page?.configureOverflow" class="notice">Demasiadas facultades de configuración para este formulario. La apertura está deshabilitada; consultá al operador.</p>
  <p v-if="page&&!canOpen&&!pending&&!page.configureOverflow" class="muted text-sm">La apertura requiere facultad Configure, permiso de consulta de recibos propios y registro local disponible. La lectura no concede estas facultades.</p>
  <button v-if="showOpen&&!canOpen&&!busy" type="button" class="button-secondary justify-self-start" @click="cancelOpen">Cerrar borrador</button>
  <form v-if="showOpen&&(canOpen||busy)&&!pending&&section==='projects'" class="panel p-4 md:p-6 grid gap-4" @submit.prevent="open">
   <DraftSteps :titles="titles" :step="step" :locked="busy" @go="go"/>
   <div><h2 ref="heading" tabindex="-1">{{steps[step]?.title??'Revisá la constitución'}}</h2><p class="muted text-sm mt-2">{{steps[step]?.help??'La apertura registra el proyecto y su primer acuerdo. Las condiciones y el capital se gestionan posteriormente.'}}</p></div>
   <p v-if="issue" role="alert" class="notice notice-error">{{issue.message}}</p>
   <div class="flex flex-wrap gap-2"><button type="button" class="button-secondary" :disabled="busy" @click="saveOpening">Guardar borrador en esta pestaña</button><button type="button" class="button-secondary" :disabled="busy" @click="restoreOpening">Recuperar borrador</button><button type="button" class="button-secondary" :disabled="busy" @click="discardOpening">Eliminar borrador guardado</button></div><p class="muted text-xs">Opcional: guardado local sin enviar, para la misma identidad y espacio. No usar en equipos compartidos.</p><p v-if="openingDraftMessage" role="status" class="muted text-sm">{{openingDraftMessage}}</p>
   <fieldset :disabled="busy" class="min-w-0">
    <DraftFields v-if="step<steps.length" :fields="steps[step].fields" :data="draft" prefix="$" :denomination="denomination" :pesos="false" :issue="issue" @change="changed"/>
    <div v-else class="grid gap-3"><section v-for="s in steps" :key="s.title" class="panel p-3"><h3 class="font-semibold mb-2">{{s.title}}</h3><DraftFields :fields="s.fields" :data="draft" prefix="$" :denomination="denomination" :pesos="false" readonly/></section>
     <p class="muted text-sm">La solicitud exacta queda temporalmente en el registro local de recuperación de este navegador. No uses equipos compartidos.</p>
     <label class="flex gap-2 items-start"><input type="checkbox" v-model="confirmed"/>Confirmo los datos del proyecto y acuerdo institucional. Entiendo que no es una simulación.</label>
    </div>
   </fieldset>
   <div class="flex flex-wrap gap-2"><button type="button" class="button-secondary" :disabled="busy||step===0" @click="go(step-1)">Anterior</button><button v-if="step<steps.length" type="button" class="button-primary" :disabled="busy" @click="go(step+1)">Siguiente</button><button v-else type="submit" class="button-primary" :disabled="busy||!confirmed">Registrar apertura</button><button type="button" class="button-secondary" :disabled="busy" @click="cancelOpen">Cancelar formulario</button></div>
  </form>
  <div v-if="page&&section==='projects'&&!showOpen" class="panel overflow-auto" tabindex="0" role="region" aria-label="Catálogo de proyectos"><table class="participant-table financial-table"><thead><tr><th class="p-3">Proyecto</th><th class="p-3">Estado</th><th class="p-3">Condiciones</th><th class="p-3">Vencimiento</th><th class="p-3">Moneda</th></tr></thead><tbody><tr v-for="p in page.items" :key="p.projectId" class="border-t border-slate-200"><td class="p-3"><button class="button-secondary break-anywhere" :disabled="busy" @click="inspect(p.projectId)">{{p.projectId}}</button></td><td class="p-3">{{phase(p.phase)}}</td><td class="p-3">{{p.termsReady?'Configuradas':'Pendientes'}}</td><td class="p-3">{{dt(p.validUntil)}}</td><td class="p-3">{{p.currencyId}}</td></tr></tbody></table><p v-if="!page.items.length" class="p-4 muted">No hay proyectos en esta página del ámbito autorizado.</p><div class="p-3 flex gap-2"><button class="button-secondary" :disabled="busy||!previous.length" @click="back">Anterior</button><button class="button-secondary" :disabled="busy||!page.next" @click="next">Siguiente</button></div></div>
  <section v-if="detail&&section!=='projects'" class="grid gap-4" aria-label="Estado del proyecto"><div class="page-head"><div><p class="eyebrow">Proyecto / {{selected}}</p><h1 class="break-anywhere">{{nav.find(n=>n.key===section)?.label}}</h1><p class="muted text-sm">{{phase(detail.capital.phase)}} · {{detail.terms.termsReady?'Condiciones configuradas':'Condiciones pendientes'}} · Versión contable {{detail.capital.head}}</p><p class="muted text-sm">Unidad del activo: {{detail.capital.assetId}} · Unidad presupuestaria: {{detail.capital.unitId}} · Precisión Q={{detail.capital.Q}}</p></div><div class="flex flex-wrap gap-2"><button v-if="canConfigure&&!showTerms" class="button-primary" :disabled="busy" @click="showTerms=true;section='overview'">Configurar condiciones</button><button class="button-secondary" :disabled="busy||showTerms||!!capitalMode" @click="refreshDetail">Actualizar</button></div></div>
   <FinancialTermsEditor v-if="showTerms" :principal="principal" :workspace="workspace" :observation="detail" :actors="page?.configureActors??[]" :busy="busy" :disabled="blocked||!canConfigure" @submit="configure" @cancel="showTerms=false"/>
   <FinancialCapitalEditor v-else-if="capitalMode" :key="capitalMode" :workspace="workspace" :observation="detail" :mode="capitalMode" :busy="busy" :disabled="blocked||!canCapital" @submit="registerCapital" @cancel="capitalMode=null"/>
   <template v-else>
   <template v-if="section==='overview'">
    <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-3"><MetricCard v-for="metric in [{label:'Capital registrado',key:'capital'},{label:'Desembolso contable',key:'disbursed'},{label:'Devolución contable',key:'returned'},{label:'Saldo disponible',key:'remaining'}]" :key="metric.key" :label="metric.label" :amount="{$bigint:String(detail.capital[metric.key])}" :unit="String(detail.capital.assetId)" raw-units/></div>
    <p class="panel p-4">Reconocimiento histórico: <strong class="break-anywhere">{{detail.capital.recognized}}</strong> cuantos presupuestarios. No se suma al capital en unidades del activo.</p>
   </template>
   <section v-if="section==='agreements'" class="panel p-5 overflow-auto" tabindex="0" role="region" aria-label="Acuerdos de financiación"><h4 class="font-semibold mb-3">Acuerdos de financiación</h4><table class="participant-table financial-table"><thead><tr><th>Acuerdo</th><th>Financiador</th><th>Límite (cuantos)</th><th>Consumido (cuantos)</th></tr></thead><tbody><tr v-for="a in detail.agreements" :key="String(a.agreementId)"><td class="p-2">{{a.agreementId}}</td><td class="p-2">{{a.funderId}}</td><td class="p-2">{{a.totalLimit}}</td><td class="p-2">{{a.spent}}</td></tr></tbody></table><p v-if="!detail.agreements.length" class="muted">Sin acuerdos.</p></section>
   <section v-if="section==='needs'" class="panel p-5 overflow-auto" tabindex="0" role="region" aria-label="Necesidades"><h4 class="font-semibold mb-3">Necesidades</h4><table class="participant-table financial-table"><thead><tr><th>Necesidad</th><th>Beneficiario</th><th>Valoración (cuantos)</th><th>Autorizado (cuantos)</th><th>Reconocido</th><th>Cobertura</th></tr></thead><tbody><tr v-for="n in detail.needs" :key="String(n.needId)"><td class="p-2">{{n.needId}}</td><td class="p-2">{{n.beneficiaryId}}</td><td class="p-2">{{object(n.valuation).amount}}</td><td class="p-2">{{object(n.authorization).limit}}</td><td class="p-2">{{n.paid}}</td><td class="p-2">{{n.coverage==='FULL_REQUIRED'?'Completa obligatoria':'Parcial admitida'}}</td></tr></tbody></table><p v-if="!detail.needs.length" class="muted">Aún no hay necesidades configuradas.</p></section>
   <section v-if="section==='commitments'" class="panel p-5 overflow-auto" tabindex="0" role="region" aria-label="Compromisos"><h4 class="font-semibold mb-3">Compromisos</h4><div v-if="canCapital" class="flex gap-2 flex-wrap mb-3"><button class="button-secondary" :disabled="busy" @click="capitalMode='accredit'">Acreditar ingreso</button><button class="button-primary" :disabled="busy" @click="capitalMode='commit'">Constituir compromiso</button><button class="button-secondary" :disabled="busy||!detail.commitments.length" @click="capitalMode='expand'">Ampliar compromiso</button></div><p class="muted text-xs mb-3">La disponibilidad de estos formularios no concede facultades. Acreditación y registro requieren principales distintos y autorización efectiva.</p><table class="participant-table financial-table"><thead><tr><th>Compromiso</th><th>Acuerdo</th><th>Financiador</th><th>Capital</th><th>Saldo</th></tr></thead><tbody><tr v-for="c in detail.commitments" :key="String(c.commitmentId)"><td class="p-2">{{c.commitmentId}}</td><td class="p-2">{{c.agreementId}}</td><td class="p-2">{{c.funderId}}</td><td class="p-2">{{c.capital}}</td><td class="p-2">{{c.remaining}}</td></tr></tbody></table><p v-if="!detail.commitments.length" class="muted">Aún no hay compromisos contables registrados.</p></section>
   </template>
  </section>
 </section>
 </WorkspaceShell>
</template>
