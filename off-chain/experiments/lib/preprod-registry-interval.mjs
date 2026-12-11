import { check, hex, decode, canonical, cdata } from './preprod-cofunding-audit.mjs';
import { blake2b } from '@noble/hashes/blake2b';

const deposit = 5000000n;
const constr = (alternative, fields) => ({ alternative, fields });
const option = key => key === null ? constr(1, []) : constr(0, [key]);
const datum = (policy, key, next) => constr(0, [policy, constr(0, [option(key), option(next)]), deposit]);
const validKey = key => typeof key === 'string' && /^[0-9a-f]{64}$/.test(key);

// Recibe las identidades ya registradas, no consulta la red.
// Verifica el encadenamiento entero del snapshot experimental y devuelve una transición local.
function chooseRegistryInterval(project, policy, identities, newKey, scriptAddress) {
    check(validKey(newKey) && identities.every(validKey), 'Clave inválida');
    check(new Set(identities).size === identities.length, 'Identidades repetidas');
    check(!identities.includes(newKey), 'Obligación duplicada');
    const ordered = [...identities].sort();
    const nodes = [null, ...ordered];
    const registryName = key => key === null ? hex('REGISTRY') : Buffer.from(blake2b(
        Buffer.from('d8799f' + '55' + hex('GRANTFLOW/REGISTRY/V1') + '5820' + key + 'ff', 'hex'),
        { dkLen: 32 },
    )).toString('hex');
    const byToken = new Map();
    for (const u of project) {
        for (const asset of u.amount) {
            if (!asset.unit.startsWith(policy)) continue;
            check(!byToken.has(asset.unit), 'NFT de proyecto repetido');
            byToken.set(asset.unit, u);
        }
    }
    const states = nodes.map((key, index) => {
        const name = registryName(key);
        const u = byToken.get(policy + name);
        check(u && u.amount.some(a => a.unit === policy + name && a.quantity === '1'), 'Estado de registro ausente o inválido');
        check(u.address === scriptAddress && u.amount.length === 2 && u.amount.some(a => a.unit === 'lovelace' && a.quantity === String(deposit)) && !u.reference_script_hash, 'Custodia de registro inválida');
        check(canonical(decode(u.inline_datum, true)) === canonical(cdata(datum(policy, key, nodes[index + 1] ?? null))), 'Enlace de registro distinto');
        return { key, name, utxo: u };
    });
    const index = ordered.findIndex(key => newKey < key);
    const position = index === -1 ? ordered.length : index;
    const predecessor = states[position];
    const upper = nodes[position + 1] ?? null;
    return { interval: position === 0 ? 'sentinel' : upper === null ? 'tail' : 'interior', predecessorName: predecessor.name, predecessor: predecessor.utxo,
        nextPred: datum(policy, predecessor.key, newKey), nextNode: datum(policy, newKey, upper) };
}
export { chooseRegistryInterval };
