// Rotas dos clientes: /api/clientes
import { Router } from 'express';

import { comLoja } from '../db.js';
import { situacaoDoAluguel } from '../regras/alugueis.js';
import {
  combinaComBusca,
  contagemDosClientes,
  formatarTelefone,
  iniciais,
  listaDeClientesVazia,
  mascararCpf,
  medidasParaExibir,
  primeiroNome,
  resumoDosClientes,
  situacaoDoCliente,
  textoDaQuantidadeDeAlugueis,
  validarCliente
} from '../regras/clientes.js';
import { Conflito, NaoEncontrado, idDaRota, mesAnoNaLoja } from '../util.js';
import { SELECT_DE_ALUGUEIS, apresentarAluguel } from './alugueis.js';

export function apresentarCliente(linha) {
  return {
    id: linha.id,
    nome: linha.nome,
    iniciais: iniciais(linha.nome),
    primeiroNome: primeiroNome(linha.nome),
    cpf: mascararCpf(linha.cpf),
    telefone: formatarTelefone(linha.telefone),
    email: linha.email,
    clienteDesde: mesAnoNaLoja(linha.criado_em),
    medidas: medidasParaExibir({
      bustoCm: linha.busto_cm,
      cinturaCm: linha.cintura_cm,
      quadrilCm: linha.quadril_cm,
      alturaM: linha.altura_m
    })
  };
}

function codigoDaSituacao(linha, dia) {
  return situacaoDoAluguel({
    dataRetirada: linha.data_retirada,
    dataDevolucao: linha.data_devolucao,
    status: linha.status,
    devolvidoEm: linha.devolvido_em
  }, dia).codigo;
}

export function rotasDeClientes({ pool, hoje }) {
  const rotas = Router();
  // Cada pedido roda na loja da sessão: o RLS do banco e o filtro por loja_id (princípio VI).
  const naLoja = (req, trabalho) => comLoja(pool, req.sessao.loja.id, trabalho);

  // ?busca=nome, CPF ou telefone
  rotas.get('/', async (req, res) => {
    const dia = hoje();
    const lojaId = req.sessao.loja.id;
    const [clientes, alugueis] = await naLoja(req, (db) => Promise.all([
      db.query('SELECT * FROM clientes WHERE loja_id = $1', [lojaId]),
      db.query("SELECT cliente_id, data_retirada, data_devolucao, status, devolvido_em FROM alugueis WHERE loja_id = $1 AND status <> 'cancelado'", [lojaId])
    ]));

    const codigosPorCliente = new Map();
    for (const linha of alugueis.rows) {
      const codigos = codigosPorCliente.get(linha.cliente_id) ?? [];
      codigos.push(codigoDaSituacao(linha, dia));
      codigosPorCliente.set(linha.cliente_id, codigos);
    }

    const todos = clientes.rows
      .map((linha) => {
        const codigos = codigosPorCliente.get(linha.id) ?? [];
        return {
          cliente: {
            ...apresentarCliente(linha),
            situacao: situacaoDoCliente(codigos),
            quantidadeDeAlugueis: codigos.length,
            quantidadeTexto: textoDaQuantidadeDeAlugueis(codigos.length)
          },
          busca: { nome: linha.nome, telefone: linha.telefone, cpf: linha.cpf }
        };
      })
      .sort((a, b) => a.cliente.nome.localeCompare(b.cliente.nome, 'pt-BR'));

    const termo = typeof req.query.busca === 'string' ? req.query.busca : '';
    const lista = todos.filter(({ busca }) => combinaComBusca(busca, termo)).map(({ cliente }) => cliente);

    const resumo = contagemDosClientes(todos.map(({ cliente }) => cliente.situacao.codigo));
    res.json({
      resumo: { ...resumo, texto: resumoDosClientes(resumo) },
      vazio: listaDeClientesVazia({ encontrados: lista.length, total: resumo.total }),
      clientes: lista
    });
  });

  // O loja_id vem da loja da transação; o CPF só não pode repetir dentro da mesma loja.
  rotas.post('/', async (req, res) => {
    const dados = validarCliente(req.body);
    const linha = await naLoja(req, async (db) => {
      try {
        const { rows } = await db.query(
          `INSERT INTO clientes (nome, cpf, telefone, email, busto_cm, cintura_cm, quadril_cm, altura_m)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
           RETURNING *`,
          [dados.nome, dados.cpf, dados.telefone, dados.email, dados.bustoCm, dados.cinturaCm, dados.quadrilCm, dados.alturaM]
        );
        return rows[0];
      } catch (erro) {
        if (erro.code === '23505') {
          throw new Conflito('cpf_ja_cadastrado', 'Já existe um cliente com esse CPF.', { campos: { cpf: 'Já existe um cliente com esse CPF.' } });
        }
        throw erro;
      }
    });
    res.status(201).json({
      mensagem: 'Cliente cadastrado.',
      cliente: { ...apresentarCliente(linha), situacao: situacaoDoCliente([]), quantidadeDeAlugueis: 0, quantidadeTexto: textoDaQuantidadeDeAlugueis(0) }
    });
  });

  // Cliente com o histórico de aluguéis.
  rotas.get('/:id', async (req, res) => {
    const dia = hoje();
    const id = idDaRota(req.params.id, 'Cliente não encontrado.');
    const { cliente, alugueis } = await naLoja(req, async (db) => {
      const lojaId = req.sessao.loja.id;
      const { rows } = await db.query('SELECT * FROM clientes WHERE id = $1 AND loja_id = $2', [id, lojaId]);
      if (rows.length === 0) throw new NaoEncontrado('Cliente não encontrado.');
      const { rows: doCliente } = await db.query(
        `${SELECT_DE_ALUGUEIS} WHERE a.cliente_id = $1 AND a.loja_id = $2 AND a.status <> 'cancelado' ORDER BY a.data_retirada DESC`,
        [id, lojaId]
      );
      return { cliente: rows[0], alugueis: doCliente };
    });
    const historico = alugueis.map((linha) => apresentarAluguel(linha, dia));

    res.json({
      cliente: {
        ...apresentarCliente(cliente),
        situacao: situacaoDoCliente(historico.map((a) => a.situacao.codigo)),
        quantidadeDeAlugueis: historico.length,
        quantidadeTexto: textoDaQuantidadeDeAlugueis(historico.length)
      },
      alugueis: historico
    });
  });

  return rotas;
}