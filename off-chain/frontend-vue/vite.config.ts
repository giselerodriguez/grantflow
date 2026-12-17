import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import tailwindcss from '@tailwindcss/vite';

// Solo compilación local; el servidor HTTP de 07A sigue siendo la frontera.
export default defineConfig(({mode})=>({
  plugins: [vue(), tailwindcss(), {name:'gf-profile-html',transformIndexHtml(html){return mode==='financial'?html.replace('<head>','<head>\n    <meta name="grantflow-profile" content="financial-v2" />').replace('GrantFlow, laboratorio de financiación cooperativa hipotética','GrantFlow, contabilidad institucional de financiación cooperativa').replace('GrantFlow · Laboratorio presupuestario','GrantFlow · Financiación institucional'):html;}}],
  envDir: false,
  publicDir: false,
  base: '/',
  build: { target: 'es2022', sourcemap: false, outDir: mode==='financial'?'build/financial':mode==='institutional'?'build/institutional':'dist', emptyOutDir: true },
}));
