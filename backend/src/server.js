// Sobe a API do A.lug.
import { criarApp } from './app.js';
import { criarPool } from './db.js';

if (!process.env.DATABASE_URL) {
  console.error('Defina DATABASE_URL no arquivo backend/.env (veja backend/.env.example).');
  process.exit(1);
}

const porta = Number(process.env.PORT) || 3000;
// Por padrão a API só atende este computador: ainda não há login, então abrir para a rede
// (HOST=0.0.0.0) deixaria qualquer um no mesmo Wi-Fi ver os clientes e mexer nos aluguéis.
const host = process.env.HOST || '127.0.0.1';
const pool = criarPool(process.env.DATABASE_URL);

criarApp({ pool }).listen(porta, host, () => {
  const endereco = host === '127.0.0.1' ? 'localhost' : host;
  console.log(`A.lug rodando em http://${endereco}:${porta}`);
});
