// Separação entre lojas. Só rodam com TEST_DATABASE_URL definido, e apagam esse banco a cada execução.
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';

import { comLoja } from '../src/db.js';
import { MOTIVO_PARA_PULAR, URL_DO_BANCO, chamador, criarConta, criarLoja, criarSessaoDeTeste, prepararBanco, subirApp } from './apoio.js';

const PULAR = URL_DO_BANCO ? false : MOTIVO_PARA_PULAR;
const TABELAS = ['pecas', 'pecas_fotos', 'clientes', 'alugueis'];
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const CPF = '11144477735';
const HOJE = '2026-12-01';

// Uma peça com foto, um cliente e um aluguel, todos na loja configurada pela transação.
function povoar(pool, lojaId, nome) {
  return comLoja(pool, lojaId, async (db) => {
    const { rows: [peca] } = await db.query(
      "INSERT INTO pecas (nome, categoria, tamanho, valor_diaria_centavos) VALUES ($1, 'Vestido', 'M', 10000) RETURNING id",
      [`Vestido ${nome}`]
    );
    await db.query(
      "INSERT INTO pecas_fotos (peca_id, ordem, tipo, conteudo, tamanho_bytes) VALUES ($1, 1, 'image/jpeg', $2, $3)",
      [peca.id, JPEG, JPEG.length]
    );
    const { rows: [cliente] } = await db.query(
      "INSERT INTO clientes (nome, cpf, telefone) VALUES ($1, $2, '11987654321') RETURNING id",
      [`Cliente ${nome}`, CPF]
    );
    const { rows: [aluguel] } = await db.query(
      `INSERT INTO alugueis (peca_id, cliente_id, data_retirada, data_devolucao, valor_diaria_centavos, valor_total_centavos)
       VALUES ($1, $2, '2026-12-10', '2026-12-12', 10000, 30000) RETURNING id`,
      [peca.id, cliente.id]
    );
    return { pecaId: peca.id, clienteId: cliente.id, aluguelId: aluguel.id };
  });
}

async function codigoDoErro(promessa) {
  try {
    await promessa;
  } catch (erro) {
    return erro.code;
  }
  return assert.fail('esperava o banco recusar');
}

describe('isolamento entre lojas no banco (RLS)', { skip: PULAR }, () => {
  let pool;
  let lojaA;
  let lojaB;
  let dadosA;
  let dadosB;

  before(async () => {
    pool = await prepararBanco();
    lojaA = await criarLoja(pool, { nome: 'Loja A', dona: (await criarConta(pool)).id });
    lojaB = await criarLoja(pool, { nome: 'Loja B', dona: (await criarConta(pool)).id });
    dadosA = await povoar(pool, lojaA.id, 'A');
    // O mesmo CPF entra nas duas lojas: o CPF é único por loja, não no sistema inteiro.
    dadosB = await povoar(pool, lojaB.id, 'B');
  });

  after(async () => {
    if (pool) await pool.end();
  });

  test('com a loja configurada, cada tabela mostra só as linhas dessa loja', async () => {
    for (const loja of [lojaA, lojaB]) {
      for (const tabela of TABELAS) {
        const { rows } = await comLoja(pool, loja.id, (db) => db.query(`SELECT loja_id FROM ${tabela}`));
        assert.deepEqual(rows.map((linha) => linha.loja_id), [loja.id], `${tabela} na ${loja.nome}`);
      }
    }
  });

  test('sem loja configurada, nenhuma linha aparece (falha fechada)', async () => {
    for (const tabela of TABELAS) {
      const { rows } = await pool.query(`SELECT count(*) AS total FROM ${tabela}`);
      assert.equal(rows[0].total, 0, tabela);
    }
  });

  test('não grava linha com o loja_id de outra loja, nem move uma linha para outra loja', async () => {
    const inserir = comLoja(pool, lojaA.id, (db) => db.query(
      "INSERT INTO pecas (nome, categoria, tamanho, valor_diaria_centavos, loja_id) VALUES ('Intrusa', 'Vestido', 'M', 10000, $1)",
      [lojaB.id]
    ));
    assert.equal(await codigoDoErro(inserir), '42501');

    const mover = comLoja(pool, lojaA.id, (db) => db.query('UPDATE pecas SET loja_id = $1 WHERE id = $2', [lojaB.id, dadosA.pecaId]));
    assert.equal(await codigoDoErro(mover), '42501');
  });

  test('não muda nem apaga linhas de outra loja', async () => {
    const mudadas = await comLoja(pool, lojaA.id, (db) => db.query("UPDATE pecas SET nome = 'Trocado' WHERE id = $1", [dadosB.pecaId]));
    const apagadas = await comLoja(pool, lojaA.id, (db) => db.query('DELETE FROM alugueis WHERE id = $1', [dadosB.aluguelId]));
    assert.deepEqual([mudadas.rowCount, apagadas.rowCount], [0, 0]);

    const { rows } = await comLoja(pool, lojaB.id, (db) => db.query(
      'SELECT p.nome, (SELECT count(*) FROM alugueis) AS alugueis FROM pecas p WHERE p.id = $1',
      [dadosB.pecaId]
    ));
    assert.deepEqual(rows[0], { nome: 'Vestido B', alugueis: 1 });
  });

  test('aluguel ou foto com peça ou cliente de outra loja é recusado pelo banco', async () => {
    const aluguelMisturado = comLoja(pool, lojaA.id, (db) => db.query(
      `INSERT INTO alugueis (peca_id, cliente_id, data_retirada, data_devolucao, valor_diaria_centavos, valor_total_centavos)
       VALUES ($1, $2, '2026-12-20', '2026-12-21', 10000, 20000)`,
      [dadosA.pecaId, dadosB.clienteId]
    ));
    assert.equal(await codigoDoErro(aluguelMisturado), '23503');

    const fotoNaPecaDeOutra = comLoja(pool, lojaA.id, (db) => db.query(
      "INSERT INTO pecas_fotos (peca_id, ordem, tipo, conteudo, tamanho_bytes) VALUES ($1, 2, 'image/jpeg', $2, $3)",
      [dadosB.pecaId, JPEG, JPEG.length]
    ));
    assert.equal(await codigoDoErro(fotoNaPecaDeOutra), '23503');
  });

  test('o mesmo CPF existe nas duas lojas, mas não duas vezes na mesma', async () => {
    const repetido = comLoja(pool, lojaA.id, (db) => db.query(
      "INSERT INTO clientes (nome, cpf, telefone) VALUES ('Outra pessoa', $1, '11987654321')",
      [CPF]
    ));
    assert.equal(await codigoDoErro(repetido), '23505');
  });
});

