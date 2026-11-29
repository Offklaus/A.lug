// Sobe a API do A.lug.
import { criarApp } from './app.js';
import { criarPool } from './db.js';

if (!process.env.DATABASE_URL) {
  console.error('Defina DATABASE_URL no arquivo backend/.env (veja backend/.env.example).');
  process.exit(1);
}

const porta = Number(process.env.PORT) || 3000;
const pool = criarPool(process.env.DATABASE_URL);

criarApp({ pool }).listen(porta, () => {
  console.log(`A.lug rodando em http://localhost:${porta}`);
});
