import { inject, ref, shallowRef } from 'vue';
import type { InjectionKey } from 'vue';
import { createClient } from '../api/client.ts';
import type { ScenarioInfo, ScenarioView } from '../api/contracts.ts';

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
  return { catalog, active, busy, error, notice,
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
