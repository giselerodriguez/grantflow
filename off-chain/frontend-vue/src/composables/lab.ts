import type {Comparison,History,ClosingCommand,PreparedClosing} from '../api/lifecycle.ts';
import type { PlanRequest, SimulationResult } from '../api/simulation.ts';
import { inject, ref, shallowRef } from 'vue';
import type { InjectionKey } from 'vue';
import { createClient } from '../api/client.ts';
import type { Obj, ScenarioInfo, ScenarioView } from '../api/contracts.ts';

import type { PreparedRevision, RevisionCommand } from '../api/financial.ts';

export function createLab() {
  const client = createClient();
  const catalog = shallowRef<ScenarioInfo[]>([]);
  const active = shallowRef<ScenarioView | null>(null);
  const busy = ref(false), error = ref(''), notice = ref('');
  async function run(task: () => Promise<void>) {
    if (busy.value) return;
    busy.value = true; error.value = ''; notice.value = '';
    try { await task(); }
    catch (e) { error.value = e instanceof Error ? e.message : 'No se pudo confirmar la operación.'; }
    finally { busy.value = false; }
  }
  async function selectInternal(id: string) {
    active.value = null; // nunca dejar la vista de otra rama como si fuese la activa
    if (id) {
      const inspected = await client.inspect(id);
      catalog.value = catalog.value.map(i => i.id === id ? inspected.info : i);
      active.value = inspected;
    }
  }
  async function refreshInternal(preferred?: string) {
    const prior = preferred ?? active.value?.info.id;
    active.value = null; catalog.value = [];
    catalog.value = await client.list();
    const id = catalog.value.some(i => i.id === prior) ? prior : catalog.value[0]?.id;
    await selectInternal(id ?? '');
  }
  function requireActive(source: ScenarioInfo) {
    if (active.value?.info.id!==source.id || active.value.info.head!==source.head) throw Error('El escenario cambió. Prepará nuevamente la operación.');
  }
  return { catalog, active, busy, error, notice,
    async plan(source: ScenarioView, request: PlanRequest): Promise<SimulationResult|null> {
      let result: SimulationResult|null = null;
      await run(async()=>{requireActive(source.info); result=await client.plan(source,request); notice.value='Consulta matemática finalizada. No se registró ningún desembolso.';});
      return result;
    },
    async compare(source:ScenarioView,other:ScenarioInfo,request:PlanRequest):Promise<Comparison|null>{
      let result:Comparison|null=null;await run(async()=>{requireActive(source.info);result=await client.compare(source,other,request);notice.value='Comparación de instantáneas finalizada. Sin operaciones financieras.';});return result;
    },
    async history(source:ScenarioView):Promise<History|null>{
      let result:History|null=null;await run(async()=>{requireActive(source.info);result=await client.history(source);notice.value='Archivo e historial comprobados.';});return result;
    },
    async prepareClosing(source:ScenarioView,command:ClosingCommand):Promise<PreparedClosing|null>{
      let result:PreparedClosing|null=null;await run(async()=>{requireActive(source.info);result=await client.prepareClosing(source,command);notice.value='Cierre preparado. Todavía no aplicado.';});return result;
    },
    async prepareRevision(source: ScenarioInfo, command: RevisionCommand): Promise<PreparedRevision|null> {
      let result: PreparedRevision|null = null;
      await run(async()=>{requireActive(source); result=await client.prepareRevision(source,command); notice.value='Revisión preparada. Todavía no aplicada.';});
      return result;
    },
    applyOperation: (source: ScenarioInfo, operation: Obj) => run(async()=>{
      requireActive(source);
      active.value=null; // nunca mantener una cabeza posiblemente obsoleta tras un intento de escritura
      const applied = await client.applyOperation(source,operation);
      // El acuse de escritura y la lectura posterior son dos resultados distintos.
      catalog.value = catalog.value.map(i => i.id === applied.id ? applied : i);
      try { await selectInternal(source.id); }
      catch { throw Error('Operación hipotética confirmada, pero no se pudo actualizar la vista. Actualizá el catálogo; no repitas la operación.'); }
      notice.value='Operación hipotética aplicada. Estado y registro actualizados.';
    }),
    refresh: () => run(() => refreshInternal()),
    select: (id: string) => run(() => selectInternal(id)),
    createExample: (id: string, label: string) => run(async () => {
      const created = await client.createExample(id, label);
      await refreshInternal(created.id); notice.value = 'Escenario creado. Sin aportes constituidos.';
    }),
    forkActive: (id: string, label: string) => run(async () => {
      const source = active.value?.info;
      if (!source) throw Error('Seleccioná un escenario');
      const fork = await client.fork(source, id, label);
      await refreshInternal(fork.id); notice.value = 'Rama creada. El escenario de origen permanece intacto.';
    }),
    removeActive: () => run(async () => {
      const source = active.value?.info;
      if (!source) throw Error('Seleccioná un escenario');
      await client.remove(source);
      await refreshInternal(); notice.value = 'Escenario retirado del catálogo temporal.';
    }),
    importFile: (file: File, digest: string) => run(async () => {
      if (file.size > 16 * 1024 * 1024) throw Error('Archivo superior a 16 MiB');
      const archive = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(await file.arrayBuffer());
      const restored = await client.importArchive(archive, digest.trim() || null);
      await refreshInternal(restored.id); notice.value = 'Escenario reconstruido por el laboratorio.';
    }),
    exportActive: () => run(async () => {
      const id = active.value?.info.id;
      if (!id) throw Error('Seleccioná un escenario');
      const { archive, digest } = await client.exportArchive(id);
      const url = URL.createObjectURL(new Blob([archive], { type: 'application/json' }));
      const a = document.createElement('a'); a.href = url; a.download = `${id}.json`; a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      notice.value = `Archivo exportado. Huella lógica: ${digest}`;
    }),
  };
}
export const labKey: InjectionKey<ReturnType<typeof createLab>> = Symbol('GrantFlowLab');
export function useLab() {
  const lab = inject(labKey);
  if (!lab) throw Error('Contexto del laboratorio ausente');
  return lab;
}
