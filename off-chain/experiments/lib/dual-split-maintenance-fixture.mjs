// FIX-004C1. Laboratorio de un único Spend con root y Core por referencia.
import assert from 'node:assert/strict';
import {ownedFixture} from './dual-owned-fixture.mjs';
import {decodeOwnedFinancial,encodeOwnedFinancial} from '../../coordination/dual-owned-data.mjs';
import {commitmentMaintenance,sponsoredChange} from '../../coordination/dual-maintenance-data.mjs';
import {fromCbor,normal} from './linked-cbor-audit.mjs';
const ref=n=>({txHash:n.toString(16).padStart(64,'0'),outputIndex:0});
const key=r=>`${r.txHash}#${r.outputIndex}`;
const keyDecoded=([h,i])=>`${h.toString('hex')}#${i}`;
export function prepareSplitMaintenanceFixture(scripts,mode,window,slots,mesh,blake,params){
 const {f}=ownedFixture(scripts.policy.hash,'single',window,blake),policy=scripts.policy.hash;
 const raw=mesh.serializePlutusScript(scripts.custody.script,0),address=typeof raw==='string'?raw:raw.address;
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
 holder.output.scriptHash=scripts.custody.hash;holder.output.scriptRef=mesh.resolveScriptRef(scripts.custody.script);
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
 const parts=[mesh.spend.pubKey({utxo:funding}),mesh.collateral({utxo:collateral}),mesh.referenceInput({utxo:root}),mesh.validity(slots),mesh.spend.plutus({utxo:commitment,script:{reference:holder.input},redeemer:{data:{alternative:4,fields:[policy,effect.redeemer]}}}),...outputs.map(o=>output(o.address,o.value,o.data)),...(sponsored?[mesh.guard.pubKey({keyHash:payer})]:[])];
 return {effect:{...effect,redeemer:{alternative:4,fields:[policy,effect.redeemer]}},outputs,payer,changeAddress,commitment,root,funding,collateral,holder,slots,policy,parts,options:{payer:{changeAddress,utxos:[funding]},topUpCollateral:false,knownUtxos:[commitment,root,funding,collateral,holder]},sponsored,depositBefore:c.technicalDeposit,balanceBefore:c.balance};
}
