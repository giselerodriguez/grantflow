import assert from 'node:assert/strict';

// Sin SDK ni red: comprobaciones sobre el CBOR ya decodificado.
export function minimumCoin(part, minCoin, params) {
  let coin = BigInt(minCoin(part({}), params));
  for (let i = 0; i < 8; i++) {
    assert.ok(coin > 0n, 'Mínimo no positivo');
    const next = BigInt(minCoin(part({lovelace: coin}), params));
    if (next === coin) return coin;
    coin = next;
  }
  throw new Error('Mínimo sin punto fijo');
}
const refData = r => [Buffer.from(r.txHash, 'hex'), BigInt(r.outputIndex)];
const keys = (m, required, optional = []) => {
  assert.ok(m instanceof Map && required.every(k => m.has(k)) && [...m.keys()].every(k => required.includes(k) || optional.includes(k)), 'Campos CBOR inesperados');
};
function ordinary(out, address) {
  let fields;
  if (out instanceof Map) { keys(out, [0n, 1n]); fields = [out.get(0n), out.get(1n)]; }
  else { assert.ok(Array.isArray(out) && out.length === 2); fields = out; }
  assert.deepEqual(fields[0], address);
  assert.ok(typeof fields[1] === 'bigint' && fields[1] > 0n);
  return fields[1];
}
function base(t, expected, hashBody) {
  assert.equal(hashBody(t.bodyBytes), expected.txHash, 'Hash cuerpo');
  assert.deepEqual(t.body.get(0n), [refData(expected.funding)]);
  assert.equal(t.body.get(2n), expected.fee);
  assert.ok(expected.fee > 0n && Number.isSafeInteger(t.bytes) && t.bytes > 0);
  if (t.body.has(15n)) assert.equal(t.body.get(15n), 0n);
  assert.ok(!t.witness.has(0n), 'No se admiten firmas');
}
// Margen conservador para un testigo vkey, incluido el contenedor CBOR.
// No se fabrica ni adjunta una firma. El mínimo de fee sin firmar sólo es cota inferior.
function summary(t, e, raw) {
  const estimated = t.bytes + 126;
  assert.ok(estimated <= Number(raw.max_tx_size), 'Presupuesto de tamaño firmado excedido');
  const minFeeUnsigned = BigInt(raw.min_fee_b) + BigInt(raw.min_fee_a) * BigInt(t.bytes);
  assert.ok(e.fee >= minFeeUnsigned, 'Fee inferior a cota lineal sin firmar');
  return {unsigned_bytes: t.bytes, estimated_signed_upper_bytes: estimated,
    margin_bytes: Number(raw.max_tx_size) - estimated, fee_lovelace: String(e.fee), tx_hash: e.txHash};
}
export function auditPublication(t, e, raw, hashBody) {
  base(t, e, hashBody);
  keys(t.body, [0n, 1n, 2n], [15n]); keys(t.witness, []);
  const outs = t.body.get(1n);
  assert.equal(outs.length, 2);
  const refs = outs.filter(o => o instanceof Map && o.has(3n));
  assert.equal(refs.length, 1);
  const r = refs[0]; keys(r, [0n, 1n, 3n]);
  assert.deepEqual(r.get(0n), e.address); assert.equal(r.get(1n), e.deposit);
  assert.deepEqual(r.get(3n), {tag:24n, value:Buffer.concat([Buffer.from('8203','hex'), Buffer.from(e.code,'hex')])}, 'Código de referencia incorrecto');
  const change = ordinary(outs.find(o => o !== r), e.address);
  assert.equal(e.fundingCoin, change + e.deposit + e.fee, 'Conservación publicación');
  assert.ok(e.deposit > 0n);
  return {...summary(t,e,raw), deposit_lovelace:String(e.deposit), change_lovelace:String(change)};
}
export function auditRegistration(t,e,raw,hashBody,ledgerScriptBytes) {
  base(t,e,hashBody);
  keys(t.body,[0n,1n,2n,4n,11n,13n],[15n,16n,17n]);
  keys(t.witness,[5n,7n]);
  assert.deepEqual(t.body.get(4n),[[7n,[1n,Buffer.from(e.hash,'hex')],e.deposit]],'Certificado distinto de Conway reg_cert');
  assert.deepEqual(t.body.get(13n),[refData(e.collateral)]);
  assert.notDeepEqual(e.collateral,e.funding);
  assert.deepEqual(t.witness.get(7n),[ledgerScriptBytes],'Testigo Plutus V3 incorrecto');
  const outputs=t.body.get(1n);assert.equal(outputs.length,1);
  const change=ordinary(outputs[0],e.address);
  assert.equal(e.fundingCoin,change+e.deposit+e.fee,'Conservación registro');
  assert.equal(e.deposit,BigInt(raw.key_deposit));
  if(t.body.has(16n))assert.ok(t.body.has(17n),'Falta colateral total');
  const total=t.body.get(17n)??e.collateralCoin;
  assert.ok(typeof total==='bigint'&&total>0n&&total<=e.collateralCoin);
  assert.ok(total*100n>=e.fee*BigInt(raw.collateral_percent),'Colateral insuficiente');
  if(t.body.has(16n))assert.equal(ordinary(t.body.get(16n),e.address)+total,e.collateralCoin);
  else assert.equal(total,e.collateralCoin);
  const redeemers=t.witness.get(5n);assert.ok(redeemers instanceof Map&&redeemers.size===1);
  const [[id,[datum,[mem,steps]]]]=[...redeemers];
  assert.deepEqual(id,[2n,0n]);assert.deepEqual(datum,{tag:121n,value:[]});
  assert.ok(mem>0n&&steps>0n&&mem<=BigInt(raw.max_tx_ex_mem)&&steps<=BigInt(raw.max_tx_ex_steps),'ExUnits registro');
  return {...summary(t,e,raw), stake_deposit_lovelace:String(e.deposit), collateral_lovelace:String(total), mem:String(mem), steps:String(steps), change_lovelace:String(change)};
}
