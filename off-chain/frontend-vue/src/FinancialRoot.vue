<script setup lang="ts">
import {onMounted,onBeforeUnmount,ref,shallowRef} from 'vue';
import FinancialWorkspace from './FinancialWorkspace.vue';
import WorkspaceShell from './components/WorkspaceShell.vue';
import {financialSession} from './api/financial-institutional.ts';
import type {FinancialIdentity} from './api/financial-institutional.ts';
import {isId} from './api/contracts.ts';
const identity=shallowRef<FinancialIdentity|null>(null),loading=ref(true),checking=ref(false),loggingOut=ref(false),blocked=ref(false),expiresSoon=ref(false),error=ref(''),entry=ref(''),workspace=ref('');
let timer:ReturnType<typeof setTimeout>|undefined,warning:ReturnType<typeof setTimeout>|undefined,epoch=0,disposed=false;
function clearTimers(){clearTimeout(timer);clearTimeout(warning);expiresSoon.value=false;}
function forget(){epoch++;clearTimers();identity.value=null;workspace.value='';entry.value='';blocked.value=false;}
function expire(){forget();error.value='La sesión venció. Volvé a iniciar sesión.';}
function arm(){clearTimers();if(!identity.value)return;const remaining=identity.value.expires*1000-Date.now();if(remaining<=0){expire();return;}timer=setTimeout(expire,remaining);if(remaining<=120000)expiresSoon.value=true;else warning=setTimeout(()=>{expiresSoon.value=true;},remaining-120000);}
async function session(){
 if(checking.value||loggingOut.value||disposed)return;
 checking.value=true;const started=epoch;
 try{
  const current=await financialSession();if(started!==epoch||disposed)return;
  if(!current){if(identity.value)expire();else{forget();error.value='';}return;}
  if(identity.value?.principal!==current.principal){workspace.value='';entry.value='';}
  identity.value=current;blocked.value=false;error.value='';arm();
 }catch(e){if(started===epoch&&!disposed){blocked.value=true;error.value='No se pudo comprobar la sesión. Comprobala nuevamente; no reenvíes operaciones pendientes.';}}
 finally{checking.value=false;loading.value=false;}
}
function focus(){if(!document.hidden)void session();}
async function logout(){if(!identity.value||checking.value||loggingOut.value||loading.value)return;loggingOut.value=true;const started=epoch;try{const r=await fetch('/auth/logout',{method:'POST',credentials:'same-origin',cache:'no-store',redirect:'error',headers:{'X-GF-Principal':identity.value.principal}});if(!r.ok)throw Error();if(started!==epoch||disposed)return;forget();error.value='';}catch{if(started===epoch&&!disposed){blocked.value=true;error.value='No se confirmó el cierre de sesión. Comprobá la sesión.';}}finally{loggingOut.value=false;}}
function enter(){if(blocked.value)return;if(isId(entry.value.trim())){workspace.value=entry.value.trim();error.value='';}else error.value='Ingresá el identificador del espacio asignado por tu institución.';}
onMounted(()=>{void session();window.addEventListener('focus',focus);});onBeforeUnmount(()=>{disposed=true;epoch++;clearTimers();window.removeEventListener('focus',focus);});
</script>
<template>
 <FinancialWorkspace v-if="identity&&workspace" :key="identity.principal+'/'+workspace" :principal="identity.principal" :workspace="workspace" :blocked="blocked||loggingOut">
  <template #actions><button class="theme-button" type="button" :disabled="checking||loggingOut" @click="logout">Cerrar sesión</button></template>
  <template #session>
   <section class="panel p-4 mb-5 grid gap-2" aria-label="Sesión institucional"><div class="flex items-center flex-wrap gap-3"><span class="muted">Espacio: <strong>{{workspace}}</strong></span><button class="button-secondary" :disabled="blocked||loggingOut" @click="workspace=''">Cambiar espacio</button><button class="button-secondary" :disabled="checking||loggingOut" @click="session">Comprobar sesión</button></div>
    <p class="muted text-sm" role="status">Sesión válida hasta {{new Date(identity.expires*1000).toLocaleTimeString('es-AR')}}. {{expiresSoon?'Quedan menos de dos minutos; guardá explícitamente el borrador de apertura o condiciones si querés recuperarlo después de iniciar sesión.':''}}</p><p v-if="error" class="notice notice-error" role="alert">{{error}}</p>
    <p class="muted text-xs">Laboratorio · Registro institucional, no transferencia externa de activos. No habilitado para producción.</p>
   </section>
  </template>
 </FinancialWorkspace>
 <WorkspaceShell v-else mode="Contabilidad institucional · SP-PostgreSQL" nav-key="session" :navigation="false" :busy="loading">
  <template #actions><button v-if="identity" class="theme-button" :disabled="checking||loggingOut" @click="logout">Cerrar sesión</button></template>
  <section class="panel p-5 grid gap-3"><div class="flex flex-wrap justify-between gap-2"><h1>Acceso institucional</h1><a class="button-secondary" href="/profiles">Elegir perfil de proyecto</a></div><p class="muted">Registro institucional, no transferencia externa de activos. Laboratorio no habilitado para producción.</p><p v-if="error" class="notice notice-error" role="alert">{{error}}</p><p v-if="loading" role="status">Comprobando sesión…</p>
   <div v-if="!loading&&!identity" class="flex gap-2 flex-wrap"><a class="button-primary" href="/auth/login">Iniciar sesión institucional</a><button class="button-secondary" :disabled="checking||loggingOut" @click="session">Comprobar sesión</button></div>
   <button v-if="identity&&blocked" class="button-secondary justify-self-start" :disabled="checking||loggingOut" @click="session">Comprobar sesión</button>
   <form v-if="identity&&!loading&&!blocked&&!loggingOut" class="grid gap-3" @submit.prevent="enter"><h2>Ingresá a tu espacio de trabajo</h2><label for="finance-workspace">Identificador del espacio asignado por la institución</label><input id="finance-workspace" v-model="entry" class="field" maxlength="128" required autocomplete="off"/><p class="muted text-sm">El identificador no concede acceso. Sólo se muestran proyectos y facultades vigentes del ámbito autorizado.</p><button type="submit" class="button-primary justify-self-start">Ver proyectos</button></form>
  </section>
 </WorkspaceShell>
</template>
