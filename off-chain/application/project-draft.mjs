// GF-CORE-08C1: entrada de proyectos propios. Adaptador puro, no escritor ni autoridad.
import {createHash} from 'node:crypto';
import {OPERATING_LIMITS as L, REVISION_LIMITS as R} from '../settlement-reference/index.mjs';
import {createScenario, inspectScenario, exportScenario} from './scenario-lab.mjs';

export const PROJECT_DRAFT_VERSION = 'hypothetical-project-draft/v1';
const MAX=(1n<<256n)-1n;
class DraftError extends Error { constructor(path,reason){super(reason);this.path=path;} }
const fail=(path,reason)=>{throw new DraftError(path,reason);};
const check=(condition,path,reason)=>{if(!condition)fail(path,reason);};
const guard=fn=>{try{return fn();}catch(e){if(e instanceof DraftError)return {status:'Rejected',path:e.path,reason:e.message,effectiveAuthorization:false};throw e;}};
function record(x,keys,path){
  check(x!==null&&typeof x==='object'&&Object.getPrototypeOf(x)===Object.prototype&&Reflect.ownKeys(x).length===keys.length&&keys.every(k=>{const d=Object.getOwnPropertyDescriptor(x,k);return d?.enumerable&&'value'in d;}),path,'object_shape');
  return x;
}
function array(x,max,path){
  check(Array.isArray(x)&&Object.getPrototypeOf(x)===Array.prototype&&x.length<=max&&Reflect.ownKeys(x).length===x.length+1,path,'array_shape_or_limit');
  for(let i=0;i<x.length;i++){const d=Object.getOwnPropertyDescriptor(x,String(i));check(d?.enumerable&&'value'in d,`${path}[${i}]`,'array_item');}
  return x;
}
function id(x,path){check(typeof x==='string'&&x.length>=1&&x.length<=L.idLength&&!/[^A-Za-z0-9._:-]/.test(x),path,'identifier');return x;}
function quantity(x,path){
  check(typeof x==='string'&&x.length>=1&&x.length<=78&&!/[^0-9]/.test(x)&&(x==='0'||x[0]!=='0'),path,'unsigned_decimal_string');
  const value=BigInt(x);check(value<=MAX,path,'quantity_range');return value;
}
function window(x,path,at){
  record(x,['validFrom','validUntil'],path);
  const validFrom=quantity(x.validFrom,`${path}.validFrom`),validUntil=quantity(x.validUntil,`${path}.validUntil`);
  check(validFrom<validUntil,path,'invalid_window');
  if(at!==undefined)check(validFrom<=at&&at<validUntil,path,'inactive_at_genesis');
  return {validFrom,validUntil};
}
function unique(x,seen,path){check(!seen.has(x),path,'duplicate_identifier');seen.add(x);return x;}
function ids(xs,max,path){const seen=new Set();return array(xs,max,path).map((x,i)=>unique(id(x,`${path}[${i}]`),seen,`${path}[${i}]`));}
function label(x,path){check(typeof x==='string'&&x.length<=128&&x.trim().length>0&&x===x.trim()&&x.isWellFormed()&&!/[\u0000-\u001f\u007f]/.test(x),path,'label');return x;}
function token(domain,parts){return `${domain}:${createHash('sha256').update(JSON.stringify(parts)).digest('hex')}`;}

