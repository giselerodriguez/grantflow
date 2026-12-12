// Generador offline de vectores del contrato económico puro F2B.
// No lee fuentes Aiken ni blueprint. stdout = módulo de pruebas, no ABI.
import {pathToFileURL} from 'node:url';
import {projectDual} from '../coordination/dual-projection.mjs';
import {composeDualSettlement} from '../coordination/dual-settlement-plan.mjs';
import {MAX_U64,MAX_QUANTA} from '../coordination/dual-arithmetic.mjs';
import {ContractError} from '../allocation-engine/model.mjs';
const h=n=>n.toString(16).padStart(64,'0'),ref=n=>h(n)+'#0';
const policy='aa'.repeat(28),funder='bb'.repeat(28),other='bc'.repeat(28),recipient='cc'.repeat(28),recipient2='cd'.repeat(28),authority='dd'.repeat(28);
const A=h(10),B=h(11),C=h(20),D=h(21),N=h(30),M=h(31),category='01';
const win=(validFrom=0n,validUntil=100n)=>({validFrom,validUntil});
const need=(id,amount=100n,mode='PARTIAL_ALLOWED')=>({ref:ref(Number(BigInt('0x'+id))),technicalDeposit:5n,authorizedResidual:amount,state:{identity:{projectPolicy:policy,obligationKey:id,category,recipient,valuationAuthority:authority,mode},valuation:{version:1n,amount,evidenceHash:h(5),...win()},paid:0n}});
const agreement=(id,limit=100n,f=funder)=>({ref:ref(Number(BigInt('0x'+id))),technicalDeposit:5n,state:{identity:{projectPolicy:policy,agreementId:id,funder:f},terms:{version:1n,evidenceHash:h(6),...win()},budget:{totalLimit:limit,spent:0n,categories:[{category,limit,spent:0n}],needs:[N,M].map(obligationKey=>({obligationKey,category,limit,spent:0n}))}}});
const commitment=(id,agreementId,amount=20n,f=funder)=>({id,ref:ref(Number(BigInt('0x'+id))),projectPolicy:policy,agreementId,funder:f,contributed:amount,disbursed:0n,refunded:0n,balance:amount,technicalDeposit:5n,window:win()});
function snapshot(){return {profile:'dual-snapshot/v1',project:{policy,ref:ref(1),phase:'Open',currency:'ARS',Q:10n,window:win()},rate:{ref:ref(2),version:1n,p:7n,q:10n,evidenceHash:h(4),window:win()},authorization:{ref:ref(3),version:1n,evidenceHash:h(7),window:win(),authorityWindow:win(),rulesWindow:win()},txWindow:win(20n,30n),agreements:[agreement(A)],commitments:[commitment(C,A),commitment(D,A)],needs:[need(N),need(M)],selectedFull:[]};}
function two(s){s.agreements.push(agreement(B,100n,other));s.commitments[1]=commitment(D,B,20n,other);}
function full(s){two(s);s.needs[0]=need(N,70n,'FULL_REQUIRED');s.selectedFull=[N];}
function history(s){const b=s.agreements[0].state.budget;b.spent=30n;b.categories[0].spent=30n;b.needs[0].spent=30n;s.needs[0].state.paid=30n;s.needs[0].authorizedResidual=70n;s.commitments[0].disbursed=5n;s.commitments[0].balance=15n;s.rate.p=9n;}
// Las líneas se generan directamente, sin solver, con contexto F1 cuando es válido.
function proposal(s,entries){
  const k=s.rate.p*(s.project.Q/s.rate.q);let contextHash='invalid';
  try{contextHash=projectDual(s).contextHash;}catch(e){if(!(e instanceof ContractError))throw e;}
  const lines=entries.map(([ci,ni,lovelace])=>{const c=s.commitments[ci],n=s.needs[ni],a=s.agreements.find(x=>x.state.identity.agreementId===c.agreementId);return {commitmentId:c.id,commitmentRef:c.ref,agreementId:c.agreementId,agreementRef:a.ref,agreementVersion:a.state.terms.version,needId:n.state.identity.obligationKey,needRef:n.ref,valuationVersion:n.state.valuation.version,recipient:n.state.identity.recipient,lovelace,quanta:k*lovelace};});
  return {contextHash,rateRef:s.rate.ref,rateVersion:s.rate.version,authorizationRef:s.authorization.ref,authorizationVersion:s.authorization.version,k,lines,nominalTotal:lines.reduce((a,l)=>a+l.lovelace,0n),recognizedTotal:lines.reduce((a,l)=>a+l.quanta,0n),mathematicalStatus:'Feasible'};
}
const noop=()=>{};
const definitions=[
 ['single',true,noop,[[0,0,2n]],null,2n,14n],
 ['shared_agreement',true,noop,[[0,0,4n],[1,1,6n]],null,10n,70n],
 ['full_cooperative',true,full,[[0,0,4n],[1,0,6n]],null,10n,70n],
 ['distinct_recipients',true,s=>{two(s);s.needs[1].state.identity.recipient=recipient2;},[[0,1,2n],[1,0,3n]],null,5n,35n],
 ['historical_rate',true,history,[[0,0,3n]],null,3n,27n],
 ['exact_time_boundaries',true,s=>{s.txWindow=win(0n,100n);},[[0,0,1n]],null,1n,7n],
 ['exact_agreement_limit',true,s=>{const b=s.agreements[0].state.budget;b.totalLimit=70n;},[[0,0,4n],[1,1,6n]],null,10n,70n],
 ['maximum_line',true,s=>{s.project.Q=MAX_U64;s.rate.p=MAX_U64;s.rate.q=1n;s.commitments[0]=commitment(C,A,MAX_U64);s.agreements=[agreement(A,MAX_QUANTA)];s.needs=[need(N,MAX_QUANTA)];},[[0,0,MAX_U64]],null,MAX_U64,MAX_U64**3n],
 ['aggregate_above_u64',true,s=>{two(s);s.rate.p=1n;s.rate.q=10n;s.commitments=[commitment(C,A,MAX_U64),commitment(D,B,MAX_U64,other)];s.agreements=[agreement(A,MAX_QUANTA),agreement(B,MAX_QUANTA,other)];s.needs=[need(N,2n*MAX_U64,'FULL_REQUIRED')];s.selectedFull=[N];},[[0,0,MAX_U64],[1,0,MAX_U64]],null,2n*MAX_U64,2n*MAX_U64],
 ['sixteen_lines',true,s=>{s.agreements=[agreement(A,200n)];s.commitments=Array.from({length:16},(_,i)=>commitment(h(100+i),A,1n));s.needs=[need(N,200n)];},Array.from({length:16},(_,i)=>[i,0,1n]),null,16n,112n],
 ['seventeen_lines',false,s=>{s.agreements=[agreement(A,200n)];s.commitments=Array.from({length:17},(_,i)=>commitment(h(100+i),A,1n));s.needs=[need(N,200n)];},Array.from({length:17},(_,i)=>[i,0,1n])],
 ['full_partial',false,full,[[0,0,4n],[1,0,5n]]],
 ['full_not_selected',false,s=>{full(s);s.selectedFull=[];},[[0,0,4n],[1,0,6n]]],
 ['full_omitted',false,full,[[0,1,2n]]],
 ['global_demand',false,s=>{two(s);s.needs[0]=need(N,70n);},[[0,0,6n],[1,0,6n]]],
 ['global_authorization',false,s=>{two(s);s.needs[0].authorizedResidual=70n;},[[0,0,6n],[1,0,6n]]],
 ['shared_total',false,noop,[[0,0,10n],[1,1,10n]]],
 ['shared_category',false,s=>{s.agreements[0].state.budget.totalLimit=200n;},[[0,0,10n],[1,1,10n]]],
 ['shared_relation',false,s=>{const b=s.agreements[0].state.budget;b.totalLimit=200n;b.categories[0].limit=200n;b.needs[0].limit=70n;s.needs[0]=need(N,200n);},[[0,0,6n],[1,0,6n]]],
 ['shared_balance',false,s=>{s.commitments[0]=commitment(C,A,5n);},[[0,0,3n],[0,1,3n]]],
 ['invalid_conservation',false,s=>{s.commitments[0].contributed+=1n;},[[0,0,1n]]],
 ['wrong_funder',false,s=>{s.commitments[0].funder=other;},[[0,0,1n]]],
 ['wrong_project',false,s=>{s.needs[0].state.identity.projectPolicy='ee'.repeat(28);},[[0,0,1n]]],
 ['wrong_recipient',false,noop,[[0,0,1n]],p=>{p.lines[0].recipient=recipient2;}],
 ['wrong_agreement_version',false,noop,[[0,0,1n]],p=>{p.lines[0].agreementVersion=2n;}],
 ['wrong_valuation_version',false,noop,[[0,0,1n]],p=>{p.lines[0].valuationVersion=2n;}],
 ['wrong_quanta',false,noop,[[0,0,1n]],p=>{p.lines[0].quanta=8n;}],
 ['wrong_total',false,noop,[[0,0,1n]],p=>{p.nominalTotal=2n;}],
 ['duplicate_line',false,noop,[[0,0,1n],[0,0,1n]]],
 ['noncanonical_lines',false,noop,[[1,1,1n],[0,0,1n]]],
 ['zero_line',false,noop,[[0,0,0n]]],
 ['negative_line',false,noop,[[0,0,-1n]]],
 ['oversize_line',false,noop,[[0,0,MAX_U64+1n]]],
 ['expired_commitment',false,s=>{s.commitments[0].window=win(0n,29n);},[[0,0,1n]]],
 ['expired_agreement',false,s=>{s.agreements[0].state.terms.validUntil=29n;},[[0,0,1n]]],
 ['expired_valuation',false,s=>{s.needs[0].state.valuation.validUntil=29n;},[[0,0,1n]]],
 ['expired_authorization',false,s=>{s.authorization.window=win(0n,29n);},[[0,0,1n]]],
 ['expired_rate',false,s=>{s.rate.window=win(0n,29n);},[[0,0,1n]]],
 ['expired_project',false,s=>{s.project.window=win(0n,29n);},[[0,0,1n]]],
 ['expired_authority',false,s=>{s.authorization.authorityWindow=win(0n,29n);},[[0,0,1n]]],
 ['expired_rules',false,s=>{s.authorization.rulesWindow=win(0n,29n);},[[0,0,1n]]],
 ['nonreduced_rate',false,s=>{s.rate.p=14n;s.rate.q=10n;},[[0,0,1n]]],
 ['nonrepresentable_rate',false,s=>{s.rate.q=3n;},[[0,0,1n]]],
 ['inconsistent_history',false,s=>{history(s);s.needs[0].state.paid=29n;},[[0,0,1n]]],
 ['inconsistent_category',false,s=>{s.needs[0].state.identity.category='02';},[[0,0,1n]]],
 ['empty_order',false,noop,[]],
];
export function cases(){return definitions.map(([name,accepted,change,entries,mutate,nominal,recognized])=>{const s=snapshot();change(s);const p=proposal(s,entries);mutate?.(p);return {name,accepted,s,p,nominal,recognized};});}
export function evaluate(c){try{return composeDualSettlement(c.s,c.p);}catch(e){if(e instanceof ContractError)return null;throw e;}}
// Serialización de literales tipados de prueba, no serialización de datums.
const snake=s=>s.replace(/[A-Z]/g,c=>'_'+c.toLowerCase());
let pool=new Map();
const record=(type,fields)=>{
  const literal=`${type} {\n${Object.entries(fields).map(([k,v])=>`  ${snake(k)}: ${v.replaceAll('\n','\n  ')},`).join('\n')}\n}`;
  if(!pool.has(literal))pool.set(literal,{name:`fixture_${snake(type).slice(1)}_${pool.size}`,type});
  return `${pool.get(literal).name}()`;
};
const bytes=s=>`#"${s}"`,num=n=>String(n),arr=(a,f)=>`[${a.map(f).join(', ')}]`;
const vals=(x,keys)=>Object.fromEntries(keys.map(k=>[k,typeof x[k]==='bigint'?num(x[k]):bytes(x[k])]));
const window=w=>record('TimeWindow',vals(w,['validFrom','validUntil']));
const commitmentLit=c=>record('DualCommitment',{commitmentId:bytes(c.id),...vals(c,['projectPolicy','agreementId','funder','contributed','disbursed','refunded','balance','technicalDeposit']),window:window(c.window)});
const agreementLit=a=>record('AgreementPosition',{state:record('DualAgreement',{identity:record('DualAgreementIdentity',vals(a.state.identity,['projectPolicy','agreementId','funder'])),terms:record('DualAgreementTerms',vals(a.state.terms,['version','evidenceHash','validFrom','validUntil'])),budget:record('AgreementBudget',{...vals(a.state.budget,['totalLimit','spent']),categories:arr(a.state.budget.categories,c=>record('CategoryBudget',vals(c,['category','limit','spent']))),needs:arr(a.state.budget.needs,n=>record('NeedBudget',vals(n,['obligationKey','category','limit','spent'])))})}),technicalDeposit:num(a.technicalDeposit)});
const needLit=n=>record('NeedPosition',{state:record('DualNeed',{identity:record('DualNeedIdentity',{...vals(n.state.identity,['projectPolicy','obligationKey','category','recipient','valuationAuthority']),mode:n.state.identity.mode==='FULL_REQUIRED'?'FullRequired':'PartialAllowed'}),valuation:record('NeedValuation',vals(n.state.valuation,['version','amount','evidenceHash','validFrom','validUntil'])),paid:num(n.state.paid)}),technicalDeposit:num(n.technicalDeposit),authorizedResidual:num(n.authorizedResidual)});
const lineLit=l=>record('DualLine',{...vals(l,['commitmentId','agreementId','agreementVersion']),obligationKey:bytes(l.needId),...vals(l,['valuationVersion','recipient','lovelace','quanta'])});
const contextLit=s=>record('DualContext',{projectPolicy:bytes(s.project.policy),quantum:num(s.project.Q),p:num(s.rate.p),q:num(s.rate.q),txWindow:window(s.txWindow),projectWindow:window(s.project.window),rateWindow:window(s.rate.window),authorizationWindow:window(s.authorization.window),authorityWindow:window(s.authorization.authorityWindow),rulesWindow:window(s.authorization.rulesWindow)});
function batchLit({s,p}){const cs=new Set(p.lines.map(l=>l.commitmentId)),as=new Set(p.lines.map(l=>l.agreementId)),ns=new Set(p.lines.map(l=>l.needId));return record('DualBatch',{context:contextLit(s),commitments:arr(s.commitments.filter(c=>cs.has(c.id)),commitmentLit),agreements:arr(s.agreements.filter(a=>as.has(a.state.identity.agreementId)),agreementLit),needs:arr(s.needs.filter(n=>ns.has(n.state.identity.obligationKey)),needLit),selectedFull:arr(s.selectedFull,bytes),lines:arr(p.lines,lineLit),nominalTotal:num(p.nominalTotal),recognizedTotal:num(p.recognizedTotal)});}
function effectsLit(r){return record('DualEffects',{commitments:arr(r.commitments,c=>commitmentLit(c.state)),agreements:arr(r.agreements,agreementLit),needs:arr(r.needs,n=>needLit({...n,authorizedResidual:n.authorizationResidualAfter})),payments:arr(r.payments,p=>record('NominalPayment',vals(p,['recipient','lovelace']))),requiredFunders:arr(r.requiredFunderSigners,bytes),k:num(r.receiptDraft.k),nominalTotal:num(r.receiptDraft.nominalTotal),recognizedTotal:num(r.receiptDraft.recognizedTotal)});}
export function renderVectors(){
  pool=new Map();
  const header=`// Generado por off-chain/experiments/dual-settlement-vectors.mjs. No editar a mano.\n// Resultados de referencia JS; ejecución Aiken independiente requerida.\nuse grantflow/dual_settlement.{DualCommitment, AgreementPosition, NeedPosition, DualLine, DualContext, DualBatch, NominalPayment, DualEffects, DualStateEffects, compose_dual_effects, compose_dual_state_effects, compose_dual_state_effects_once, compose_dual_state_effects_grouped, compose_dual_state_effects_fused, compose_dual_state_effects_resolved, valid_dual_effects}\nuse grantflow/dual_agreement.{DualAgreementIdentity, DualAgreementTerms, DualAgreement}\nuse grantflow/dual_valuation.{DualNeedIdentity, NeedValuation, DualNeed, FullRequired, PartialAllowed}\nuse grantflow/dual_time.{TimeWindow}\nuse grantflow/types.{AgreementBudget, CategoryBudget, NeedBudget}\n`;
  const all=cases();const single=all[0],expected=evaluate(single);
  const helpers=`\nfn single_batch() -> DualBatch { ${batchLit(single)} }\nfn single_effects() -> DualEffects { ${effectsLit(expected)} }\n`;
  const extra=`
// Pruebas propias del contrato de estados tocados, no del snapshot F1.
test rejects_duplicate_commitment() {
  let b = single_batch()
  expect [c] = b.commitments
  compose_dual_effects(DualBatch { ..b, commitments: [c, c] }) == None
}
test rejects_duplicate_agreement() {
  let b = single_batch()
  expect [a] = b.agreements
  compose_dual_effects(DualBatch { ..b, agreements: [a, a] }) == None
}
test rejects_duplicate_need() {
  let b = single_batch()
  expect [n] = b.needs
  compose_dual_effects(DualBatch { ..b, needs: [n, n] }) == None
}
test rejects_unused_commitment() {
  let b = single_batch()
  expect [c] = b.commitments
  let extra = DualCommitment { ..c, commitment_id: #"${h(100)}" }
  compose_dual_effects(DualBatch { ..b, commitments: [c, extra] }) == None
}
test rejects_unused_agreement() {
  let b = single_batch()
  expect [a] = b.agreements
  let s = a.state
  let i = s.identity
  let extra = AgreementPosition { ..a, state: DualAgreement { ..s, identity: DualAgreementIdentity { ..i, agreement_id: #"${h(100)}" } } }
  compose_dual_effects(DualBatch { ..b, agreements: [a, extra] }) == None
}
test rejects_unused_need() {
  let b = single_batch()
  expect [n] = b.needs
  let s = n.state
  let i = s.identity
  let extra = NeedPosition { ..n, state: DualNeed { ..s, identity: DualNeedIdentity { ..i, obligation_key: #"${h(100)}" } } }
  compose_dual_effects(DualBatch { ..b, needs: [n, extra] }) == None
}
test rejects_missing_commitment() {
  let b = single_batch()
  compose_dual_effects(DualBatch { ..b, commitments: [] }) == None
}
test rejects_missing_agreement() {
  let b = single_batch()
  compose_dual_effects(DualBatch { ..b, agreements: [] }) == None
}
test rejects_missing_need() {
  let b = single_batch()
  compose_dual_effects(DualBatch { ..b, needs: [] }) == None
}
test rejects_selected_partial() {
  let b = single_batch()
  compose_dual_effects(DualBatch { ..b, selected_full: [#"${N}"] }) == None
}
test exact_effects() { valid_dual_effects(single_batch(), single_effects()) }
test rejects_effects_payment() {
  let e = single_effects()
  expect [p] = e.payments
  !valid_dual_effects(single_batch(), DualEffects { ..e, payments: [NominalPayment { ..p, lovelace: p.lovelace + 1 }] })
}
test rejects_effects_residual() {
  let e = single_effects()
  expect [n] = e.needs
  !valid_dual_effects(single_batch(), DualEffects { ..e, needs: [NeedPosition { ..n, authorized_residual: n.authorized_residual + 1 }] })
}
test rejects_effects_technical_deposit() {
  let e = single_effects()
  expect [c] = e.commitments
  !valid_dual_effects(single_batch(), DualEffects { ..e, commitments: [DualCommitment { ..c, technical_deposit: c.technical_deposit - 1 }] })
}
test rejects_effects_signers() {
  let e = single_effects()
  !valid_dual_effects(single_batch(), DualEffects { ..e, required_funders: [] })
}
`;
  const tests=helpers+all.map(c=>{const r=evaluate(c);if((r!==null)!==c.accepted)throw new Error(`unexpected reference result ${c.name}`);return `\ntest vector_${c.name}() {\n  let batch = ${c===single?'single_batch()':batchLit(c)}\n  compose_dual_effects(batch) == ${r===null?'None':`Some(${c===single?'single_effects()':effectsLit(r)})`}\n}\n`;}).join('')+extra;
  const leanTests=all.map(c=>{const r=evaluate(c);return `\ntest lean_vector_${c.name}() {\n  let batch = ${c===single?'single_batch()':batchLit(c)}\n  ${r===null?'compose_dual_state_effects(batch) == None':`let e = ${c===single?'single_effects()':effectsLit(r)}\n  compose_dual_state_effects(batch) == Some(DualStateEffects { commitments: e.commitments, agreements: e.agreements, needs: e.needs })`}\n}\n`;}).join('');
  // C5C: cada compromiso paga dos necesidades y cada necesidad recibe dos cargos no contiguos.
  const fusedExtra=`
test fused_vector_interleaved_four_lines() {
  let b = single_batch()
  expect [c] = b.commitments
  expect [n] = b.needs
  expect [l] = b.lines
  let c2 = DualCommitment { ..c, commitment_id: #"${D}" }
  let s = n.state
  let ident = s.identity
  let n2 = NeedPosition { ..n, state: DualNeed { ..s, identity: DualNeedIdentity { ..ident, obligation_key: #"${M}" } } }
  let batch = DualBatch { ..b, commitments: [c, c2], needs: [n, n2],
    lines: [l, DualLine { ..l, obligation_key: #"${M}", lovelace: 3, quanta: 21 },
      DualLine { ..l, commitment_id: #"${D}", lovelace: 4, quanta: 28 },
      DualLine { ..l, commitment_id: #"${D}", obligation_key: #"${M}", lovelace: 5, quanta: 35 }],
    nominal_total: 14, recognized_total: 98 }
  expect Some(effects) = compose_dual_state_effects_fused(batch)
  expect [c_first, c_second] = effects.commitments
  expect [n_first, n_second] = effects.needs
  expect [a] = effects.agreements
  Some(effects) == compose_dual_state_effects_once(batch) &&
    c_first.disbursed == 5 && c_second.disbursed == 9 &&
    n_first.state.paid == 42 && n_second.state.paid == 56 && a.state.budget.spent == 98
}
`;

  const resolvedExtra=`
test resolved_vector_late_wrong_recipient() {
  let b = fixture_dual_batch_34()
  expect [first, last] = b.lines
  let batch = DualBatch { ..b, lines: [first, DualLine { ..last, recipient: #"${recipient2}" }] }
  compose_dual_state_effects_fused(batch) == None && compose_dual_state_effects_resolved(batch) == None
}
test resolved_vector_late_wrong_valuation_version() {
  let b = fixture_dual_batch_34()
  expect [first, last] = b.lines
  let batch = DualBatch { ..b, lines: [first, DualLine { ..last, valuation_version: last.valuation_version + 1 }] }
  compose_dual_state_effects_fused(batch) == None && compose_dual_state_effects_resolved(batch) == None
}
test resolved_vector_distinct_categories() {
  let b = fixture_dual_batch_34()
  expect [first, last] = b.needs
  expect [a] = b.agreements
  let state = last.state
  let ident = state.identity
  let n = NeedPosition { ..last, state: DualNeed { ..state, identity: DualNeedIdentity { ..ident, category: #"02" } } }
  let agreement = a.state
  let budget = agreement.budget
  expect [cat] = budget.categories
  expect [n1, n2] = budget.needs
  let new_budget = AgreementBudget { ..budget, categories: [cat, CategoryBudget { category: #"02", limit: 100, spent: 0 }], needs: [n1, NeedBudget { ..n2, category: #"02" }] }
  let batch = DualBatch { ..b, needs: [first, n], agreements: [AgreementPosition { ..a, state: DualAgreement { ..agreement, budget: new_budget } }] }
  expect Some(effects) = compose_dual_state_effects_resolved(batch)
  expect [after] = effects.agreements
  expect [first_cat, last_cat] = after.state.budget.categories
  Some(effects) == compose_dual_state_effects_fused(batch) && first_cat.spent == 28 && last_cat.spent == 42
}
`;
  return header+[...pool].map(([literal,{name,type}])=>`\nfn ${name}() -> ${type} {\n  ${literal.replaceAll('\n','\n  ')}\n}\n`).join('')+tests+leanTests+leanTests.replaceAll('lean_vector_', 'once_vector_').replaceAll('compose_dual_state_effects(', 'compose_dual_state_effects_once(')+leanTests.replaceAll('lean_vector_', 'grouped_vector_').replaceAll('compose_dual_state_effects(', 'compose_dual_state_effects_grouped(')+leanTests.replaceAll('lean_vector_', 'fused_vector_').replaceAll('compose_dual_state_effects(', 'compose_dual_state_effects_fused(')+extra.slice(0,extra.indexOf('test exact_effects()')).replaceAll('test rejects_', 'test fused_vector_rejects_').replaceAll('compose_dual_effects(', 'compose_dual_state_effects_fused(')+fusedExtra+leanTests.replaceAll('lean_vector_', 'resolved_vector_').replaceAll('compose_dual_state_effects(', 'compose_dual_state_effects_resolved(')+extra.slice(0,extra.indexOf('test exact_effects()')).replaceAll('test rejects_', 'test resolved_vector_rejects_').replaceAll('compose_dual_effects(', 'compose_dual_state_effects_resolved(')+fusedExtra.replaceAll('fused_vector_', 'resolved_vector_').replaceAll('compose_dual_state_effects_fused(', 'compose_dual_state_effects_resolved(').replaceAll('compose_dual_state_effects_once(', 'compose_dual_state_effects_fused(')+resolvedExtra;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)process.stdout.write(renderVectors());
