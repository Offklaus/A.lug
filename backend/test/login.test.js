// Login com Google, sessão, cadastro da loja e Sair. O Google aqui é falso: os testes não saem
// para a internet. Só rodam com TEST_DATABASE_URL definido, e apagam esse banco a cada execução.
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';

import { comLoja } from '../src/db.js';
import { MOTIVO_PARA_PULAR, URL_DO_BANCO, chamador, prepararBanco, subirApp } from './apoio.js';

const EMAIL_DA_PRIMEIRA_LOJA = 'dona@exemplo.com';
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(10)]).toString('base64');
const DADOS_DA_LOJA = {
  nome: 'Ateliê Malva',
  whatsapp: '(11) 98765-4321',
  email: 'contato@ateliemalva.com.br',
  cep: '01310-100',
  rua: 'Avenida Paulista',
  numero: '1000',
  bairro: 'Bela Vista',
  cidade: 'São Paulo',
  uf: 'SP'
};

// Faz o papel do Google: cada código de autorização devolve o perfil cadastrado para ele.
function googleFalso() {
  const perfis = new Map();
  return {
    perfis,
    async inicio() {
      return { url: 'https://contas.google.test/autorizar?state=estado-1', segredo: { estado: 'estado-1', verificador: 'v', nonce: 'n' } };
    },
    async retorno(urlAtual, segredo) {
      if (urlAtual.searchParams.get('state') !== segredo.estado) throw new Error('o state não confere');
      const perfil = perfis.get(urlAtual.searchParams.get('code'));
      if (!perfil) throw new Error('código de autorização inválido');
      return perfil;
    }
  };
}

function cookieDa(resposta, nome) {
  const linha = resposta.headers.getSetCookie().find((texto) => texto.startsWith(`${nome}=`));
  return linha ? { valor: linha.split(';')[0], linha } : null;
}

