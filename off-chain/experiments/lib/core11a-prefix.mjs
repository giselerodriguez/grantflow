// Laboratorio sintético: no firmar, no enviar. Los TxOutRef de los sucesores
// se obtienen de cuerpos CBOR auditados, no de referencias prefijadas.
import assert from 'node:assert/strict';
import {con,hashPreimage} from '../../coordination/linked-settlement-builder.mjs';
import {encodeDualProject,encodeDualAgreementPosition,encodeDualAuthorizedNeed} from '../../coordination/dual-ledger-data.mjs';
import {encodeOwnedRoot,encodeOwnedFinancial,decodeOwnedRoot} from '../../coordination/dual-owned-data.mjs';
import {encodeLifecycleManifest,lifecycleManifestHash,deriveLifecycleAgreement,deriveLifecycleNeed} from '../../coordination/dual-lifecycle-identity.mjs';
import {genesisIntent,genesisManifest,ref} from './dual-lifecycle-genesis-fixture.mjs';

import {cborSpans,measureDualCbor,ledgerScriptBytes} from '../../coordination/dual-cbor-metrics.mjs';
import {natural,bytes,arr,set,map,imap,refs,refKey,compareRef,plutus,normal,protectedOutput,ordinary} from '../../coordination/dual-cbor-semantics.mjs';
import {minimumDualFee} from '../../coordination/dual-ledger-admission.mjs';
import {verifyCapitalPrefix} from '../../conformance/cardano-capital-check.mjs';
const rec=(...f)=>con(0,f),ascii=s=>Buffer.from(s,'ascii').toString('hex'),rd=r=>rec(r.txHash,BigInt(r.outputIndex)),opt=k=>k===null?con(1):rec(k);
const coin=10000000n,payer='cc'.repeat(28),owner='dd'.repeat(28),funder='11'.repeat(28),refund='22'.repeat(28),sponsor='33'.repeat(28),supplier='44'.repeat(28);
const roles={uni:funder,refund,sponsor,payer};
const amount=(n,unit)=>[{unit:'lovelace',quantity:n},...(unit?[{unit,quantity:1n}]:[])];
const ordinaryState=(key,quantity)=>({address:'60'+key,amount:amount(quantity)});
const value=o=>o.amount[0].quantity;
const state=(policy,custody,token,data,n=coin)=>({address:'70'+custody,amount:amount(n,policy+token),datum:{type:'inline',data}});
const distinct=xs=>[...new Set(xs)].sort();
const from=(o,r)=>({...o,ref:r});
const token=(r,blake)=>blake(Buffer.from(hashPreimage(rec(ascii('GRANTFLOW/DUAL/COMMITMENT/V2'),rd(r))),'hex'));
export function prefixFixture(scripts,origin,blake){
 const policy=scripts.policy.hash,custody=scripts.custody.hash,issuance=scripts.issuance.hash,capital=scripts.capital.hash;
 assert.equal(new Set([policy,custody,issuance,capital]).size,4);
 const window=(a,b)=>({validFrom:origin+1000n*BigInt(a),validUntil:origin+1000n*BigInt(b)}),w=window(0,100),rate=window(0,20),cw=window(0,30);
 const g=genesisIntent({core:scripts.policy,maintenance:scripts.issuance},w,{},blake),manifest=genesisManifest(),mh=lifecycleManifestHash(manifest,blake),ev=manifest.agreementHash;
 const root={...g.root,currency:ascii('ARS'),p:3n,q:5n,projectWindow:w,rateWindow:rate,authorityWindow:w,rulesWindow:w};
 const roots=(count)=>state(policy,custody,g.tokens[0],encodeOwnedRoot({...root,liveCommitments:BigInt(count)},owner));
 const initial=[roots(0),...g.outputs.slice(1).map(o=>({...o,address:'70'+custody}))];
 const aId=deriveLifecycleAgreement(funder,ascii('A-1'),blake),nId=deriveLifecycleNeed(ascii('NS'),ascii('N-1'),blake),category=ascii('health');
 const terms={version:1n,evidenceHash:ev,validFrom:w.validFrom,validUntil:w.validUntil};
 const agreement={state:{identity:{projectPolicy:policy,agreementId:aId.key,funder},terms,budget:{totalLimit:100n,spent:0n,categories:[{category,limit:100n,spent:0n}],needs:[{obligationKey:nId.key,category,limit:100n,spent:0n}]}},technicalDeposit:coin};
 const need={state:{identity:{projectPolicy:policy,obligationKey:nId.key,category,recipient:supplier,valuationAuthority:refund,mode:'PARTIAL_ALLOWED'},valuation:{...terms,amount:100n},paid:0n},technicalDeposit:coin,authorization:{projectPolicy:policy,obligationKey:nId.key,version:1n,limit:100n,evidenceHash:ev,window:w}};
 const seed=ref(306),nft=token(seed,blake),dep=5000000n;
 const capDatum=(n,v)=>rec(policy,rd(seed),aId.key,funder,refund,sponsor,BigInt(v),BigInt(n),0n,0n,BigInt(n),0n,dep,rec(cw.validFrom,cw.validUntil));
 const capOut=(n,v)=>state(policy,custody,nft,capDatum(n,v),dep+BigInt(n));
 const forward=(target,kind)=>rec(policy,custody,issuance,rd(manifest.seed),ev,mh,rd(target),BigInt(kind));
 const issueForward=r=>con(1,[policy,custody,rd(manifest.seed),ev,mh,rd(r)]);
 const deposit=()=>rec(coin,owner);
 const base=(mode,j,roleList,stakeRole)=>({mode,policy,custody,payer,roles:roleList,stakeRole,slotsOffset:j,states:[],references:[],spends:[],mint:null,minted:{},withdraw:null,outputs:[],funding:[],collateral:from(ordinaryState(payer,100000000n),ref(400+j))});
 const cash=(j,key,n)=>from(ordinaryState(key,n),ref(j));
 function genesis(){return {...base('genesis',0,['policy','issuance'],'issuance'),funding:[from(ordinaryState(payer,500000000n),manifest.seed)],signers:distinct([manifest.opener,payer,owner,root.orderAuthority]),outputs:initial,
 mint:con(0,[rec(encodeLifecycleManifest(manifest),encodeDualProject(root),owner,deposit(),deposit(),deposit())]),minted:Object.fromEntries(g.tokens.map(t=>[t,1n])),withdraw:con(0,[policy,custody,rd(manifest.seed),ev,mh])};}
 function issue(kind,rootInput,predecessor){const isA=kind==='agreement',j=isA?1:2,id=isA?aId:nId;
  const node=(key,next,who,n)=>rec(policy,con(j-1),rec(opt(key),opt(next)),n,who);
  const economic=isA?con(0,[ascii('A-1'),encodeDualAgreementPosition(agreement)]):con(1,[ascii('NS'),ascii('N-1'),encodeDualAuthorizedNeed(need)]);
  return {...base('issue-'+kind,j,['policy','custody','issuance'],'issuance'),slotsOffset:0,funding:[cash(301+j,payer,500000000n)],states:[predecessor],references:[rootInput],spends:[con(0)],signers:distinct([payer,owner,sponsor,...(isA?[funder,manifest.agreementIssuer]:[refund,manifest.needIssuer,manifest.authorizationAuthority])]),
  outputs:[state(policy,custody,g.tokens[j],node(null,id.key,owner,coin)),state(policy,custody,id.registryToken,node(id.key,null,sponsor,coin)),state(policy,custody,id.financialToken,encodeOwnedFinancial(isA?{kind,agreement}:{kind,need},owner))],
  mint:con(1,[rec(encodeLifecycleManifest(manifest),rd(predecessor.ref),economic,rec(coin,sponsor),owner,0n)]),minted:{[id.registryToken]:1n,[id.financialToken]:1n},withdraw:issueForward(predecessor.ref)};
 }
 function create(rootInput,a){return {...base('create',3,['policy','custody','capital'],'capital'),slotsOffset:0,states:[rootInput],references:[a],spends:[con(1,[policy])],funding:[from(ordinaryState(funder,10000000n),seed),cash(307,sponsor,10000000n),cash(308,payer,500000000n)],signers:distinct([funder,sponsor,payer]),outputs:[roots(1),capOut(10,1),ordinaryState(funder,9999990n),ordinaryState(sponsor,5000000n)],mint:con(2,[rec(rd(rootInput.ref),rd(a.ref),rd(seed),aId.key,1n,ev,funder,refund,sponsor,payer,10n,dep,rec(cw.validFrom,cw.validUntil))]),minted:{[nft]:1n},withdraw:forward(rootInput.ref,0)};}
 function expand(rootInput,a,c){return {...base('expand',4,['custody','capital'],'capital'),slotsOffset:1,states:[c],references:[rootInput,a],spends:[con(2,[policy,rec(rd(rootInput.ref),rd(a.ref),1n,ev,1n,10n,0n,payer)])],funding:[cash(309,funder,10000000n),cash(310,payer,500000000n)],signers:distinct([funder,payer]),outputs:[capOut(20,2),ordinaryState(funder,9999990n)],withdraw:forward(c.ref,1)};}
 return {genesis,issue,create,expand,roles,origin,window:cw,nft,policy,agreementId:aId.key};
}
export function preparePrefix(i,scripts,holders,slots,mesh,params){
 const address=a=>mesh.serializeAddressObj(mesh.pubKeyAddress(a.slice(2)),0);
 // Historical SDK uses serializePlutusScript for enterprise script address.
 const addr=a=>{if(!a.startsWith('70'))return address(a);const raw=mesh.serializePlutusScript(scripts.custody.script,0);const s=typeof raw==='string'?raw:raw.address;assert.equal(mesh.deserializeAddress(s).scriptHash,a.slice(2));return s;};
 const utxo=o=>({input:o.ref,output:{address:addr(o.address),amount:o.amount.map(x=>({...x,quantity:String(x.quantity)})),...(o.datum?{plutusData:mesh.serializeData(o.datum.data,'Mesh')}:{})}});
 const funding=i.funding.map(utxo),collateral=utxo(i.collateral),states=i.states.map(utxo),references=i.references.map(utxo),hs=i.roles.map(r=>holders[r]);
 const parts=[...funding.map(utxo=>mesh.spend.pubKey({utxo})),mesh.collateral({utxo:collateral}),mesh.validity(slots),...references.map(utxo=>mesh.referenceInput({utxo}))];
 states.forEach((utxo,j)=>parts.push(mesh.spend.plutus({utxo,script:{reference:holders.custody.input},redeemer:{data:i.spends[j]}})));
 for(const o of i.outputs){const part=mesh.output({address:addr(o.address),value:Object.fromEntries(o.amount.map(x=>[x.unit,x.quantity])),...(o.datum?{datum:o.datum}:{})});assert.ok(value(o)>=BigInt(mesh.minCoin(part,params)),'min-ADA '+i.mode);parts.push(part);}
 for(const keyHash of i.signers)parts.push(mesh.guard.pubKey({keyHash}));
 if(i.mint)parts.push(mesh.mint.plutus({script:{reference:holders.policy.input},policyId:i.policy,redeemer:{data:i.mint},assets:i.minted}));
 const stake=scripts[i.stakeRole];parts.push(mesh.withdrawal.plutus({rewardAddress:mesh.serializeRewardAddress(stake.hash,true,0),amount:0n,script:{reference:holders[i.stakeRole].input},redeemer:{data:i.withdraw}}));
 const payerFunding=funding.filter(u=>mesh.deserializeAddress(u.output.address).pubKeyHash===i.payer);assert.equal(payerFunding.length,1);
 return {parts,options:{payer:{changeAddress:addr('60'+i.payer),utxos:payerFunding},topUpCollateral:false,knownUtxos:[...funding,collateral,...states,...references,...hs]}};
}
// Exact body / witness comparison and extraction. Does not infer real existence.
export function auditPrefix(cbor,i,slots,scripts,holders,p,costs,blake){
 const metrics=measureDualCbor(cbor,BigInt(p.coins_per_utxo_size),costs,blake),top=cborSpans(cbor),b=imap(top.children[0]),w=imap(top.children[1]);
 const required=[0n,1n,2n,3n,5n,8n,11n,13n,14n,18n,...(i.mint?[9n]:[])];assert.ok(required.every(k=>b.has(k))&&[...b.keys()].every(k=>required.includes(k)||[15n,16n,17n].includes(k)));
 if(b.has(15n))assert.equal(natural(b.get(15n)),0n);
 const inputRefs=refs(b.get(0n),[...i.funding,...i.states].map(o=>o.ref)).sort(compareRef);refs(b.get(13n),[i.collateral.ref]);refs(b.get(18n),[...i.references.map(o=>o.ref),...i.roles.map(r=>holders[r].input)]);
 assert.equal(natural(b.get(8n)),BigInt(slots.invalidBefore));assert.equal(natural(b.get(3n)),BigInt(slots.invalidHereafter));assert.deepEqual(set(b.get(14n)).map(bytes).sort(),i.signers);
 const wd=map(b.get(5n),bytes,1);assert.equal(wd.size,1);assert.equal(natural(wd.get('f0'+scripts[i.stakeRole].hash)),0n);
 if(i.mint){const ps=map(b.get(9n),bytes,1);assert.equal(ps.size,1);const ts=map(ps.get(i.policy),bytes,4);assert.equal(ts.size,Object.keys(i.minted).length);for(const [t,n] of Object.entries(i.minted))assert.equal(natural(ts.get(t)),n);}
 const fee=natural(b.get(2n));assert.ok(fee>0n&&fee<=10000000n);
 const change=[...i.funding,...i.states].reduce((a,o)=>a+value(o),0n)-i.outputs.reduce((a,o)=>a+value(o),0n)-fee;assert.ok(change>0n);
 const outs=arr(b.get(1n));assert.equal(outs.length,i.outputs.length+1);
 const produced=i.outputs.map((o,j)=>{if(o.datum){protectedOutput(outs[j],o);const m=imap(outs[j]),d=arr(m.get(2n));const actual=plutus(cborSpans(bytes(d[1].children[0])));return from({...o,amount:amount(metrics.outputs[j].coin,o.amount[1]?.unit),datum:{type:'inline',data:actual}},{txHash:metrics.bodyHash,outputIndex:j});}ordinary(outs[j],o.address,value(o));return from({...o,amount:amount(metrics.outputs[j].coin)},{txHash:metrics.bodyHash,outputIndex:j});});
 ordinary(outs.at(-1),'60'+i.payer,change);produced.push(from(ordinaryState(i.payer,metrics.outputs.at(-1).coin),{txHash:metrics.bodyHash,outputIndex:outs.length-1}));
 const total=b.has(17n)?natural(b.get(17n)):value(i.collateral);assert.ok(total>0n&&total<=value(i.collateral)&&total*100n>=fee*BigInt(p.collateral_percent));if(b.has(16n)){assert.ok(b.has(17n));ordinary(b.get(16n),'60'+i.payer,value(i.collateral)-total);}else assert.equal(total,value(i.collateral));
 const expected=new Map(i.states.map((s,j)=>[`0:${inputRefs.indexOf(refKey(s.ref))}`,i.spends[j]]));if(i.mint)expected.set('1:0',i.mint);expected.set('3:0',i.withdraw);
 const rs=w.get(5n),budgets=[];assert.equal(rs.major,5);assert.equal(rs.children.length,expected.size*2);let mem=0n,steps=0n;
 for(let j=0;j<rs.children.length;j+=2){const k=arr(rs.children[j]),v=arr(rs.children[j+1]),id=`${natural(k[0])}:${natural(k[1])}`;assert.ok(expected.has(id));assert.deepEqual(plutus(v[0]),normal(expected.get(id)));expected.delete(id);const [m,s]=arr(v[1]).map(natural);assert.ok(m>0n&&s>0n);mem+=m;steps+=s;budgets.push({id,mem:m,steps:s});}assert.equal(expected.size,0);
 const signedUpperBytes=BigInt(top.raw.length)+6n+101n*BigInt(i.signers.length),referenceScriptBytes=i.roles.reduce((a,r)=>a+ledgerScriptBytes(scripts[r].script.code),0n);
 const feeBreakdown=minimumDualFee(p,signedUpperBytes,mem,steps,referenceScriptBytes);
 const margins={bytes:BigInt(p.max_tx_size)-signedUpperBytes,mem:BigInt(p.max_tx_ex_mem)-mem,steps:BigInt(p.max_tx_ex_steps)-steps,fee:fee-feeBreakdown.total};
 for(const o of [...metrics.outputs,...(metrics.collateralReturn?[metrics.collateralReturn]:[])])assert.ok(o.coin>=o.minCoin&&o.valueBytes<=Number(p.max_val_size));
 return {produced,metrics:{...metrics,fee,feeBreakdown,mem,steps,budgets,signedUpperBytes,referenceScriptBytes,margins},pass:Object.values(margins).every(n=>n>=0n)};
}
export function verifyObservedPrefix(f,opening,created,expanded,createIntent,expandIntent,fees){
 assert.equal(decodeOwnedRoot(opening.datum.data).root.liveCommitments,0n);assert.equal(decodeOwnedRoot(created[0].datum.data).root.liveCommitments,1n);
 const parse=o=>{const [policy,seed,agreementId,who,r,tech,version,capital,disbursed,returned,remaining,recognized,technical,window]=o.datum.data.fields;assert.equal(o.datum.data.alternative,0);assert.equal(o.datum.data.fields.length,14);assert.equal(agreementId,f.agreementId);assert.equal(who,roles.uni);assert.equal(r,roles.refund);assert.equal(tech,roles.sponsor);assert.equal(policy,f.policy);assert.equal(o.amount[1].unit,policy+f.nft);assert.equal(o.amount[1].quantity,1n);assert.equal(recognized,0n);assert.equal(window.fields[0],f.origin);assert.equal(window.fields[1],f.window.validUntil);assert.equal(seed.fields[0],ref(306).txHash);assert.equal(seed.fields[1],0n);return {ref:refKey(o.ref),policy,token:f.nft,commitmentId:'C',agreementId:'A',funderId:'uni',refundOwnerId:'refund',technicalOwnerId:'sponsor',version,capital,disbursed,returned,remaining,technical,lovelace:value(o),tokenQuantity:o.amount[1].quantity,validUntil:(window.fields[1]-f.origin)/1000n};};
 const asFlow=o=>{const id=Object.entries(roles).find(([,k])=>'60'+k===o.address)?.[0];assert.ok(id);return {ref:refKey(o.ref),ownerId:id,lovelace:value(o)};};
 const first=parse(created[1]),second=parse(expanded[0]);
 const event=(i,s,change,fee,before)=>({operation:before?'ExpandFunds':'CommitFunds',incomeId:i.funding[0].ref.txHash,after:s,beforeRef:before?.ref??null,principalIncome:s.capital-(before?.capital??0n),funding:i.funding.map(asFlow),change:change.map(asFlow),funderId:'uni',technicalSponsorId:'sponsor',feePayerId:'payer',technicalIncrease:s.technical-(before?.technical??0n),fee,mintedQuantity:i.minted[f.nft]??0n});
 return verifyCapitalPrefix({capital:0n,commitments:0,policy:f.policy,technicalOwnerId:'sponsor'},[event(createIntent,first,created.slice(2),fees[0],null),event(expandIntent,second,expanded.slice(1),fees[1],first)]);
}
