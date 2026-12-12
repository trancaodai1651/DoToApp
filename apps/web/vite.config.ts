import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

export default defineConfig(({ mode }) => ({
  root:fileURLToPath(new URL('.',import.meta.url)),
  base:'/',
  define:{ __DOTO_DESKTOP_BUILD__: JSON.stringify(mode==='desktop') },
  build:{ outDir:mode==='desktop'?'../../dist/desktop':'../../dist/web', emptyOutDir:true },
  server:{ host:'127.0.0.1',port:5173,strictPort:true,proxy:{ '/api':'http://127.0.0.1:4300' } },
}));
