// Sessão de login: o cookie leva um token aleatório; o banco guarda só o hash SHA-256 dele, a conta,
// o último uso e a expiração (7 dias sem uso). Sair apaga a sessão.
import { createHash, randomBytes } from 'node:crypto';

import { DIAS_SEM_USO_PARA_EXPIRAR, novaExpiracao, sessaoExpirada } from './regras/sessao.js';
import { ErroDeNegocio } from './util.js';

export const NOME_DO_COOKIE = 'alug_sessao';
const VALIDADE_DO_COOKIE_MS = DIAS_SEM_USO_PARA_EXPIRAR * 86_400_000;
// 32 bytes em base64url dão 43 caracteres; qualquer coisa muito maior nem vai ao banco.
const TAMANHO_MAXIMO_DO_TOKEN = 100;

export function hashDoToken(token) {
  return createHash('sha256').update(token).digest();
}

// Cria a sessão e devolve o token, que só existe no cookie. Aproveita para apagar as vencidas.
export async function criarSessao(executor, contaId, agora) {
  const token = randomBytes(32).toString('base64url');
  await executor.query('DELETE FROM sessoes WHERE expira_em <= $1', [agora]);
  await executor.query(
    'INSERT INTO sessoes (token_hash, conta_id, ultimo_uso, expira_em) VALUES ($1, $2, $3, $4)',
    [hashDoToken(token), contaId, agora, novaExpiracao(agora)]
  );
  return token;
}

export async function encerrarSessao(executor, token) {
  if (token) await executor.query('DELETE FROM sessoes WHERE token_hash = $1', [hashDoToken(token)]);
}

export function lerCookie(req, nome) {
  for (const parte of (req.headers.cookie ?? '').split(';')) {
    const igual = parte.indexOf('=');
    if (igual > 0 && parte.slice(0, igual).trim() === nome) return parte.slice(igual + 1).trim();
  }
  return null;
}

// HttpOnly: o JavaScript da página não lê o token. SameSite=Lax: outro site não manda o cookie
// num POST. Secure quando o sistema está em https (princípio V).
function opcoesDoCookie(seguro) {
  return { httpOnly: true, sameSite: 'lax', secure: seguro, path: '/' };
}

export function gravarCookieDaSessao(res, token, { seguro }) {
  res.cookie(NOME_DO_COOKIE, token, { ...opcoesDoCookie(seguro), maxAge: VALIDADE_DO_COOKIE_MS });
}

export function apagarCookieDaSessao(res, { seguro }) {
  res.clearCookie(NOME_DO_COOKIE, opcoesDoCookie(seguro));
}

// Lê o cookie e põe em req.sessao a conta e a loja dela (ou null). Cada uso renova a sessão e o
// cookie por mais 7 dias. Não barra nada: quem barra é exigirSessao/exigirLoja.
export function carregarSessao({ pool, agora, seguro }) {
  return async (req, res, proximo) => {
    req.sessao = null;
    const token = lerCookie(req, NOME_DO_COOKIE);
    if (!token || token.length > TAMANHO_MAXIMO_DO_TOKEN) {
      proximo();
      return;
    }
    const { rows } = await pool.query(
      `SELECT s.id, s.expira_em, c.id AS conta_id, c.nome AS conta_nome, c.email AS conta_email,
              l.id AS loja_id, l.nome AS loja_nome, (l.logo IS NOT NULL) AS loja_tem_logo, l.alterada_em AS loja_alterada_em
         FROM sessoes s
         JOIN contas c ON c.id = s.conta_id
         LEFT JOIN lojas l ON l.dona_id = c.id
        WHERE s.token_hash = $1`,
      [hashDoToken(token)]
    );
    const [linha] = rows;
    const momento = agora();
    if (!linha || sessaoExpirada({ expiraEm: linha.expira_em }, momento)) {
      if (linha) await pool.query('DELETE FROM sessoes WHERE id = $1', [linha.id]);
      apagarCookieDaSessao(res, { seguro });
      proximo();
      return;
    }
    await pool.query('UPDATE sessoes SET ultimo_uso = $2, expira_em = $3 WHERE id = $1', [linha.id, momento, novaExpiracao(momento)]);
    gravarCookieDaSessao(res, token, { seguro });
    req.sessao = {
      id: linha.id,
      conta: { id: linha.conta_id, nome: linha.conta_nome, email: linha.conta_email },
      loja: linha.loja_id ? { id: linha.loja_id, nome: linha.loja_nome, temLogo: linha.loja_tem_logo, alteradaEm: linha.loja_alterada_em } : null
    };
    proximo();
  };
}

export function exigirSessao(req, res, proximo) {
  if (!req.sessao) throw new ErroDeNegocio(401, 'sem_sessao', 'Entre com a sua conta para continuar.');
  proximo();
}

export function exigirLoja(req, res, proximo) {
  if (!req.sessao.loja) throw new ErroDeNegocio(403, 'sem_loja', 'Cadastre a sua loja para continuar.');
  proximo();
}

// Pedidos que mudam dados precisam vir das telas do próprio sistema: o navegador sempre manda a
// Origin nesses pedidos, e outro site não consegue fingir uma.
const METODOS_QUE_SO_LEEM = new Set(['GET', 'HEAD', 'OPTIONS']);

export function conferirOrigem(origensPermitidas) {
  const permitidas = new Set(origensPermitidas);
  return (req, res, proximo) => {
    if (!METODOS_QUE_SO_LEEM.has(req.method) && !permitidas.has(req.get('origin'))) {
      throw new ErroDeNegocio(403, 'origem_invalida', 'Pedido recusado: ele não veio das telas do A.lug.');
    }
    proximo();
  };
}