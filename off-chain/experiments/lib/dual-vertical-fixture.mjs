// FIX-003F3C4A: laboratorio sintético cerrado, no constructor productivo.
import assert from 'node:assert/strict';
import {con,hex,dataRef,hashPreimage} from '../../coordination/linked-settlement-builder.mjs';
import {projectDual} from '../../coordination/dual-projection.mjs';
import {composeAuthorizedSettlement} from '../../coordination/dual-authorization.mjs';
import {ref,ada} from './linked-settlement-fixture.mjs';
const id=n=>ref(n).txHash, rs=n=>`${id(n)}#0`, parse=s=>({txHash:s.split('#')[0],outputIndex:Number(s.split('#')[1])});
const record=(...fields)=>con(0,fields);
const win=w=>record(w.validFrom,w.validUntil);
const fields=(o,ks)=>ks.map(k=>o[k]);
const commitment=c=>record(c.id,...fields(c,['projectPolicy','agreementId','funder','contributed','disbursed','refunded','balance','technicalDeposit']),win(c.window));
const agreement=a=>{const {identity:i,terms:t,budget:b}=a.state;return record(record(record(...fields(i,['projectPolicy','agreementId','funder'])),record(...fields(t,['version','evidenceHash','validFrom','validUntil'])),record(b.totalLimit,b.spent,b.categories.map(c=>record(c.category,c.limit,c.spent)),b.needs.map(n=>record(n.obligationKey,n.category,n.limit,n.spent)))),a.technicalDeposit);};
const need=n=>{const {identity:i,valuation:v,paid}=n.state;return record(record(...fields(i,['projectPolicy','obligationKey','category','recipient','valuationAuthority']),con(i.mode==='FULL_REQUIRED'?1:0)),record(...fields(v,['version','amount','evidenceHash','validFrom','validUntil'])),paid);};
const authorization=a=>record(...fields(a,['projectPolicy','obligationKey','version','limit','evidenceHash']),win(a.window));
const line=l=>record(...fields(l,['commitmentId','agreementId','agreementVersion','needId','valuationVersion','recipient','lovelace','quanta']));
// Aiken cbor.serialise: empty list definite, nonempty list indefinite. This
// restricted codec handles only this lab's preimages (uint64, <=64-byte strings,
// constructors 0..1). Never use it for arbitrary financial data.
export function dualPreimage(d){
 if(Array.isArray(d))return d.length?'9f'+d.map(dualPreimage).join('')+'ff':'80';
 if(d&&typeof d==='object'){assert.ok([0,1].includes(d.alternative)&&Array.isArray(d.fields));return (d.alternative===0?'d879':'d87a')+dualPreimage(d.fields);}
 return hashPreimage(d);
}
export const scenarios=Object.freeze(['single','shared','cooperative']);
// C4B: familias cerradas; cada N es número de líneas, no capacidad certificada.
export function scenarioDimensions(scenario){
 if(scenarios.includes(scenario))return {lines:scenario==='single'?1:2,commitments:scenario==='single'?1:2,agreements:scenario==='cooperative'?2:1,needs:1,recipients:1,full:scenario==='cooperative',extended:false};
 const m=typeof scenario==='string'&&/^(shared|independent|full|distributed|recipients)-([1-9]|1[0-6])$/.exec(scenario);
 assert.ok(m&&m[0]===scenario,'Escenario inválido: single|shared|cooperative o shared|independent|full|distributed|recipients-N (1..16)');
 const [,family,num]=m,N=Number(num),distributed=family==='distributed'||family==='recipients',independent=family==='independent'||family==='full';
 return {lines:N,commitments:distributed?1:N,agreements:independent?N:1,needs:distributed?N:1,recipients:family==='recipients'?N:1,full:family==='full',extended:true};
}
export function dualFixture(policy,scenario,txWindow,blake){
 assert.match(policy,/^[0-9a-f]{56}$/);const dims=scenarioDimensions(scenario);
 assert.ok(txWindow.validFrom>=1000n&&txWindow.validUntil>txWindow.validFrom);
 const h=d=>{const v=blake(Buffer.from(dualPreimage(d),'hex'));assert.match(v,/^[0-9a-f]{64}$/);return v;};
 const named=(domain,key)=>h(record(hex('GRANTFLOW/DUAL/'+domain+'/V1'),key));
 const window={validFrom:txWindow.validFrom-1000n,validUntil:txWindow.validUntil+1000n};
 const deposit=10n*ada, payer='33'.repeat(28), authority='11'.repeat(28), recipient='44'.repeat(28), category='01';
 const {commitments:count,agreements:agreementCount,needs:needCount,recipients:recipientCount,full,extended}=dims;
 // Rango de referencias disjunto para N<=16. C4A conserva sus referencias exactas.
 const cRef=i=>extended?1000+i:10+i, aRef=i=>extended?1100+i:20+i, nRef=i=>extended?1200+i:30+i;
 const keyByte=n=>n.toString(16).padStart(2,'0').repeat(28);
 const funders=Array.from({length:agreementCount},(_,i)=>keyByte((extended?0x90:0x22)+i));
 const amount=10n*ada,total=BigInt(dims.lines)*amount,k=7n;
 const perNeed=needCount===1?total:amount;
 const capital=extended?170n*ada:20n*ada; // constante dentro de las familias C4B
 const seeds=new Map(),commitments=Array.from({length:count},(_,i)=>{
  const seed=ref(200+i),cid=named('COMMITMENT',dataRef(seed)),ai=agreementCount===1?0:i;
  seeds.set(cid,seed);return {id:cid,ref:rs(cRef(i)),projectPolicy:policy,agreementId:id(aRef(ai)),funder:funders[ai],contributed:capital,disbursed:0n,refunded:0n,balance:capital,technicalDeposit:deposit,window};
 }).sort((a,b)=>a.id.localeCompare(b.id));
 const needs=Array.from({length:needCount},(_,i)=>({ref:rs(nRef(i)),technicalDeposit:deposit,authorizedResidual:perNeed*k,state:{identity:{projectPolicy:policy,obligationKey:id(nRef(i)),category,recipient:recipientCount===1?recipient:keyByte(0xb0+i),valuationAuthority:authority,mode:full?'FULL_REQUIRED':'PARTIAL_ALLOWED'},valuation:{version:1n,amount:perNeed*k,evidenceHash:id(5),...window},paid:0n}}));
 const agreements=Array.from({length:agreementCount},(_,i)=>{const limit=agreementCount===1?total*k:amount*k;return {ref:rs(aRef(i)),technicalDeposit:deposit,state:{identity:{projectPolicy:policy,agreementId:id(aRef(i)),funder:funders[i]},terms:{version:1n,evidenceHash:id(6),...window},budget:{totalLimit:limit,spent:0n,categories:[{category,limit,spent:0n}],needs:needs.map(n=>({obligationKey:n.state.identity.obligationKey,category,limit:needCount===1?limit:perNeed*k,spent:0n}))}}};});
 const authorizations=needs.map(n=>({projectPolicy:policy,obligationKey:n.state.identity.obligationKey,version:1n,limit:n.authorizedResidual,evidenceHash:id(7),window}));
 const s={profile:'dual-snapshot/v1',project:{policy,ref:rs(1),phase:'Open',currency:'ARS',Q:10n,window},rate:{ref:rs(2),version:1n,p:7n,q:10n,evidenceHash:id(4),window},authorization:{ref:rs(3),version:1n,evidenceHash:id(7),window,authorityWindow:window,rulesWindow:window},txWindow,agreements,commitments,needs,selectedFull:full?needs.map(n=>n.state.identity.obligationKey):[]};
 const lines=commitments.flatMap(c=>needs.map(n=>{const ag=agreements.find(x=>x.state.identity.agreementId===c.agreementId);return {commitmentId:c.id,commitmentRef:c.ref,agreementId:c.agreementId,agreementRef:ag.ref,agreementVersion:1n,needId:n.state.identity.obligationKey,needRef:n.ref,valuationVersion:1n,recipient:n.state.identity.recipient,lovelace:amount,quanta:k*amount};}));
 assert.equal(lines.length,dims.lines);
 const proposal={contextHash:projectDual(s).contextHash,rateRef:s.rate.ref,rateVersion:1n,authorizationRef:s.authorization.ref,authorizationVersion:1n,k,lines,nominalTotal:total,recognizedTotal:total*k,mathematicalStatus:'Feasible'};
 const {plan,authorizedNeeds}=composeAuthorizedSettlement(s,proposal,authorizations);
 const w=win(window), ctx=record(policy,10n,7n,10n,win(txWindow),w,w,w,w,w), common=record(1n,id(7),w);
 const root=record(policy,con(0),1n,'55'.repeat(32),BigInt(count),hex('ARS'),10n,7n,10n,1n,id(4),authority,id(8),id(9),w,w,w,w,deposit);
 const batch=record(ctx,commitments.map(commitment),agreements.map(agreement),needs.map(n=>record(need(n),deposit,n.authorizedResidual)),s.selectedFull,lines.map(line),total,total*k);
 const auth=n=>record(need(n),n.technicalDeposit,authorization(authorizations.find(a=>a.obligationKey===n.state.identity.obligationKey)));
 const predecessor=ref(40),orderId=id(50),request=record(dataRef(predecessor),orderId,deposit,payer);
 const financialRefs=[...commitments.map(c=>c.ref),...agreements.map(a=>a.ref),...needs.map(n=>n.ref)].sort().map(parse);
 const content=h(record(hex('GRANTFLOW/DUAL/RECEIPTED-ORDER/V1'),orderId,h(record(hex('GRANTFLOW/DUAL/ORDER/V1'),policy,dataRef(ref(1)),financialRefs.map(dataRef),ctx,common,s.selectedFull,lines.map(line)))));
 const order=record(root,batch,common,needs.map(auth),commitments.map(c=>dataRef(seeds.get(c.id))),request);
 const anchor=parse(commitments[0].ref),follow=con(1,[dataRef(anchor)]),receiptToken=named('RECEIPT',orderId);
 const some=x=>con(0,[x]),none=()=>con(1),node=(key,next,c)=>record(policy,record(key,next),c,deposit,payer);
 const st=(r,coin,token,data)=>({ref:r,coin,token,data});
 const before=[],after=[];
 for(const c of commitments){const seed=dataRef(seeds.get(c.id)),next=plan.commitments.find(x=>x.state.id===c.id).state;before.push(st(parse(c.ref),c.balance+deposit,c.id,con(0,[seed,commitment(c)])));after.push(st(null,next.balance+deposit,c.id,con(0,[seed,commitment(next)])));}
 for(const ag of agreements){const token=named('AGREEMENT',ag.state.identity.agreementId),next=plan.agreements.find(x=>x.inputRef===ag.ref);before.push(st(parse(ag.ref),deposit,token,con(1,[agreement(ag)])));after.push(st(null,deposit,token,con(1,[agreement(next)])));}
 for(const n of needs){const key=n.state.identity.obligationKey,nt=named('NEED',key),next=authorizedNeeds.find(x=>x.state.identity.obligationKey===key);before.push(st(parse(n.ref),deposit,nt,con(2,[auth(n)])));after.push(st(null,deposit,nt,con(2,[auth(next)])));}
 before.push(st(predecessor,deposit,hex('DUAL_ORDERS'),node(none(),none(),none())));
 after.push(st(null,deposit,hex('DUAL_ORDERS'),node(none(),some(orderId),none())),st(null,deposit,receiptToken,node(some(orderId),none(),some(record(content,total,total*k)))));
 const payments=plan.payments.map(p=>({...p,data:record(hex('GRANTFLOW/DUAL/PAYMENT/V1'),policy,content,p.recipient)}));
 return {scenario,root:st(ref(1),deposit,hex('PROJECT'),root),before,after,payments,anchor,order,follow,receiptToken,receiptDeposit:deposit,content,orderId,total,recognized:total*k,signers:[...new Set([payer,authority,...plan.requiredFunderSigners])].sort(),payer,forward:record(policy,dataRef(anchor),dataRef(ref(100)),'55'.repeat(32)),mintRedeemer:record(dataRef(anchor)),financialRefs};
}
export function prepareDualVertical(f,mesh,scripts,encodeData,slots){
 const p=scripts.core.hash,raw=mesh.serializePlutusScript(scripts.core.script,0),address=typeof raw==='string'?raw:raw.address;
 assert.equal(f.root.data.fields[0],p,'Fixture de otra política');assert.notEqual(p,scripts.specialist.hash);
 const wallet=k=>mesh.serializeAddressObj(mesh.pubKeyAddress(k),0),changeAddress=wallet(f.payer);
 const utxo=(r,a,coin,token,d)=>({input:r,output:{address:a,amount:[{unit:'lovelace',quantity:String(coin)},...(token?[{unit:p+token,quantity:'1'}]:[])],...(d?{plutusData:encodeData(d)}:{})}});
 const state=s=>utxo(s.ref,address,s.coin,s.token,s.data);
 const root=state(f.root), funding=utxo(ref(80),changeAddress,500n*ada),collateral=utxo(ref(81),changeAddress,100n*ada);
 const holder=(n,s)=>{const u=utxo(ref(n),changeAddress,100n*ada);u.output.scriptHash=s.hash;u.output.scriptRef=mesh.resolveScriptRef(s.script);return u;};
 const referenceScript=holder(82,scripts.core),specialistReference=holder(83,scripts.specialist),source={reference:referenceScript.input};
 const parts=[mesh.spend.pubKey({utxo:funding}),mesh.collateral({utxo:collateral}),mesh.referenceInput({utxo:root}),mesh.validity(slots)];
 const spends=[],outputs=[],states=f.before.map(state);
 for(const u of states){const data=u.input.txHash===f.anchor.txHash?con(0,[f.order]):f.follow;spends.push({ref:u.input,data});parts.push(mesh.spend.plutus({utxo:u,script:source,redeemer:{data}}));}
 for(const s of [...f.after.map(x=>({...x,address})),...f.payments.map(x=>({address:wallet(x.recipient),coin:x.lovelace,data:x.data}))]){const o={address:s.address,value:{lovelace:s.coin,...(s.token?{[p+s.token]:1n}:{})},data:s.data};outputs.push(o);parts.push(mesh.output({address:o.address,value:o.value,datum:{type:'inline',data:o.data}}));}
 for(const keyHash of f.signers)parts.push(mesh.guard.pubKey({keyHash}));
 const mint={[f.receiptToken]:1n};parts.push(mesh.mint.plutus({script:source,policyId:p,redeemer:{data:f.mintRedeemer},assets:mint}));
 const rewardAddress=mesh.serializeRewardAddress(scripts.specialist.hash,true,0),withdrawal={hash:scripts.specialist.hash,ref:specialistReference.input,data:f.forward,rewardAddress};
 parts.push(mesh.withdrawal.plutus({rewardAddress,amount:0n,script:{reference:withdrawal.ref},redeemer:{data:withdrawal.data}}));
 const input={root,funding,collateral,referenceScript,changeAddress,receiptDeposit:f.receiptDeposit};
 return {input,parts,policyId:p,expected:{spends,outputs,signers:f.signers,mint,mintRedeemer:f.mintRedeemer,withdrawal,validity:slots},options:{payer:{changeAddress,utxos:[funding]},topUpCollateral:false,knownUtxos:[root,...states,funding,collateral,referenceScript,specialistReference]}};
}
