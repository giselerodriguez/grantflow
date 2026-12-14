import type {Comparison,History,ClosingCommand,PreparedClosing} from '../api/lifecycle.ts';
import type { PlanRequest, SimulationResult } from '../api/simulation.ts';
import { inject, ref, shallowRef } from 'vue';
import type { InjectionKey } from 'vue';
import { createClient, UnconfirmedWrite } from '../api/client.ts';
import type { DraftPreview } from '../api/client.ts';
import type { Obj, ScenarioInfo, ScenarioView } from '../api/contracts.ts';

import type { PreparedRevision, RevisionCommand } from '../api/financial.ts';

export function createLab(client = createClient()) {
  const catalog = shallowRef<ScenarioInfo[]>([]);
  const active = shallowRef<ScenarioView | null>(null);
  const busy = ref(false), error = ref(''), notice = ref('');
  const reconciliation = ref(''), refreshedAfterWrite = ref(false);
  function requireReconciled() {
    if (reconciliation.value) throw Error('Hay una escritura pendiente de reconciliación. Actualizá y comprobá el estado antes de operar.');
  }
  function invalidate(message: string) {
    active.value = null; catalog.value = [];
    reconciliation.value = message; refreshedAfterWrite.value = false;
  }
  async function afterWrite(refresh: () => Promise<void>, context = '') {
    try { await refresh(); }
    catch {
      const message = 'Operación confirmada, pero no se pudo actualizar la vista. Actualizá el catálogo; no repitas la operación.' + (context ? ` ${context}` : '');
      invalidate(message); throw Error(message);
    }
  }
  async function run(task: () => Promise<void>) {
    if (busy.value) return;
    busy.value = true; error.value = ''; notice.value = '';
    try { await task(); }
    catch (e) {
      if (e instanceof UnconfirmedWrite) invalidate(e.message);
      error.value = e instanceof Error ? e.message : 'No se pudo confirmar la operación.';
    }
    finally { busy.value = false; }
  }
  async function selectInternal(id: string) {
    active.value = null; // nunca dejar la vista de otra rama como si fuese la activa
    if (id) {
      const inspected = await client.inspect(id);
      catalog.value = catalog.value.map(i => i.id === id ? inspected.info : i);
      active.value = inspected;
      return inspected;
    }
    return null;
  }
  async function refreshInternal(preferred?: string) {
    const prior = preferred ?? active.value?.info.id;
    active.value = null; catalog.value = [];
    catalog.value = await client.list();
    const id = catalog.value.some(i => i.id === prior) ? prior : catalog.value[0]?.id;
    await selectInternal(id ?? '');
  }
  async function refreshCreated(created: ScenarioInfo) {
    await refreshInternal(created.id);
    if (active.value?.info.id !== created.id || active.value.info.head !== created.head) throw Error('Estado posterior distinto del acuse');
  }
  function requireActive(source: ScenarioInfo) {
    if (active.value?.info.id!==source.id || active.value.info.head!==source.head) throw Error('El escenario cambió. Prepará nuevamente la operación.');
  }
  return { catalog, active, busy, error, notice, reconciliation, refreshedAfterWrite,
    acknowledgeReconciliation: () => {
      if (!busy.value && reconciliation.value && refreshedAfterWrite.value) {
        reconciliation.value = ''; refreshedAfterWrite.value = false; error.value = '';
        notice.value = 'Reconciliación reconocida por el operador.';
      }
    },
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
      requireReconciled(); requireActive(source);
      active.value=null; // nunca mantener una cabeza posiblemente obsoleta tras un intento de escritura
      const applied = await client.applyOperation(source,operation);
      // El acuse de escritura y la lectura posterior son dos resultados distintos.
      catalog.value = catalog.value.map(i => i.id === applied.id ? applied : i);
      await afterWrite(async () => {
        const inspected = await selectInternal(source.id);
        if (inspected?.info.head !== applied.head) throw Error('Cabeza posterior distinta del acuse');
      });
      notice.value='Operación hipotética aplicada. Estado y registro actualizados.';
    }),
    refresh: () => run(async () => { refreshedAfterWrite.value = false; await refreshInternal(); if (reconciliation.value) refreshedAfterWrite.value = true; }),
    select: (id: string) => run(async () => { await selectInternal(id); }),
    async prepareDraft(draft: Obj): Promise<DraftPreview|null> {
      let result: DraftPreview|null = null;
      await run(async()=>{result=await client.prepareDraft(draft);});
      return result;
    },
    async confirmDraft(draft:Obj, prepared:DraftPreview):Promise<boolean> {
      let confirmed=false;
      await run(async()=>{
        requireReconciled();
        const context=`ID esperado: ${prepared.info.id}. Raíz: ${prepared.info.root}. Cabeza inicial: ${prepared.info.head}.`;
        let created:ScenarioInfo;
        try { created=await client.confirmDraft(draft,prepared); }
        catch(e){ if(e instanceof UnconfirmedWrite)throw new UnconfirmedWrite(e,context);throw e; }
        await afterWrite(async()=>{
          await refreshCreated(created);
          if(active.value?.info.root!==created.root||active.value.info.label!==created.label)throw Error('Identidad posterior distinta del acuse');
        },context);
        confirmed=true;notice.value='Proyecto hipotético creado. Exportalo para conservarlo al apagar el servidor.';
      });
      return confirmed;
    },
    createExample: (id: string, label: string) => run(async () => {
      requireReconciled();
      const created = await client.createExample(id, label);
      await afterWrite(() => refreshCreated(created)); notice.value = 'Escenario creado. Sin aportes constituidos.';
    }),
    forkActive: (id: string, label: string) => run(async () => {
      requireReconciled();
      const source = active.value?.info;
      if (!source) throw Error('Seleccioná un escenario');
      const fork = await client.fork(source, id, label);
      await afterWrite(() => refreshCreated(fork)); notice.value = 'Rama creada. El escenario de origen permanece intacto.';
    }),
    removeActive: () => run(async () => {
      requireReconciled();
      const source = active.value?.info;
      if (!source) throw Error('Seleccioná un escenario');
      await client.remove(source);
      await afterWrite(async () => { await refreshInternal(); if (catalog.value.some(i => i.id === source.id)) throw Error('Retiro no reconciliado'); }); notice.value = 'Escenario retirado del catálogo temporal.';
    }),
    importFile: (file: File, digest: string) => run(async () => {
      requireReconciled();
      if (file.size > 16 * 1024 * 1024) throw Error('Archivo superior a 16 MiB');
      const archive = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(await file.arrayBuffer());
      const restored = await client.importArchive(archive, digest.trim() || null);
      await afterWrite(() => refreshCreated(restored)); notice.value = 'Escenario reconstruido por el laboratorio.';
    }),
    exportActive: () => run(async () => {
      const source = active.value;
      if (!source) throw Error('Seleccioná un escenario');
      const { archive, digest } = await client.exportVerified(source);
      requireActive(source.info);
      const id = source.info.id;
      const url = URL.createObjectURL(new Blob([archive], { type: 'application/json' }));
      const a = document.createElement('a'); a.href = url; a.download = `${id}.json`; a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      notice.value = `Archivo comprobado y exportado. Huella lógica: ${digest}`;
    }),
  };
}
export const labKey: InjectionKey<ReturnType<typeof createLab>> = Symbol('GrantFlowLab');
export function useLab() {
  const lab = inject(labKey);
  if (!lab) throw Error('Contexto del laboratorio ausente');
  return lab;
}
