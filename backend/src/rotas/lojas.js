// Rotas da loja: /api/lojas (cadastro da loja da conta) e /api/loja (Minha loja, sempre a da sessão).
import { Router } from 'express';

import { comLoja } from '../db.js';
import { iniciais } from '../regras/clientes.js';
import { TAMANHO_MAXIMO_DA_FOTO } from '../regras/fotos.js';
import { formularioDaLoja, textoDesde, validarLoja } from '../regras/lojas.js';
import { Conflito, NaoEncontrado, hojeNaLoja } from '../util.js';

// O cadastro e Minha loja levam a logo em base64 (4/3 do tamanho original), então aceitam um corpo maior que o resto da API.
export const LIMITE_DO_CADASTRO_DA_LOJA = Math.ceil((TAMANHO_MAXIMO_DA_FOTO * 4) / 3) + 100 * 1024;

const JA_TEM_LOJA = 'Esta conta já tem uma loja. Os dados dela ficam em Minha loja.';

// O endereço da logo muda a cada alteração da loja: o navegador guarda a imagem sem ficar com uma velha.
export function urlDaLogo(alteradaEm) {
  return `/api/loja/logo?v=${new Date(alteradaEm).getTime()}`;
}

function valoresDaLoja(loja) {
  return [
    loja.nome, loja.razaoSocial, loja.documento, loja.whatsapp, loja.email, loja.instagram,
    loja.cep, loja.rua, loja.numero, loja.complemento, loja.bairro, loja.cidade, loja.uf
  ];
}

export function rotasDeLojas({ pool }) {
  const rotas = Router();

  // Cada conta tem uma loja só (lojas.dona_id é único).
  rotas.post('/', async (req, res) => {
    if (req.sessao.loja) throw new Conflito('conta_ja_tem_loja', JA_TEM_LOJA);
    const loja = validarLoja(req.body ?? {});
    let linha;
    try {
      const { rows } = await pool.query(
        `INSERT INTO lojas (dona_id, logo, logo_tipo, nome, razao_social, documento, whatsapp, email, instagram, cep, rua, numero, complemento, bairro, cidade, uf)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
         RETURNING id, nome, (logo IS NOT NULL) AS tem_logo`,
        [req.sessao.conta.id, loja.logo?.conteudo ?? null, loja.logo?.tipo ?? null, ...valoresDaLoja(loja)]
      );
      [linha] = rows;
    } catch (erro) {
      // Dois cadastros ao mesmo tempo pela mesma conta: o banco deixa passar só um.
      if (erro.code === '23505') throw new Conflito('conta_ja_tem_loja', JA_TEM_LOJA);
      throw erro;
    }
    res.status(201).json({
      mensagem: 'Loja cadastrada. Agora é só cadastrar as roupas.',
      loja: { id: linha.id, nome: linha.nome, iniciais: iniciais(linha.nome), temLogo: linha.tem_logo }
    });
  });

  return rotas;
}

// Minha loja: a loja da sessão, e nenhuma outra (não há id no endereço). Como toda rota com loja,
// as consultas rodam em comLoja (princípio VI), mesmo que a tabela lojas não tenha RLS.
export function rotasDaLoja({ pool }) {
  const rotas = Router();
  const naLoja = (req, trabalho) => comLoja(pool, req.sessao.loja.id, trabalho);

  rotas.get('/', async (req, res) => {
    const { rows: [linha] } = await naLoja(req, (db) => db.query(
      `SELECT nome, razao_social, documento, whatsapp, email, instagram, cep, rua, numero, complemento, bairro, cidade, uf,
              criada_em, alterada_em, (logo IS NOT NULL) AS tem_logo
         FROM lojas WHERE id = $1`,
      [req.sessao.loja.id]
    ));
    const { formulario, documento } = formularioDaLoja({ ...linha, razaoSocial: linha.razao_social });
    const { conta } = req.sessao;
    res.json({
      loja: {
        nome: linha.nome,
        iniciais: iniciais(linha.nome),
        logo: linha.tem_logo ? urlDaLogo(linha.alterada_em) : null,
        desde: textoDesde(hojeNaLoja(linha.criada_em))
      },
      conta: { nome: conta.nome, email: conta.email, iniciais: iniciais(conta.nome) },
      formulario,
      documento
    });
  });

  rotas.get('/logo', async (req, res) => {
    const { rows } = await naLoja(req, (db) => db.query('SELECT logo, logo_tipo FROM lojas WHERE id = $1 AND logo IS NOT NULL', [req.sessao.loja.id]));
    if (rows.length === 0) throw new NaoEncontrado('Esta loja não tem logo.');
    res.set({ 'Content-Type': rows[0].logo_tipo, 'Cache-Control': 'private, max-age=31536000, immutable' });
    res.send(rows[0].logo);
  });

  // Sem o campo documento, fica o guardado (a tela não recebe o CPF inteiro para devolver).
  // Sem o campo logo, a logo fica; logo: null tira a logo; { conteudo } troca.
  rotas.put('/', async (req, res) => {
    const corpo = req.body ?? {};
    const lojaId = req.sessao.loja.id;
    await naLoja(req, async (db) => {
      const { rows: [atual] } = await db.query('SELECT documento FROM lojas WHERE id = $1 FOR UPDATE', [lojaId]);
      const loja = validarLoja(corpo.documento === undefined ? { ...corpo, documento: atual.documento ?? '' } : corpo);
      await db.query(
        `UPDATE lojas
            SET nome = $2, razao_social = $3, documento = $4, whatsapp = $5, email = $6, instagram = $7, cep = $8,
                rua = $9, numero = $10, complemento = $11, bairro = $12, cidade = $13, uf = $14, alterada_em = now()
          WHERE id = $1`,
        [lojaId, ...valoresDaLoja(loja)]
      );
      if (corpo.logo !== undefined) {
        await db.query('UPDATE lojas SET logo = $2, logo_tipo = $3 WHERE id = $1', [lojaId, loja.logo?.conteudo ?? null, loja.logo?.tipo ?? null]);
      }
    });
    res.json({ mensagem: 'Dados da loja salvos.' });
  });

  return rotas;
}