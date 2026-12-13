// FIX-004C1. Laboratorio de un único Spend con root y Core por referencia.
import assert from 'node:assert/strict';
import {ownedFixture} from './dual-owned-fixture.mjs';
import {decodeOwnedFinancial,encodeOwnedFinancial} from '../../coordination/dual-owned-data.mjs';
import {commitmentMaintenance,sponsoredChange} from '../../coordination/dual-maintenance-data.mjs';
import {fromCbor,normal} from './linked-cbor-audit.mjs';
const ref=n=>({txHash:n.toString(16).padStart(64,'0'),outputIndex:0});
const key=r=>`${r.txHash}#${r.outputIndex}`;
const keyDecoded=([h,i])=>`${h.toString('hex')}#${i}`;
export function prepareMaintenanceFixture(scripts,mode,window,slots,mesh,blake,params){
 const {f}=ownedFixture(scripts.core.hash,'single',window,blake),policy=scripts.core.hash;
 const raw=mesh.serializePlutusScript(scripts.core.script,0),address=typeof raw==='string'?raw:raw.address;
 const wallet=k=>mesh.serializeAddressObj(mesh.pubKeyAddress(k),0),payer=f.payer,changeAddress=wallet(payer);
 const source=f.before[0],{financial,depositOwner}=decodeOwnedFinancial(source.data);assert.equal(financial.kind,'commitment');
 const refund=mode!=='topup',sponsored=mode!=='refund';
 const c={...financial.commitment};
 if(refund)c.window={...c.window,validUntil:window.validFrom};
 // Caso adversarial: un UTxO histórico puede tener un depósito inferior al
 // mínimo actual. Se simula además un principal inferior al min-ADA del pago.
 if(mode==='refund-topup'){c.balance=500000n;c.disbursed=c.contributed-c.balance-c.refunded;c.technicalDeposit=1000000n;}
 const data=encodeOwnedFinancial({...financial,commitment:c},depositOwner);
 const coin=c.balance+c.technicalDeposit;
 const utxo=(r,a,n,token,d)=>({input:r,output:{address:a,amount:[{unit:'lovelace',quantity:String(n)},...(token?[{unit:policy+token,quantity:'1'}]:[])],...(d?{plutusData:mesh.serializeData(d,'Mesh')}:{})}});
 const commitment=utxo(source.ref,address,coin,source.token,data),root=utxo(f.root.ref,address,f.root.coin,f.root.token,f.root.data);
 const funding=utxo(ref(80),changeAddress,500000000n),collateral=utxo(ref(81),changeAddress,100000000n),holder=utxo(ref(82),changeAddress,100000000n);
 holder.output.scriptHash=policy;holder.output.scriptRef=mesh.resolveScriptRef(scripts.core.script);
 const args={refund,increase:mode==='topup'?2000000n:0n,paymentSupplement:0n,sponsor:sponsored?payer:null};
 const output=(a,value,d)=>mesh.output({address:a,value,datum:{type:'inline',data:d}});
 const plan=()=>commitmentMaintenance(data,source.ref,args);
 const expected=p=>[{address,value:{lovelace:p.successorCoin,[policy+source.token]:1n},data:p.successor},...(p.payment?[{address:wallet(p.payment.recipient),value:{lovelace:p.payment.coin},data:p.payment.datum}]:[])];
 const min=o=>BigInt(mesh.minCoin(output(o.address,o.value,o.data),params));
 // Para la primera estimación el modo con suplementos se construye como
 // refund simple. No se solicita consentimiento para un suplemento cero.
 if(mode==='refund-topup'){
  args.sponsor=null;
  const e=expected(plan());
  args.increase=min(e[0])>e[0].value.lovelace?min(e[0])-e[0].value.lovelace:0n;
  args.paymentSupplement=min(e[1])>e[1].value.lovelace?min(e[1])-e[1].value.lovelace:0n;
  assert.ok(args.increase>0n&&args.paymentSupplement>0n,'Fixture no fuerza ambos mínimos');args.sponsor=payer;
  let settled=false;
  for(let i=0;i<8;i++){
   const es=expected(plan());const a=min(es[0])-es[0].value.lovelace,b=min(es[1])-es[1].value.lovelace;
   if(a<=0n&&b<=0n){settled=true;break;}
   if(a>0n)args.increase+=a;if(b>0n)args.paymentSupplement+=b;
  }
  assert.ok(settled,'Min-ADA sin convergencia');
 }
 const effect=plan(),outputs=expected(effect);
 for(const o of outputs)assert.ok(o.value.lovelace>=min(o),'Min-ADA insuficiente');
 assert.notEqual(depositOwner,payer);assert.notEqual(c.funder,payer);
 const parts=[mesh.spend.pubKey({utxo:funding}),mesh.collateral({utxo:collateral}),mesh.referenceInput({utxo:root}),mesh.validity(slots),mesh.spend.plutus({utxo:commitment,script:{reference:holder.input},redeemer:{data:effect.redeemer}}),...outputs.map(o=>output(o.address,o.value,o.data)),...(sponsored?[mesh.guard.pubKey({keyHash:payer})]:[])];
 return {effect,outputs,payer,changeAddress,commitment,root,funding,collateral,holder,slots,policy,parts,options:{payer:{changeAddress,utxos:[funding]},topUpCollateral:false,knownUtxos:[commitment,root,funding,collateral,holder]},sponsored,depositBefore:c.technicalDeposit,balanceBefore:c.balance};
}
// Auditor específico de Spend: no reutiliza el gate de liquidación Mint/Withdraw.
export function auditMaintenance(t,built,p,params,{blake,decodeData,addressBytes}){
 const b=t.body,w=t.witness;
 const required=[0n,1n,2n,3n,8n,11n,13n,18n,...(p.sponsored?[14n]:[])];
 assert.ok(required.every(k=>b.has(k))&&[...b.keys()].every(k=>[...required,14n,15n,16n,17n].includes(k)),'Campos inesperados de refund/topup');
 if(b.has(15n))assert.equal(b.get(15n),0n);
 assert.deepEqual((b.get(14n)??[]).map(k=>k.toString('hex')),p.sponsored?[p.payer]:[]);
 assert.deepEqual(b.get(0n).map(keyDecoded).sort(),[key(p.commitment.input),key(p.funding.input)].sort());
 assert.deepEqual(b.get(18n).map(keyDecoded).sort(),[...(p.root?[key(p.root.input)]:[]),key(p.holder.input)].sort());
 assert.deepEqual(b.get(13n).map(keyDecoded),[key(p.collateral.input)]);
 assert.equal(b.get(3n),BigInt(p.slots.invalidHereafter));assert.equal(b.get(8n),BigInt(p.slots.invalidBefore));
 assert.equal(blake(t.bodyBytes),built.txHash);
 const fee=BigInt(built.fee);assert.equal(b.get(2n),fee);assert.ok(fee>0n);
 const change=sponsoredChange(BigInt(p.funding.output.amount[0].quantity),fee,p.effect.increase,p.effect.paymentSupplement);
 const ordinary=(o,address,amount)=>{const fields=o instanceof Map?[o.get(0n),o.get(1n)]:o;assert.equal(o instanceof Map?o.size:o.length,2);assert.deepEqual(fields,[addressBytes(address),amount]);};
 const outs=b.get(1n);assert.equal(outs.length,p.outputs.length+(change>0n?1:0));
 for(const [i,o] of p.outputs.entries()){
  const actual=outs[i];assert.ok(actual instanceof Map&&actual.size===3);assert.deepEqual(actual.get(0n),addressBytes(o.address));
  const nft=Object.keys(o.value).find(k=>k!=='lovelace'),coin=o.value.lovelace;
  assert.deepEqual(actual.get(1n),nft?[coin,new Map([[Buffer.from(p.policy,'hex'),new Map([[Buffer.from(nft.slice(56),'hex'),1n]])]])]:coin);
  const d=actual.get(2n);assert.equal(d[0],1n);assert.equal(d[1].tag,24n);assert.deepEqual(decodeData(d[1].value.toString('hex')),normal(o.data));
 }
 if(change>0n)ordinary(outs.at(-1),p.changeAddress,change);
 assert.ok(w instanceof Map&&w.size===1&&w.has(5n));const rs=w.get(5n);assert.ok(rs instanceof Map&&rs.size===1);
 const [[[purpose,index],[data,[mem,steps]]]]=[...rs];assert.equal(purpose,0n);assert.equal(keyDecoded(b.get(0n)[Number(index)]),key(p.commitment.input));assert.deepEqual(fromCbor(data),normal(p.effect.redeemer));assert.ok(mem>0n&&steps>0n&&mem<=BigInt(params.max_tx_ex_mem)&&steps<=BigInt(params.max_tx_ex_steps));
 const collateral=BigInt(p.collateral.output.amount[0].quantity),total=b.get(17n)??collateral;
 assert.ok(total>0n&&total<=collateral&&total*100n>=fee*BigInt(params.collateral_percent));
 if(b.has(16n)){assert.ok(b.has(17n));ordinary(b.get(16n),p.changeAddress,collateral-total);}else assert.equal(total,collateral);
 return {unsigned_bytes:t.bytes,fee_lovelace:fee,mem,steps,tx_hash:built.txHash,spend_index:index,change_lovelace:change};
}
