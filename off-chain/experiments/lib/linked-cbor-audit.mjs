import assert from 'node:assert/strict';
import {con} from '../../coordination/linked-settlement-builder.mjs';
export function fromCbor(d) {
 if (Buffer.isBuffer(d)) return d.toString('hex');
 if (typeof d === 'bigint') return d;
 if (Array.isArray(d)) return d.map(fromCbor);
 assert.ok(d && typeof d.tag === 'bigint' && Array.isArray(d.value), 'Plutus Data fuera del perfil');
 const {tag, value} = d;
 if (tag >= 121n && tag <= 127n) return con(Number(tag - 121n), value.map(fromCbor));
 if (tag >= 1280n && tag <= 1400n) return con(Number(tag - 1280n + 7n), value.map(fromCbor));
 if (tag === 102n) {
  const [index, fields] = value;
  assert.ok(value.length === 2 && typeof index === 'bigint' && index >= 0n && index <= BigInt(Number.MAX_SAFE_INTEGER) && Array.isArray(fields), 'Constructor extendido inválido');
  return con(Number(index), fields.map(fromCbor));
 }
 throw new Error(`Etiqueta Plutus no admitida: ${tag}`);
}
const key=r=>`${r.txHash}#${r.outputIndex}`;
const keyDecoded=([h,i])=>`${h.toString('hex')}#${i}`;
export const normal=d=>typeof d==='number'?BigInt(d):typeof d==='bigint'||typeof d==='string'?d:Array.isArray(d)?d.map(normal):con(d.alternative,d.fields.map(normal));
export function auditLinked(t,built,plan,input,params,{blake,decodeData,addressBytes,reportBudget,enforceBudget=true}){
 const b=t.body,w=t.witness,e=plan.expected,withdraw=e.withdrawal;
 const required=[0n,1n,2n,9n,11n,13n,14n,18n,...(withdraw?[5n]:[]),...(e.validity?[3n,8n]:[])];
 assert.ok(required.every(k=>b.has(k)),'Faltan campos del cuerpo');
 assert.ok(w instanceof Map&&w.size===1&&w.has(5n),'Testigos inesperados (se esperan sólo redeemers)');
 assert.equal(blake(t.bodyBytes),built.txHash);assert.ok(!w.has(0n),'Testigos de firma inesperados');
 assert.ok([...b.keys()].every(k=>[...required,15n,16n,17n].includes(k)),'Campo no previsto');
 if(b.has(15n))assert.equal(b.get(15n),0n);
 if(e.validity){assert.equal(b.get(8n),BigInt(e.validity.invalidBefore),'Inicio de vigencia');assert.equal(b.get(3n),BigInt(e.validity.invalidHereafter),'Fin de vigencia');}
 assert.deepEqual(b.get(0n).map(keyDecoded).sort(),[key(input.funding.input),...e.spends.map(s=>key(s.ref))].sort());
 assert.deepEqual(b.get(18n).map(keyDecoded).sort(),[key(input.root.input),key(input.referenceScript.input),...(withdraw?[key(withdraw.ref)]:[])].sort());
 if(withdraw)assert.deepEqual(b.get(5n),new Map([[Buffer.from('f0'+withdraw.hash,'hex'),0n]]),'Withdraw incorrecto');
 assert.deepEqual(b.get(13n).map(keyDecoded),[key(input.collateral.input)]);
 assert.deepEqual(b.get(14n).map(x=>x.toString('hex')).sort(),e.signers);
 assert.deepEqual(b.get(9n),new Map([[Buffer.from(plan.policyId,'hex'),new Map(Object.entries(e.mint).map(([k,v])=>[Buffer.from(k,'hex'),v]))]]));
 const outs=b.get(1n);assert.equal(outs.length,e.outputs.length+1);
 for(const [i,o] of e.outputs.entries()){
  const actual=outs[i];assert.ok(actual instanceof Map&&actual.size===3);assert.deepEqual(actual.get(0n),addressBytes(o.address));
  const nft=Object.keys(o.value).find(k=>k!=='lovelace');const coin=o.value.lovelace;
  assert.deepEqual(actual.get(1n),nft?[coin,new Map([[Buffer.from(plan.policyId,'hex'),new Map([[Buffer.from(nft.slice(56),'hex'),1n]])]])]:coin);
  const datum=actual.get(2n);assert.equal(datum[0],1n);assert.equal(datum[1].tag,24n);assert.deepEqual(decodeData(datum[1].value.toString('hex')),normal(o.data));
 }
 const fee=BigInt(built.fee);assert.ok(fee>0n);assert.equal(b.get(2n),fee);
 const change=outs.at(-1),fields=change instanceof Map?[change.get(0n),change.get(1n)]:change;
 assert.equal(change instanceof Map?change.size:change.length,2);assert.deepEqual(fields,[addressBytes(input.changeAddress),BigInt(input.funding.output.amount[0].quantity)-input.receiptDeposit-fee]);
 const redeemers=w.get(5n);assert.ok(redeemers instanceof Map&&redeemers.size===e.spends.length+1+(withdraw?1:0));
 let mem=0n,steps=0n;const seen=new Set(),budgets=[],spendData=new Map(e.spends.map(x=>[key(x.ref),x.data]));
 for(const [[purpose,index],[d,[m,s]]] of redeemers){
  const id=`${purpose}:${index}`;assert.ok(!seen.has(id));seen.add(id);assert.ok(m>0n&&s>0n);
  const exp=purpose===0n?spendData.get(keyDecoded(b.get(0n)[Number(index)])):purpose===1n&&index===0n?e.mintRedeemer:purpose===3n&&index===0n&&withdraw?withdraw.data:null;
  assert.ok(exp,'Redeemer inesperado');assert.deepEqual(fromCbor(d),normal(exp));mem+=m;steps+=s;budgets.push({id,mem:String(m),steps:String(s)});
 }
 // Margen conservador para los testigos vkey (pagador y financiadores).
 const estimatedSigned=t.bytes+16+110*(e.signers.length+1);
 const collateral=BigInt(input.collateral.output.amount[0].quantity),total=b.get(17n)??collateral;
 assert.ok(typeof total==='bigint'&&total>0n&&total<=collateral);
 if(enforceBudget&&params.collateral_percent!==undefined)assert.ok(total*100n>=fee*BigInt(params.collateral_percent),'Colateral insuficiente');
 if(b.has(16n)){
  assert.ok(b.has(17n));const ret=b.get(16n),f=ret instanceof Map?[ret.get(0n),ret.get(1n)]:ret;
  assert.equal(ret instanceof Map?ret.size:ret.length,2);assert.deepEqual(f,[addressBytes(input.changeAddress),collateral-total]);
 }else assert.equal(total,collateral);
 if(enforceBudget&&params.min_fee_a!==undefined&&params.min_fee_b!==undefined)assert.ok(fee>=BigInt(params.min_fee_b)+BigInt(params.min_fee_a)*BigInt(t.bytes),'Fee inferior a cota lineal sin firmar');
 const result={unsigned_bytes:t.bytes,estimated_signed_bytes:estimatedSigned,fee_lovelace:String(fee),mem:String(mem),steps:String(steps),tx_hash:built.txHash,budgets};
 if(reportBudget)reportBudget(result);
 if(enforceBudget){
  assert.ok(mem<=BigInt(params.max_tx_ex_mem)&&steps<=BigInt(params.max_tx_ex_steps),'ExUnits totales superan parámetros');
  assert.ok(estimatedSigned<=Number(params.max_tx_size),'Tamaño estimado firmado excedido');
 }
 return result;
}
