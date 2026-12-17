import {loadBuiltAssets} from './assets.mjs';
import {fileURLToPath} from 'node:url';
const files=loadBuiltAssets(fileURLToPath(new URL('./build/financial/',import.meta.url)));
if(!files.get('/').bytes.toString('utf8').includes('name="grantflow-profile" content="financial-v2"'))throw Error('financial_build_profile');
console.log(`PASS build financiero: ${files.size} rutas estáticas, perfil explícito`);
