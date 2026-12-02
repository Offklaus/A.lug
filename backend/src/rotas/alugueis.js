// Rotas dos aluguéis: /api/alugueis
import { Router } from 'express';

import { comLoja } from '../db.js';
import {
  acoesPermitidas,
  avisoDeAtraso,
  calcularValorTotal,
  compararAlugueis,
  contagemDosAlugueis,
  encontrarConflitos,
  filtroDosAlugueis,
  filtrosDosAlugueis,
  garantirQuePodeCancelar,
  garantirQuePodeDevolver,
  garantirSemConflito,
  listaDeAlugueisVazia,
  mensagemDeConflito,
  periodosEmConflito,
  planejarAluguel,
  resumoDosAlugueis,
  situacaoDoAluguel,
  textoDosDias,
  tituloDosAtrasados,
  validarPeriodo
} from '../regras/alugueis.js';
import { mesDoCalendario, montarCalendario } from '../regras/calendario.js';
import {
  Conflito,
  ErroDeValidacao,
  NaoEncontrado,
  dataCurta,
  diasEntre,
  formatarReais,
  idDaRota,
  idPositivo,
  semAcento
} from '../util.js';
import { SELECT_DE_PECAS, apresentarPeca, urlDaFoto } from './pecas.js';

export const SELECT_DE_ALUGUEIS = `
  SELECT a.*, p.nome AS peca_nome, c.nome AS cliente_nome,
         (SELECT f.id FROM pecas_fotos f WHERE f.peca_id = a.peca_id ORDER BY f.ordem LIMIT 1) AS peca_capa_id
    FROM alugueis a
    JOIN pecas p ON p.id = a.peca_id
    JOIN clientes c ON c.id = a.cliente_id`;

function paraRegra(linha) {
  return {
    id: linha.id,
    dataRetirada: linha.data_retirada,
    dataDevolucao: linha.data_devolucao,
    status: linha.status,
    devolvidoEm: linha.devolvido_em
  };
}

export function apresentarAluguel(linha, hoje) {
  const aluguel = paraRegra(linha);
  const dias = diasEntre(aluguel.dataRetirada, aluguel.dataDevolucao) + 1;
  return {
    id: linha.id,
    numero: `Nº ${linha.id}`,
    peca: { id: linha.peca_id, nome: linha.peca_nome, capa: linha.peca_capa_id ? urlDaFoto(linha.peca_id, linha.peca_capa_id) : null },
    cliente: { id: linha.cliente_id, nome: linha.cliente_nome },
    dataRetirada: aluguel.dataRetirada,
    dataDevolucao: aluguel.dataDevolucao,
    periodo: `${dataCurta(aluguel.dataRetirada)} a ${dataCurta(aluguel.dataDevolucao)}`,
    dias,
    diasTexto: textoDosDias(dias),
    valorDiariaCentavos: linha.valor_diaria_centavos,
    valorDiaria: formatarReais(linha.valor_diaria_centavos),
    valorTotalCentavos: linha.valor_total_centavos,
    valorTotal: formatarReais(linha.valor_total_centavos),
    caucaoCentavos: linha.caucao_centavos,
    caucao: formatarReais(linha.caucao_centavos),
    situacao: situacaoDoAluguel(aluguel, hoje),
    acoes: acoesPermitidas(aluguel, hoje)
  };
}

