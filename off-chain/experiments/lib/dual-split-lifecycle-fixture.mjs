// Synthetic fixtures, not a production constructor or provenance proof.
import assert from 'node:assert/strict';
import {con} from '../../coordination/linked-settlement-builder.mjs';
import {encodeDualAgreementPosition,encodeDualAuthorizedNeed} from '../../coordination/dual-ledger-data.mjs';
import {encodeOwnedRoot,encodeOwnedFinancial} from '../../coordination/dual-owned-data.mjs';
import {encodeLifecycleManifest,deriveLifecycleAgreement,deriveLifecycleNeed} from '../../coordination/dual-lifecycle-identity.mjs';
import {splitGenesisIntent} from './dual-split-genesis-fixture.mjs';
import {ref} from './dual-lifecycle-genesis-fixture.mjs';
import {minimumCoin} from './modular-publication-audit.mjs';
import {cborSpans,measureDualCbor,ledgerScriptBytes} from '../../coordination/dual-cbor-metrics.mjs';
import {natural,bytes,arr,set,map,imap,refs,refKey,compareRef,plutus,normal,protectedOutput,ordinary} from '../../coordination/dual-cbor-semantics.mjs';
import {minimumDualFee} from '../../coordination/dual-ledger-admission.mjs';
const rec=(...f)=>con(0,f),ascii=s=>Buffer.from(s,'ascii').toString('hex'),rd=r=>rec(r.txHash,BigInt(r.outputIndex)),opt=k=>k===null?con(1):rec(k);
export function splitLifecycleIntent(scripts,mode,window,slots,blake){
 assert.ok(['issue-agreement','issue-need','begin-closing','close-financial','extinguish'].includes(mode));
 const g=splitGenesisIntent(scripts,window,slots,blake),{policy,custody,manifest,manifestHash,payer,owner}=g;
 const coin=10000000n,funding={ref:ref(200),coin:500000000n},collateral={ref:ref(201),coin:100000000n};
 const out=(token,data,amount=coin,address='70'+custody)=>({address,amount:[{unit:'lovelace',quantity:amount},...(token?[{unit:policy+token,quantity:1n}]:[])],datum:{type:'inline',data}});
 const state=(o,j)=>({...o,ref:ref(210+j)});
 const root=(phase,w=g.root.projectWindow,increase=0n)=>out(g.tokens[0],encodeOwnedRoot({...g.root,phase,projectWindow:w,technicalDeposit:coin+increase},owner),coin+increase);
 let states=[],outputs=[],references=[],spends=[],mint=null,withdraw=null,minted={},signers=[payer],roles=['custody'];
 if(mode.startsWith('issue-')){
  const agreement=mode==='issue-agreement',j=agreement?1:2,kind=agreement?'agreement':'need',funder='11'.repeat(28),valuer='22'.repeat(28),newOwner='33'.repeat(28),reference=ascii(agreement?'A-1':'N-1'),namespace=ascii('NS'),category=ascii('X');
  const needId=deriveLifecycleNeed(namespace,ascii('N-1'),blake),id=agreement?deriveLifecycleAgreement(funder,reference,blake):needId;
  const w=g.root.projectWindow,terms={version:1n,evidenceHash:manifest.agreementHash,validFrom:w.validFrom,validUntil:w.validUntil};
  const a={state:{identity:{projectPolicy:policy,agreementId:id.key,funder},terms,budget:{totalLimit:1000n,spent:0n,categories:[{category,limit:1000n,spent:0n}],needs:[{obligationKey:needId.key,category,limit:1000n,spent:0n}]}},technicalDeposit:coin};
  const n={state:{identity:{projectPolicy:policy,obligationKey:id.key,category,recipient:manifest.opener,valuationAuthority:valuer,mode:'FULL_REQUIRED'},valuation:{...terms,amount:100n},paid:0n},technicalDeposit:coin,authorization:{projectPolicy:policy,obligationKey:id.key,version:1n,limit:100n,evidenceHash:manifest.agreementHash,window:w}};
  const economic=agreement?con(0,[reference,encodeDualAgreementPosition(a)]):con(1,[namespace,reference,encodeDualAuthorizedNeed(n)]);
  const predecessor=state(g.outputs[j],j),node=(key,next,depositOwner,amount)=>rec(policy,con(j-1),rec(opt(key),opt(next)),amount,depositOwner),increase=1000000n;
  states=[predecessor];references=[state(g.outputs[0],0)];spends=[con(0)];
  outputs=[out(g.tokens[j],node(null,id.key,owner,coin+increase),coin+increase),out(id.registryToken,node(id.key,null,newOwner,coin)),out(id.financialToken,encodeOwnedFinancial(agreement?{kind,agreement:a}:{kind,need:n},owner))];
  mint=con(1,[rec(encodeLifecycleManifest(manifest),rd(predecessor.ref),economic,rec(coin,newOwner),owner,increase)]);
  withdraw=con(1,[policy,custody,rd(manifest.seed),manifest.agreementHash,manifestHash,rd(predecessor.ref)]);
  minted={[id.registryToken]:1n,[id.financialToken]:1n};roles=['custody','policy','issuance'];signers.push(owner,newOwner,...(agreement?[funder,manifest.agreementIssuer]:[valuer,manifest.needIssuer,manifest.authorizationAuthority]));
 }else if(mode==='extinguish'){
  states=[state(root('Closed'),0),...g.outputs.slice(1).map((o,j)=>state(o,j+1))];spends=states.map(()=>con(3,[policy]));mint=con(2);minted=Object.fromEntries(g.tokens.map(t=>[t,-1n]));roles=['custody','policy'];
  outputs=states.map(s=>out(null,rec(ascii('GRANTFLOW/DUAL/SPLIT/TERMINAL/V1'),policy,custody,rd(s.ref),owner),coin,'60'+owner));
 }else{
  const begin=mode==='begin-closing',w={validFrom:window.validFrom-2000n,validUntil:window.validFrom-1000n};states=[state(root(begin?'Open':'Closing',w),0)];outputs=[root(begin?'Closing':'Closed',w,1000000n)];spends=[con(begin?1:2,[1000000n])];
 }
 signers=[...new Set(signers)].sort();const holders=roles.map((role,j)=>({role,ref:ref(220+j),hash:scripts[role].hash}));
 const referenceScriptBytes=roles.reduce((a,r)=>a+ledgerScriptBytes(scripts[r].script.code),0n),totalIn=funding.coin+states.reduce((a,s)=>a+s.amount[0].quantity,0n),totalOut=outputs.reduce((a,s)=>a+s.amount[0].quantity,0n);
 return {mode,policy,custody,issuance:scripts.issuance.hash,payer,slots,states,outputs,references,spends,mint,withdraw,minted,signers,roles,holders,funding,collateral,referenceScriptBytes,totalIn,totalOut,maxFee:5000000n};
}
export function prepareSplitLifecycle(scripts,mode,window,slots,mesh,blake,params){
 const i=splitLifecycleIntent(scripts,mode,window,slots,blake),wallet=mesh.serializeAddressObj(mesh.pubKeyAddress(i.payer),0),raw=mesh.serializePlutusScript(scripts.custody.script,0),custody=typeof raw==='string'?raw:raw.address;
 assert.equal(mesh.deserializeAddress(custody).scriptHash,i.custody);
 const address=a=>a.startsWith('70')?(assert.equal(a,'70'+i.custody),custody):mesh.serializeAddressObj(mesh.pubKeyAddress(a.slice(2)),0);
 const ada=(r,n)=>({input:r,output:{address:wallet,amount:[{unit:'lovelace',quantity:String(n)}]}}),state=s=>({input:s.ref,output:{address:address(s.address),amount:s.amount.map(a=>({...a,quantity:String(a.quantity)})),plutusData:mesh.serializeData(s.datum.data,'Mesh')}});
 const funding=ada(i.funding.ref,i.funding.coin),collateral=ada(i.collateral.ref,i.collateral.coin),states=i.states.map(state),references=i.references.map(state);
 const holders=i.holders.map(h=>{const s=scripts[h.role];assert.equal(mesh.resolveScriptHash(s.script.code,'V3'),h.hash);const u=ada(h.ref,minimumCoin(value=>mesh.output({address:wallet,value,scriptRef:s.script}),mesh.minCoin,params));u.output.scriptHash=h.hash;u.output.scriptRef=mesh.resolveScriptRef(s.script);return u;});
 const byRole=r=>i.holders.find(h=>h.role===r).ref,parts=[mesh.spend.pubKey({utxo:funding}),mesh.collateral({utxo:collateral}),mesh.validity(slots),...references.map(utxo=>mesh.referenceInput({utxo}))];
 states.forEach((utxo,j)=>parts.push(mesh.spend.plutus({utxo,script:{reference:byRole('custody')},redeemer:{data:i.spends[j]}})));
 for(const o of i.outputs){const part=mesh.output({address:address(o.address),value:Object.fromEntries(o.amount.map(a=>[a.unit,a.quantity])),datum:o.datum});assert.ok(o.amount[0].quantity>=BigInt(mesh.minCoin(part,params)));parts.push(part);}
 for(const keyHash of i.signers)parts.push(mesh.guard.pubKey({keyHash}));
 if(i.mint)parts.push(mesh.mint.plutus({script:{reference:byRole('policy')},policyId:i.policy,redeemer:{data:i.mint},assets:i.minted}));
 if(i.withdraw)parts.push(mesh.withdrawal.plutus({rewardAddress:mesh.serializeRewardAddress(i.issuance,true,0),amount:0n,script:{reference:byRole('issuance')},redeemer:{data:i.withdraw}}));
 return {intent:i,parts,options:{payer:{changeAddress:wallet,utxos:[funding]},topUpCollateral:false,knownUtxos:[funding,collateral,...states,...references,...holders]}};
}
export function auditSplitLifecycle(cbor,i,p,costs,blake){
 const metrics=measureDualCbor(cbor,BigInt(p.coins_per_utxo_size),costs,blake),top=cborSpans(cbor),b=imap(top.children[0]),w=imap(top.children[1]);
 const required=[0n,1n,2n,3n,8n,11n,13n,14n,18n,...(i.mint?[9n]:[]),...(i.withdraw?[5n]:[])];assert.ok(required.every(k=>b.has(k))&&[...b.keys()].every(k=>required.includes(k)||[15n,16n,17n].includes(k)));
 if(b.has(15n))assert.equal(natural(b.get(15n)),0n);
 const inputs=refs(b.get(0n),[i.funding.ref,...i.states.map(s=>s.ref)]).sort(compareRef);refs(b.get(13n),[i.collateral.ref]);refs(b.get(18n),[...i.references,...i.holders].map(s=>s.ref));
 assert.equal(natural(b.get(8n)),BigInt(i.slots.invalidBefore));assert.equal(natural(b.get(3n)),BigInt(i.slots.invalidHereafter));assert.deepEqual(set(b.get(14n)).map(bytes).sort(),i.signers);
 if(i.withdraw){const wd=map(b.get(5n),bytes,1);assert.equal(wd.size,1);assert.equal(natural(wd.get('f0'+i.issuance)),0n);}
 if(i.mint){const ps=map(b.get(9n),bytes,1);assert.equal(ps.size,1);const ts=map(ps.get(i.policy),bytes,4);assert.equal(ts.size,Object.keys(i.minted).length);for(const [t,n] of Object.entries(i.minted)){const v=ts.get(t);assert.equal(v?.major,n>0n?0:1);assert.equal(n>0n?v.arg:-1n-v.arg,n);}}
 const fee=natural(b.get(2n));assert.ok(fee>0n&&fee<=i.maxFee);const change=i.totalIn-i.totalOut-fee;assert.ok(change>0n);
 const outs=arr(b.get(1n));assert.equal(outs.length,i.outputs.length+1);i.outputs.forEach((o,j)=>protectedOutput(outs[j],o));ordinary(outs.at(-1),'60'+i.payer,change);assert.equal(metrics.outputs.reduce((a,o)=>a+o.coin,0n)+fee,i.totalIn);
 const total=b.has(17n)?natural(b.get(17n)):i.collateral.coin;assert.ok(total>0n&&total<=i.collateral.coin&&total*100n>=fee*BigInt(p.collateral_percent));if(b.has(16n)){assert.ok(b.has(17n)&&total<i.collateral.coin);ordinary(b.get(16n),'60'+i.payer,i.collateral.coin-total);}else assert.equal(total,i.collateral.coin);
 const expected=new Map(i.states.map((s,j)=>[`0:${inputs.indexOf(refKey(s.ref))}`,i.spends[j]]));if(i.mint)expected.set('1:0',i.mint);if(i.withdraw)expected.set('3:0',i.withdraw);
 const rs=w.get(5n),budgets=[];assert.equal(rs.major,5);assert.equal(rs.children.length,2*expected.size);let mem=0n,steps=0n;
 for(let j=0;j<rs.children.length;j+=2){const k=arr(rs.children[j]),v=arr(rs.children[j+1]);assert.equal(k.length,2);assert.equal(v.length,2);const id=`${natural(k[0])}:${natural(k[1])}`;assert.ok(expected.has(id));assert.deepEqual(plutus(v[0]),normal(expected.get(id)));expected.delete(id);const ex=arr(v[1]);assert.equal(ex.length,2);const m=natural(ex[0]),s=natural(ex[1]);assert.ok(m>0n&&s>0n);mem+=m;steps+=s;budgets.push({id,mem:m,steps:s});}
 assert.equal(expected.size,0);const signedUpperBytes=BigInt(top.raw.length)+6n+101n*BigInt(i.signers.length);assert.ok(signedUpperBytes<=BigInt(p.max_tx_size)&&mem<=BigInt(p.max_tx_ex_mem)&&steps<=BigInt(p.max_tx_ex_steps));
 for(const o of [...metrics.outputs,...(metrics.collateralReturn?[metrics.collateralReturn]:[])])assert.ok(o.coin>=o.minCoin&&o.valueBytes<=Number(p.max_val_size));
 const feeBreakdown=minimumDualFee(p,signedUpperBytes,mem,steps,i.referenceScriptBytes);assert.ok(fee>=feeBreakdown.total);
 return {...metrics,unsignedBytes:top.raw.length,signedUpperBytes,mem,steps,budgets,fee,feeBreakdown,marginFee:fee-feeBreakdown.total,marginMem:BigInt(p.max_tx_ex_mem)-mem,marginSteps:BigInt(p.max_tx_ex_steps)-steps,marginBytes:BigInt(p.max_tx_size)-signedUpperBytes,referenceScriptBytes:i.referenceScriptBytes,change,collateralTotal:total,totalIn:i.totalIn,protectedOrTaggedOutputs:i.totalOut,witnessCount:i.signers.length,minted:i.minted,requiredSigners:i.signers,rootConsumed:i.states.some(s=>s.amount[1]?.unit===i.policy+ascii('PROJECT'))};
}
