// Rotas da loja: /api/lojas (cadastro da loja da conta).
import { Router } from 'express';

import { iniciais } from '../regras/clientes.js';
import { TAMANHO_MAXIMO_DA_FOTO } from '../regras/fotos.js';
import { validarLoja } from '../regras/lojas.js';
import { Conflito } from '../util.js';

// O cadastro leva a logo em base64 (4/3 do tamanho original), então aceita um corpo maior que o resto da API.
export const LIMITE_DO_CADASTRO_DA_LOJA = Math.ceil((TAMANHO_MAXIMO_DA_FOTO * 4) / 3) + 100 * 1024;

const JA_TEM_LOJA = 'Esta conta já tem uma loja. Os dados dela ficam em Minha loja.';

export function rotasDeLojas({ pool }) {
  const rotas = Router();

  // Cada conta tem uma loja só (lojas.dona_id é único).
  rotas.post('/', async (req, res) => {
    if (req.sessao.loja) throw new Conflito('conta_ja_tem_loja', JA_TEM_LOJA);
    const loja = validarLoja(req.body ?? {});
    let linha;
    try {
      const { rows } = await pool.query(
        `INSERT INTO lojas (dona_id, nome, logo, logo_tipo, razao_social, documento, whatsapp, email, instagram, cep, rua, numero, complemento, bairro, cidade, uf)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
         RETURNING id, nome, (logo IS NOT NULL) AS tem_logo`,
        [
          req.sessao.conta.id, loja.nome, loja.logo?.conteudo ?? null, loja.logo?.tipo ?? null, loja.razaoSocial, loja.documento,
          loja.whatsapp, loja.email, loja.instagram, loja.cep, loja.rua, loja.numero, loja.complemento, loja.bairro, loja.cidade, loja.uf
        ]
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