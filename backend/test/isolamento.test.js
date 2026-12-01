// Separação entre lojas. Só rodam com TEST_DATABASE_URL definido, e apagam esse banco a cada execução.
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';

import { comLoja } from '../src/db.js';
import { MOTIVO_PARA_PULAR, URL_DO_BANCO, criarConta, criarLoja, prepararBanco } from './apoio.js';

const PULAR = URL_DO_BANCO ? false : MOTIVO_PARA_PULAR;
const TABELAS = ['pecas', 'pecas_fotos', 'clientes', 'alugueis'];
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const CPF = '11144477735';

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