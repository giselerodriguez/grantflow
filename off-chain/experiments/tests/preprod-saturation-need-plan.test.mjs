import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {blake2b} from '@noble/hashes/blake2b';
import {plan,baselineName,baselineSha,parseArgs,defineNeed,sameSnapshot} from '../lib/preprod-saturation-need-plan.mjs';
const f=JSON.parse(readFileSync(new URL('./preprod-saturation-need-plan.fixture.json',import.meta.url),'utf8'));
const define=(state=f.base.after,previous=f.base,index=0)=>defineNeed(state,f.opening,f.publication,f.funding,f.base,previous,index);
const matches=(u,r)=>u.tx_hash===r.txHash&&u.output_index===r.outputIndex;
// Codificación independiente de los datums sintéticos de transición, limitada al fixture.
function encode(v){
 if(typeof v==='object')return 'd8'+(121+v.alternative).toString(16)+(v.fields.length?'9f'+v.fields.map(encode).join('')+'ff':'80');
 if(typeof v==='string'){const n=v.length/2;return (n<24?(64+n).toString(16):'58'+n.toString(16).padStart(2,'0'))+v;}
 const n=BigInt(v);return n<24n?n.toString(16).padStart(2,'0'):n<256n?'18'+n.toString(16).padStart(2,'0'):n<65536n?'19'+n.toString(16).padStart(4,'0'):'1a'+n.toString(16).padStart(8,'0');
}
function simulated(previous,d,index){
 const state=structuredClone(previous.after),txHash=createHash('sha256').update(`synthetic-${index}`).digest('hex');
 const outs=[[d.predecessorName,d.nextPred],[d.nodeName,d.nextNode],[d.needName,d.nextNeed]].map(([name,datum],i)=>{const inline_datum=encode(datum);return {address:d.scriptAddress,tx_hash:txHash,output_index:i,amount:[{unit:'lovelace',quantity:'5000000'},{unit:d.policyId+name,quantity:'1'}],inline_datum,data_hash:Buffer.from(blake2b(Buffer.from(inline_datum,'hex'),{dkLen:32})).toString('hex'),reference_script_hash:null};});
 const lovelace=String(BigInt(d.fundingLovelace)-10480000n),change={txHash,outputIndex:3,lovelace};
 state.project=state.project.filter(u=>!matches(u,d.predecessor)).concat(outs);
 state.wallet=state.wallet.filter(u=>!matches(u,d.funding)).concat({address:d.address,tx_hash:txHash,output_index:3,amount:[{unit:'lovelace',quantity:lovelace}],inline_datum:null,data_hash:null,reference_script_hash:null});
 return {...previous,experiment:`GF-PREPROD-P9-B-${d.step}-B`,txHash,definition:d,roles:{change},after:state};
}
test('Primer caso real: intervalo interior y fondeo dedicado',()=>{const d=define();assert.equal(d.name,'EQUIPMENT-004');assert.equal(d.obligationKey,'8f606d9950fcc284d277392042ec02778a1e259a6a70f5292bb63b34b39b48fd');assert.equal(d.interval,'interior');assert.equal(d.predecessor.outputIndex,1);assert.equal(d.predecessorName,'bc67c85fa9cca4e48b25f3c1e3a61bac666308b052f479e024bf97d0c04c855e');assert.equal(d.fundingLovelace,'250000000');assert.equal(d.approved,'10000000');assert.equal(d.root.txHash,f.base.txHash);});
test('Diez transiciones simuladas: interior, cola y centinela',()=>{let p=f.base;const intervals=[];for(let i=0;i<10;i++){const d=define(p.after,p,i);intervals.push(d.interval);assert.equal(d.name,plan[i]);p=simulated(p,d,i);assert.equal(p.after.project.length,20+2*i);}assert.deepEqual(intervals,['interior','interior','tail','interior','interior','tail','interior','interior','interior','sentinel']);assert.equal(p.after.wallet.find(u=>matches(u,p.roles.change)).amount[0].quantity,'145200000');});
test('Argumentos fijados y rutas restringidas',()=>{assert.equal(parseArgs(['--evaluate-preprod','01','--previous',baselineName,'--previous-sha',baselineSha]).index,0);assert.throws(()=>parseArgs(['--evaluate-preprod','01','--previous',baselineName,'--previous-sha','0'.repeat(64)]),/auditada/);assert.throws(()=>parseArgs(['--evaluate-preprod','02','--previous','../foo.json','--previous-sha',baselineSha]),/secuencia/);});
test('Rechaza paso fuera de rango',()=>assert.throws(()=>define(f.base.after,f.base,10),/Paso/));
test('Rechaza snapshot distinto',()=>{const s=structuredClone(f.base.after);s.project.pop();assert.throws(()=>define(s),/Estado/);});
test('Rechaza predecesor pendiente',()=>assert.throws(()=>define(f.base.after,{...f.base,status:'pending'}),/conciliado/));
test('Rechaza cambio en financiador',()=>{const s=structuredClone(f.base.after);s.C[0].amount[0].quantity='9999999';assert.throws(()=>define(s,{...f.base,after:s}),/Base distinta/);});
test('Rechaza duplicación de UTxO',()=>{const s=structuredClone(f.base.after);s.wallet.push(s.wallet[0]);assert.equal(sameSnapshot(s,s),false);});
test('Rechaza anterior fuera de secuencia',()=>{const p=simulated(f.base,define(),0);assert.throws(()=>define(p.after,{...p,experiment:'otro'},1),/secuencia/);});
test('Rechaza necesidad anterior alterada',()=>{const p=simulated(f.base,define(),0);p.after.project.at(-1).inline_datum=p.after.project.at(-1).inline_datum.replace('00989680','00989681');assert.throws(()=>define(p.after,p,1),/alterada/);});
test('Rechaza pérdida de fondos históricos',()=>{const p=simulated(f.base,define(),0);p.after.project.find(u=>u.tx_hash===f.base.txHash&&u.output_index===1).amount[0].quantity='44999999';assert.throws(()=>define(p.after,p,1),/histórico/);});

test('Rechaza modificación de reserva de A',()=>{const p=simulated(f.base,define(),0);p.after.wallet[0].amount[0].quantity='9999999';assert.throws(()=>define(p.after,p,1),/externos históricos|Roles de infraestructura/);});
