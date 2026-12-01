// Apoio dos testes com banco: prepara o banco de testes, sobe a API e cria contas, lojas e sessões
// direto no banco, sem passar pelo Google.
import { randomUUID } from 'node:crypto';

import { criarApp } from '../src/app.js';
import { criarPool, migrar } from '../src/db.js';
import { NOME_DO_COOKIE, criarSessao } from '../src/sessao.js';

export const URL_DO_BANCO = process.env.TEST_DATABASE_URL;
export const MOTIVO_PARA_PULAR = 'defina TEST_DATABASE_URL em backend/.env para rodar os testes com banco';
// Endereço do sistema nos testes: é a Origin que os pedidos que mudam dados precisam trazer.
export const ORIGEM = 'http://localhost:3000';

// Apaga e recria o banco de testes. Só aceita banco terminado em _test.
export async function prepararBanco() {
  const nome = new URL(URL_DO_BANCO).pathname.slice(1);
  if (!nome.endsWith('_test')) {
    throw new Error(`Por segurança, os testes apagam o banco e só rodam num banco terminado em _test (recebido: ${nome}).`);
  }
  const pool = criarPool(URL_DO_BANCO);
  await pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrar(pool);
  return pool;
}

export async function subirApp(pool, opcoes = {}) {
  const app = criarApp({ pool, urlPublica: ORIGEM, ...opcoes });
  const servidor = await new Promise((pronto) => {
    const escutando = app.listen(0, '127.0.0.1', () => pronto(escutando));
  });
  return {
    base: `http://127.0.0.1:${servidor.address().port}/api`,
    fechar: () => new Promise((fim) => servidor.close(fim))
  };
}

// Chamadas à API como o navegador faria: com o cookie da sessão e, nos pedidos que mudam dados,
// com a Origin do sistema.
export function chamador(base, { cookie, origem = ORIGEM } = {}) {
  return async function chamar(metodo, caminho, corpo) {
    const cabecalhos = {};
    if (cookie) cabecalhos.cookie = cookie;
    if (metodo !== 'GET' && origem) cabecalhos.origin = origem;
    if (corpo !== undefined) cabecalhos['content-type'] = 'application/json';
    const resposta = await fetch(base + caminho, {
      method: metodo,
      headers: cabecalhos,
      body: corpo !== undefined ? JSON.stringify(corpo) : undefined,
      redirect: 'manual'
    });
    const tipo = resposta.headers.get('content-type') ?? '';
    return { status: resposta.status, corpo: tipo.includes('json') ? await resposta.json() : null, cabecalhos: resposta.headers };
  };
}

export async function criarConta(pool, { nome = 'Conta de teste', email } = {}) {
  const sub = `teste-${randomUUID()}`;
  const { rows } = await pool.query(
    'INSERT INTO contas (google_sub, email, nome) VALUES ($1, $2, $3) RETURNING *',
    [sub, email ?? `${sub}@exemplo.com`, nome]
  );
  return rows[0];
}

export async function criarLoja(pool, { nome, dona }) {
  const { rows } = await pool.query(
    `INSERT INTO lojas (dona_id, nome, whatsapp, email, cep, rua, numero, bairro, cidade, uf)
     VALUES ($1, $2, '11987654321', 'contato@exemplo.com', '01310100', 'Avenida Paulista', '1000', 'Bela Vista', 'São Paulo', 'SP')
     RETURNING *`,
    [dona, nome]
  );
  return rows[0];
}

// Conta, loja (ou nenhuma, com loja: null) e sessão de verdade; devolve o cabeçalho Cookie.
export async function criarSessaoDeTeste(pool, { nome = 'Dona de teste', loja = 'Loja de teste' } = {}) {
  const conta = await criarConta(pool, { nome });
  const dadosDaLoja = loja ? await criarLoja(pool, { nome: loja, dona: conta.id }) : null;
  const token = await criarSessao(pool, conta.id, new Date());
  return { conta, loja: dadosDaLoja, cookie: `${NOME_DO_COOKIE}=${token}` };
}