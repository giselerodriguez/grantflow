import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { prepareClosure, buildClosureUnsigned } from '../lib/closure-builder.mjs';

const policy = '11'.repeat(28), opener = '22'.repeat(28), funder = '33'.repeat(28);
const agreement = '44'.repeat(32), id = '55'.repeat(32), contract = 'addr_test1script', payer = 'addr_test1payer';
const ref = n => ({ txHash: n.toString(16).padStart(64, '0'), outputIndex: 0 });
const con = (constructor, fields = []) => ({ constructor, fields });
const b = bytes => ({ bytes }), i = int => ({ int });
const data = (alternative, fields = []) => ({ alternative, fields });
const utxo = (n, address, coin, unit, datum) => ({ input: ref(n), output: { address, amount: [{unit:'lovelace',quantity:String(coin)}, ...(unit ? [{unit,quantity:'1'}] : [])], ...(datum ? {plutusData:datum} : {}) } });
const v = { compiledCode:'abcd', hash:policy, parameters:['seed','opener','agreement_hash'].map(title=>({title})) };
function blueprint() { return { preamble:{plutusVersion:'v3'}, validators:[{...v,title:'project.project.mint'},{...v,title:'project.project.spend'}], definitions:{'grantflow/types/ProjectMintAction':{anyOf:[{title:'BurnCommitment',index:4,fields:[{$ref:'#/definitions/cardano~1transaction~1OutputReference'}]}]}} }; }
function pin(input, value) { input.blueprintBytes=Buffer.from(JSON.stringify(value)); input.expectedBlueprintSha256=createHash('sha256').update(input.blueprintBytes).digest('hex'); return input; }
function fixture(operation='refund', {phase=operation==='beginClosing'?0:1, count=operation==='finishClosing'?0:1, balance=operation==='retireCommitment'?0:30, deposit=5, supplement=0}={}) {
  const root = utxo(1,contract,5,policy+'50524f4a454354','aa');
  const commitment = utxo(2,contract,BigInt(balance)+BigInt(deposit),policy+id,'bb');
  const rootData = con(0,[i(1),b(agreement),con(phase),i(count),i(5)]);
  const commitmentData = con(0,[b(policy),b(id),b(funder),b('66'.repeat(32)),b('ab'),i(100),i(70),i(30n-BigInt(balance)),i(balance),i(deposit)]);
  const part = kind => args => ({kind,...args});
  const mesh={ applyParamsToScript:(code,params)=>{assert.deepEqual(params,[data(0,[ref(0).txHash,0]),opener,agreement]);return code;},resolveScriptHash:()=>policy,serializePlutusScript:()=>contract,
    deserializeAddress:a=>a===contract?{scriptHash:policy}:a===payer?{pubKeyHash:opener}:{pubKeyHash:funder},deserializeDatum:s=>s==='aa'?rootData:commitmentData,
    pubKeyAddress:key=>key,serializeAddressObj:key=>`addr_test1${key}`,spend:{pubKey:part('funding'),plutus:part('spend')},collateral:part('collateral'),guard:{pubKey:part('guard')},referenceInput:part('reference'),mint:{plutus:part('mint')},output:part('output')};
  const input = pin({ operation,networkMagic:42, seed:ref(0),opener,agreementHash:agreement,root, ...(['refund','retireCommitment'].includes(operation)?{commitment}:{}), funding:utxo(3,payer,1000),collateral:utxo(4,payer,100),changeAddress:payer,supplement },blueprint());
  return {input,mesh,rootData,commitmentData};
}
const by = (plan,kind) => plan.parts.filter(p=>p.kind===kind);
const plan = (operation,opts) => {const {input,mesh}=fixture(operation,opts);return prepareClosure(input,mesh);};
const reject = (operation, change, pattern) => { const f=fixture(operation);change(f);assert.throws(()=>prepareClosure(f.input,f.mesh),pattern);};
test('BeginClosing cambia sólo fase y exige opener',()=>{const p=plan('beginClosing');assert.deepEqual(by(p,'spend')[0].redeemer.data,data(4));assert.deepEqual(by(p,'guard').map(x=>x.keyHash),[opener]);assert.deepEqual(by(p,'output')[0].datum.data,data(0,[1n,agreement,data(1),1n,5n]));assert.equal(by(p,'mint').length,0);});
test('Refund usa PROJECT como referencia, paga principal íntegro más suplemento y conserva depósito',()=>{const p=plan('refund',{supplement:2});assert.deepEqual(by(p,'spend')[0].redeemer.data,data(5,[2n]));assert.deepEqual(by(p,'reference')[0].utxo.input,ref(1));const [state,payment]=by(p,'output');assert.equal(state.value.lovelace,5n);assert.deepEqual(state.datum.data.fields.slice(5),[100n,70n,30n,0n,5n]);assert.deepEqual(payment.value,{lovelace:32n});assert.equal(payment.address,`addr_test1${funder}`);assert.deepEqual(payment.datum.data,data(0,[Buffer.from('GRANTFLOW/REFUND/V1').toString('hex'),policy,data(0,[ref(2).txHash,0]),id,30n]));assert.equal(by(p,'guard').length,0);});
test('RetireCommitment usa tres propósitos vinculados y quema exactamente el STT',()=>{const p=plan('retireCommitment',{count:2,supplement:1});const [anchor,follower]=by(p,'spend');assert.deepEqual(anchor.redeemer.data,data(6,[data(0,[ref(2).txHash,0]),1n]));assert.deepEqual(follower.redeemer.data,data(7,[data(0,[ref(1).txHash,0])]));const [burn]=by(p,'mint');assert.deepEqual(burn.assets,{[id]:-1n});assert.deepEqual(burn.redeemer.data,data(4,[data(0,[ref(1).txHash,0])]));const [root,pay]=by(p,'output');assert.equal(root.datum.data.fields[3],1n);assert.deepEqual(pay.value,{lovelace:6n});assert.equal(pay.datum.data.fields[0],Buffer.from('GRANTFLOW/DEPOSIT/V1').toString('hex'));assert.equal(by(p,'guard').length,0);});
test('FinishClosing conserva contador cero y no requiere firma discrecional',()=>{const p=plan('finishClosing');assert.deepEqual(by(p,'spend')[0].redeemer.data,data(8));assert.deepEqual(by(p,'output')[0].datum.data,data(0,[1n,agreement,data(2),0n,5n]));assert.equal(by(p,'guard').length,0);});
test('fondeo explícito y colateral separado, sin topup',()=>{const p=plan('refund');assert.equal(p.options.topUpCollateral,false);assert.deepEqual(p.options.payer.utxos.map(u=>u.input),[ref(3)]);assert.deepEqual(by(p,'collateral')[0].utxo.input,ref(4));});
test('script de referencia común para ambos spends y mint',()=>{const {input,mesh}=fixture('retireCommitment');input.referenceScript={reference:ref(5),scriptHash:policy};const p=prepareClosure(input,mesh);for(const part of [...by(p,'spend'),...by(p,'mint')])assert.deepEqual(part.script,{reference:ref(5)});});
test('índices de constructor bigint provenientes del decodificador',()=>{const {input,mesh,rootData,commitmentData}=fixture();rootData.constructor=0n;rootData.fields[2].constructor=1n;commitmentData.constructor=0n;assert.equal(by(prepareClosure(input,mesh),'spend').length,1);});
for(const [name,op,change,pattern] of [
 ['blueprint ausente','refund',f=>delete f.input.blueprintBytes,/Blueprint/],
 ['hash distinto','refund',f=>f.input.expectedBlueprintSha256='00'.repeat(32),/Blueprint/],
 ['ABI histórico sin burn','refund',f=>{const b=blueprint();b.definitions['grantflow/types/ProjectMintAction'].anyOf=[];pin(f.input,b);},/ABI/],
 ['ABI mint y spend distintos','refund',f=>{const b=blueprint();b.validators[1].compiledCode='00';pin(f.input,b);},/ABI/],
 ['red incorrecta','refund',f=>f.input.networkMagic=764824073,/preprod/],
 ['raíz histórica / dirección ajena','refund',f=>f.input.root.output.address='addr_test1old',/Raíz/],
 ['raíz con activo extraño','refund',f=>f.input.root.output.amount.push({unit:'cc',quantity:'1'}),/Valor/],
 ['acuerdo distinto','refund',f=>f.rootData.fields[1]=b('ab'.repeat(32)),/PROJECT/],
 ['contador negativo','refund',f=>f.rootData.fields[3]=i(-1),/negativo/],
 ['Open requerido','beginClosing',f=>f.rootData.fields[2]=con(1),/Open/],
 ['Closing requerido','refund',f=>f.rootData.fields[2]=con(0),/habilitada/],
 ['Closed no reabre','beginClosing',f=>f.rootData.fields[2]=con(2),/Open/],
 ['contador vivo requerido','refund',f=>f.rootData.fields[3]=i(0),/habilitada/],
 ['finalización con contador positivo','finishClosing',f=>f.rootData.fields[3]=i(1),/Closing/],
 ['retiro con saldo','retireCommitment',f=>{f.commitmentData.fields[7]=i(29);f.commitmentData.fields[8]=i(1);f.input.commitment.output.amount[0].quantity='6';},/habilitado/],
 ['replay refund agotado','refund',f=>{f.commitmentData.fields[7]=i(30);f.commitmentData.fields[8]=i(0);f.input.commitment.output.amount[0].quantity='5';},/habilitada/],
 ['conservación rota','refund',f=>f.commitmentData.fields[5]=i(101),/inconsistente/],
 ['valor de compromiso roto','refund',f=>f.input.commitment.output.amount[0].quantity='34',/Lovelace/],
 ['entero inseguro','refund',f=>f.commitmentData.fields[5]=i(Number.MAX_SAFE_INTEGER+1),/Entero/],
 ['suplemento negativo','refund',f=>f.input.supplement=-1,/negativo/],
 ['suplemento en fase','finishClosing',f=>f.input.supplement=1,/Suplemento/],
 ['fondeo insuficiente','refund',f=>f.input.supplement=1000,/Fondeo insuficiente/],
 ['colateral reutilizado','refund',f=>f.input.collateral=f.input.funding,/solapadas/],
 ['fondeo con datum','refund',f=>f.input.funding.output.plutusData='aa',/ordinario/],
 ['fondeo con token','refund',f=>f.input.funding.output.amount.push({unit:'aa',quantity:'1'}),/Valor/],
 ['script de referencia ajeno','refund',f=>f.input.referenceScript={reference:ref(5),scriptHash:'ff'.repeat(28)},/referencia distinto/],
 ['script de referencia solapado','refund',f=>f.input.referenceScript={reference:ref(1),scriptHash:policy},/solapadas/],
 ['compromiso ausente','refund',f=>delete f.input.commitment,/Compromiso/],
 ['destino mal derivado','refund',f=>f.mesh.serializeAddressObj=()=>payer,/Destino/],
]) test(name,()=>reject(op,change,pattern));
test('build unsigned sólo invoca build y no expone métodos de firma o transmisión',async()=>{const {input,mesh}=fixture();let calls=0;const result=await buildClosureUnsigned(input,{build:async(parts,options)=>{calls++;assert.ok(parts.length>0);assert.equal(options.topUpCollateral,false);return {tx:'abcd',txHash:ref(9).txHash,fee:3n,sign(){throw Error('firma')},submit(){throw Error('envío')}};}},mesh);assert.equal(calls,1);assert.deepEqual(result,{policyId:policy,unsignedCbor:'abcd',txHash:ref(9).txHash,fee:3n,exUnits:null});});
test('error del builder no dispara reintentos',async()=>{const {input,mesh}=fixture();let calls=0;await assert.rejects(buildClosureUnsigned(input,{build:async()=>{calls++;throw Error('evaluación rechazada');}},mesh),/evaluación rechazada/);assert.equal(calls,1);});