describe('login, sessão e cadastro da loja', { skip: URL_DO_BANCO ? false : MOTIVO_PARA_PULAR }, () => {
  let pool;
  let api;
  let base;
  const google = googleFalso();

  before(async () => {
    pool = await prepararBanco();
    api = await subirApp(pool, { login: google, emailDaPrimeiraLoja: EMAIL_DA_PRIMEIRA_LOJA });
    base = api.base;
  });

  after(async () => {
    if (api) await api.fechar();
    if (pool) await pool.end();
  });

  // O caminho do navegador: /api/auth/google leva ao Google, que volta para o retorno com o código.
  async function entrarComGoogle(perfil, { codigo = `codigo-${perfil?.sub}`, comCookieDoLogin = true } = {}) {
    if (perfil) google.perfis.set(codigo, perfil);
    const inicio = await fetch(`${base}/auth/google`, { redirect: 'manual' });
    assert.equal(inicio.status, 302);
    assert.equal(inicio.headers.get('location'), 'https://contas.google.test/autorizar?state=estado-1');
    const doLogin = cookieDa(inicio, 'alug_login');
    assert.match(doLogin.linha, /HttpOnly/i);

    const retorno = await fetch(`${base}/auth/google/retorno?code=${codigo}&state=estado-1`, {
      redirect: 'manual',
      headers: comCookieDoLogin ? { cookie: doLogin.valor } : {}
    });
    const sessao = cookieDa(retorno, 'alug_sessao');
    return { status: retorno.status, destino: retorno.headers.get('location'), cookie: sessao?.valor ?? null, linha: sessao?.linha ?? null };
  }

  test('conta nova entra e vai para o cadastro da loja, com a sessão já valendo', async () => {
    const login = await entrarComGoogle({ sub: 'g-joana', email: 'joana@exemplo.com', emailVerificado: true, nome: 'Joana Prado' });
    assert.deepEqual([login.status, login.destino], [302, '/nova-loja']);
    assert.match(login.linha, /HttpOnly/i);
    assert.match(login.linha, /SameSite=Lax/i);

    const chamar = chamador(base, { cookie: login.cookie });
    const sessao = await chamar('GET', '/sessao');
    assert.equal(sessao.status, 200);
    assert.deepEqual(sessao.corpo, { conta: { nome: 'Joana Prado', email: 'joana@exemplo.com', iniciais: 'JP' }, loja: null });

    const acervo = await chamar('GET', '/pecas');
    assert.deepEqual([acervo.status, acervo.corpo.erro.codigo], [403, 'sem_loja']);
  });

  test('cadastra a loja: depois disso a sessão mostra a loja e o acervo começa vazio', async () => {
    const login = await entrarComGoogle({ sub: 'g-joana', email: 'joana@exemplo.com', emailVerificado: true, nome: 'Joana Prado' });
    const chamar = chamador(base, { cookie: login.cookie });

    const criada = await chamar('POST', '/lojas', { ...DADOS_DA_LOJA, logo: { conteudo: PNG } });
    assert.equal(criada.status, 201);
    assert.equal(criada.corpo.mensagem, 'Loja cadastrada. Agora é só cadastrar as roupas.');

    const sessao = await chamar('GET', '/sessao');
    const { logo, ...semLogo } = sessao.corpo.loja;
    assert.deepEqual(semLogo, { nome: 'Ateliê Malva', iniciais: 'AM', temLogo: true });
    assert.match(logo, /^\/api\/loja\/logo\?v=\d+$/);

    const acervo = await chamar('GET', '/pecas');
    assert.deepEqual([acervo.status, acervo.corpo.resumo.total], [200, 0]);
  });

  test('a mesma conta não cadastra uma segunda loja', async () => {
    const login = await entrarComGoogle({ sub: 'g-joana', email: 'joana@exemplo.com', emailVerificado: true, nome: 'Joana Prado' });
    const segunda = await chamador(base, { cookie: login.cookie })('POST', '/lojas', { ...DADOS_DA_LOJA, nome: 'Outra loja' });
    assert.deepEqual([segunda.status, segunda.corpo.erro.codigo], [409, 'conta_ja_tem_loja']);
  });

  test('dados inválidos no cadastro da loja voltam com o erro de cada campo, sem gravar nada', async () => {
    const login = await entrarComGoogle({ sub: 'g-rafael', email: 'rafael@exemplo.com', emailVerificado: true, nome: 'Rafael Duarte' });
    const chamar = chamador(base, { cookie: login.cookie });
    const { status, corpo } = await chamar('POST', '/lojas', { ...DADOS_DA_LOJA, nome: '', uf: 'XX' });
    assert.equal(status, 422);
    assert.deepEqual(Object.keys(corpo.erro.campos).sort(), ['nome', 'uf']);
    assert.equal((await chamar('GET', '/sessao')).corpo.loja, null);
  });

  test('quem já tem loja entra direto no acervo, e o nome da conta acompanha o Google', async () => {
    const login = await entrarComGoogle({ sub: 'g-joana', email: 'joana@exemplo.com', emailVerificado: true, nome: 'Joana P. Prado' });
    assert.deepEqual([login.status, login.destino], [302, '/']);
    const sessao = await chamador(base, { cookie: login.cookie })('GET', '/sessao');
    assert.equal(sessao.corpo.conta.nome, 'Joana P. Prado');
  });

  test('quem entra com o e-mail da primeira loja assume a loja inicial, com os dados de antes', async () => {
    await comLoja(pool, 1, (db) => db.query(
      "INSERT INTO pecas (nome, categoria, tamanho, valor_diaria_centavos) VALUES ('Vestido de antes', 'Vestido', 'M', 10000)"
    ));
    const login = await entrarComGoogle({ sub: 'g-dona', email: 'Dona@Exemplo.com', emailVerificado: true, nome: 'Dona da Loja' });
    assert.deepEqual([login.status, login.destino], [302, '/']);

    const chamar = chamador(base, { cookie: login.cookie });
    assert.equal((await chamar('GET', '/sessao')).corpo.loja.nome, 'Loja inicial');
    assert.deepEqual((await chamar('GET', '/pecas')).corpo.pecas.map((peca) => peca.nome), ['Vestido de antes']);

    // A loja inicial já tem dona: outra conta com o mesmo e-mail vai cadastrar a própria loja.
    const outra = await entrarComGoogle({ sub: 'g-outra', email: EMAIL_DA_PRIMEIRA_LOJA, emailVerificado: true, nome: 'Outra Pessoa' });
    assert.equal(outra.destino, '/nova-loja');
  });

  test('login que falha, sem o cookie do início ou com e-mail não verificado volta para Entrar, sem sessão', async (t) => {
    const avisos = t.mock.method(console, 'warn', () => {});
    const tentativas = [
      await entrarComGoogle(null, { codigo: 'codigo-que-nao-existe' }),
      await entrarComGoogle({ sub: 'g-sem-cookie', email: 'a@exemplo.com', emailVerificado: true, nome: 'A' }, { comCookieDoLogin: false }),
      await entrarComGoogle({ sub: 'g-nao-verificado', email: 'b@exemplo.com', emailVerificado: false, nome: 'B' })
    ];
    for (const tentativa of tentativas) {
      assert.deepEqual([tentativa.status, tentativa.destino, tentativa.cookie], [302, '/entrar?erro=1', null]);
    }
    assert.equal(avisos.mock.callCount(), 3, 'cada recusa fica no log');
    const { rows } = await pool.query("SELECT count(*) AS total FROM contas WHERE google_sub IN ('g-sem-cookie', 'g-nao-verificado')");
    assert.equal(rows[0].total, 0, 'nenhuma conta criada');
  });

  test('sem o login do Google configurado, Entrar volta com o aviso de erro', async (t) => {
    t.mock.method(console, 'error', () => {});
    const semGoogle = await subirApp(pool, { login: null });
    try {
      const resposta = await fetch(`${semGoogle.base}/auth/google`, { redirect: 'manual' });
      assert.deepEqual([resposta.status, resposta.headers.get('location')], [302, '/entrar?erro=1']);
    } finally {
      await semGoogle.fechar();
    }
  });

  test('Sair encerra a sessão: o cookie antigo deixa de valer', async () => {
    const login = await entrarComGoogle({ sub: 'g-joana', email: 'joana@exemplo.com', emailVerificado: true, nome: 'Joana Prado' });
    const chamar = chamador(base, { cookie: login.cookie });
    const saida = await chamar('POST', '/sessao/sair');
    assert.equal(saida.status, 204);
    assert.match(saida.cabecalhos.getSetCookie().join(), /alug_sessao=;/);

    const depois = await chamar('GET', '/sessao');
    assert.deepEqual([depois.status, depois.corpo.erro.codigo], [401, 'sem_sessao']);
    // Sair de novo, já sem sessão, não é erro.
    assert.equal((await chamar('POST', '/sessao/sair')).status, 204);
  });

  test('Minha loja traz os dados prontos para a tela e para o formulário, e a logo da loja', async () => {
    const login = await entrarComGoogle({ sub: 'g-joana', email: 'joana@exemplo.com', emailVerificado: true, nome: 'Joana Prado' });
    const chamar = chamador(base, { cookie: login.cookie });
    const { status, corpo } = await chamar('GET', '/loja');
    assert.equal(status, 200);
    assert.deepEqual([corpo.loja.nome, corpo.loja.iniciais], ['Ateliê Malva', 'AM']);
    assert.match(corpo.loja.logo, /^\/api\/loja\/logo\?v=\d+$/);
    assert.match(corpo.loja.desde, /^Na A\.lug desde \S+ de \d{4}$/);
    assert.deepEqual(corpo.conta, { nome: 'Joana Prado', email: 'joana@exemplo.com', iniciais: 'JP' });
    assert.deepEqual(corpo.formulario, {
      nome: 'Ateliê Malva', razaoSocial: '', documento: '', whatsapp: '(11) 98765-4321', email: 'contato@ateliemalva.com.br',
      instagram: '', cep: '01310-100', rua: 'Avenida Paulista', numero: '1000', complemento: '', bairro: 'Bela Vista', cidade: 'São Paulo', uf: 'SP'
    });
    assert.equal(corpo.documento, null);

    const imagem = await fetch(new URL(corpo.loja.logo, base), { headers: { cookie: login.cookie } });
    assert.equal(imagem.headers.get('content-type'), 'image/png');
    assert.deepEqual(Buffer.from(await imagem.arrayBuffer()), Buffer.from(PNG, 'base64'));
  });

  test('salva os dados da loja; sem o campo documento, o CPF guardado continua, sempre mascarado', async () => {
    const login = await entrarComGoogle({ sub: 'g-joana', email: 'joana@exemplo.com', emailVerificado: true, nome: 'Joana Prado' });
    const chamar = chamador(base, { cookie: login.cookie });
    const { corpo: antes } = await chamar('GET', '/loja');

    const salvo = await chamar('PUT', '/loja', { ...antes.formulario, whatsapp: '(11) 91234-5678', documento: '111.444.777-35' });
    assert.deepEqual([salvo.status, salvo.corpo.mensagem], [200, 'Dados da loja salvos.']);

    const { documento: _semDocumento, ...semDocumento } = (await chamar('GET', '/loja')).corpo.formulario;
    assert.equal((await chamar('PUT', '/loja', { ...semDocumento, nome: 'Ateliê Malva Rosa' })).status, 200);

    const { corpo: depois } = await chamar('GET', '/loja');
    assert.deepEqual([depois.formulario.whatsapp, depois.formulario.nome, depois.formulario.documento], ['(11) 91234-5678', 'Ateliê Malva Rosa', '']);
    assert.deepEqual(depois.documento, { texto: 'CPF •••.444.777-••', mascarado: true });
    assert.ok(depois.loja.logo, 'sem o campo logo, a logo continua');
    assert.ok(!JSON.stringify(depois).includes('11144477735') && !JSON.stringify(depois).includes('444.777-35'), 'o CPF não sai inteiro');
    assert.equal((await chamar('GET', '/sessao')).corpo.loja.nome, 'Ateliê Malva Rosa');
  });

  test('tirar a logo: a loja fica sem logo e o endereço dela dá 404; dados inválidos voltam 422 sem mudar nada', async () => {
    const login = await entrarComGoogle({ sub: 'g-joana', email: 'joana@exemplo.com', emailVerificado: true, nome: 'Joana Prado' });
    const chamar = chamador(base, { cookie: login.cookie });
    const { corpo: antes } = await chamar('GET', '/loja');

    assert.equal((await chamar('PUT', '/loja', { ...antes.formulario, logo: null })).status, 200);
    const { corpo: semLogo } = await chamar('GET', '/loja');
    assert.equal(semLogo.loja.logo, null);
    assert.equal((await chamar('GET', '/sessao')).corpo.loja.temLogo, false);
    assert.equal((await fetch(`${base}/loja/logo`, { headers: { cookie: login.cookie } })).status, 404);

    const invalido = await chamar('PUT', '/loja', { ...semLogo.formulario, uf: 'XX', logo: { conteudo: Buffer.from('%PDF').toString('base64') } });
    assert.equal(invalido.status, 422);
    assert.deepEqual(Object.keys(invalido.corpo.erro.campos).sort(), ['logo', 'uf']);
    assert.equal((await chamar('GET', '/loja')).corpo.formulario.uf, 'SP');
  });

  test('conta sem loja não abre Minha loja', async () => {
    const login = await entrarComGoogle({ sub: 'g-sem-loja', email: 'sem.loja@exemplo.com', emailVerificado: true, nome: 'Sem Loja' });
    const { status, corpo } = await chamador(base, { cookie: login.cookie })('GET', '/loja');
    assert.deepEqual([status, corpo.erro.codigo], [403, 'sem_loja']);
  });
});