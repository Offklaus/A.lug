// Vite serve as telas durante o desenvolvimento e gera o build que o backend publica.
// As telas só mostram o que a API devolve: nenhuma regra de negócio mora aqui.
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

// Uma página HTML por tela.
const PAGINAS = ['index', 'cadastrar-roupa', 'novo-aluguel', 'clientes', 'alugueis'];

// Em desenvolvimento, as chamadas para /api vão para a API Express (backend: npm run dev).
const API = 'http://localhost:3000';

const caminho = (arquivo) => fileURLToPath(new URL(arquivo, import.meta.url));

export default defineConfig({
  root: caminho('.'),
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
    emptyOutDir: true,
    rolldownOptions: {
      input: Object.fromEntries(PAGINAS.map((pagina) => [pagina, caminho(`./${pagina}.html`)]))
    }
  }
});
