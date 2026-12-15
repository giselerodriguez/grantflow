<script setup lang="ts">
import {onMounted,onBeforeUnmount,ref,shallowRef} from 'vue';
import InstitutionalWorkspace from './InstitutionalWorkspace.vue';
import {institutionalSession} from './api/institutional.ts';
import type {Identity} from './api/institutional.ts';
const identity=shallowRef<Identity|null>(null),loading=ref(true),error=ref(''),entry=ref(''),workspace=ref('');
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
let timer:ReturnType<typeof setTimeout>|undefined,checking=false,epoch=0;
function remember(value:string){if(identity.value)try{const key='gf.workspace.'+identity.value.principal;if(value)sessionStorage.setItem(key,value);else sessionStorage.removeItem(key);}catch{/* selección no es autoridad */}}
function clearWorkspace(){remember('');workspace.value='';}
function selectRemembered(){if(!identity.value)return;try{const saved=sessionStorage.getItem('gf.workspace.'+identity.value.principal);if(saved&&uuid.test(saved)){entry.value=saved;workspace.value=saved;}}catch{/* selección manual */}}
function arm(){clearTimeout(timer);if(identity.value)timer=setTimeout(()=>{epoch++;identity.value=null;workspace.value='';error.value='Sesión vencida. Iniciá sesión nuevamente.';},Math.max(0,identity.value.expires*1000-Date.now()));}
async function session(){if(checking)return;checking=true;const started=epoch;loading.value=true;error.value='';try{const current=await institutionalSession();if(started!==epoch)return;if(identity.value?.principal!==current?.principal){workspace.value='';identity.value=current;selectRemembered();}else identity.value=current;arm();}catch{if(started===epoch){identity.value=null;workspace.value='';error.value='No se pudo consultar la sesión.';}}finally{loading.value=false;checking=false;}}
function enter(){if(uuid.test(entry.value.trim())){workspace.value=entry.value.trim();remember(workspace.value);error.value='';}else error.value='Ingresá el UUID del workspace asignado por tu institución.';}
function focus(){if(!document.hidden)void session();}
async function logout(){if(!identity.value)return;try{const r=await fetch('/auth/logout',{method:'POST',headers:{'X-GF-Principal':identity.value.principal},credentials:'same-origin',cache:'no-store'});if(!r.ok)throw Error();epoch++;clearTimeout(timer);identity.value=null;workspace.value='';error.value='';}catch{error.value='No se confirmó el cierre de sesión. Actualizá la sesión.';}}
onMounted(()=>{void session();window.addEventListener('focus',focus);});
onBeforeUnmount(()=>{epoch++;clearTimeout(timer);window.removeEventListener('focus',focus);});
</script>
<template>
  <section class="panel p-4" aria-label="Sesión institucional">
    <div class="flex flex-wrap items-center gap-3"><strong>GrantFlow institucional</strong><span class="pill">Simulación hipotética · sin fondos reales</span>
      <span v-if="identity" class="muted text-xs break-anywhere">{{ identity.principal }}</span>
      <button v-if="identity" class="button-secondary" @click="logout">Cerrar sesión local</button><button class="button-secondary" :disabled="loading" @click="session">Comprobar sesión</button></div>
    <p v-if="loading" role="status">Comprobando identidad…</p><p v-if="error" class="notice notice-error" role="alert">{{ error }}</p>
    <div v-if="!loading&&!identity" class="mt-3"><a href="/auth/login" class="button-primary">Iniciar sesión institucional</a></div>
    <form v-if="identity&&!workspace" class="grid gap-3 mt-3" @submit.prevent="enter"><label for="workspace">UUID del workspace asignado</label><input id="workspace" v-model="entry" class="field" maxlength="36" required/><p class="muted text-sm">El UUID no concede acceso. El servidor comprueba las membresías y permisos vigentes.</p><p class="muted text-sm">Para recuperar escrituras inciertas, este navegador guarda temporalmente la solicitud exacta en IndexedDB hasta obtener un resultado confirmado. No uses un equipo compartido para datos sensibles.</p><button type="submit" class="button-primary justify-self-start">Abrir workspace</button></form>
    <div v-if="identity&&workspace" class="flex flex-wrap gap-2 items-center mt-2"><span class="mono text-xs break-anywhere">Workspace: {{ workspace }}</span><button class="button-secondary" @click="clearWorkspace">Cambiar workspace</button></div>
  </section>
  <InstitutionalWorkspace v-if="identity&&workspace" :key="identity.principal+'/'+workspace" :principal="identity.principal" :workspace="workspace"/>
</template>
