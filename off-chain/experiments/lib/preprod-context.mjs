import { homedir } from 'node:os';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// Contexto exclusivo de los experimentos Preprod. No carga .env ni wallets.
export const PREPROD_API_BASE = 'https://cardano-preprod.blockfrost.io/api/v0/';
export const REPOSITORY_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
export const RUNS_DIRECTORY = resolve(REPOSITORY_ROOT, 'spec/experiments/cardano/runs');

export function preprodPrivateDirectory() {
  return resolve(homedir(), '.local/state/grantflow/preprod');
}

export function readPreprodProjectId() {
  return (process.env.BLOCKFROST_PROJECT_ID || '').trim();
}

// Comprobación local de configuración; no acredita la identidad de la red.
export function isPreprodProjectId(projectId) {
  return projectId.startsWith('preprod') && projectId.length > 15;
}

export function redactProjectId(message, projectId) {
  return message.replaceAll(projectId || '\u0000', '[redacted]');
}
