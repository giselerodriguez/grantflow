// CORE-11B: observación de referencias protegidas ya normalizadas.
// No decodifica CBOR, no consulta red, no autentica firmas/ledger, no autoriza.
import assert from 'node:assert/strict';
import {readSnapshot,prepareSettlement,settle} from '../settlement-reference/v2.mjs';
import {verifyDualPredecessor} from './dual-reference-check.mjs';

const U256=(1n<<256n)-1n;
const id=x=>{assert(typeof x==='string'&&x.length>0&&x.length<=128&&!/[^A-Za-z0-9._:-]/.test(x),'identidad opaca');return x;};
const hash=x=>{assert(typeof x==='string'&&x.length===64&&!/[^0-9a-f]/.test(x),'hash físico');return x;};
const ref=x=>{assert(typeof x==='string'&&/^[0-9a-f]{64}#(?:0|[1-9][0-9]*)$/.test(x)&&!x.includes('\n')&&!x.includes('\r'),'referencia física');assert(BigInt(x.split('#')[1])<=65535n,'índice UTxO');return x;};
const uint=x=>{assert(typeof x==='bigint'&&x>=0n&&x<=U256,'entero no canónico');return x;};
const array=x=>{assert(Array.isArray(x)&&Array.from({length:x.length},(_,i)=>Object.hasOwn(x,i)).every(Boolean),'lista densa');return x;};
const unique=(xs,key)=>{const out=new Set();for(const x of array(xs)){const k=key(x);assert(!out.has(k),'duplicado');out.add(k);}return out;};
const scopes=['scenarioId','projectId','unitId'];
const sameScope=(a,b)=>scopes.every(k=>a[k]===b[k]);
const economicKinds=new Set(['Root','Rate','Agreement','Need','Commitment','Rule','Authority']);
const kinds=new Set([...economicKinds,'CapitalControl','OrderCapacity','CommitmentRegistry','EvidenceRegistry','OrderRegistry']);
const ops=new Set(['OpenProject','CommitFunds','ExpandFunds','Settle','ReviseRate','ReviseAgreement','ReviseValuation','ReviseAuthorization','BeginClosing','RetireCommitment','FinishClosing','Dismantle']);
const stateKey=x=>JSON.stringify([x.kind,x.id]);
function checkState(s,scope){assert(s&&sameScope(s,scope),'ámbito de estado');assert(kinds.has(s.kind),'clase de estado');id(s.id);ref(s.ref);assert(uint(s.version)>0n,'versión positiva');return s;}
const keyOf=x=>JSON.stringify([x.kind,id(x.id)]);
function checkIdentity(x){assert(['Commitment','Evidence','Order'].includes(x.kind),'clase de identidad');return keyOf(x);}
// La observación es prefijo COMPLETO del ámbito protegido desde ancla explícita.
// initialIdentities debe provenir del ancla/historia previa, no de datos elegidos por el constructor.
// Una posición de bloque/índice es evidencia normalizada, NO prueba de confirmación.
// La función no ordena por timestamp ni inventa una cabeza global on-chain.
export function observeCausalTrace({scope,initialStates,initialIdentities,transactions}){
  for(const k of scopes)id(scope[k]);assert.equal(scope.profile,'dual-adaptive/v1');
  const alive=new Map(),byState=new Map(),allRefs=new Set(),seenTx=new Set(),identities=unique(initialIdentities,checkIdentity);
  const put=(s,producer)=>{checkState(s,scope);const k=stateKey(s);assert(!allRefs.has(s.ref),'referencia recreada');assert(!byState.has(k),'dos estados vivos con misma identidad');allRefs.add(s.ref);byState.set(k,s.ref);alive.set(s.ref,{state:s,producer,readers:new Set()});};
  for(const s of array(initialStates)){put(s,null);if(s.kind==='Commitment')assert(identities.has(keyOf(s)),'alta inicial sin identidad histórica');}
  let last=null;const events=[];
  for(const t of array(transactions)){
    assert(sameScope(t,scope)&&t.profile===scope.profile,'ámbito de transacción');hash(t.txId);assert(!seenTx.has(t.txId),'transacción repetida');seenTx.add(t.txId);
    assert(ops.has(t.operation),'operación');id(t.intentId);hash(t.intentDigest);
    const pos=[uint(t.blockHeight),uint(t.txIndex)];assert(!last||pos[0]>last[0]||pos[0]===last[0]&&pos[1]>last[1],'orden de ledger no estricto');last=pos;
    const spent=unique(t.consumed,ref),read=unique(t.referenced,ref);assert([...spent].every(r=>!read.has(r)),'input y referencia superpuestos');
    const inserted=unique(t.newIdentities,checkIdentity);
    const required={CommitFunds:['Commitment','Evidence'],ExpandFunds:['Evidence'],Settle:['Order']}[t.operation]??[];
    for(const kind of required)assert.equal(t.newIdentities.filter(x=>x.kind===kind).length,1,`identidad requerida ${kind}`);
    if(t.operation==='Settle')assert.equal(t.newIdentities.find(x=>x.kind==='Order').id,t.intentId,'orden/intención');
    if(t.operation==='CommitFunds')assert.equal(t.newIdentities.find(x=>x.kind==='Commitment').id,t.intentId,'compromiso/intención');
    if(t.operation==='ExpandFunds')assert.equal(t.newIdentities.find(x=>x.kind==='Evidence').id,t.intentId,'ingreso/intención');
    for(const k of inserted)assert(!identities.has(k),'replay económico');
    assert(t.newIdentities.every(x=>x.kind==='Evidence'||x.kind==='Commitment'&&t.operation==='CommitFunds'||x.kind==='Order'&&t.operation==='Settle'),'identidad fuera de transición');
    const physicalParents=new Set(),economicParents=new Set(),before=new Map();
    const add=(e,p)=>{if(p!==null){physicalParents.add(p);if(economicKinds.has(e.state.kind))economicParents.add(p);}};
    for(const r of spent){const e=alive.get(r);assert(e,'predecesor ausente o consumido');add(e,e.producer);for(const parent of e.readers)add(e,parent);before.set(stateKey(e.state),e.state);}
    for(const r of read){const e=alive.get(r);assert(e,'referencia obsoleta o desconocida');add(e,e.producer);}
    // Primero validar todas las salidas y versiones; una revisión económica no es
    // sinónimo de generación física: un sucesor de acuerdo puede mantener versión.
    const outputKeys=unique(t.produced,s=>{checkState(s,scope);assert.equal(s.ref.split('#')[0],t.txId,'salida de otra transacción');return stateKey(s);});
    unique(t.produced,s=>s.ref);
    for(const s of t.produced){const k=stateKey(s),prev=before.get(k);assert(!allRefs.has(s.ref),'referencia recreada');assert(!byState.has(k)||prev,'estado paralelo sin consumo');if(prev)assert(s.version>=prev.version,'versión regresiva');}
    // Comprobar que una alta y un retiro observados efectivamente tengan la pata de capital.
    for(const s of t.produced)if(s.kind==='Commitment'&&!before.has(stateKey(s)))assert(t.operation==='CommitFunds'&&s.id===t.intentId,'recreación de compromiso');
    if(t.operation==='CommitFunds')assert(t.produced.some(s=>s.kind==='Commitment'&&s.id===t.intentId&&!before.has(stateKey(s))),'alta sin estado');
    if(t.operation==='RetireCommitment'){const k=JSON.stringify(['Commitment',t.intentId]);assert(before.has(k)&&!outputKeys.has(k),'retiro sin consumo terminal');}
    for(const r of spent){const e=alive.get(r);alive.delete(r);byState.delete(stateKey(e.state));}
    for(const r of read)alive.get(r).readers.add(t.txId);
    for(const s of t.produced)put(s,t.txId);
    for(const k of inserted)identities.add(k);
    events.push({txId:t.txId,operation:t.operation,intentId:t.intentId,intentDigest:t.intentDigest,position:pos,physicalParents:[...physicalParents].sort(),economicParents:[...economicParents].sort(),consumed:[...spent],referenced:[...read],produced:t.produced.map(s=>s.ref)});
  }
  return {events,live:[...alive.values()].map(e=>structuredClone(e.state)),identities:[...identities].sort(),ledgerAuthenticated:false,effectiveAuthorization:false};
}

// Proyección de prueba (no replay de transacciones ni promoción Effective).
// Reancla SOLAMENTE expectedSnapshotId de un comando hipotético preexistente.
// No genera consentimientos, no modifica tiempos/versión/importe, no invoca AE.
// Si una dependencia relevante cambió, prepare/settle o el digest deben rechazar.
export function replayHypotheticalSettlement(state,{order,consents,expectedIntentDigest}){
  hash(expectedIntentDigest);assert.equal(order.mode,'Hypothetical');
  const before=readSnapshot(state);
  const command={...structuredClone(order),expectedSnapshotId:before.snapshotId};
  const prepared=prepareSettlement(state,command);
  assert.equal(prepared.status,'Prepared',prepared.reason);
  assert.equal(prepared.intentDigest,expectedIntentDigest,'intención económica modificada');
  const result=settle(state,command,structuredClone(consents));
  assert.equal(result.status,'Applied',result.reason);
  verifyDualPredecessor(before,result.receipt);
  return {...result,physicalLedgerReplayed:false,effectiveAuthorization:false};
}