// A mesma separação vista de fora: duas lojas usando a API ao mesmo tempo.
describe('isolamento entre lojas pela API', { skip: PULAR }, () => {
  let pool;
  let api;
  let lojaA;
  let lojaB;
  let cookies;
  let daLojaA;

  before(async () => {
    pool = await prepararBanco();
    api = await subirApp(pool, { hoje: () => HOJE });
    const sessaoA = await criarSessaoDeTeste(pool, { nome: 'Ana Prado', loja: 'Loja A' });
    const sessaoB = await criarSessaoDeTeste(pool, { nome: 'Bruno Lima', loja: 'Loja B' });
    lojaA = chamador(api.base, { cookie: sessaoA.cookie });
    lojaB = chamador(api.base, { cookie: sessaoB.cookie });
    cookies = { a: sessaoA.cookie, b: sessaoB.cookie };

    // Loja A: uma peça com foto, uma cliente, um aluguel agendado e um atrasado.
    const { corpo: { peca } } = await lojaA('POST', '/pecas', {
      nome: 'Vestido Aurora', categoria: 'Vestido', tamanho: 'P', valorDiaria: '150', fotos: [{ conteudo: JPEG.toString('base64') }]
    });
    const { corpo: { cliente } } = await lojaA('POST', '/clientes', { nome: 'Marina Albuquerque', telefone: '(11) 98765-4321', cpf: '111.444.777-35' });
    const { corpo: { aluguel } } = await lojaA('POST', '/alugueis', { pecaId: peca.id, clienteId: cliente.id, dataRetirada: '2026-12-12', dataDevolucao: '2026-12-15' });
    await comLoja(pool, sessaoA.loja.id, (db) => db.query(
      `INSERT INTO alugueis (peca_id, cliente_id, data_retirada, data_devolucao, valor_diaria_centavos, valor_total_centavos)
       VALUES ($1, $2, '2026-11-20', '2026-11-25', 15000, 90000)`,
      [peca.id, cliente.id]
    ));
    daLojaA = { pecaId: peca.id, fotoId: peca.capa.split('/').at(-1), clienteId: cliente.id, aluguelId: aluguel.id };

    // Loja B: uma peça e uma cliente com o mesmo CPF da cliente da loja A.
    await lojaB('POST', '/pecas', { nome: 'Terno Ônix', categoria: 'Terno', tamanho: 'G', valorDiaria: '220' });
    const mesmoCpf = await lojaB('POST', '/clientes', { nome: 'Joana Prado', telefone: '(21) 97654-1290', cpf: '111.444.777-35' });
    assert.equal(mesmoCpf.status, 201, 'o mesmo CPF pode estar nas duas lojas');
  });

  after(async () => {
    if (api) await api.fechar();
    if (pool) await pool.end();
  });

  test('listas, contagens e o aviso de atrasos mostram só a própria loja', async () => {
    const acervo = (await lojaB('GET', '/pecas')).corpo;
    assert.deepEqual([acervo.resumo.total, acervo.pecas.map((p) => p.nome)], [1, ['Terno Ônix']]);

    const clientes = (await lojaB('GET', '/clientes')).corpo;
    assert.deepEqual([clientes.resumo.total, clientes.clientes.map((c) => c.nome)], [1, ['Joana Prado']]);

    const alugueisB = (await lojaB('GET', '/alugueis')).corpo;
    assert.deepEqual([alugueisB.resumo.total, alugueisB.resumo.atrasado, alugueisB.atrasados], [0, 0, []]);

    const alugueisA = (await lojaA('GET', '/alugueis')).corpo;
    assert.deepEqual([alugueisA.resumo.total, alugueisA.resumo.atrasado, alugueisA.atrasados.length], [2, 1, 1]);
  });

  test('o painel conta só os aluguéis da própria loja', async () => {
    const indicadores = (corpo) => corpo.indicadores.map((i) => [i.valor, i.detalhe]);

    const daA = await lojaA('GET', '/painel');
    assert.equal(daA.status, 200);
    assert.deepEqual(indicadores(daA.corpo), [['1', 'Em novembro: 1'], ['R$ 600,00', 'Em novembro: R$ 900,00'], ['1', '1 atrasada']]);
    assert.deepEqual(daA.corpo.total, { pecasTexto: '2 peças', valor: 'R$ 1.500,00' });

    const daB = (await lojaB('GET', '/painel')).corpo;
    assert.deepEqual(indicadores(daB), [['0', 'Em novembro: 0'], ['R$ 0,00', 'Em novembro: R$ 0,00'], ['0', 'Nenhuma peça fora da loja']]);
    assert.deepEqual(daB.total, { pecasTexto: '0 peças', valor: 'R$ 0,00' });

    // Um mês anterior: a loja A vê novembro; a loja B, sem aluguéis, continua no mês atual.
    const novembroDaA = (await lojaA('GET', '/painel?mes=2026-11')).corpo;
    assert.deepEqual([novembroDaA.navegacao.valor, ...indicadores(novembroDaA)[0]], ['2026-11', '1', 'Em outubro: 0']);
    const novembroDaB = (await lojaB('GET', '/painel?mes=2026-11')).corpo;
    assert.deepEqual(novembroDaB.navegacao, { valor: '', opcoes: [{ valor: 'todos', nome: 'Todos os meses' }, { valor: '', nome: 'Dezembro de 2026' }] });

    // Todos os meses, com o gráfico em R$ (valores em centavos): cada loja vê só os próprios meses e valores.
    const todosDaA = (await lojaA('GET', '/painel?mes=todos&grafico=valor')).corpo;
    assert.deepEqual(todosDaA.grafico.pontos.map((p) => [p.rotulo, p.valor]), [['nov/26', 90000], ['dez/26', 60000]]);
    assert.deepEqual(indicadores(todosDaA).slice(0, 2), [['2', 'Desde novembro de 2026'], ['R$ 1.500,00', 'Desde novembro de 2026']]);
    const todosDaB = (await lojaB('GET', '/painel?mes=todos&grafico=valor')).corpo;
    assert.deepEqual(todosDaB.grafico.pontos.map((p) => [p.rotulo, p.valor]), [['dez/26', 0]]);
  });

  test('buscas por nome, telefone ou CPF não encontram nada da outra loja', async () => {
    assert.equal((await lojaB('GET', '/pecas?busca=aurora')).corpo.pecas.length, 0);
    assert.equal((await lojaB('GET', '/alugueis?busca=Marina')).corpo.alugueis.length, 0);
    assert.equal((await lojaB('GET', '/clientes?busca=Marina')).corpo.clientes.length, 0);
    assert.equal((await lojaB('GET', '/clientes?busca=98765-4321')).corpo.clientes.length, 0);
    // O CPF completo encontra só a cliente da própria loja.
    assert.deepEqual((await lojaB('GET', '/clientes?busca=111.444.777-35')).corpo.clientes.map((c) => c.nome), ['Joana Prado']);
  });

  test('ids da outra loja respondem 404, igual a um id que não existe', async () => {
    const pares = [
      ['GET', `/pecas/${daLojaA.pecaId}`, '/pecas/999999'],
      ['PUT', `/pecas/${daLojaA.pecaId}`, '/pecas/999999'],
      ['DELETE', `/pecas/${daLojaA.pecaId}`, '/pecas/999999'],
      ['GET', `/pecas/${daLojaA.pecaId}/fotos/${daLojaA.fotoId}`, '/pecas/999999/fotos/999999'],
      ['GET', `/clientes/${daLojaA.clienteId}`, '/clientes/999999'],
      ['POST', `/alugueis/${daLojaA.aluguelId}/devolucao`, '/alugueis/999999/devolucao'],
      ['POST', `/alugueis/${daLojaA.aluguelId}/cancelamento`, '/alugueis/999999/cancelamento']
    ];
    for (const [metodo, daOutraLoja, inexistente] of pares) {
      const outra = await lojaB(metodo, daOutraLoja);
      const nenhuma = await lojaB(metodo, inexistente);
      assert.equal(outra.status, 404, `${metodo} ${daOutraLoja}`);
      assert.deepEqual(outra.corpo, nenhuma.corpo, `${metodo} ${daOutraLoja} responde igual a um id que não existe`);
    }
    // E a loja A continua com o aluguel intacto.
    const { corpo } = await lojaA('GET', '/alugueis?situacao=agendado');
    assert.deepEqual(corpo.alugueis.map((a) => a.id), [daLojaA.aluguelId]);
  });

  test('novo aluguel e simulação não aceitam peça nem cliente da outra loja', async () => {
    const pecaDeOutra = await lojaB('GET', `/alugueis/novo?peca=${daLojaA.pecaId}`);
    assert.deepEqual([pecaDeOutra.status, Object.keys(pecaDeOutra.corpo.erro.campos)], [422, ['peca']]);
    const clienteDeOutra = await lojaB('GET', `/alugueis/novo?cliente=${daLojaA.clienteId}`);
    assert.deepEqual([clienteDeOutra.status, Object.keys(clienteDeOutra.corpo.erro.campos)], [422, ['cliente']]);

    const simulacao = await lojaB('POST', '/alugueis/simulacao', { pecaId: daLojaA.pecaId, dataRetirada: '2026-12-20', dataDevolucao: '2026-12-21' });
    assert.deepEqual([simulacao.status, simulacao.corpo.erro.campos], [422, { pecaId: 'Essa peça não existe.' }]);

    const pecaDaB = (await lojaB('GET', '/pecas')).corpo.pecas[0].id;
    const comClienteDeOutra = await lojaB('POST', '/alugueis', { pecaId: pecaDaB, clienteId: daLojaA.clienteId, dataRetirada: '2026-12-20', dataDevolucao: '2026-12-21' });
    assert.deepEqual([comClienteDeOutra.status, comClienteDeOutra.corpo.erro.campos], [422, { clienteId: 'Esse cliente não existe.' }]);
    assert.equal((await lojaB('GET', '/alugueis')).corpo.resumo.total, 0, 'nada foi gravado');
  });

  test('o CPF não repete dentro da mesma loja', async () => {
    const repetido = await lojaB('POST', '/clientes', { nome: 'Outra Joana', telefone: '(21) 91234-5678', cpf: '111.444.777-35' });
    assert.deepEqual([repetido.status, repetido.corpo.erro.codigo], [409, 'cpf_ja_cadastrado']);
  });

  test('Minha loja é sempre a da sessão: mudar a loja B não toca na loja A', async () => {
    const daB = (await lojaB('GET', '/loja')).corpo;
    assert.equal(daB.loja.nome, 'Loja B');
    assert.equal((await lojaB('PUT', '/loja', { ...daB.formulario, nome: 'Loja B renovada' })).status, 200);
    assert.equal((await lojaA('GET', '/loja')).corpo.loja.nome, 'Loja A');
    assert.equal((await lojaB('GET', '/loja')).corpo.loja.nome, 'Loja B renovada');
  });

  test('a logo é a da loja da sessão: a loja B não vê a logo da loja A', async () => {
    const daA = (await lojaA('GET', '/loja')).corpo;
    assert.equal((await lojaA('PUT', '/loja', { ...daA.formulario, logo: { conteudo: JPEG.toString('base64') } })).status, 200);
    const enderecoDaLogo = new URL((await lojaA('GET', '/loja')).corpo.loja.logo, api.base);
    const comA = await fetch(enderecoDaLogo, { headers: { cookie: cookies.a } });
    assert.deepEqual([comA.status, Buffer.from(await comA.arrayBuffer())], [200, JPEG]);
    assert.equal((await fetch(enderecoDaLogo, { headers: { cookie: cookies.b } })).status, 404, 'a loja B não tem logo e não vê a da A');
  });
});