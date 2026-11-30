// Conexão com o PostgreSQL, transações e migrações.
// Pela linha de comando: node src/db.js migrar | semear
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const TIPO_DATE = 1082;
const TIPO_NUMERIC = 1700;
const TIPO_BIGINT = 20;

// DATE chega como texto 'AAAA-MM-DD', sem conversão de fuso. NUMERIC e BIGINT chegam como número.
pg.types.setTypeParser(TIPO_DATE, (valor) => valor);
pg.types.setTypeParser(TIPO_NUMERIC, (valor) => Number(valor));
pg.types.setTypeParser(TIPO_BIGINT, (valor) => Number(valor));

const PASTA_DB = fileURLToPath(new URL('../db/', import.meta.url));

// Sem o handler de 'error', uma conexão ociosa que cai (o PostgreSQL reiniciou, por exemplo)
// derrubaria o processo inteiro. O pool descarta essa conexão e abre outra no próximo pedido.
export function criarPool(connectionString) {
  const pool = new pg.Pool({ connectionString });
  pool.on('error', (erro) => console.error(`Conexão com o banco perdida: ${erro.message}`));
  return pool;
}

// Se algo falha, desfaz e repassa o erro que causou a falha. Se nem o ROLLBACK funciona (a
// conexão caiu, por exemplo), esse segundo erro só vai para o log e a conexão é descartada
// (release com erro), para nenhum pedido seguinte pegar uma conexão quebrada do pool.
export async function transacao(pool, trabalho) {
  const conexao = await pool.connect();
  let quebrada = null;
  try {
    await conexao.query('BEGIN');
    const resultado = await trabalho(conexao);
    await conexao.query('COMMIT');
    return resultado;
  } catch (erro) {
    try {
      await conexao.query('ROLLBACK');
    } catch (falhaNoRollback) {
      quebrada = falhaNoRollback;
      console.error(`Não foi possível desfazer a transação, a conexão será descartada: ${falhaNoRollback.message}`);
    }
    throw erro;
  } finally {
    conexao.release(quebrada ?? undefined);
  }
}

export async function migrar(pool) {
  await pool.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
    nome text PRIMARY KEY,
    aplicada_em timestamptz NOT NULL DEFAULT now()
  )`);
  const pasta = path.join(PASTA_DB, 'migrations');
  const arquivos = (await readdir(pasta)).filter((nome) => nome.endsWith('.sql')).sort();
  const { rows } = await pool.query('SELECT nome FROM schema_migrations');
  const aplicadas = new Set(rows.map((linha) => linha.nome));

  const novas = [];
  for (const arquivo of arquivos) {
    if (aplicadas.has(arquivo)) continue;
    const sql = await readFile(path.join(pasta, arquivo), 'utf8');
    await transacao(pool, async (conexao) => {
      await conexao.query(sql);
      await conexao.query('INSERT INTO schema_migrations (nome) VALUES ($1)', [arquivo]);
    });
    novas.push(arquivo);
  }
  return novas;
}

// Só carrega os dados de exemplo num banco sem peças, para nunca misturar com dados reais.
export async function carregarExemplo(pool) {
  const { rows } = await pool.query('SELECT count(*) AS total FROM pecas');
  if (rows[0].total > 0) return false;
  const sql = await readFile(path.join(PASTA_DB, 'dados-de-exemplo.sql'), 'utf8');
  await transacao(pool, (conexao) => conexao.query(sql));
  return true;
}

async function executar(comando) {
  if (!process.env.DATABASE_URL) {
    console.error('Defina DATABASE_URL no arquivo backend/.env (veja backend/.env.example).');
    process.exitCode = 1;
    return;
  }
  const pool = criarPool(process.env.DATABASE_URL);
  try {
    if (comando === 'migrar') {
      const novas = await migrar(pool);
      console.log(novas.length > 0 ? `Migrações aplicadas: ${novas.join(', ')}` : 'O banco já está atualizado.');
    } else if (comando === 'semear') {
      await migrar(pool);
      if (await carregarExemplo(pool)) {
        console.log('Dados de exemplo carregados.');
      } else {
        console.error('O banco já tem peças cadastradas. Os dados de exemplo só entram num banco vazio.');
        process.exitCode = 1;
      }
    } else {
      console.error('Use: node src/db.js migrar | semear');
      process.exitCode = 1;
    }
  } catch (erro) {
    console.error(`Não foi possível concluir: ${erro.message}`);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

const ESTE_ARQUIVO = fileURLToPath(import.meta.url);
if (process.argv[1] && path.resolve(process.argv[1]).toLowerCase() === ESTE_ARQUIVO.toLowerCase()) {
  await executar(process.argv[2]);
}
