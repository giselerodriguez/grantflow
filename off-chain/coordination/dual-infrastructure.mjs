// FIX-004C2. Observaciones de adaptador confiable, no evidencia de cliente.
import assert from 'node:assert/strict';
const hex=(s,n)=>typeof s==='string'&&s.length===2*n&&/^[0-9a-f]+$/.test(s);
const refKey=r=>{assert.ok(r&&hex(r.txHash,32)&&Number.isInteger(r.outputIndex)&&r.outputIndex>=0&&r.outputIndex<=65535,'Referencia inválida');return `${r.txHash}#${r.outputIndex}`;};
// expected proviene del blueprint aplicado, verificado por hash. scriptRef
// es la representación canónica del adaptador, no una etiqueta de indexador.
export function selectReference(expected,observations){
 assert.ok(hex(expected.hash,28)&&typeof expected.scriptRef==='string'&&expected.scriptRef.length>0&&Number.isSafeInteger(expected.networkMagic)&&expected.networkMagic>=0);
 assert.ok(Array.isArray(observations)&&observations.length<=16,'Presupuesto de observaciones excedido');
 const seen=new Set();let selected=null;
 for(const o of observations){const key=refKey(o.ref);assert.ok(!seen.has(key),'Observaciones duplicadas');seen.add(key);
  assert.ok(typeof o.unspent==='boolean','Observación de disponibilidad ausente');
  if(o.unspent&&o.networkMagic===expected.networkMagic&&o.scriptHash===expected.hash&&o.scriptRef===expected.scriptRef){if(!selected||key<selected.key)selected={key,ref:{...o.ref}};}
 }
 return selected?{status:'REFERENCE_AVAILABLE',ref:selected.ref}:{status:'REFERENCE_UNAVAILABLE',ref:null};
}
// Declaración previa a una eventual financiación de registro. No es firma,
// ni autorización de envío, ni política de recuperación on-chain.
export function registrationFundingTerms({specialistHash,networkMagic,deposit,payer,acceptNoRefundRoute}){
 assert.ok(hex(specialistHash,28)&&hex(payer,28)&&Number.isSafeInteger(networkMagic)&&networkMagic>=0);
 assert.ok(typeof deposit==='bigint'&&deposit>0n&&deposit<=18446744073709551615n);
 assert.equal(acceptNoRefundRoute,true,'Falta aceptación expresa de ausencia de ruta de devolución');
 return {specialistHash,networkMagic,deposit,payer,acceptNoRefundRoute:true,registrationFundingAuthorized:false,unilateralDeregistrationAllowed:false,refundGuaranteed:false};
}
