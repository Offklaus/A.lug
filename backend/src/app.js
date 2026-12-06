// Monta a API. Recebe o pool do banco e a função que diz que dia é hoje (os testes fixam o dia).
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';

import { rotasDeAlugueis } from './rotas/alugueis.js';
import { rotasDaSessao, rotasDoLogin } from './rotas/auth.js';
import { rotasDeClientes } from './rotas/clientes.js';
import { LIMITE_DO_CADASTRO_DA_LOJA, rotasDaLoja, rotasDeLojas } from './rotas/lojas.js';
import { rotasDoPainel } from './rotas/painel.js';
import { LIMITE_DO_CADASTRO_DE_PECA, rotasDePecas } from './rotas/pecas.js';
import { carregarSessao, conferirOrigem, exigirLoja, exigirSessao } from './sessao.js';
import { ErroDeNegocio, hojeNaLoja } from './util.js';

// As telas são geradas pelo Vite (frontend: npm run build) e o backend publica o resultado.
const PASTA_DAS_TELAS = fileURLToPath(new URL('../../frontend/dist/', import.meta.url));
const PAGINA_DAS_TELAS = path.join(PASTA_DAS_TELAS, 'index.html');

// As telas só carregam arquivos do próprio sistema, as fontes do Google, a prévia local das fotos (blob:) e o
// Google Charts do gráfico do painel (o Google não deixa hospedar a biblioteca junto com o sistema). Do
// www.gstatic.com, só o caminho /charts/: o domínio inteiro hospeda outras bibliotecas do Google, que abririam brecha.
const GOOGLE_CHARTS = 'https://www.gstatic.com/charts/';
const POLITICA_DE_CONTEUDO = [
  "default-src 'self'",
  `script-src 'self' ${GOOGLE_CHARTS}`,
  `style-src 'self' https://fonts.googleapis.com ${GOOGLE_CHARTS}`,
  'font-src https://fonts.gstatic.com',
  "img-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'"
].join('; ');

// urlPublica: endereço pelo qual as pessoas abrem o sistema. Com https, o cookie vai com Secure.
// origensPermitidas: de onde podem vir os pedidos que mudam dados (por padrão, só a urlPublica).
// login: o provedor do Google (auth/google.js), ou null quando não está configurado; os testes passam um falso.
// emailDaPrimeiraLoja: quem entrar com esse e-mail assume a loja inicial.
export function criarApp({
  pool,
  hoje = () => hojeNaLoja(),
  agora = () => new Date(),
  urlPublica = 'http://localhost:3000',
  origensPermitidas,
  login = null,
  emailDaPrimeiraLoja = null
}) {
  const seguro = urlPublica.startsWith('https://');
  const origens = origensPermitidas ?? [new URL(urlPublica).origin];

  const app = express();
  app.disable('x-powered-by');
  app.use((req, res, proximo) => {
    res.set({ 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin', 'Content-Security-Policy': POLITICA_DE_CONTEUDO });
    proximo();
  });

  const contexto = { pool, hoje };

  // Sem dados da loja: serve para conferir se a API e o banco estão no ar.
  app.get('/api/saude', async (req, res) => {
    await pool.query('SELECT 1');
    res.json({ ok: true, hoje: hoje() });
  });

  // Daqui em diante, a API exige sessão e loja (princípios V e VI). A sessão é conferida antes de
  // ler o corpo, para ninguém sem login fazer o servidor ler um pedido grande.
  app.use('/api', conferirOrigem(origens), carregarSessao({ pool, agora, seguro }));
  // Entrar e sair não exigem sessão; GET /api/sessao exige, mas não exige loja.
  app.use('/api/auth', rotasDoLogin({ pool, agora, seguro, urlPublica, login, emailDaPrimeiraLoja }));
  app.use('/api/sessao', rotasDaSessao({ pool, seguro }));
  app.use('/api', exigirSessao);
  // Com sessão e ainda sem loja, só dá para cadastrar a loja. A logo vai junto, então o corpo é maior.
  app.post('/api/lojas', express.json({ limit: LIMITE_DO_CADASTRO_DA_LOJA }));
  app.use('/api/lojas', rotasDeLojas({ pool }));
  app.use('/api', exigirLoja);

  // Peça (cadastro e edição) leva as fotos junto e Minha loja leva a logo: só eles aceitam um corpo grande. O resto fica em 100 kb.
  app.post('/api/pecas', express.json({ limit: LIMITE_DO_CADASTRO_DE_PECA }));
  app.put('/api/pecas/:id', express.json({ limit: LIMITE_DO_CADASTRO_DE_PECA }));
  app.put('/api/loja', express.json({ limit: LIMITE_DO_CADASTRO_DA_LOJA }));
  app.use(express.json({ limit: '100kb' }));

  app.use('/api/loja', rotasDaLoja({ pool }));
  app.use('/api/pecas', rotasDePecas(contexto));
  app.use('/api/clientes', rotasDeClientes(contexto));
  app.use('/api/alugueis', rotasDeAlugueis(contexto));
  app.use('/api/painel', rotasDoPainel(contexto));
  app.use('/api', (req, res) => {
    res.status(404).json({ erro: { codigo: 'rota_inexistente', mensagem: 'Esse endereço não existe na API.' } });
  });

  // As telas (React) só mostram o que a API devolve. Os arquivos do build com hash no nome nunca mudam.
  app.use(express.static(PASTA_DAS_TELAS, {
    setHeaders: (res, caminho) => {
      if (caminho.includes(`${path.sep}assets${path.sep}`)) res.set('Cache-Control', 'public, max-age=31536000, immutable');
    }
  }));

  // /, /alugueis, /clientes...: sempre a mesma página; quem escolhe a tela é o React Router.
  // Endereços de arquivo (com extensão) que não existem continuam dando 404.
  app.use((req, res, proximo) => {
    if ((req.method !== 'GET' && req.method !== 'HEAD') || path.extname(req.path)) {
      proximo();
      return;
    }
    if (!existsSync(PAGINA_DAS_TELAS)) {
      res.status(503).type('txt').send(
        'As telas ainda não foram geradas. Rode "npm run build" dentro de frontend/ para publicá-las aqui, '
        + 'ou "npm run dev" dentro de frontend/ para abrir pelo Vite em http://localhost:5173.'
      );
      return;
    }
    res.set('Cache-Control', 'no-cache');
    res.sendFile(PAGINA_DAS_TELAS);
  });

  app.use((erro, req, res, _proximo) => {
    if (erro instanceof ErroDeNegocio) {
      res.status(erro.status).json({ erro: { codigo: erro.codigo, mensagem: erro.message, ...erro.detalhes } });
      return;
    }
    if (erro.type === 'entity.parse.failed') {
      res.status(400).json({ erro: { codigo: 'json_invalido', mensagem: 'O corpo da requisição não é um JSON válido.' } });
      return;
    }
    if (erro.type === 'entity.too.large') {
      res.status(413).json({ erro: { codigo: 'corpo_grande_demais', mensagem: 'A requisição passou do tamanho permitido.' } });
      return;
    }
    console.error(erro);
    res.status(500).json({ erro: { codigo: 'erro_interno', mensagem: 'Algo deu errado do nosso lado. Tente de novo em instantes.' } });
  });

  return app;
}
