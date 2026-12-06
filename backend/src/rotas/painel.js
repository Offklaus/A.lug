// Rota do painel da loja: /api/painel. Os números vêm prontos de regras/painel.js.
import { Router } from 'express';

import { comLoja } from '../db.js';
import { montarPainel } from '../regras/painel.js';

export function rotasDoPainel({ pool, hoje }) {
  const rotas = Router();

  // Só os aluguéis da loja da sessão: o RLS do banco e o filtro por loja_id (princípio VI).
  // ?mes=AAAA-MM ou ?mes=todos: o que o painel mostra; a regra confere e, se não servir, usa o mês atual.
  // ?grafico=valor: o gráfico em R$; sem ele, as peças alugadas.
  rotas.get('/', async (req, res) => {
    const dia = hoje();
    const lojaId = req.sessao.loja.id;
    const { rows } = await comLoja(pool, lojaId, (db) => db.query(
      'SELECT data_retirada, data_devolucao, status, devolvido_em, valor_total_centavos FROM alugueis WHERE loja_id = $1',
      [lojaId]
    ));
    const alugueis = rows.map((linha) => ({
      dataRetirada: linha.data_retirada,
      dataDevolucao: linha.data_devolucao,
      status: linha.status,
      devolvidoEm: linha.devolvido_em,
      valorTotalCentavos: linha.valor_total_centavos
    }));
    const pedido = typeof req.query.mes === 'string' ? req.query.mes.trim() : '';
    const grafico = typeof req.query.grafico === 'string' ? req.query.grafico.trim() : '';
    res.json(montarPainel({ hoje: dia, alugueis, pedido, grafico }));
  });

  return rotas;
}
