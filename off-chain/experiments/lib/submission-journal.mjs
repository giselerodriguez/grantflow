import {
    closeSync, constants, fstatSync, fsyncSync, lstatSync, openSync,
    readFileSync, writeFileSync,
} from 'node:fs';
import { join } from 'node:path';

const VERSION = 1;
const INTENT_FIELDS = [
    'networkMagic', 'policyId', 'orderId', 'contentHash', 'txHash', 'signedSha256',
];

function validateIntent(intent) {
    if (!intent || typeof intent !== 'object' || Array.isArray(intent) ||
        Object.keys(intent).length !== INTENT_FIELDS.length ||
        !INTENT_FIELDS.every(field => Object.hasOwn(intent, field))) {
        throw new TypeError('Intento de envío inválido');
    }
    if (![1, 42].includes(intent.networkMagic)) {
        throw new TypeError('Red experimental no admitida');
    }
    for (const field of INTENT_FIELDS.slice(1)) {
        const length = field === 'policyId' ? 56 : 64;
        const value = intent[field];
        if (typeof value !== 'string' || value.length !== length || /[^0-9a-f]/.test(value)) {
            throw new TypeError(`Identificador inválido: ${field}`);
        }
    }
    return Object.fromEntries(INTENT_FIELDS.map(field => [field, intent[field]]));
}

function assertPrivateDirectory(directory) {
    const stat = lstatSync(directory);
    if (!stat.isDirectory() || (stat.mode & 0o077) !== 0 || stat.uid !== process.getuid()) {
        throw new Error('Directorio de envíos no privado');
    }
}

function markerPath(directory, intent) {
    return join(directory, `${intent.networkMagic}-${intent.policyId}-${intent.orderId}.json`);
}

function syncDirectory(directory) {
    const fd = openSync(directory, constants.O_RDONLY | constants.O_DIRECTORY | constants.O_NOFOLLOW);
    try {
        fsyncSync(fd);
    } finally {
        closeSync(fd);
    }
}

// Registro irreversible de un intento local, NO de un pago. Invocar antes
// de enviar, después de autenticar el candidato y verificar los bytes firmados.
// Sólo acquired:true habilita al llamador a intentar ese envío una vez.
// Cualquier excepción bloquea el envío. No borrar marcadores para reintentar.
export function claimSubmission(directory, proposed) {
    const intent = validateIntent(proposed);
    assertPrivateDirectory(directory);
    const path = markerPath(directory, intent);
    let fd;
    try {
        fd = openSync(path, constants.O_WRONLY | constants.O_CREAT |
            constants.O_EXCL | constants.O_NOFOLLOW, 0o600);
    } catch (error) {
        if (error.code === 'EEXIST') return { acquired: false };
        throw error;
    }
    try {
        writeFileSync(fd, JSON.stringify({ version: VERSION, ...intent }) + '\n');
        fsyncSync(fd);
    } finally {
        closeSync(fd);
    }
    // No eliminar el marcador si falla escritura, cierre o sincronización.
    // Un registro incompleto exige intervención, nunca un nuevo envío.
    syncDirectory(directory);
    return { acquired: true };
}

function readMarker(path) {
    let fd;
    try {
        fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    } catch (error) {
        if (error.code === 'ENOENT') return null;
        throw error;
    }
    try {
        const stat = fstatSync(fd);
        if (!stat.isFile() || (stat.mode & 0o077) !== 0 || stat.uid !== process.getuid() || stat.size > 4096) {
            throw new Error('Marcador de envío inválido');
        }
        const record = JSON.parse(readFileSync(fd, 'utf8'));
        if (!record || record.version !== VERSION) throw new Error('Versión de marcador inválida');
        const { version, ...intent } = record;
        return validateIntent(intent);
    } finally {
        closeSync(fd);
    }
}

// Clasifica la identidad y el candidato. No comprueba inclusión, efectos
// financieros ni finalidad. La ausencia de marcador NO autoriza un envío.
export function inspectSubmission(directory, proposed) {
    const intent = validateIntent(proposed);
    assertPrivateDirectory(directory);
    const previous = readMarker(markerPath(directory, intent));
    if (previous === null) return { status: 'unrecorded' };
    if (previous.networkMagic !== intent.networkMagic || previous.policyId !== intent.policyId ||
        previous.orderId !== intent.orderId) {
        throw new Error('Ámbito o identidad del marcador inconsistente');
    }
    if (previous.contentHash !== intent.contentHash) {
        return { status: 'identity_conflict', previous };
    }
    if (previous.txHash !== intent.txHash || previous.signedSha256 !== intent.signedSha256) {
        return { status: 'different_candidate', previous };
    }
    return { status: 'observe_existing', previous };
}
