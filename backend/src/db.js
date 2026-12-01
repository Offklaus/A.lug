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

// Toda consulta de uma requisição com loja passa por aqui: a transação só enxerga a loja
// configurada nela (RLS, migração 003). O true do set_config faz a configuração morrer com a
// transação, então a conexão volta limpa para o pool.
export async function comLoja(pool, lojaId, trabalho) {
  if (!Number.isInteger(lojaId) || lojaId < 1) {
    throw new Error(`comLoja precisa do id da loja (recebeu ${JSON.stringify(lojaId)}).`);
  }
  return transacao(pool, async (conexao) => {
    await conexao.query("SELECT set_config('alug.loja_id', $1, true)", [String(lojaId)]);
    return trabalho(conexao);
  });
}

// RLS não vale para SUPERUSER nem para BYPASSRLS: com um papel assim, uma loja poderia ver os dados
// de outra se uma consulta esquecesse o filtro. A API se recusa a subir com ele (princípio VI).
export async function conferirPapelDaApi(pool) {
  const { rows } = await pool.query('SELECT rolname, rolsuper, rolbypassrls FROM pg_roles WHERE rolname = current_user');
  const [papel] = rows;
  if (papel.rolsuper || papel.rolbypassrls) {
    throw new Error(
      `O papel "${papel.rolname}" do banco ignora a separação entre lojas (SUPERUSER ou BYPASSRLS). `
      + 'Use um papel comum na DATABASE_URL, como o alug_app (veja backend/.env.example).'
    );
  }
}

// Papel recomendado para a API em produção: não é dono das tabelas, então nem consegue desligar o
// RLS. Ele é criado à parte (specs/002-varias-lojas/quickstart.md); cada migrar acerta as permissões.
const PAPEL_DA_API = 'alug_app';

async function concederAoPapelDaApi(pool) {
  const { rows } = await pool.query('SELECT 1 FROM pg_roles WHERE rolname = $1', [PAPEL_DA_API]);
  if (rows.length === 0) return;
  await pool.query(`
    GRANT USAGE ON SCHEMA public TO ${PAPEL_DA_API};
    GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO ${PAPEL_DA_API};
    GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO ${PAPEL_DA_API};
    REVOKE ALL ON schema_migrations FROM ${PAPEL_DA_API};
  `);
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
  await concederAoPapelDaApi(pool);
  return novas;
}

// A loja dos dados que já existiam antes das várias lojas (migração 003).
export const LOJA_INICIAL = 1;

// Os dados de exemplo entram na loja inicial, e só se ela ainda não tem peças, para nunca misturar
// com dados reais. O loja_id de cada linha vem da loja configurada na transação.
export async function carregarExemplo(pool) {
  const sql = await readFile(path.join(PASTA_DB, 'dados-de-exemplo.sql'), 'utf8');
  return comLoja(pool, LOJA_INICIAL, async (conexao) => {
    const { rows } = await conexao.query('SELECT count(*) AS total FROM pecas');
    if (rows[0].total > 0) return false;
    await conexao.query(sql);
    return true;
  });
}

// Migrações e dados de exemplo rodam com o papel dono das tabelas. Quando a API usa outro papel
// (alug_app), o dono vai em DATABASE_URL_DAS_MIGRACOES.
async function executar(comando) {
  const url = process.env.DATABASE_URL_DAS_MIGRACOES || process.env.DATABASE_URL;
  if (!url) {
    console.error('Defina DATABASE_URL no arquivo backend/.env (veja backend/.env.example).');
    process.exitCode = 1;
    return;
  }
  const pool = criarPool(url);
  try {
    if (comando === 'migrar') {
      const novas = await migrar(pool);
      console.log(novas.length > 0 ? `Migrações aplicadas: ${novas.join(', ')}` : 'O banco já está atualizado.');
    } else if (comando === 'semear') {
      await migrar(pool);
      if (await carregarExemplo(pool)) {
        console.log('Dados de exemplo carregados.');
      } else {
        console.error('A loja inicial já tem peças cadastradas. Os dados de exemplo só entram nela vazia.');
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
