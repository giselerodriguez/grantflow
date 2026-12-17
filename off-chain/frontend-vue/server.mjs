import { createLabServer } from '../frontend/server.mjs';
import { loadBuiltAssets } from './assets.mjs';
import { pathToFileURL } from 'node:url';

export function createVueLabServer(dist,hostLabel='127.0.0.1') {
  return createLabServer({ staticFiles: loadBuiltAssets(dist),hostLabel });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.argv[2] ?? 8788);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('Puerto inválido');
  const hostLabel=process.argv[3]==='--localhost'?'localhost':'127.0.0.1';
  if(process.argv.length>4||process.argv[3]&&process.argv[3]!=='--localhost')throw Error('Argumento inválido');
  const server = createVueLabServer(undefined,hostLabel);
  server.listen(port, '127.0.0.1', () => console.log(`GrantFlow Vue · laboratorio hipotético: http://${hostLabel}:${port}`));
}
