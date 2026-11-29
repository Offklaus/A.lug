// Rotas dos clientes: /api/clientes
import { Router } from 'express';

import { situacaoDoAluguel } from '../regras/alugueis.js';
import {
  formatarTelefone,
  iniciais,
  mascararCpf,
  medidasParaExibir,
  primeiroNome,
  resumoDosClientes,
  situacaoDoCliente,
  validarCliente
} from '../regras/clientes.js';
import { Conflito, NaoEncontrado, idDaRota, mesAnoNaLoja, semAcento, soDigitos } from '../util.js';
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

function textoDaQuantidade(total) {
  if (total === 0) return 'nenhum aluguel';
  return total === 1 ? '1 aluguel' : `${total} aluguéis`;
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

  // ?busca=nome, CPF ou telefone
  rotas.get('/', async (req, res) => {
    const dia = hoje();
    const [clientes, alugueis] = await Promise.all([
      pool.query('SELECT * FROM clientes'),
      pool.query("SELECT cliente_id, data_retirada, data_devolucao, status, devolvido_em FROM alugueis WHERE status <> 'cancelado'")
    ]);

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
            quantidadeTexto: textoDaQuantidade(codigos.length)
          },
          busca: { nome: semAcento(linha.nome), telefone: linha.telefone, cpf: linha.cpf ?? '' }
        };
      })
      .sort((a, b) => a.cliente.nome.localeCompare(b.cliente.nome, 'pt-BR'));

    const termo = semAcento(req.query.busca);
    const numeros = soDigitos(req.query.busca);
    const lista = todos
      .filter(({ busca }) => !termo
        || busca.nome.includes(termo)
        || (numeros.length >= 3 && (busca.telefone.includes(numeros) || busca.cpf.includes(numeros))))
      .map(({ cliente }) => cliente);

    const comPecaEmMaos = todos.filter(({ cliente }) => ['atrasado', 'em_andamento'].includes(cliente.situacao.codigo)).length;
    const resumo = { total: todos.length, comPecaEmMaos };
    res.json({ resumo: { ...resumo, texto: resumoDosClientes(resumo) }, clientes: lista });
  });

  rotas.post('/', async (req, res) => {
    const dados = validarCliente(req.body);
    let linha;
    try {
      const { rows } = await pool.query(
        `INSERT INTO clientes (nome, cpf, telefone, email, busto_cm, cintura_cm, quadril_cm, altura_m)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING *`,
        [dados.nome, dados.cpf, dados.telefone, dados.email, dados.bustoCm, dados.cinturaCm, dados.quadrilCm, dados.alturaM]
      );
      [linha] = rows;
    } catch (erro) {
      if (erro.code === '23505') {
        throw new Conflito('cpf_ja_cadastrado', 'Já existe um cliente com esse CPF.', { campos: { cpf: 'Já existe um cliente com esse CPF.' } });
      }
      throw erro;
    }
    res.status(201).json({
      mensagem: 'Cliente cadastrado.',
      cliente: { ...apresentarCliente(linha), situacao: situacaoDoCliente([]), quantidadeDeAlugueis: 0, quantidadeTexto: textoDaQuantidade(0) }
    });
  });

  // Cliente com o histórico de aluguéis.
  rotas.get('/:id', async (req, res) => {
    const dia = hoje();
    const id = idDaRota(req.params.id, 'Cliente não encontrado.');
    const { rows } = await pool.query('SELECT * FROM clientes WHERE id = $1', [id]);
    if (rows.length === 0) throw new NaoEncontrado('Cliente não encontrado.');

    const { rows: alugueis } = await pool.query(
      `${SELECT_DE_ALUGUEIS} WHERE a.cliente_id = $1 AND a.status <> 'cancelado' ORDER BY a.data_retirada DESC`,
      [id]
    );
    const historico = alugueis.map((linha) => apresentarAluguel(linha, dia));

    res.json({
      cliente: {
        ...apresentarCliente(rows[0]),
        situacao: situacaoDoCliente(historico.map((a) => a.situacao.codigo)),
        quantidadeDeAlugueis: historico.length,
        quantidadeTexto: textoDaQuantidade(historico.length)
      },
      alugueis: historico
    });
  });

  return rotas;
}