// Junta todos os erros de campo do pedido antes de ir ao banco. A peça e o cliente precisam ser da
// loja da sessão: de outra loja, é como se não existissem.
async function validarPedido(executor, corpo, dia, { lojaId, comCliente, travarPeca }) {
  const campos = {};
  const pecaId = idPositivo(corpo.pecaId);
  if (!pecaId) campos.pecaId = 'Escolha a peça.';
  const clienteId = comCliente ? idPositivo(corpo.clienteId) : null;
  if (comCliente && !clienteId) campos.clienteId = 'Escolha o cliente.';

  let periodo = null;
  try {
    periodo = validarPeriodo(corpo, dia);
  } catch (erro) {
    if (!(erro instanceof ErroDeValidacao)) throw erro;
    Object.assign(campos, erro.detalhes.campos);
  }
  if (Object.keys(campos).length > 0) throw new ErroDeValidacao(campos);

  // FOR UPDATE: dois pedidos para a mesma peça esperam um pelo outro.
  const { rows: pecas } = await executor.query(
    `SELECT * FROM pecas WHERE id = $1 AND loja_id = $2 AND excluida_em IS NULL${travarPeca ? ' FOR UPDATE' : ''}`,
    [pecaId, lojaId]
  );
  if (pecas.length === 0) throw new ErroDeValidacao({ pecaId: 'Essa peça não existe.' });

  let cliente = null;
  if (comCliente) {
    const { rows } = await executor.query('SELECT id, nome FROM clientes WHERE id = $1 AND loja_id = $2', [clienteId, lojaId]);
    if (rows.length === 0) throw new ErroDeValidacao({ clienteId: 'Esse cliente não existe.' });
    [cliente] = rows;
  }
  return { peca: pecas[0], cliente, periodo };
}

async function alugueisAtivosDaPeca(executor, pecaId, lojaId) {
  const { rows } = await executor.query(
    "SELECT id, data_retirada, data_devolucao, status, devolvido_em FROM alugueis WHERE peca_id = $1 AND loja_id = $2 AND status = 'ativo'",
    [pecaId, lojaId]
  );
  return rows.map(paraRegra);
}

async function buscarAluguel(executor, id, lojaId, dia) {
  const { rows } = await executor.query(`${SELECT_DE_ALUGUEIS} WHERE a.id = $1 AND a.loja_id = $2`, [id, lojaId]);
  return apresentarAluguel(rows[0], dia);
}

