// Dados de exemplo: as datas partem do "hoje" da loja (São Paulo), seja qual for o fuso do banco.
// Só rodam com TEST_DATABASE_URL definido, e apagam esse banco a cada execução.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { carregarExemplo, comLoja, criarPool, migrar } from '../src/db.js';
import { hojeNaLoja } from '../src/util.js';

const URL_DO_BANCO = process.env.TEST_DATABASE_URL;
const MOTIVO_PARA_PULAR = 'defina TEST_DATABASE_URL em backend/.env para rodar os testes com banco';

// UTC+14 e UTC-12: a qualquer hora, pelo menos um dos dois está num dia diferente de São Paulo.
const FUSOS_DO_BANCO = ['Pacific/Kiritimati', 'Etc/GMT+12'];

describe('dados de exemplo', { skip: URL_DO_BANCO ? false : MOTIVO_PARA_PULAR }, () => {
  for (const fuso of FUSOS_DO_BANCO) {
    test(`com o banco no fuso ${fuso}, o aluguel que devolve hoje devolve no hoje de São Paulo`, async () => {
      const endereco = new URL(URL_DO_BANCO);
      if (!endereco.pathname.slice(1).endsWith('_test')) {
        throw new Error('Por segurança, os testes apagam o banco e só rodam num banco terminado em _test.');
      }
      endereco.searchParams.set('options', `-c timezone=${fuso}`);
      const pool = criarPool(endereco.toString());
      try {
        await pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
        await migrar(pool);

        const antes = hojeNaLoja();
        assert.equal(await carregarExemplo(pool), true);
        const depois = hojeNaLoja();

        // Os dados de exemplo entram na loja inicial (id 1).
        const { rows } = await comLoja(pool, 1, (db) => db.query(
          `SELECT a.data_devolucao FROM alugueis a JOIN pecas p ON p.id = a.peca_id WHERE p.nome = 'Terno slim Ônix'`
        ));
        assert.equal(await carregarExemplo(pool), false, 'só carrega numa loja inicial sem peças');
        // antes/depois: se a meia-noite de São Paulo passar durante o teste, qualquer um dos dois vale.
        assert.ok([antes, depois].includes(rows[0].data_devolucao), `devolução em ${rows[0].data_devolucao}, hoje na loja é ${antes}`);
      } finally {
        await pool.end();
      }
    });
  }
});
