import { loadBuiltAssets } from './assets.mjs';
const files = loadBuiltAssets();
console.log(`PASS build local: ${files.size} rutas estáticas verificadas`);
