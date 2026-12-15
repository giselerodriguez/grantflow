import {hasObservedProject, rememberObservedProject, readHistory} from './observed-archive.ts';
import {readComparison,readClosing} from './lifecycle.ts';
import type {Comparison,History,ClosingCommand,PreparedClosing} from './lifecycle.ts';
import { readSimulation } from './simulation.ts';
import type { PlanRequest, SimulationResult } from './simulation.ts';
import { readPrepared } from './financial.ts';
import type { PreparedRevision, RevisionCommand } from './financial.ts';
import { amount, info, isDigest, isId, object, view } from './contracts.ts';
import type { Obj, ScenarioInfo, ScenarioView, WireAmount } from './contracts.ts';

const messages: Record<string, string> = {
  scenario_id: 'El identificador no es válido o ya está en uso.',
  unknown_scenario: 'El escenario ya no está en el catálogo.',
  catalog_limit: 'El catálogo temporal alcanzó su límite.',
  stale_head: 'El escenario cambió. Actualizá su estado.',
  invalid_json: 'El documento no contiene JSON válido.',
  draft_changed: 'El borrador cambió. Prepará y revisá nuevamente el proyecto.',
  draft_invalid: 'El borrador ya no es válido. Preparalo nuevamente.',
  draft_digest: 'La huella del borrador no es válida.',
};
const reasons: Record<string, string> = {
  object_shape: 'La estructura de los datos no coincide con el contrato del borrador.',
  array_shape_or_limit: 'Revisá la cantidad de filas; se superó un límite o la colección es inválida.',
  array_item: 'La fila no es válida.',
  identifier: 'Ingresá un identificador válido.',
  unsigned_decimal_string: 'Ingresá una cantidad entera válida en la unidad mínima.',
  quantity_range: 'La cantidad supera el máximo de 256 bits.',
  invalid_window: 'El inicio debe ser anterior al fin exclusivo de la vigencia.',
  inactive_at_genesis: 'La vigencia debe incluir el instante de génesis del proyecto.',
  duplicate_identifier: 'El identificador está repetido en esta colección. Usá un ID único.',
  label: 'Revisá el nombre visible del escenario.',
  draft_version: 'La versión del borrador no es compatible.',
  explicit_closing_authorities: 'Declará al menos una autoridad de cierre.',
  coverage: 'Elegí explícitamente el tipo de cobertura.',
  positive_valuation: 'La valoración debe ser mayor que cero.',
  empty_categories: 'Añadí al menos una categoría elegible al acuerdo.',
  unknown_need: 'La necesidad referenciada no existe. Elegila en el paso Necesidades.',
  category_not_covered: 'Añadí al acuerdo un límite para la categoría de esta necesidad, o elegí otra necesidad.',
  unknown_agreement: 'El acuerdo referenciado no existe. Elegilo en el paso Acuerdos.',
  funder_required: 'Incluí al financiador del acuerdo entre las partes requeridas.',
  party_not_required: 'La parte representada debe estar en la lista de partes requeridas.',
  grant_outside_policy: 'La vigencia de la representación debe estar contenida en la vigencia de la política.',
  missing_party_grant: 'Declará una representación para cada parte requerida.',
};
function draftRejectionMessage(reason: string): string {
  const message = Object.hasOwn(reasons, reason) ? reasons[reason] : 'El servidor rechazó el borrador. Revisá los datos indicados.';
  return `${message} (Código: ${reason})`;
}
class ExplicitRejection extends Error {}
export class UnconfirmedWrite extends Error {
  constructor(cause: unknown, context = '') {
    super(`${context ? context + '. ' : ''}Resultado indeterminado: respuesta ausente o incompatible; no se confirmó la escritura. Actualizá el catálogo y comprobá el historial antes de volver a intentar.`, {cause});
  }
}
export type DraftPreview = {
  draftDigest: string; info: ScenarioInfo; scope: 'LocalTemporary'|'InstitutionalHypothetical';
  preview: { totals: ScenarioView['totals']; economicDemand: WireAmount; needs: number; agreements: number; archiveBytes: number };
};
export function createClient(transport: typeof fetch = fetch, scope: DraftPreview['scope'] = 'LocalTemporary') {
  async function call(action: string, fields: Obj, expected: string | string[]): Promise<Obj> {
    const response = await transport('/api', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'X-GrantFlow-Local': '1' },
      body: JSON.stringify({ ...fields, action }), credentials: 'same-origin', cache: 'no-store',
    });
    const data = object(await response.json());
    if (!response.ok || !(typeof expected === 'string' ? data.status === expected : typeof data.status === 'string' && expected.includes(data.status))) {
      const reason = typeof data.reason === 'string' ? data.reason : `HTTP ${response.status}`;
      const message = Object.hasOwn(messages, reason) ? messages[reason] : `Operación no confirmada (${reason})`;
      if (Object.keys(data).length === 3 && data.status === 'Rejected' && data.effectiveAuthorization === false && typeof data.reason === 'string') throw new ExplicitRejection(message);
      throw Error(message);
    }
    return data;
  }
  async function write<T>(task: () => Promise<T>, context = ''): Promise<T> {
    try { return await task(); }
    catch (e) { if (e instanceof ExplicitRejection) throw e; throw new UnconfirmedWrite(e, context); }
  }
  function metadata(id: string, label: string) {
    if (!isId(id) || !label.trim() || label.length > 128) throw Error('Completá un identificador válido y un nombre de hasta 128 caracteres.');
    return { id, label: label.trim() };
  }
  async function inspect(id: string): Promise<ScenarioView> {
    if (!isId(id)) throw Error('Identificador inválido');
    const raw = await call('inspect', {id}, 'Inspected');
    const observed = view(raw, id);
    rememberObservedProject(observed, raw.project);
    return observed;
  }
  async function checkedHistory(source: ScenarioView): Promise<History> {
    if (!isId(source.info.id) || !isDigest(source.info.head) || !hasObservedProject(source)) throw Error('Instantánea sin observación válida. Actualizá el escenario.');
    const r = await call('export', {id:source.info.id, head:source.info.head}, 'Exported');
    if (typeof r.archive !== 'string' || !isDigest(r.archiveDigest) || r.effectiveAuthorization !== false) throw Error('Archivo inválido');
    return readHistory(r.archive, r.archiveDigest, source);
  }
  async function exportVerified(source: ScenarioView): Promise<{archive:string; digest:string}> {
    const {archive, digest} = await checkedHistory(source);
    return {archive, digest};
  }
  return {
    async list(): Promise<ScenarioInfo[]> {
      const r = await call('list', {}, 'Listed');
      if (!Array.isArray(r.scenarios) || r.scenarios.length > (scope==='LocalTemporary'?16:50)) throw Error('Catálogo inválido');
      const items = r.scenarios.map(info);
      if (new Set(items.map(x => x.id)).size !== items.length) throw Error('Catálogo duplicado');
      return items;
    },
    inspect,
    async prepareDraft(draft: Obj): Promise<DraftPreview> {
      const r = await call('prepareDraft', {draft}, ['PreparedGenesis','Rejected']);
      if (r.status === 'Rejected') {
        if (r.effectiveAuthorization !== false || typeof r.path !== 'string' || typeof r.reason !== 'string') throw Error('Rechazo de borrador incompatible');
        throw Error(`${r.path}: ${draftRejectionMessage(r.reason)}`);
      }
      const i = info(r.info), meta = object(draft.metadata), p = object(r.preview), totals = object(p.totals);
      if (r.scope !== scope || r.effectiveAuthorization !== false || !isDigest(r.draftDigest) || i.id !== meta.id || i.label !== meta.label || i.operationCount !== 0 || i.parent !== null) throw Error('Preparación de borrador incompatible');
      if (!Array.isArray(draft.needs) || !Array.isArray(draft.agreements) || p.needs !== draft.needs.length || p.agreements !== draft.agreements.length || typeof p.archiveBytes !== 'number' || !Number.isSafeInteger(p.archiveBytes) || p.archiveBytes <= 0 || p.archiveBytes > 16*1024*1024) throw Error('Resumen de borrador incompatible');
      const values = {capital:amount(totals.capital),disbursed:amount(totals.disbursed),returned:amount(totals.returned),remaining:amount(totals.remaining)};
      if (Object.values(values).some(v=>v.$bigint!=='0')) throw Error('Génesis con capital implícito');
      return {scope,draftDigest:r.draftDigest,info:i,preview:{totals:values,economicDemand:amount(p.economicDemand),needs:draft.needs.length,agreements:draft.agreements.length,archiveBytes:p.archiveBytes}};
    },
    async confirmDraft(draft: Obj, prepared: DraftPreview): Promise<ScenarioInfo> {
      const meta = object(draft.metadata);
      if (prepared.scope!==scope || !isDigest(prepared.draftDigest) || prepared.info.id!==meta.id || prepared.info.label!==meta.label || prepared.info.operationCount!==0 || prepared.info.parent!==null) throw Error('Revisá nuevamente el borrador');
      return write(async()=>{
        const r=await call('confirmDraft',{draft,expectedDigest:prepared.draftDigest},'Created');
        const i=info(r.info);
        if (r.scope!==scope||r.effectiveAuthorization!==false||r.draftDigest!==prepared.draftDigest||i.id!==prepared.info.id||i.label!==prepared.info.label||i.root!==prepared.info.root||i.head!==prepared.info.head||i.operationCount!==0||i.parent!==null) throw Error('Confirmación de borrador incompatible');
        return i;
      },`Creación de ${prepared.info.id}`);
    },
    async createExample(id: string, label: string): Promise<ScenarioInfo> {
      const meta = metadata(id, label);
      const e = await call('example', {}, 'Example');
      const g = object(e.genesis);
      if (g.mode !== 'Hypothetical' || g.profile !== 'nominal-absolute/v1') throw Error('Ejemplo incompatible');
      return write(async () => {
        const response = await call('create', { metadata: meta, genesis: g }, 'Created');
        const r = info(response.info);
        if (response.effectiveAuthorization !== false || r.id !== id || r.label !== meta.label || r.operationCount !== 0 || r.parent !== null) throw Error('Identidad de creación inválida');
        return r;
      }, `Creación de ${id}`);
    },
    async fork(source: ScenarioInfo, id: string, label: string): Promise<ScenarioInfo> {
      const meta = metadata(id, label);
      if (!isId(source.id) || !isDigest(source.head) || source.id === id) throw Error('Origen o identificador de rama inválido');
      return write(async () => {
        const response = await call('fork', { id: source.id, head: source.head, metadata: meta }, 'Forked');
        const r = info(response.info);
        if (response.effectiveAuthorization !== false || r.id !== id || r.label !== meta.label || r.root !== source.root || r.head !== source.head || r.operationCount !== source.operationCount || r.parent?.id !== source.id || r.parent.head !== source.head || r.parent.operationCount !== source.operationCount) throw Error('Bifurcación incompatible');
        return r;
      }, `Bifurcación incompatible o sin acuse (${source.id} → ${id})`);
    },
    async remove(source: ScenarioInfo): Promise<void> {
      if (!isId(source.id) || !isDigest(source.head)) throw Error('Origen inválido');
      await write(async () => {
        const response = await call('remove', { id: source.id, head: source.head }, 'Removed');
        if (Object.keys(response).length !== 1) throw Error('Acuse de retiro incompatible');
      }, `Retiro de ${source.id}`);
    },
    async plan(source: ScenarioView, request: PlanRequest): Promise<SimulationResult> {
      if (!isId(source.info.id) || !isDigest(source.info.head)) throw Error('Origen inválido');
      return readSimulation(await call('plan', {id:source.info.id,request}, ['PreparedAllocation','NoAllocation','SettlementRejected','SelectionInfeasible']),source,request);
    },
    async compare(source:ScenarioView,other:ScenarioInfo,request:PlanRequest):Promise<Comparison>{
      if(!isId(source.info.id)||!isId(other.id)||source.info.root!==other.root||source.info.id===other.id)throw Error('Ramas incompatibles');
      return readComparison(await call('compare',{id:source.info.id,other:other.id,request},'Compared'),source,other,request);
    },
    history: checkedHistory,
    exportVerified,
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
        if (result.effectiveAuthorization!==false || next.id!==source.id || next.label!==source.label || next.root!==source.root || JSON.stringify(next.parent)!==JSON.stringify(source.parent) || next.head===source.head || next.operationCount!==source.operationCount+1) throw Error('Respuesta de operación incompatible.');
        return next;
      } catch (e) {
        if (e instanceof ExplicitRejection) throw e;
        throw new UnconfirmedWrite(e, `Operación en ${source.id}`);
      }
    },
    async importArchive(archive: string, expectedDigest: string | null): Promise<ScenarioInfo> {
      if (new TextEncoder().encode(archive).byteLength > 16 * 1024 * 1024) throw Error('Archivo superior a 16 MiB');
      if (expectedDigest !== null && !isDigest(expectedDigest)) throw Error('Huella esperada inválida');
      return write(async () => {
        const response = await call('import', { archive, expectedDigest }, 'Restored');
        const r = info(response.info), envelope = object(JSON.parse(archive)), b = object(envelope.body), meta = object(b.metadata);
        const parent = b.parent === null ? null : object(b.parent);
        const parentMatches = parent === null ? r.parent === null : r.parent !== null && r.parent.id === parent.id && r.parent.head === parent.head && r.parent.operationCount === parent.operationCount;
        if (response.effectiveAuthorization !== false || r.id !== meta.id || r.label !== meta.label || r.root !== b.root || r.head !== b.head || !Array.isArray(b.entries) || r.operationCount !== b.entries.length || !parentMatches || (expectedDigest !== null && envelope.archiveDigest !== expectedDigest)) throw Error('Reconstrucción incompatible');
        return r;
      }, 'Reconstrucción de archivo');
    },
    // Compatibilidad de pruebas/herramientas: toma una instantánea nueva.
    // Para una vista ya observada usar exportVerified (una sola solicitud).
    async exportArchive(id: string): Promise<{ archive: string; digest: string }> {
      return exportVerified(await inspect(id));
    },
  };
}
