import test from 'node:test';
import assert from 'node:assert/strict';
import {minimumCoin,auditPublication,auditRegistration} from '../lib/modular-publication-audit.mjs';
const raw={max_tx_size:16384,min_fee_a:'44',min_fee_b:'155381',key_deposit:'2000000',collateral_percent:150,max_tx_ex_mem:'17500000',max_tx_ex_steps:'10000000000'};
const hash='ab'.repeat(28),txHash='cd'.repeat(32),address=Buffer.from('60'+'33'.repeat(28),'hex');
const funding={txHash:'aa'.repeat(32),outputIndex:0},collateral={txHash:'bb'.repeat(32),outputIndex:0};
const ref=r=>[Buffer.from(r.txHash,'hex'),BigInt(r.outputIndex)];
const hashBody=()=>txHash; // doble: el laboratorio real usa BLAKE2b-256
function publication(){
 const e={txHash,funding,fundingCoin:500_000_000n,address,code:'43010203',deposit:65_000_000n,fee:900_000n};
 const r=new Map([[0n,address],[1n,e.deposit],[3n,{tag:24n,value:Buffer.from('820343010203','hex')}]]);
 const t={body:new Map([[0n,[ref(funding)]],[1n,[r,[address,e.fundingCoin-e.deposit-e.fee]]],[2n,e.fee]]),bodyBytes:Buffer.from('a0','hex'),witness:new Map(),bytes:14600};
 return {t,e,r};
}
function registration(){
 const e={txHash,funding,fundingCoin:500_000_000n,address,hash,deposit:2_000_000n,fee:900_000n,collateral,collateralCoin:20_000_000n};
 const script=Buffer.from('010203','hex');
 const t={body:new Map([[0n,[ref(funding)]],[1n,[[address,e.fundingCoin-e.deposit-e.fee]]],[2n,e.fee],[4n,[[7n,[1n,Buffer.from(hash,'hex')],e.deposit]]],[11n,Buffer.alloc(32)],[13n,[ref(collateral)]],[17n,2_000_000n],[16n,[address,18_000_000n]]]),bodyBytes:Buffer.from('a0','hex'),witness:new Map([[5n,new Map([[[2n,0n],[{tag:121n,value:[]},[1000n,5000n]]]])],[7n,[script]]]),bytes:11200};
 return {t,e,script};
}
test('mínimo converge a un punto fijo con tamaño de entero',()=>assert.equal(minimumCoin(x=>x,x=>x.lovelace===undefined?100n:200n,{}),200n));
test('mínimo no positivo',()=>assert.throws(()=>minimumCoin(x=>x,()=>0n,{})));
test('mínimo oscilante no se acepta',()=>assert.throws(()=>minimumCoin(x=>x,x=>x.lovelace===100n?200n:100n,{})));
test('publicación exacta y margen',()=>{const {t,e}=publication();assert.equal(auditPublication(t,e,raw,hashBody).margin_bytes,1658);});
for(const [name,mutate] of [
 ['firma inesperada',({t})=>t.witness.set(0n,[])],['mint inesperado',({t})=>t.body.set(9n,new Map())],['referencia distinta',({r})=>r.get(3n).value=Buffer.from('00','hex')],['depósito alterado',({r})=>r.set(1n,1n)],['cambio desviado',({t})=>t.body.get(1n)[1][0]=Buffer.alloc(29)],['cambio alterado',({t})=>t.body.get(1n)[1][1]++],['tamaño sin margen de firma',({t})=>t.bytes=16300],['input distinto',({t})=>t.body.get(0n)[0][1]=1n],['hash distinto',({e})=>e.txHash='ff'.repeat(32)],['referencia duplicada',({t,r})=>t.body.get(1n)[1]=r],['fee insuficiente',({t,e})=>{e.fee=1n;t.body.set(2n,1n);t.body.get(1n)[1][1]=e.fundingCoin-e.deposit-e.fee; }]]){
 test('publicación rechaza '+name,()=>{const f=publication();mutate(f);assert.throws(()=>auditPublication(f.t,f.e,raw,hashBody));});
}
test('registro Conway sintético y depósito',()=>{const {t,e,script}=registration();assert.equal(auditRegistration(t,e,raw,hashBody,script).stake_deposit_lovelace,'2000000');});
for(const [name,mutate] of [
 ['certificado legacy',({t})=>t.body.get(4n)[0][0]=0n],['credencial de clave',({t})=>t.body.get(4n)[0][1][0]=0n],['credencial falsa',({t})=>t.body.get(4n)[0][1][1]=Buffer.alloc(28)],['depósito falso',({t})=>t.body.get(4n)[0][2]=1n],['certificado extra',({t})=>t.body.get(4n).push(t.body.get(4n)[0])],['script ajeno',({t})=>t.witness.get(7n)[0]=Buffer.alloc(3)],['sin redeemer',({t})=>t.witness.delete(5n)],['propósito distinto',({t})=>[...t.witness.get(5n).keys()][0][0]=3n],['redeemer distinto',({t})=>[...t.witness.get(5n).values()][0][0].tag=122n],['ExUnits excedidos',({t})=>[...t.witness.get(5n).values()][0][1][0]=18_000_000n],['colateral insuficiente',({t})=>t.body.set(17n,1n)],['retorno alterado',({t})=>t.body.get(16n)[1]++],['depósito omitido de balance',({t,e})=>t.body.get(1n)[0][1]+=e.deposit],['retiro inesperado',({t})=>t.body.set(5n,new Map())]]){
 test('registro rechaza '+name,()=>{const f=registration();mutate(f);assert.throws(()=>auditRegistration(f.t,f.e,raw,hashBody,f.script));});
}
