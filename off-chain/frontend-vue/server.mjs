import { createLabServer } from '../frontend/server.mjs';
import { loadBuiltAssets } from './assets.mjs';
import { pathToFileURL } from 'node:url';

export function createVueLabServer(dist) {
  return createLabServer({ staticFiles: loadBuiltAssets(dist) });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.argv[2] ?? 8788);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('Puerto inválido');
  const server = createVueLabServer();
  server.listen(port, '127.0.0.1', () => console.log(`GrantFlow Vue · laboratorio hipotético: http://127.0.0.1:${port}`));
}
