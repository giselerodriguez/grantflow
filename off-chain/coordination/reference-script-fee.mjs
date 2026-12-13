// FIX-004B2R: tarifa escalonada Conway del perfil observado (major 9–11).
// https://cardano-ledger.cardano.intersectmbo.org/cardano-ledger-conway/src/Cardano.Ledger.Conway.Tx.html
// Suma racional exacta y floor UNA sola vez al final (tierRefScriptFee).
// Tope de soporte explícito: 200 KiB; no implica admisión de ledger.
import assert from 'node:assert/strict';
export const REFERENCE_STRIDE=25600n, MAX_REFERENCE_BYTES=204800n;
export function tieredReferenceFee(bytes,numerator,denominator){
 assert.ok(typeof bytes==='bigint'&&bytes>=0n&&bytes<=MAX_REFERENCE_BYTES,'Tamaño de referencia fuera del perfil soportado');
 assert.ok(typeof numerator==='bigint'&&numerator>=0n&&typeof denominator==='bigint'&&denominator>0n,'Precio de referencia inválido');
 // En ocho escalones basta el denominador común 5^7. Cada tasa es
 // (numerator/denominator)*(6/5)^i. No redondear por escalón.
 let remaining=bytes,acc=0n,scale=5n**7n,rate=scale;
 while(remaining>0n){
  const chunk=remaining<REFERENCE_STRIDE?remaining:REFERENCE_STRIDE;
  acc+=chunk*rate;remaining-=chunk;
  if(remaining>0n)rate=rate*6n/5n;
 }
 return acc*numerator/(denominator*scale);
}
