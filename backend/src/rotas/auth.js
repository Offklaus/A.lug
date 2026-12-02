// Rotas do login e da sessão: /api/auth (Google) e /api/sessao.
import { Router } from 'express';

import { LOJA_INICIAL, transacao } from '../db.js';
import { iniciais } from '../regras/clientes.js';
import { assumeLojaInicial, destinoDepoisDoLogin } from '../regras/lojas.js';
import { urlDaLogo } from './lojas.js';
import { NOME_DO_COOKIE, apagarCookieDaSessao, criarSessao, encerrarSessao, exigirSessao, gravarCookieDaSessao, lerCookie } from '../sessao.js';

// Guarda o state, o nonce e o verificador do PKCE entre a ida ao Google e a volta. Só vale 10 minutos
// e só vai para /api/auth. SameSite=Lax: o navegador manda o cookie na volta do Google (um GET).
const COOKIE_DO_LOGIN = 'alug_login';
const VALIDADE_DO_LOGIN_MS = 10 * 60 * 1000;
const FALHOU = '/entrar?erro=1';

function opcoesDoCookieDoLogin(seguro) {
  return { httpOnly: true, sameSite: 'lax', secure: seguro, path: '/api/auth' };
}

function lerSegredo(req) {
  const valor = lerCookie(req, COOKIE_DO_LOGIN);
  if (!valor) return null;
  try {
    const segredo = JSON.parse(Buffer.from(valor, 'base64url').toString('utf8'));
    return typeof segredo?.estado === 'string' && typeof segredo?.verificador === 'string' && typeof segredo?.nonce === 'string' ? segredo : null;
  } catch {
    return null;
  }
}

// Cria ou atualiza a conta pelo identificador do Google, entrega a loja inicial a quem tem o e-mail
// configurado (se ela ainda não tem dona) e abre a sessão. Tudo numa transação.
async function entrar(pool, perfil, { agora, emailDaPrimeiraLoja }) {
  return transacao(pool, async (db) => {
    const { rows: [conta] } = await db.query(
      `INSERT INTO contas (google_sub, email, nome, foto_url) VALUES ($1, $2, $3, $4)
       ON CONFLICT (google_sub) DO UPDATE SET email = EXCLUDED.email, nome = EXCLUDED.nome, foto_url = EXCLUDED.foto_url
       RETURNING id, email`,
      [perfil.sub, perfil.email, perfil.nome, perfil.foto]
    );
    if (assumeLojaInicial({ email: conta.email, emailDaPrimeiraLoja })) {
      await db.query(
        `UPDATE lojas SET dona_id = $1, alterada_em = now()
          WHERE id = $2 AND dona_id IS NULL AND NOT EXISTS (SELECT 1 FROM lojas WHERE dona_id = $1)`,
        [conta.id, LOJA_INICIAL]
      );
    }
    const { rows: lojas } = await db.query('SELECT id FROM lojas WHERE dona_id = $1', [conta.id]);
    const token = await criarSessao(db, conta.id, agora);
    return { token, destino: destinoDepoisDoLogin({ conta, loja: lojas[0] ?? null }) };
  });
}

export function rotasDoLogin({ pool, agora, seguro, urlPublica, login, emailDaPrimeiraLoja }) {
  const rotas = Router();

  rotas.get('/google', async (req, res) => {
    if (!login) {
      console.error('Login com Google desligado: defina GOOGLE_CLIENT_ID e GOOGLE_CLIENT_SECRET no backend/.env.');
      res.redirect(302, FALHOU);
      return;
    }
    const { url, segredo } = await login.inicio();
    res.cookie(COOKIE_DO_LOGIN, Buffer.from(JSON.stringify(segredo)).toString('base64url'), {
      ...opcoesDoCookieDoLogin(seguro),
      maxAge: VALIDADE_DO_LOGIN_MS
    });
    res.redirect(302, url);
  });

  // Volta do Google. Qualquer falha (código inválido, state diferente, cookie vencido, e-mail não
  // verificado, a pessoa cancelou) leva para Entrar com o aviso, sem criar conta nem sessão.
  rotas.get('/google/retorno', async (req, res) => {
    const segredo = lerSegredo(req);
    res.clearCookie(COOKIE_DO_LOGIN, opcoesDoCookieDoLogin(seguro));
    let perfil;
    try {
      if (!login) throw new Error('login com Google desligado');
      if (!segredo) throw new Error('a volta do Google chegou sem o cookie do início');
      perfil = await login.retorno(new URL(req.originalUrl, urlPublica), segredo);
      if (!perfil.emailVerificado) throw new Error('o Google não confirmou o e-mail da conta');
    } catch (erro) {
      console.warn(`Login com Google recusado: ${erro.message}`);
      res.redirect(302, FALHOU);
      return;
    }
    const { token, destino } = await entrar(pool, perfil, { agora: agora(), emailDaPrimeiraLoja });
    gravarCookieDaSessao(res, token, { seguro });
    res.redirect(302, destino);
  });

  return rotas;
}

export function rotasDaSessao({ pool, seguro }) {
  const rotas = Router();

  // Sair apaga a sessão do banco e o cookie. Sem sessão, não há o que fazer, e não é erro.
  rotas.post('/sair', async (req, res) => {
    await encerrarSessao(pool, lerCookie(req, NOME_DO_COOKIE));
    res.removeHeader('Set-Cookie');
    apagarCookieDaSessao(res, { seguro });
    res.status(204).end();
  });

  // Quem está entrando: a conta e a loja dela (null enquanto não cadastrou a loja).
  rotas.get('/', exigirSessao, (req, res) => {
    const { conta, loja } = req.sessao;
    res.json({
      conta: { nome: conta.nome, email: conta.email, iniciais: iniciais(conta.nome) },
      loja: loja && { nome: loja.nome, iniciais: iniciais(loja.nome), temLogo: loja.temLogo, logo: loja.temLogo ? urlDaLogo(loja.alteradaEm) : null }
    });
  });

  return rotas;
}