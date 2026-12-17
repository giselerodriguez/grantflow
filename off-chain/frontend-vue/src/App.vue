<script setup lang="ts">
import {onMounted} from 'vue';
import {RouterLink,RouterView,useRoute} from 'vue-router';
import {useLab} from './composables/lab.ts';
import WorkspaceShell from './components/WorkspaceShell.vue';
const { institutional,pendingKey,recoveryResult,receiptAbsent,reconcileDurable,catalog,active,busy,error,notice,refresh,select,reconciliation,refreshedAfterWrite,acknowledgeReconciliation }=useLab();
const route=useRoute();
function choose(event:Event){void select((event.target as HTMLSelectElement).value);}
onMounted(()=>{void refresh();});
</script>
<template>
 <WorkspaceShell :mode="institutional?'Hipotético · institucional':'Hipotético · nominal'" :nav-key="route.path" :busy="busy" home>
  <template #selector>
      <label for="scenario-select" class="field-label">Escenario activo</label>
      <select id="scenario-select" class="field w-full mb-3" :value="active?.info.id ?? ''" :disabled="busy || !catalog.length" @change="choose">
        <option value="" disabled>Seleccioná un escenario</option>
        <option v-if="active && !catalog.some(i=>i.id===active?.info.id)" :value="active.info.id">{{ active.info.label }} (fuera de página)</option>
        <option v-for="item in catalog" :key="item.id" :value="item.id">{{ item.label }} ({{ item.id }})</option>
      </select>
  </template>
  <template #navigation>

        <RouterLink class="nav-item" to="/">Laboratorio de proyectos</RouterLink>
        <RouterLink class="nav-item" to="/resumen">Resumen financiero</RouterLink>
        <RouterLink class="nav-item" to="/participantes">Participantes</RouterLink>
        <RouterLink class="nav-item" to="/necesidades">Necesidades</RouterLink>
        <RouterLink class="nav-item" to="/acuerdos">Acuerdos</RouterLink>
        <RouterLink class="nav-item" to="/compromisos">Compromisos</RouterLink>
        <RouterLink class="nav-item" to="/simulacion">Simulación</RouterLink>
        <RouterLink class="nav-item" to="/comparacion">Comparación</RouterLink>
        <RouterLink class="nav-item" to="/historial">Historial</RouterLink>
        <RouterLink class="nav-item" to="/cierre">Recuperación y cierre</RouterLink>
  </template>
  <template #sidebar-footer>

      <p class="text-xs muted mt-7">{{ institutional ? 'Catálogo durable · Workspace autorizado' : 'Catálogo temporal · Exportá los escenarios antes de apagar el servidor.' }}</p>
      <p class="text-xs muted mt-3">{{ institutional ? 'CORE-08F2 · Laboratorio' : 'CORE-07B6B · Aceptación local' }}</p>
  </template>
      <section v-if="reconciliation" class="notice notice-error mb-4" aria-labelledby="reconciliation-title">
        <h2 id="reconciliation-title">Reconciliación requerida</h2>
        <p role="alert" class="mt-2">{{ reconciliation }}</p>
        <p v-if="!pendingKey" class="mt-2 text-sm">Las escrituras están bloqueadas. Podés consultar el catálogo, el resumen y el historial para comprobar qué sucedió. No reenvíes el comando anterior.</p>
        <p v-if="pendingKey" class="mt-2 text-sm">Consultá el acuse con la clave original. No se creará otra solicitud. La ausencia de acuse no demuestra rollback.</p>
        <div v-if="pendingKey" class="flex flex-wrap gap-2 mt-3"><button class="button-secondary" :disabled="busy" @click="reconcileDurable()">Consultar acuse</button><button v-if="receiptAbsent" class="button-secondary" :disabled="busy" @click="reconcileDurable(true)">Reenviar explícitamente la solicitud exacta</button></div>
        <div v-else class="flex flex-wrap gap-2 mt-3">
          <button type="button" class="button-secondary" :disabled="busy" @click="refresh()">Actualizar para reconciliar</button>
          <button type="button" class="button-secondary" :disabled="busy || !refreshedAfterWrite" @click="acknowledgeReconciliation()">Revisé el estado y reconozco el resultado</button>
        </div>
      </section>
      <pre v-if="recoveryResult" class="technical-json mb-4" role="status">{{ recoveryResult }}</pre>
      <div v-if="error && error!==reconciliation" role="alert" class="notice notice-error mb-4">{{ error }}</div>
      <div v-else-if="notice" role="status" class="notice mb-4">{{ notice }}</div>
      <p v-if="busy" role="status" class="muted text-sm mb-3">Consultando el laboratorio…</p>
      <RouterView />
 </WorkspaceShell>
</template>