export function rotasDeAlugueis({ pool, hoje }) {
  const rotas = Router();
  // Cada pedido roda na loja da sessão: o RLS do banco e o filtro por loja_id (princípio VI).
  const naLoja = (req, trabalho) => comLoja(pool, req.sessao.loja.id, trabalho);

  // ?situacao=atrasado|em_andamento|agendado|devolvido|cancelado  ?busca=peça ou cliente
  rotas.get('/', async (req, res) => {
    const dia = hoje();
    const { rows } = await naLoja(req, (db) => db.query(`${SELECT_DE_ALUGUEIS} WHERE a.loja_id = $1`, [req.sessao.loja.id]));
    const todos = rows.map((linha) => apresentarAluguel(linha, dia)).sort(compararAlugueis);

    const contagem = contagemDosAlugueis(todos.map((aluguel) => aluguel.situacao.codigo));

    const filtro = filtroDosAlugueis(contagem, req.query.situacao);
    const termo = semAcento(req.query.busca);
    const lista = todos.filter((aluguel) => {
      const passaFiltro = filtro === 'todos' || aluguel.situacao.codigo === filtro;
      const passaBusca = !termo || semAcento(aluguel.peca.nome).includes(termo) || semAcento(aluguel.cliente.nome).includes(termo);
      return passaFiltro && passaBusca;
    });

    const atrasados = todos
      .filter((aluguel) => aluguel.situacao.codigo === 'atrasado')
      .map((aluguel) => ({
        id: aluguel.id,
        texto: avisoDeAtraso({
          peca: aluguel.peca.nome,
          cliente: aluguel.cliente.nome,
          dataDevolucao: aluguel.dataDevolucao,
          detalhe: aluguel.situacao.detalhe
        })
      }));

    res.json({
      resumo: { ...contagem, foraDaLoja: contagem.atrasado + contagem.em_andamento, texto: resumoDosAlugueis(contagem) },
      filtros: filtrosDosAlugueis(contagem, filtro),
      tituloDosAtrasados: tituloDosAtrasados(atrasados.length),
      atrasados,
      vazio: listaDeAlugueisVazia({ encontrados: lista.length, total: contagem.total }),
      alugueis: lista
    });
  });

  // Tudo o que a tela de novo aluguel mostra, pronto: peça, cliente, calendário do mês, resumo,
  // conflito, dica e se o botão de confirmar fica liberado. Não grava nada.
  // ?peca=id &cliente=id &retirada=AAAA-MM-DD &devolucao=AAAA-MM-DD &mes=AAAA-MM
  rotas.get('/novo', async (req, res) => {
    const dia = hoje();
    const lojaId = req.sessao.loja.id;
    const parametro = (nome) => (typeof req.query[nome] === 'string' ? req.query[nome].trim() : '');

    const { peca, reservas, cliente } = await naLoja(req, async (db) => {
      let pecaEscolhida = null;
      let reservasDaPeca = [];
      if (parametro('peca')) {
        const pecaId = idPositivo(parametro('peca'));
        const { rows } = pecaId ? await db.query(`${SELECT_DE_PECAS} WHERE p.id = $1 AND p.loja_id = $2 AND p.excluida_em IS NULL`, [pecaId, lojaId]) : { rows: [] };
        if (rows.length === 0) throw new ErroDeValidacao({ peca: 'Essa peça não foi encontrada. Escolha outra.' });
        pecaEscolhida = apresentarPeca(rows[0]);
        const { rows: linhas } = await db.query(
          `SELECT a.data_retirada, a.data_devolucao, a.status, c.nome AS cliente_nome
             FROM alugueis a JOIN clientes c ON c.id = a.cliente_id
            WHERE a.peca_id = $1 AND a.loja_id = $2 AND a.status = 'ativo'`,
          [pecaId, lojaId]
        );
        reservasDaPeca = linhas.map((l) => ({ dataRetirada: l.data_retirada, dataDevolucao: l.data_devolucao, status: l.status, cliente: l.cliente_nome }));
      }

      let clienteEscolhido = null;
      if (parametro('cliente')) {
        const clienteId = idPositivo(parametro('cliente'));
        const { rows } = clienteId ? await db.query('SELECT id, nome FROM clientes WHERE id = $1 AND loja_id = $2', [clienteId, lojaId]) : { rows: [] };
        if (rows.length === 0) throw new ErroDeValidacao({ cliente: 'Esse cliente não foi encontrado. Escolha outro.' });
        [clienteEscolhido] = rows;
      }
      return { peca: pecaEscolhida, reservas: reservasDaPeca, cliente: clienteEscolhido };
    });

    const retirada = parametro('retirada') || null;
    const selecao = { retirada, devolucao: retirada ? parametro('devolucao') || null : null };

    const mes = mesDoCalendario({ pedido: parametro('mes'), retirada, hoje: dia });

    res.json({
      peca: peca && { id: peca.id, nome: peca.nome, capa: peca.capa, ficha: peca.ficha },
      cliente,
      selecao,
      calendario: peca ? montarCalendario({ mes, hoje: dia, reservas, selecao }) : null,
      ...planejarAluguel({ hoje: dia, peca, cliente, reservas, selecao })
    });
  });

  // Mostra valor e conflitos antes de confirmar, sem gravar nada.
  rotas.post('/simulacao', async (req, res) => {
    const dia = hoje();
    const { peca, periodo, conflitos } = await naLoja(req, async (db) => {
      const pedido = await validarPedido(db, req.body ?? {}, dia, { lojaId: req.sessao.loja.id, comCliente: false, travarPeca: false });
      return { ...pedido, conflitos: encontrarConflitos(pedido.periodo, await alugueisAtivosDaPeca(db, pedido.peca.id, req.sessao.loja.id), dia) };
    });
    const valorTotalCentavos = calcularValorTotal(peca.valor_diaria_centavos, periodo.dias);

    res.json({
      disponivel: conflitos.length === 0,
      mensagem: conflitos.length > 0 ? mensagemDeConflito(conflitos) : 'Esse período está livre para essa peça.',
      conflitos: periodosEmConflito(conflitos),
      dataRetirada: periodo.dataRetirada,
      dataDevolucao: periodo.dataDevolucao,
      dias: periodo.dias,
      diasTexto: textoDosDias(periodo.dias),
      resumoDoValor: `${textoDosDias(periodo.dias)} × ${formatarReais(peca.valor_diaria_centavos)}`,
      valorTotalCentavos,
      valorTotal: formatarReais(valorTotalCentavos),
      caucao: formatarReais(peca.caucao_centavos)
    });
  });

  // O loja_id vem da loja da transação; as chaves compostas garantem peça e cliente da mesma loja.
  rotas.post('/', async (req, res) => {
    const dia = hoje();
    const lojaId = req.sessao.loja.id;
    const criado = await naLoja(req, async (conexao) => {
      const { peca, cliente, periodo } = await validarPedido(conexao, req.body ?? {}, dia, { lojaId, comCliente: true, travarPeca: true });
      garantirSemConflito(periodo, await alugueisAtivosDaPeca(conexao, peca.id, lojaId), dia);

      const valorTotal = calcularValorTotal(peca.valor_diaria_centavos, periodo.dias);
      try {
        const { rows } = await conexao.query(
          `INSERT INTO alugueis (peca_id, cliente_id, data_retirada, data_devolucao, valor_diaria_centavos, valor_total_centavos, caucao_centavos)
           VALUES ($1, $2, $3, $4, $5, $6, $7)
           RETURNING id`,
          [peca.id, cliente.id, periodo.dataRetirada, periodo.dataDevolucao, peca.valor_diaria_centavos, valorTotal, peca.caucao_centavos]
        );
        return { cliente, periodo, aluguel: await buscarAluguel(conexao, rows[0].id, lojaId, dia) };
      } catch (erro) {
        // Última barreira: a constraint alugueis_sem_sobreposicao do banco.
        if (erro.code === '23P01') throw new Conflito('periodo_indisponivel', 'Essa peça acabou de ser alugada nesse período. Escolha outras datas.');
        throw erro;
      }
    });

    res.status(201).json({
      mensagem: `Aluguel confirmado para ${criado.cliente.nome}, de ${dataCurta(criado.periodo.dataRetirada)} a ${dataCurta(criado.periodo.dataDevolucao)}.`,
      aluguel: criado.aluguel
    });
  });

  // Trava o aluguel da loja (FOR UPDATE), confere a regra e grava; de outra loja, não existe.
  async function mudarAluguel(req, garantir, atualizar) {
    const dia = hoje();
    const id = idDaRota(req.params.id, 'Aluguel não encontrado.');
    const lojaId = req.sessao.loja.id;
    return naLoja(req, async (conexao) => {
      const { rows } = await conexao.query('SELECT * FROM alugueis WHERE id = $1 AND loja_id = $2 FOR UPDATE', [id, lojaId]);
      if (rows.length === 0) throw new NaoEncontrado('Aluguel não encontrado.');
      garantir(paraRegra(rows[0]), dia);
      await atualizar(conexao, id, lojaId, dia);
      return buscarAluguel(conexao, id, lojaId, dia);
    });
  }

  rotas.post('/:id/devolucao', async (req, res) => {
    const aluguel = await mudarAluguel(req, garantirQuePodeDevolver, (conexao, id, lojaId, dia) => (
      conexao.query("UPDATE alugueis SET status = 'devolvido', devolvido_em = $3 WHERE id = $1 AND loja_id = $2", [id, lojaId, dia])
    ));
    res.json({ mensagem: `Devolução registrada: ${aluguel.peca.nome}, com ${aluguel.cliente.nome}, voltou para o acervo.`, aluguel });
  });

  rotas.post('/:id/cancelamento', async (req, res) => {
    const aluguel = await mudarAluguel(req, garantirQuePodeCancelar, (conexao, id, lojaId) => (
      conexao.query("UPDATE alugueis SET status = 'cancelado' WHERE id = $1 AND loja_id = $2", [id, lojaId])
    ));
    res.json({ mensagem: `Aluguel cancelado. Os dias ${aluguel.periodo} ficaram livres para outros clientes.`, aluguel });
  });

  return rotas;
}