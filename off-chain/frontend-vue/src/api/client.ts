import {readComparison,readHistory,readClosing} from './lifecycle.ts';
import type {Comparison,History,ClosingCommand,PreparedClosing} from './lifecycle.ts';
import { readSimulation } from './simulation.ts';
import type { PlanRequest, SimulationResult } from './simulation.ts';
import { readPrepared } from './financial.ts';
import type { PreparedRevision, RevisionCommand } from './financial.ts';
import { info, isDigest, isId, object, view } from './contracts.ts';
import type { Obj, ScenarioInfo, ScenarioView } from './contracts.ts';

const messages: Record<string, string> = {
  scenario_id: 'El identificador no es válido o ya está en uso.',
  unknown_scenario: 'El escenario ya no está en el catálogo.',
  catalog_limit: 'El catálogo temporal alcanzó su límite.',
  stale_head: 'El escenario cambió. Actualizá su estado.',
  invalid_json: 'El documento no contiene JSON válido.',
};
class ExplicitRejection extends Error {}
export class UnconfirmedWrite extends Error {
  constructor(cause: unknown) {
    super('Resultado indeterminado: respuesta ausente o incompatible; no se confirmó la escritura. Actualizá el catálogo y comprobá el historial antes de volver a intentar.', {cause});
  }
}
export function createClient(transport: typeof fetch = fetch) {
  async function call(action: string, fields: Obj, expected: string | string[]): Promise<Obj> {
    const response = await transport('/api', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'X-GrantFlow-Local': '1' },
      body: JSON.stringify({ ...fields, action }), credentials: 'same-origin', cache: 'no-store',
    });
    const data = object(await response.json());
    if (!response.ok || !(typeof expected === 'string' ? data.status === expected : typeof data.status === 'string' && expected.includes(data.status))) {
      const reason = typeof data.reason === 'string' ? data.reason : `HTTP ${response.status}`;
      const message = Object.hasOwn(messages, reason) ? messages[reason] : `Operación no confirmada (${reason})`;
      if (data.status === 'Rejected' && data.effectiveAuthorization === false && typeof data.reason === 'string') throw new ExplicitRejection(message);
      throw Error(message);
    }
    return data;
  }
  function metadata(id: string, label: string) {
    if (!isId(id) || !label.trim() || label.length > 128) throw Error('Completá un identificador válido y un nombre de hasta 128 caracteres.');
    return { id, label: label.trim() };
  }
  return {
    async list(): Promise<ScenarioInfo[]> {
      const r = await call('list', {}, 'Listed');
      if (!Array.isArray(r.scenarios) || r.scenarios.length > 16) throw Error('Catálogo inválido');
      const items = r.scenarios.map(info);
      if (new Set(items.map(x => x.id)).size !== items.length) throw Error('Catálogo duplicado');
      return items;
    },
    async inspect(id: string): Promise<ScenarioView> {
      if (!isId(id)) throw Error('Identificador inválido');
      return view(await call('inspect', { id }, 'Inspected'), id);
    },
    async createExample(id: string, label: string): Promise<ScenarioInfo> {
      const meta = metadata(id, label);
      const e = await call('example', {}, 'Example');
      const g = object(e.genesis);
      if (g.mode !== 'Hypothetical' || g.profile !== 'nominal-absolute/v1') throw Error('Ejemplo incompatible');
      const r = info((await call('create', { metadata: meta, genesis: g }, 'Created')).info);
      if (r.id !== id) throw Error('Identidad de creación inválida');
      return r;
    },
    async fork(source: ScenarioInfo, id: string, label: string): Promise<ScenarioInfo> {
      const meta = metadata(id, label);
      if (!isId(source.id) || !isDigest(source.head) || source.id === id) throw Error('Origen o identificador de rama inválido');
      const response = await call('fork', { id: source.id, head: source.head, metadata: meta }, 'Forked');
      let r: ScenarioInfo;
      try { r = info(response.info); } catch { throw Error('Bifurcación incompatible'); }
      if (r.id !== id || r.root !== source.root || r.head !== source.head || r.operationCount !== source.operationCount || r.parent?.id !== source.id || r.parent.head !== source.head || r.parent.operationCount !== source.operationCount) throw Error('Bifurcación incompatible');
      return r;
    },
    async remove(source: ScenarioInfo): Promise<void> {
      if (!isId(source.id) || !isDigest(source.head)) throw Error('Origen inválido');
      await call('remove', { id: source.id, head: source.head }, 'Removed');
    },
    async plan(source: ScenarioView, request: PlanRequest): Promise<SimulationResult> {
      if (!isId(source.info.id) || !isDigest(source.info.head)) throw Error('Origen inválido');
      return readSimulation(await call('plan', {id:source.info.id,request}, ['PreparedAllocation','NoAllocation','SettlementRejected','SelectionInfeasible']),source,request);
    },
    async compare(source:ScenarioView,other:ScenarioInfo,request:PlanRequest):Promise<Comparison>{
      if(!isId(source.info.id)||!isId(other.id)||source.info.root!==other.root||source.info.id===other.id)throw Error('Ramas incompatibles');
      return readComparison(await call('compare',{id:source.info.id,other:other.id,request},'Compared'),source,other,request);
    },
    async history(source:ScenarioView):Promise<History>{
      const r=await call('export',{id:source.info.id},'Exported');
      if(typeof r.archive!=='string'||!isDigest(r.archiveDigest)||r.effectiveAuthorization!==false)throw Error('Archivo inválido');
      return readHistory(r.archive,r.archiveDigest,source);
    },
    async prepareClosing(source:ScenarioView,command:ClosingCommand):Promise<PreparedClosing>{
      return readClosing(await call('closing',{id:source.info.id,command},'Prepared'),source,command);
    },
    async prepareRevision(source: ScenarioInfo, command: RevisionCommand): Promise<PreparedRevision> {
      if (!isId(source.id) || !isDigest(source.head)) throw Error('Origen inválido');
      return readPrepared(await call('revision', {id:source.id, command}, 'Prepared'), command);
    },
    async applyOperation(source: ScenarioInfo, operation: Obj): Promise<ScenarioInfo> {
      if (!isId(source.id) || !isDigest(source.head)) throw Error('Origen inválido');
      try {
        const result = await call('apply', {id:source.id, head:source.head, operation}, 'Applied');
        const next = info(result.info);
        if (result.effectiveAuthorization!==false || next.id!==source.id || next.root!==source.root || next.head===source.head || next.operationCount!==source.operationCount+1) throw Error('Respuesta de operación incompatible.');
        return next;
      } catch (e) {
        if (e instanceof ExplicitRejection) throw e;
        throw new UnconfirmedWrite(e);
      }
    },
    async importArchive(archive: string, expectedDigest: string | null): Promise<ScenarioInfo> {
      if (new TextEncoder().encode(archive).byteLength > 16 * 1024 * 1024) throw Error('Archivo superior a 16 MiB');
      if (expectedDigest !== null && !isDigest(expectedDigest)) throw Error('Huella esperada inválida');
      return info((await call('import', { archive, expectedDigest }, 'Restored')).info);
    },
    async exportArchive(id: string): Promise<{ archive: string; digest: string }> {
      if (!isId(id)) throw Error('Identificador inválido');
      const r = await call('export', { id }, 'Exported');
      if (typeof r.archive !== 'string' || !isDigest(r.archiveDigest)) throw Error('Exportación inválida');
      return { archive: r.archive, digest: r.archiveDigest };
    },
  };
}
