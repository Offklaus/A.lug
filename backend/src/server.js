// Sobe a API do A.lug.
import { criarApp } from './app.js';
import { provedorGoogle } from './auth/google.js';
import { conferirPapelDaApi, criarPool } from './db.js';

function parar(mensagem) {
  console.error(mensagem);
  process.exit(1);
}

if (!process.env.DATABASE_URL) parar('Defina DATABASE_URL no arquivo backend/.env (veja backend/.env.example).');

const porta = Number(process.env.PORT) || 3000;
// Por padrão a API só atende este computador. Aberta para a rede, ela exige HTTPS na frente
// (URL_PUBLICA com https): sem isso, o cookie da sessão viajaria sem proteção (princípio V).
const host = process.env.HOST || '127.0.0.1';
const urlPublica = process.env.URL_PUBLICA || `http://localhost:${porta}`;
const soEsteComputador = ['127.0.0.1', 'localhost', '::1'].includes(host);
if (!soEsteComputador && !urlPublica.startsWith('https://')) {
  parar(`HOST=${host} abre a API para a rede, e isso só é permitido com HTTPS: defina URL_PUBLICA com https:// (veja backend/.env.example).`);
}

// Em desenvolvimento (sem https), as telas também podem vir do Vite (npm run dev e npm run preview
// no frontend), que repassa /api para cá com a Origin dele.
const origensPermitidas = [new URL(urlPublica).origin];
if (!urlPublica.startsWith('https://')) origensPermitidas.push('http://localhost:5173', 'http://localhost:4173');

const pool = criarPool(process.env.DATABASE_URL);
try {
  await conferirPapelDaApi(pool);
} catch (erro) {
  parar(erro.message);
}

// Login com Google: as credenciais de um cliente OAuth do tipo "Aplicativo da Web". Sem elas, a API
// sobe, mas ninguém consegue entrar.
const { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET } = process.env;
const login = GOOGLE_CLIENT_ID && GOOGLE_CLIENT_SECRET
  ? provedorGoogle({ clientId: GOOGLE_CLIENT_ID, clientSecret: GOOGLE_CLIENT_SECRET, urlDeRetorno: new URL('/api/auth/google/retorno', urlPublica).href })
  : null;
if (!login) console.warn('Login com Google desligado: defina GOOGLE_CLIENT_ID e GOOGLE_CLIENT_SECRET no backend/.env (veja backend/.env.example).');

criarApp({ pool, urlPublica, origensPermitidas, login, emailDaPrimeiraLoja: process.env.EMAIL_DA_PRIMEIRA_LOJA }).listen(porta, host, () => {
  const endereco = soEsteComputador ? 'localhost' : host;
  console.log(`A.lug rodando em http://${endereco}:${porta}`);
});