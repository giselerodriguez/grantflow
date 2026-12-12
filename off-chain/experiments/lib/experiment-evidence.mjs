import { readFileSync, renameSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { sha256Hex } from './experiment-serialization.mjs';

// Sólo informes experimentales de un escritor. No usar para marcadores
// exclusivos de envío; el renombrado no garantiza durabilidad ante un apagón.
export function writeEvidenceReport(file, serializedReport) {
    const temporary = file + '.tmp';
    writeFileSync(temporary, serializedReport, { mode: 0o600 });
    renameSync(temporary, file);
}

// Verifica los bytes originales antes de interpretar el JSON. El llamador
// sigue siendo responsable de validar el nombre y fijar el hash esperado.
export function readVerifiedEvidence(directory, name, expectedHash) {
    const bytes = readFileSync(resolve(directory, name));
    if (sha256Hex(bytes) !== expectedHash) {
        throw new Error(`Evidencia distinta: ${name}`);
    }
    return JSON.parse(bytes);
}
