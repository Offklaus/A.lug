// Vite serve as telas em React durante o desenvolvimento e gera o build que o backend publica.
// As telas só mostram o que a API devolve: nenhuma regra de negócio mora aqui.
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Em desenvolvimento, as chamadas para /api vão para a API Express (backend: npm run dev),
// que por padrão só escuta em 127.0.0.1. O endereço é fixo para não depender de "localhost" virar ::1.
const API = 'http://127.0.0.1:3000';

export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  plugins: [react()],
  server: {
    port: 5173,
    strictPort: true,
    proxy: { '/api': API }
  },
  preview: {
    port: 4173,
    strictPort: true,
    proxy: { '/api': API }
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true
  }
});
