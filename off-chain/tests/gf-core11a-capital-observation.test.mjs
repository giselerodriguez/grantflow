import {test} from 'node:test';
import assert from 'node:assert/strict';
import {verifyCapitalPrefix} from '../conformance/cardano-capital-check.mjs';
const ref=(n,i=0)=>n.toString(16).padStart(64,'0')+'#'+i;
// Evidencia SINTETICA: cantidades tecnicas ilustrativas, no min-ADA calculado.
function fixture(){
 const opening={capital:0n,commitments:0,policy:'P',technicalOwnerId:'sponsor'};
 const s={policy:'P',token:'NFT-C',commitmentId:'C',agreementId:'A',funderId:'uni',refundOwnerId:'refund',technicalOwnerId:'sponsor',capital:10n,disbursed:0n,returned:0n,remaining:10n,technical:2000000n,lovelace:2000010n,version:1n,validUntil:30n,tokenQuantity:1n,ref:ref(1)};
 const ev={operation:'CommitFunds',incomeId:'I1',beforeRef:null,mintedQuantity:1n,principalIncome:10n,technicalIncrease:2000000n,fee:100n,funderId:'uni',technicalSponsorId:'sponsor',feePayerId:'sponsor',after:s,funding:[{ref:ref(10),ownerId:'uni',lovelace:3000010n},{ref:ref(11),ownerId:'sponsor',lovelace:5000100n}],change:[{ref:ref(1,1),ownerId:'uni',lovelace:3000000n},{ref:ref(1,2),ownerId:'sponsor',lovelace:3000000n}]};
 const second={...ev,operation:'ExpandFunds',incomeId:'I2',beforeRef:s.ref,mintedQuantity:0n,technicalIncrease:0n,after:{...s,ref:ref(2),capital:20n,remaining:20n,lovelace:2000020n,version:2n},funding:[{ref:ref(12),ownerId:'uni',lovelace:3000010n},{ref:ref(13),ownerId:'sponsor',lovelace:3000100n}],change:[{ref:ref(2,1),ownerId:'uni',lovelace:3000000n},{ref:ref(2,2),ownerId:'sponsor',lovelace:3000000n}]};
 return [opening,[ev,second]];
}
function reject(change){const [o,e]=fixture();change(e,o);assert.throws(()=>verifyCapitalPrefix(o,e));}
test('11A prefijo comun: 0/10/20, mismo NFT y titular de devolucion distinto',()=>{assert.deepEqual(verifyCapitalPrefix(...fixture()),{checkpoints:3,capital:20n,technical:2000000n,ledgerAuthenticated:false});});
test('11A no sustituir ampliacion por emision de otro compromiso',()=>{reject(e=>e[1].after.token='other');reject(e=>e[1].mintedQuantity=1n);reject(e=>e[1].beforeRef=ref(99));});
test('11A no inflar principal con ADA tecnica ni cambiar titular',()=>{reject(e=>e[0].after.refundOwnerId='uni');reject(e=>e[1].after.technicalOwnerId='uni');reject(e=>{e[1].after.capital+=1n;e[1].after.remaining+=1n;e[1].after.lovelace+=1n;});});
test('11A procedencia: no reutilizar evidencia o input',()=>{reject(e=>e[1].incomeId='I1');reject(e=>e[1].funding[0].ref=e[0].funding[0].ref);reject(e=>e[1].funding[0].ref=e[1].beforeRef);});
test('11A no trasladar costo tecnico o fee al aportante sin declaracion',()=>{reject(e=>{e[0].change[0].lovelace-=100n;e[0].change[1].lovelace+=100n;});reject(e=>e[0].feePayerId='uni');});
test('11A no admitir cambio a tercero, output duplicado o saldo adulterado',()=>{reject(e=>e[0].change[0].ownerId='other');reject(e=>e[0].change[0].ref=e[0].after.ref);reject(e=>e[1].after.remaining-=1n);});
test('11A cantidades exactas y version del compromiso',()=>{reject(e=>e[0].principalIncome=10);reject(e=>e[1].after.version=1n);reject(e=>e[1].after.lovelace=2n**64n);});