function build(d){
  record(d,['version','metadata','scope','denomination','at','projectWindow','openerId','closingAuthorities','needs','agreements','revisionPolicies'],'$');
  check(d.version===PROJECT_DRAFT_VERSION,'$.version','draft_version');
  record(d.metadata,['id','label'],'$.metadata');const metadata={id:id(d.metadata.id,'$.metadata.id'),label:label(d.metadata.label,'$.metadata.label')};
  record(d.scope,['scenarioId','projectId'],'$.scope');record(d.denomination,['currencyId','unitId'],'$.denomination');
  const currencyId=id(d.denomination.currencyId,'$.denomination.currencyId');
  const scope={scenarioId:id(d.scope.scenarioId,'$.scope.scenarioId'),projectId:id(d.scope.projectId,'$.scope.projectId'),unitId:id(d.denomination.unitId,'$.denomination.unitId')};
  const at=quantity(d.at,'$.at'),projectWindow=window(d.projectWindow,'$.projectWindow',at),openerId=id(d.openerId,'$.openerId');
  const closingAuthorities=ids(d.closingAuthorities,L.agreements,'$.closingAuthorities');check(closingAuthorities.length>0,'$.closingAuthorities','explicit_closing_authorities');
  const needsById=new Map();
  const needs=array(d.needs,L.needs,'$.needs').map((n,i)=>{
    const p=`$.needs[${i}]`;record(n,['needId','categoryId','beneficiaryId','recipientId','valuationAuthorityId','authorizationAuthorityId','coverage','valuation','authorization'],p);
    const needId=id(n.needId,`${p}.needId`),categoryId=id(n.categoryId,`${p}.categoryId`);
    check(!needsById.has(needId),`${p}.needId`,'duplicate_identifier');needsById.set(needId,categoryId);
    const roles={};for(const k of ['beneficiaryId','recipientId','valuationAuthorityId','authorizationAuthorityId'])roles[k]=id(n[k],`${p}.${k}`);
    check(['PARTIAL_ALLOWED','FULL_REQUIRED'].includes(n.coverage),`${p}.coverage`,'coverage');
    record(n.valuation,['amount','window'],`${p}.valuation`);record(n.authorization,['limit','window'],`${p}.authorization`);
    const amount=quantity(n.valuation.amount,`${p}.valuation.amount`);check(amount>0n,`${p}.valuation.amount`,'positive_valuation');
    const valuation={version:1n,evidenceId:`genesis:valuation:${i+1}`,amount,...window(n.valuation.window,`${p}.valuation.window`,at)};
    return {...scope,mode:'Hypothetical',needId,categoryId,...roles,coverage:n.coverage,paid:0n,valuation,
      authorization:{...scope,needId,version:1n,evidenceId:`genesis:authorization:${i+1}`,valuationVersion:valuation.version,valuationEvidenceId:valuation.evidenceId,limit:quantity(n.authorization.limit,`${p}.authorization.limit`),...window(n.authorization.window,`${p}.authorization.window`,at)}};
  });
  let categoryCount=0,relationCount=0;const agreementsById=new Map();
  const agreements=array(d.agreements,L.agreements,'$.agreements').map((a,i)=>{
    const p=`$.agreements[${i}]`;record(a,['agreementId','funderId','totalLimit','window','categories','needs'],p);
    const agreementId=id(a.agreementId,`${p}.agreementId`),funderId=id(a.funderId,`${p}.funderId`);
    check(!agreementsById.has(agreementId),`${p}.agreementId`,'duplicate_identifier');agreementsById.set(agreementId,funderId);
    const categoriesSeen=new Set(),needsSeen=new Set();
    const rawCategories=array(a.categories,L.categories-categoryCount,`${p}.categories`);categoryCount+=rawCategories.length;
    check(rawCategories.length>0,`${p}.categories`,'empty_categories');
    const categories=rawCategories.map((c,j)=>{const q=`${p}.categories[${j}]`;record(c,['categoryId','limit'],q);return {categoryId:unique(id(c.categoryId,`${q}.categoryId`),categoriesSeen,`${q}.categoryId`),limit:quantity(c.limit,`${q}.limit`),spent:0n};});
    const rawNeeds=array(a.needs,L.relations-relationCount,`${p}.needs`);relationCount+=rawNeeds.length;
    const rows=rawNeeds.map((n,j)=>{
      const q=`${p}.needs[${j}]`;record(n,['needId','limit'],q);const needId=unique(id(n.needId,`${q}.needId`),needsSeen,`${q}.needId`);
      check(needsById.has(needId),`${q}.needId`,'unknown_need');const categoryId=needsById.get(needId);check(categoriesSeen.has(categoryId),`${q}.needId`,'category_not_covered');
      return {needId,categoryId,limit:quantity(n.limit,`${q}.limit`),spent:0n};
    });
    return {...scope,agreementId,funderId,version:1n,evidenceId:`genesis:agreement:${i+1}`,...window(a.window,`${p}.window`,at),totalLimit:quantity(a.totalLimit,`${p}.totalLimit`),spent:0n,categories,needs:rows};
  });
  const policySeen=new Set();let grantCount=0;
  const agreementRevisionPolicies=array(d.revisionPolicies,L.agreements,'$.revisionPolicies').map((r,i)=>{
    const p=`$.revisionPolicies[${i}]`;record(r,['agreementId','window','requiredParties','grants'],p);
    const agreementId=unique(id(r.agreementId,`${p}.agreementId`),policySeen,`${p}.agreementId`);
    check(agreementsById.has(agreementId),`${p}.agreementId`,'unknown_agreement');const w=window(r.window,`${p}.window`,at);
    const requiredParties=ids(r.requiredParties,R.parties,`${p}.requiredParties`),required=new Set(requiredParties),represented=new Set();
    check(required.has(agreementsById.get(agreementId)),`${p}.requiredParties`,'funder_required');
    const rawGrants=array(r.grants,Math.min(R.parties,R.grantsTotal-grantCount),`${p}.grants`);grantCount+=rawGrants.length;
    const grants=rawGrants.map((g,j)=>{
      const q=`${p}.grants[${j}]`;record(g,['partyId','actorId','window'],q);const partyId=id(g.partyId,`${q}.partyId`),actorId=id(g.actorId,`${q}.actorId`),gw=window(g.window,`${q}.window`);
      check(required.has(partyId),`${q}.partyId`,'party_not_required');check(gw.validFrom>=w.validFrom&&gw.validUntil<=w.validUntil,`${q}.window`,'grant_outside_policy');represented.add(partyId);
      return {grantId:`genesis:grant:${i+1}:${j+1}`,partyId,actorId,action:'ReviseAgreementLimits',...gw};
    });
    check(represented.size===required.size,`${p}.grants`,'missing_party_grant');
    return {...scope,agreementId,policyId:`genesis:policy:${i+1}`,version:1n,...w,requiredParties,grants};
  });
  return {metadata,genesis:{profile:'nominal-absolute/v1',mode:'Hypothetical',originSnapshotId:token('draft-origin',[scope.scenarioId,scope.projectId,scope.unitId,currencyId]),context:{...scope,at},project:{...scope,phase:'Open',...projectWindow},denomination:{currencyId,assetId:token('hypothetical',[currencyId,scope.unitId]),unitId:scope.unitId,Q:1n,p:1n,q:1n},openerId,hypothesis:{kind:'HypotheticalGenesis',id:'genesis:assumption',actorId:openerId},agreements,needs,closingAuthorities,agreementRevisionPolicies}};
}

// El resultado es una preparación local, NO la constitución durable de un escenario.
export function prepareProjectDraft(draft){return guard(()=>{
  const {metadata,genesis}=build(draft),created=createScenario(genesis,metadata);
  if(created.status!=='Created')fail('$',created.reason??'genesis_rejected');
  const inspected=inspectScenario(created.scenario),exported=exportScenario(created.scenario);
  if(inspected.status!=='Inspected')fail('$',inspected.reason??'inspect_failed');
  if(exported.status!=='Exported')fail('$',exported.reason??'export_failed');
  return {status:'PreparedGenesis',metadata,genesis,info:created.info,preview:{totals:inspected.project.totals,economicDemand:inspected.project.economicDemand,needs:genesis.needs.length,agreements:genesis.agreements.length,archiveBytes:Buffer.byteLength(exported.archive)},effectiveAuthorization:false};
});}
