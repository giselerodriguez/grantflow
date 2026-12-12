import { createHash } from 'node:crypto';

// ABI experimental de CLOSE-002–005. El spend se publica como Data en CIP-57.
const action = (alternative, fields = []) => ({ alternative, fields });
const hex = value => Buffer.from(value, 'utf8').toString('hex');
const check = (ok, message) => { if (!ok) throw new Error(message); };
const hash = (value, size) => typeof value === 'string' && value.length === size * 2 && /^[0-9a-f]+$/.test(value);
const cbor = value => typeof value === 'string' && /^(?:[0-9a-f]{2})+$/.test(value);
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
function integer(value) {
  check(typeof value === 'bigint' || (typeof value === 'number' && Number.isSafeInteger(value)) ||
    (typeof value === 'string' && /^(0|[1-9][0-9]*)$/.test(value)), 'Entero inválido');
  const n = BigInt(value);
  check(n >= 0n, 'Entero negativo');
  return n;
}
function ref(value) {
  check(hash(value?.txHash, 32) && Number.isSafeInteger(value.outputIndex) && value.outputIndex >= 0, 'Referencia inválida');
  return action(0, [value.txHash, value.outputIndex]);
}
const refKey = r => `${r.txHash}#${r.outputIndex}`;
function fields(value, count) {
  check((value?.constructor === 0 || value?.constructor === 0n) && Array.isArray(value.fields) && value.fields.length === count, 'Datum inválido');
  return value.fields;
}
function bytes(value, size) {
  check(hash(value?.bytes, size), 'Bytes de datum inválidos');
  return value.bytes;
}
function amount(value) { return integer(value?.int); }
function exactValue(utxo, coin, unit) {
  const assets = utxo.output.amount;
  check(Array.isArray(assets) && assets.length === (unit ? 2 : 1), 'Valor de UTxO inesperado');
  const coins = assets.filter(a => a.unit === 'lovelace');
  check(coins.length === 1 && integer(coins[0].quantity) === coin, 'Lovelace inconsistente');
  if (unit) check(assets.some(a => a.unit === unit && integer(a.quantity) === 1n), 'NFT inconsistente');
}
function checkUtxo(utxo) {
  ref(utxo?.input);
  check(typeof utxo.output?.address === 'string' && !utxo.output.scriptRef && !utxo.output.scriptHash, 'UTxO con script de referencia o dirección inválida');
}
function rootState(utxo, context, mesh) {
  checkUtxo(utxo);
  check(utxo.output.address === context.address && cbor(utxo.output.plutusData), 'Raíz inválida');
  const f = fields(mesh.deserializeDatum(utxo.output.plutusData), 5);
  const version = amount(f[0]), agreement = bytes(f[1], 32), phaseIndex = f[2]?.constructor;
  const phase = typeof phaseIndex === 'bigint' ? Number(phaseIndex) : phaseIndex;
  const count = amount(f[3]), deposit = amount(f[4]);
  check(version === 1n && agreement === context.agreement && [0, 1, 2].includes(phase) &&
    Array.isArray(f[2].fields) && f[2].fields.length === 0 && deposit > 0n, 'Estado PROJECT inválido');
  exactValue(utxo, deposit, context.policy + hex('PROJECT'));
  return { version, agreement, phase, count, deposit };
}
function commitmentState(utxo, context, mesh) {
  checkUtxo(utxo);
  check(utxo.output.address === context.address && cbor(utxo.output.plutusData), 'Compromiso inválido');
  const f = fields(mesh.deserializeDatum(utxo.output.plutusData), 10);
  const policy = bytes(f[0], 28), id = bytes(f[1], 32), funder = bytes(f[2], 28), agreement = bytes(f[3], 32);
  const category = f[4]?.bytes;
  check(cbor(category) && category.length <= 64, 'Categoría inválida');
  const contributed = amount(f[5]), disbursed = amount(f[6]), refunded = amount(f[7]), balance = amount(f[8]), deposit = amount(f[9]);
  check(policy === context.policy && contributed > 0n && deposit > 0n && contributed === disbursed + refunded + balance, 'Compromiso inconsistente');
  exactValue(utxo, balance + deposit, policy + id);
  return { policy, id, funder, agreement, category, contributed, disbursed, refunded, balance, deposit };
}
function rootDatum(r, phase, count = r.count) {
  return action(0, [r.version, r.agreement, action(phase), count, r.deposit]);
}
function refundedDatum(c) {
  return action(0, [c.policy, c.id, c.funder, c.agreement, c.category, c.contributed, c.disbursed, c.refunded + c.balance, 0n, c.deposit]);
}
function contextFor(input, mesh) {
  const { blueprintBytes, expectedBlueprintSha256, seed, opener, agreementHash } = input;
  check(Buffer.isBuffer(blueprintBytes) && hash(expectedBlueprintSha256, 32) && sha(blueprintBytes) === expectedBlueprintSha256, 'Blueprint ausente o hash distinto');
  const b = JSON.parse(blueprintBytes.toString('utf8'));
  const mint = b.validators?.find(v => v.title === 'project.project.mint');
  const spend = b.validators?.find(v => v.title === 'project.project.spend');
  const burn = b.definitions?.['grantflow/types/ProjectMintAction']?.anyOf?.find(a => a.title === 'BurnCommitment');
  check(b.preamble?.plutusVersion === 'v3' && mint && spend && cbor(mint.compiledCode) &&
    mint.compiledCode === spend.compiledCode && hash(mint.hash, 28) && mint.hash === spend.hash &&
    [mint, spend].every(v => v.parameters?.map(p => p.title).join(',') === 'seed,opener,agreement_hash') &&
    burn?.index === 4 && burn.fields?.length === 1 &&
    burn.fields[0].$ref === '#/definitions/cardano~1transaction~1OutputReference', 'ABI de cierre incompatible');
  check(hash(opener, 28) && hash(agreementHash, 32), 'Parámetros de proyecto inválidos');
  const code = mesh.applyParamsToScript(mint.compiledCode, [ref(seed), opener, agreementHash]);
  check(cbor(code), 'Script parametrizado inválido');
  const script = { code, version: 'V3' };
  const policy = mesh.resolveScriptHash(code, 'V3');
  check(hash(policy, 28), 'Política inválida');
  const serialized = mesh.serializePlutusScript(script, 0);
  const address = typeof serialized === 'string' ? serialized : serialized?.address;
  check(typeof address === 'string' && address.startsWith('addr_test1') && mesh.deserializeAddress(address).scriptHash === policy, 'Dirección de script inválida');
  return { script, policy, address, opener, agreement: agreementHash };
}
function ordinaryInput(utxo, payer, mesh) {
  checkUtxo(utxo);
  check(utxo.output.address === payer && !utxo.output.plutusData && !utxo.output.dataHash &&
    !utxo.output.datumHash && mesh.deserializeAddress(payer).pubKeyHash, 'Fondeo o colateral no ordinario');
  const coin = integer(utxo.output.amount?.[0]?.quantity);
  check(coin > 0n, 'Fondeo o colateral vacío');
  exactValue(utxo, coin);
  return coin;
}

