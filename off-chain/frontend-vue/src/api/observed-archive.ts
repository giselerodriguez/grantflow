// La huella de exportación pertenece a la respuesta wire que originó la vista.
// No se vuelve a consultar el servidor ni se conserva una copia adicional del historial.
import {observedProjectDigest, verifyArchive} from '../../../frontend/archive-verification.mjs';
import type {History} from '../../../frontend/archive-verification.mjs';
import type {ScenarioView} from './contracts.ts';

type Observation = {project: unknown; digest?: Promise<string>};
const observations = new WeakMap<ScenarioView, Observation>();

export function rememberObservedProject(view: ScenarioView, project: unknown): void {
  if (observations.has(view)) throw Error('Instantánea ya observada');
  observations.set(view, {project});
}
export function hasObservedProject(view: ScenarioView): boolean {
  return observations.has(view);
}
export async function observedViewDigest(view: ScenarioView): Promise<string> {
  const observation = observations.get(view);
  if (!observation) throw Error('Instantánea sin observación válida. Actualizá el escenario.');
  if (!observation.digest) {
    // Se calcula solo si se exporta o consulta historial. Soltar el wire después
    // de iniciar el hash; el resultado (o rechazo) permanece ligado a esta vista.
    observation.digest = observedProjectDigest(observation.project);
    observation.project = undefined;
  }
  return observation.digest;
}
export async function readHistory(archive: string, digest: string, view: ScenarioView): Promise<History> {
  return verifyArchive(archive, digest, {...view, viewDigest: await observedViewDigest(view)});
}
