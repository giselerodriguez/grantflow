import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import tailwindcss from '@tailwindcss/vite';

// Solo compilación local; el servidor HTTP de 07A sigue siendo la frontera.
export default defineConfig(({mode})=>({
  plugins: [vue(), tailwindcss()],
  envDir: false,
  publicDir: false,
  base: '/',
  build: { target: 'es2022', sourcemap: false, outDir: mode==='institutional'?'build/institutional':'dist', emptyOutDir: true },
}));
