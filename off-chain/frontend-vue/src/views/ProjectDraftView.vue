<script setup lang="ts">
import { computed, nextTick, reactive, ref } from 'vue';
import { RouterLink, onBeforeRouteLeave, useRouter } from 'vue-router';
import { useLab } from '../composables/lab.ts';
import DraftFields from '../components/DraftFields.vue';
import DraftEconomicReview from '../components/DraftEconomicReview.vue';
import { referenceChoices, firstReferenceIssue, pesosEnabled } from '../api/draft-presentation.ts';
import type { Obj } from '../api/contracts.ts';
import { draftSteps,newDraft,newReview,invalidateReview,prepareReview,takeReview,firstDraftIssue,emptyProject,stepForPath,fieldId,childRecord } from '../api/draft-form.ts';
import type { DraftIssue } from '../api/draft-form.ts';
const lab=useLab(),router=useRouter();
const {busy,error,reconciliation,catalog}=lab;
const draft=reactive(newDraft()), review=reactive(newReview());
const step=ref(0),issue=ref<DraftIssue|null>(null),dirty=ref(false),allowEmpty=ref(false),working=ref(false);
const heading=ref<HTMLElement|null>(null);
const finalStep=draftSteps.length;
const empty=computed(()=>emptyProject(draft));
const denomination=computed(()=>childRecord(draft.denomination));
const pesos=computed(()=>pesosEnabled(denomination.value));
const references=computed(()=>referenceChoices(draft));
const preparedDraft=computed(()=>review.snapshot ? JSON.parse(review.snapshot) as Obj : null);
const locked=computed(()=>busy.value||working.value);
const ready=computed(()=>!!review.preview&&!!preparedDraft.value&&!locked.value&&!reconciliation.value&&(lab.institutional||catalog.value.length<16)&&(!empty.value||allowEmpty.value));
function changed(){dirty.value=true;issue.value=null;allowEmpty.value=false;invalidateReview(review);}
async function go(index:number){if(locked.value)return;step.value=index;await nextTick();heading.value?.focus();}
async function showIssue(value:DraftIssue){issue.value=value;const index=stepForPath(value.path);if(index>=0)step.value=index;await nextTick();const field=document.getElementById(fieldId(value.path));if(field instanceof HTMLElement)field.focus();else heading.value?.focus();}
async function prepare(){
  if(locked.value)return;
  const problem=firstDraftIssue(draft)??firstReferenceIssue(draft,references.value);if(problem){invalidateReview(review);await showIssue(problem);return;}
  if(empty.value&&!allowEmpty.value){invalidateReview(review);issue.value={path:'$',message:'Confirmá explícitamente que querés una génesis sin necesidades o acuerdos.'};return;}
  issue.value=null;working.value=true;
  try{
    const ok=await prepareReview(review,draft,lab.prepareDraft);
    if(!ok&&error.value){working.value=false;const match=/^(\$[^:]*): (.*)$/.exec(error.value);if(match)await showIssue({path:match[1],message:match[2]});}
  }finally{working.value=false;}
}
async function confirm(){
  if(!ready.value)return;
  const request=takeReview(review,draft);if(!request){issue.value={path:'$',message:'El borrador cambió. Preparalo nuevamente.'};return;}
  working.value=true;
  try{
    const ok=await lab.confirmDraft(request.draft,request.preview);
    if(ok){dirty.value=false;working.value=false;await router.push('/resumen');}
  }finally{working.value=false;}
}
onBeforeRouteLeave(()=>!working.value&&(!dirty.value||window.confirm('El borrador no se guarda al salir. ¿Querés abandonar el formulario?')));
</script>
<template>
  <div class="page-head"><div><p class="eyebrow">Laboratorio / Nuevo proyecto</p><h1>Crear proyecto propio</h1><p class="muted mt-2">Simulación nominal. No constituye fondos ni autoriza operaciones efectivas.</p></div><RouterLink class="button-secondary" to="/">Volver al catálogo</RouterLink></div>
  <section class="panel p-4 md:p-6 mb-5">
    <p class="muted text-sm mb-2">Paso {{ step+1 }} de {{ finalStep+1 }}</p>
    <nav aria-label="Pasos de creación" class="flex flex-wrap gap-2 mb-4"><button v-for="(s,index) in draftSteps" :key="s.title" :class="step===index?'button-primary':'button-secondary'" type="button" :disabled="locked" :aria-current="step===index?'step':undefined" @click="go(index)">{{ index+1 }}. {{ s.title }}</button><button :class="step===finalStep?'button-primary':'button-secondary'" type="button" :disabled="locked" :aria-current="step===finalStep?'step':undefined" @click="go(finalStep)">6. Revisión</button></nav>
    <h2 ref="heading" tabindex="-1">{{ draftSteps[step]?.title??'Revisión integral' }}</h2>
    <p class="muted text-sm mt-2 mb-4">{{ draftSteps[step]?.help??'Revisá todos los datos y solicitá una preparación al servidor antes de confirmar.' }}</p>
    <p v-if="issue" role="alert" class="notice notice-error mb-4">{{ issue.path }}: {{ issue.message }}</p>
    <datalist v-for="(choices,kind) in references" :id="`draft-ref-${kind}`" :key="kind"><option v-for="choice in choices" :key="choice" :value="choice" /></datalist>
    <fieldset v-if="step<finalStep" :disabled="locked" class="min-w-0">
      <DraftFields :fields="draftSteps[step].fields" :data="draft" :denomination="denomination" :pesos="pesos" prefix="$" :issue="issue" @change="changed" />
    </fieldset>
    <div v-else class="grid gap-4">
      <template v-if="!review.preview"><details v-for="(s,index) in draftSteps" :key="s.title" class="panel p-3"><summary class="font-semibold cursor-pointer">{{ index+1 }}. {{ s.title }}</summary><div class="mt-3"><DraftFields :fields="s.fields" :data="draft" :denomination="denomination" :pesos="pesos" prefix="$" readonly /></div></details></template>
      <label v-if="empty" class="notice flex items-start gap-2 text-sm"><input v-model="allowEmpty" type="checkbox" :disabled="locked" @change="invalidateReview(review)" /> Entiendo que el proyecto no tiene necesidades o acuerdos declarados. El contrato actual no permite añadirlos después de constituir la génesis.</label>
      <button class="button-secondary justify-self-start" type="button" :disabled="locked||(empty&&!allowEmpty)" @click="prepare">Preparar borrador en el servidor</button>
      <DraftEconomicReview v-if="review.preview && preparedDraft" :snapshot="preparedDraft" :preview="review.preview" />
      <p v-if="reconciliation" class="notice notice-error">Reconciliá la escritura pendiente en el aviso general antes de confirmar. No reenvíes una solicitud indeterminada.</p>
      <p v-if="!lab.institutional && catalog.length>=16" class="notice">El catálogo temporal está completo.</p>
      <button class="button-primary justify-self-start" type="button" :disabled="!ready" @click="confirm">{{ lab.institutional ? 'Confirmar creación durable' : 'Confirmar creación temporal' }}</button>
      <p class="muted text-xs">Después de un intento de confirmación se exige una nueva preparación. {{ lab.institutional ? 'El escenario se registra en el workspace autorizado.' : 'El escenario constituido debe exportarse para conservarlo.' }}</p>
    </div>
    <div class="flex flex-wrap justify-between gap-2 mt-5"><button class="button-secondary" type="button" :disabled="locked||step===0" @click="go(step-1)">Anterior</button><button class="button-primary" type="button" :disabled="locked||step===finalStep" @click="go(step+1)">Siguiente</button></div>
  </section>
</template>
