import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync, lstatSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BlockfrostProvider, MeshWallet, deserializeAddress } from '@meshsdk/core';

// Preprod exclusivamente. No cargar .env de Yaci, no firmar, no enviar ni pedir faucet.
const base = 'https://cardano-preprod.blockfrost.io/api/v0/';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const privateDir = resolve(homedir(), '.local/state/grantflow/preprod');
const walletFile = resolve(privateDir, 'hackathon-opener.json');
const fail = (message) => { throw new Error(message); };
const check = (condition, message) => { if (!condition) fail(message); };
const sha = b => createHash('sha256').update(b).digest('hex');
const key = (process.env.BLOCKFROST_PROJECT_ID || '').trim();
let step = 'configuration';
async function get(path, optional404 = false) {
  const response = await fetch(base + path, {
    headers: { project_id: key }, redirect: 'error', signal: AbortSignal.timeout(15000),
  });
  if (optional404 && response.status === 404) return null;
  check(response.ok, `Blockfrost HTTP ${response.status}`);
  return response.json();
}
try {
  check(process.argv.slice(2).join(' ') === '--prepare-preprod', 'Usar --prepare-preprod');
  check(key.startsWith('preprod') && key.length > 15, 'Configurar BLOCKFROST_PROJECT_ID de preprod en el entorno');
  step = 'blueprint';
  const bytes = readFileSync(resolve(root, 'blueprint/plutus.json'));
  const blueprint = JSON.parse(bytes);
  const blueprintHash = sha(bytes);
  check(blueprintHash === '81f7eedbeb58312aed7d36268a3a28e3ee6e75bf889716aca36549a5db23bcd4', 'Blueprint distinto del auditado; no desplegar aún');
  const validator = blueprint.validators.find(v => v.title === 'project.project.mint');
  check(blueprint.preamble.plutusVersion === 'v3' && validator?.parameters?.map(p => p.title).join(',') === 'seed,opener,agreement_hash', 'Esquema del contrato inesperado');
  step = 'network';
  const genesis = await get('genesis');
  check(Number(genesis.network_magic) === 1, 'La red no tiene magic 1 de preprod');
  const params = await get('epochs/latest/parameters');
  const block = await get('blocks/latest');
  check(Number(params.max_tx_size) > 0 && BigInt(params.max_tx_ex_mem) > 0n && BigInt(params.max_tx_ex_steps) > 0n && Number.isInteger(block.height), 'Parámetros o bloque inválidos');
  step = 'wallet';
  mkdirSync(privateDir, { recursive: true, mode: 0o700 });
  const dirStat = lstatSync(privateDir);
  check(dirStat.isDirectory() && (dirStat.mode & 0o077) === 0, 'Directorio de claves debe ser privado (0700)');
  const existing = existsSync(walletFile);
  let saved;
  if (existing) {
    const st = lstatSync(walletFile);
    check(st.isFile() && (st.mode & 0o077) === 0, 'Archivo de claves debe ser regular y privado (0600)');
    saved = JSON.parse(readFileSync(walletFile, 'utf8'));
    check(saved.network === 'preprod' && saved.networkMagic === 1 && Array.isArray(saved.words), 'Billetera guardada incompatible');
  } else {
    const brewed = MeshWallet.brew();
    saved = { network: 'preprod', networkMagic: 1, words: Array.isArray(brewed) ? brewed : String(brewed).trim().split(/\s+/) };
  }
  const provider = new BlockfrostProvider(key);
  const wallet = new MeshWallet({ networkId: 0, fetcher: provider, key: { type: 'mnemonic', words: saved.words } });
  await wallet.init();
  const address = await wallet.getChangeAddress();
  const opener = deserializeAddress(address).pubKeyHash;
  check(address.startsWith('addr_test1') && /^[0-9a-f]{56}$/.test(opener), 'Dirección de prueba inválida');
  if (existing) check(saved.address === address, 'La dirección no coincide con el archivo privado');
  else writeFileSync(walletFile, JSON.stringify({ ...saved, address }) + '\n', { flag: 'wx', mode: 0o600 });
  step = 'funding-read';
  const utxos = [];
  for (let page=1; page<=10; page++) {
    const batch = await get(`addresses/${address}/utxos?count=100&page=${page}`, page === 1);
    if (batch === null) break;
    check(Array.isArray(batch), 'Respuesta UTxO inválida');
    utxos.push(...batch);
    if (batch.length < 100) break;
    check(page < 10, 'Paginación excedida; revisar la billetera de prueba');
  }
  const seen = new Set();
  let total = 0n;
  for (const u of utxos) {
    const ref = `${u.tx_hash}#${u.output_index}`;
    check(!seen.has(ref), 'UTxO duplicado'); seen.add(ref);
    const lovelace = u.amount.find(a=>a.unit==='lovelace');
    check(lovelace && /^\d+$/.test(lovelace.quantity), 'Saldo inválido');
    total += BigInt(lovelace.quantity);
  }
  const pure = utxos.filter(u=>u.amount.length===1 && u.amount[0].unit==='lovelace' && !u.data_hash && !u.inline_datum && !u.reference_script_hash);
  const amounts = pure.map(u=>BigInt(u.amount[0].quantity));
  // Objetivo operativo, no prueba de suficiencia: apertura 15 ADA de depósito,
  // comisiones y operaciones de demostración; colateral separado antes de construir.
  const record = { experiment:'GF-PREPROD-P0', status:total===0n?'awaiting_manual_funding':'funding_observed_pending_selection', network:'preprod', networkMagic:1, blueprintSha256:blueprintHash, unappliedScriptHash:validator.hash, address, opener, walletReused:existing, block:{height:block.height,slot:block.slot,hash:block.hash}, parameters:Object.fromEntries(['max_tx_size','max_tx_ex_mem','max_tx_ex_steps','min_fee_a','min_fee_b','price_mem','price_step','coins_per_utxo_size','collateral_percent','min_fee_ref_script_cost_per_byte','protocol_major_ver','protocol_minor_ver'].map(k=>[k,params[k]??null])), totalLovelace:String(total), pureAdaUtxos:pure.map(u=>({txHash:u.tx_hash,outputIndex:u.output_index,lovelace:u.amount[0].quantity})), pureAdaTotalLovelace:String(amounts.reduce((a,b)=>a+b,0n)), signed:false, submitted:false, faucetRequested:false };
  const runs=resolve(root,'spec/experiments/cardano/runs');
  mkdirSync(runs,{recursive:true});
  const evidence=resolve(runs,`preprod-preflight-${new Date().toISOString().replace(/[:.]/g,'-')}.json`);
  writeFileSync(evidence,JSON.stringify(record,null,2)+'\n',{flag:'wx'});
  console.log(JSON.stringify({...record,evidence},null,2));
} catch (err) {
  // Los errores del SDK pueden contener detalles de conexión. No mostrar el objeto ni el stack.
  const message = String(err?.message??'error');
  const safe = message.replaceAll(key || '\u0000','[redacted]');
  console.error(JSON.stringify({experiment:'GF-PREPROD-P0',status:'error',step,error:step==='wallet'?'Error al preparar la billetera; revisar permisos y SDK local.':safe,signed:false,submitted:false}));
  process.exitCode=1;
}
