// Transação: o que acontece com o erro e com a conexão quando algo falha. Não precisa de banco.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { transacao } from '../src/db.js';

// Pool falso: anota os comandos e como a conexão foi devolvida. `falharEm` lista os comandos
// SQL que dão erro, como se a conexão tivesse caído.
function poolFalso({ falharEm = [] } = {}) {
  const registro = { comandos: [], devolvida: false, descartada: null };
  const conexao = {
    async query(sql) {
      registro.comandos.push(sql);
      if (falharEm.includes(sql)) throw new Error(`a conexão caiu no ${sql}`);
      return { rows: [] };
    },
    release(erro) {
      registro.devolvida = true;
      registro.descartada = Boolean(erro);
    }
  };
  return { pool: { connect: async () => conexao }, conexao, registro };
}

describe('transação', () => {
  test('confirma e devolve a conexão ao pool quando tudo dá certo', async () => {
    const { pool, registro } = poolFalso();
    const resultado = await transacao(pool, async (conexao) => {
      await conexao.query('INSERT');
      return 42;
    });
    assert.equal(resultado, 42);
    assert.deepEqual(registro.comandos, ['BEGIN', 'INSERT', 'COMMIT']);
    assert.deepEqual([registro.devolvida, registro.descartada], [true, false]);
  });

  test('desfaz, repassa o erro do trabalho e devolve a conexão sã ao pool', async () => {
    const { pool, registro } = poolFalso();
    const falha = new Error('peça já alugada nesses dias');
    await assert.rejects(transacao(pool, async () => { throw falha; }), (erro) => erro === falha);
    assert.deepEqual(registro.comandos, ['BEGIN', 'ROLLBACK']);
    assert.deepEqual([registro.devolvida, registro.descartada], [true, false]);
  });

  test('se o ROLLBACK também falha, repassa o erro original e descarta a conexão', async (t) => {
    const avisos = t.mock.method(console, 'error', () => {});
    const { pool, registro } = poolFalso({ falharEm: ['ROLLBACK'] });
    const falha = new Error('peça já alugada nesses dias');
    await assert.rejects(transacao(pool, async () => { throw falha; }), (erro) => erro === falha);
    assert.deepEqual([registro.devolvida, registro.descartada], [true, true], 'conexão quebrada não volta para o pool');
    assert.equal(avisos.mock.callCount(), 1, 'a falha do ROLLBACK fica no log');
  });

  test('se o COMMIT falha e a conexão caiu, repassa o erro do COMMIT e descarta a conexão', async (t) => {
    t.mock.method(console, 'error', () => {});
    const { pool, registro } = poolFalso({ falharEm: ['COMMIT', 'ROLLBACK'] });
    await assert.rejects(transacao(pool, async () => 'ok'), /caiu no COMMIT/);
    assert.deepEqual([registro.devolvida, registro.descartada], [true, true]);
  });
});