// No realiza consultas, firma ni envío. Las instantáneas deben ser actuales y
// proceder de un proveedor confiable. El ledger sigue siendo la autoridad.
// mesh se recibe explícitamente para probar el contrato de composición offline.
export function prepareClosure(input, mesh) {
  const { operation, root, commitment, funding, collateral, changeAddress, referenceScript } = input;
  check(['beginClosing', 'refund', 'retireCommitment', 'finishClosing'].includes(operation), 'Operación inválida');
  check([1, 42].includes(input.networkMagic), 'Sólo preprod o devnet experimental');
  check(typeof changeAddress === 'string' && changeAddress.startsWith('addr_test1'), 'Pagador fuera de testnet');
  const context = contextFor(input, mesh);
  const r = rootState(root, context, mesh);
  const financial = operation === 'refund' || operation === 'retireCommitment';
  check(financial === Boolean(commitment), 'Compromiso inesperado o ausente');
  const c = financial ? commitmentState(commitment, context, mesh) : null;
  const supplement = integer(input.supplement ?? 0n);
  check(financial || supplement === 0n, 'Suplemento inesperado');
  const funds = ordinaryInput(funding, changeAddress, mesh);
  ordinaryInput(collateral, changeAddress, mesh);
  check(funds > supplement, 'Fondeo insuficiente para suplemento y comisión');
  // Referencia opcional: su hash declarado debe coincidir; el evaluador debe
  // confirmar el script realmente disponible en la red antes de firmar.
  const all = [root.input, funding.input, collateral.input];
  if (c) all.push(commitment.input);
  let source = context.script;
  if (referenceScript) {
    ref(referenceScript.reference);
    check(referenceScript.scriptHash === context.policy, 'Script de referencia distinto');
    all.push(referenceScript.reference);
    source = { reference: referenceScript.reference };
  }
  check(new Set(all.map(refKey)).size === all.length, 'Referencias solapadas');
  const parts = [mesh.spend.pubKey({ utxo: funding }), mesh.collateral({ utxo: collateral })];
  const spend = (utxo, data) => mesh.spend.plutus({ utxo, script: source, redeemer: { data } });
  const output = (address, value, data) => mesh.output({ address, value, datum: { type: 'inline', data } });
  const rootOutput = (phase, count = r.count) => output(context.address,
    { lovelace: r.deposit, [context.policy + hex('PROJECT')]: 1n }, rootDatum(r, phase, count));
  const pay = (domain, principal) => {
    const address = mesh.serializeAddressObj(mesh.pubKeyAddress(c.funder), 0);
    check(address.startsWith('addr_test1') && mesh.deserializeAddress(address).pubKeyHash === c.funder, 'Destino del financiador inválido');
    return output(address, { lovelace: principal + supplement },
      action(0, [hex(domain), context.policy, ref(commitment.input), c.id, principal]));
  };
  if (operation === 'beginClosing') {
    check(r.phase === 0, 'Se requiere Open');
    parts.push(spend(root, action(4)), mesh.guard.pubKey({ keyHash: context.opener }), rootOutput(1));
  } else if (operation === 'finishClosing') {
    check(r.phase === 1 && r.count === 0n, 'Se requiere Closing sin compromisos vivos');
    parts.push(spend(root, action(8)), rootOutput(2));
  } else if (operation === 'refund') {
    check(r.phase === 1 && r.count > 0n && c.balance > 0n, 'Devolución no habilitada');
    parts.push(mesh.referenceInput({ utxo: root }), spend(commitment, action(5, [supplement])),
      output(context.address, { lovelace: c.deposit, [context.policy + c.id]: 1n }, refundedDatum(c)),
      pay('GRANTFLOW/REFUND/V1', c.balance));
  } else {
    check(r.phase === 1 && r.count > 0n && c.balance === 0n, 'Retiro no habilitado');
    parts.push(spend(root, action(6, [ref(commitment.input), supplement])), spend(commitment, action(7, [ref(root.input)])),
      mesh.mint.plutus({ script: source, policyId: context.policy, redeemer: { data: action(4, [ref(root.input)]) }, assets: { [c.id]: -1n } }),
      rootOutput(1, r.count - 1n), pay('GRANTFLOW/DEPOSIT/V1', c.deposit));
  }
  return { parts, options: { payer: { changeAddress, utxos: [funding] }, topUpCollateral: false }, policyId: context.policy };
}

// El builder debe estar conectado a la red seleccionada y evaluar Plutus.
// No expone el objeto built (que permite sign/submit), sólo CBOR sin firmar.
export async function buildClosureUnsigned(input, builder, mesh) {
  const { parts, options, policyId } = prepareClosure(input, mesh);
  const built = await builder.build(parts, options);
  check(cbor(built.tx) && hash(built.txHash, 32), 'Candidato inválido');
  return { policyId, unsignedCbor: built.tx, txHash: built.txHash, fee: integer(built.fee), exUnits: built.exUnits ?? null };
}
