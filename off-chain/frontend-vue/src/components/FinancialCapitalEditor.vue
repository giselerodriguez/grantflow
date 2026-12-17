<script setup lang="ts">
import {computed,reactive,ref,watch} from 'vue';
import DraftFields from './DraftFields.vue';
import {blankRecord,inspectFields} from '../api/draft-form.ts';
import type {DraftIssue} from '../api/draft-form.ts';
import {capitalCommand,capitalFields} from '../api/financial-capital-form.ts';
import type {CapitalMode} from '../api/financial-capital-form.ts';
import type {FinancialObservation,OwnFaculty} from '../api/financial-institutional.ts';
import type {Obj} from '../api/contracts.ts';
const props=defineProps<{workspace:string;observation:FinancialObservation;mode:CapitalMode;faculties:OwnFaculty[];busy:boolean;disabled:boolean}>();
const emit=defineEmits<{submit:[command:Obj];cancel:[]}>();
const fields=computed(()=>capitalFields(props.mode,props.observation,props.faculties)),draft=reactive(blankRecord(fields.value)),issue=ref<DraftIssue|null>(null),confirmed=ref(false),review=ref(false);
const denomination=computed(()=>({unitId:props.observation.capital.assetId}));
function changed(){issue.value=null;confirmed.value=false;review.value=false;}
watch(draft,changed,{flush:'sync'});
function validate(){issue.value=inspectFields(fields.value,draft,'$');if(issue.value)return null;try{return capitalCommand(props.workspace,props.observation,props.mode,draft,Date.now());}catch(e){issue.value={path:'$',message:e instanceof Error?e.message:'Datos inválidos.'};return null;}}
function submit(){if(props.busy||props.disabled)return;const command=validate();if(!command)return;if(!review.value){review.value=true;return;}if(!confirmed.value)return;confirmed.value=false;emit('submit',command);}
</script>
<template>
 <form class="panel p-5 grid gap-4" @submit.prevent="submit">
  <h2>{{mode==='accredit'?'Acreditar evidencia de ingreso':mode==='commit'?'Constituir compromiso':'Ampliar compromiso'}}</h2>
  <p class="muted text-sm">{{mode==='accredit'?'Requiere facultad Accredit sobre la fuente. No incorpora capital.':'Requiere facultad Write del financiador y evidencia ya acreditada por otro principal. No realiza una transferencia externa.'}} El servidor comprueba las facultades vigentes, la evidencia y la versión.</p>
  <p v-if="issue" class="notice notice-error" role="alert">{{issue.message}}</p>
  <fieldset :disabled="busy||disabled"><DraftFields :fields="fields" :data="draft" prefix="$" :denomination="denomination" :pesos="false" :readonly="review" :issue="issue" @change="changed"/>
  <label v-if="review" class="flex gap-2 items-start mt-3"><input v-model="confirmed" type="checkbox"/>Confirmo estos datos. Si el resultado es incierto consultaré el recibo, sin repetir la operación.</label></fieldset>
  <div class="flex flex-wrap gap-2"><button v-if="review" type="button" class="button-secondary" :disabled="busy||disabled" @click="changed">Editar</button><button class="button-primary" type="submit" :disabled="busy||disabled||(review&&!confirmed)">{{review?'Registrar':'Revisar'}}</button><button type="button" class="button-secondary" :disabled="busy" @click="emit('cancel')">Cancelar</button></div>
 </form>
</template>
