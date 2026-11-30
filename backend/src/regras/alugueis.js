// Regras dos aluguéis. A principal: uma peça não pode ser alugada num período que já está alugado.
import { Conflito, ErroDeNegocio, ErroDeValidacao, dataComSemana, dataCurta, diasEntre, ehDataValida, formatarReais, plural } from '../util.js';

export const DURACAO_MAXIMA_DIAS = 30;

// Os dias de retirada e de devolução contam como dias alugados.
export function validarPeriodo({ dataRetirada, dataDevolucao } = {}, hoje) {
  const campos = {};
  if (!ehDataValida(dataRetirada)) campos.dataRetirada = 'Informe a data de retirada (AAAA-MM-DD).';
  if (!ehDataValida(dataDevolucao)) campos.dataDevolucao = 'Informe a data de devolução (AAAA-MM-DD).';

  if (Object.keys(campos).length === 0) {
    if (dataRetirada < hoje) campos.dataRetirada = 'A retirada não pode ser num dia que já passou.';
    if (dataDevolucao < dataRetirada) campos.dataDevolucao = 'A devolução não pode ser antes da retirada.';
    else if (diasEntre(dataRetirada, dataDevolucao) + 1 > DURACAO_MAXIMA_DIAS) {
      campos.dataDevolucao = `Um aluguel pode durar no máximo ${DURACAO_MAXIMA_DIAS} dias.`;
    }
  }

  if (Object.keys(campos).length > 0) throw new ErroDeValidacao(campos);
  return { dataRetirada, dataDevolucao, dias: diasEntre(dataRetirada, dataDevolucao) + 1 };
}

export function periodosSeSobrepoem(a, b) {
  return a.dataRetirada <= b.dataDevolucao && b.dataRetirada <= a.dataDevolucao;
}

// Um aluguel ativo e atrasado ocupa a peça sem data para acabar: enquanto a devolução não for
// registrada, nenhum aluguel novo cabe, em data nenhuma. `atrasadoDesde` guarda a devolução prevista.
const SEM_DATA_PARA_VOLTAR = '9999-12-31';

export function periodoOcupado(aluguel, hoje) {
  const atrasado = aluguel.status === 'ativo' && aluguel.dataRetirada <= hoje && aluguel.dataDevolucao < hoje;
  return atrasado ? { ...aluguel, dataDevolucao: SEM_DATA_PARA_VOLTAR, atrasadoDesde: aluguel.dataDevolucao } : aluguel;
}

// Aluguéis da peça que já deviam ter voltado e não voltaram.
function atrasosDaPeca(alugueisDaPeca, hoje) {
  return alugueisDaPeca
    .filter((aluguel) => aluguel.status === 'ativo')
    .map((aluguel) => periodoOcupado(aluguel, hoje))
    .filter((aluguel) => aluguel.atrasadoDesde);
}

// Só aluguéis ativos ocupam a peça. Devolvidos e cancelados liberam os dias.
export function encontrarConflitos(periodo, alugueisDaPeca, hoje) {
  if (!hoje) throw new Error('encontrarConflitos precisa saber que dia é hoje.');
  return alugueisDaPeca
    .filter((aluguel) => aluguel.status === 'ativo')
    .map((aluguel) => periodoOcupado(aluguel, hoje))
    .filter((aluguel) => periodosSeSobrepoem(periodo, aluguel))
    .sort((a, b) => a.dataRetirada.localeCompare(b.dataRetirada));
}

// Com um atraso, só a devolução libera a peça, então o recado é esse, mesmo que haja outros
// aluguéis no período. Sem atraso, a mensagem lista os períodos já alugados.
export function mensagemDeConflito(conflitos) {
  const atrasado = conflitos.find((c) => c.atrasadoDesde);
  if (atrasado) {
    return `Essa peça ainda não voltou do aluguel que terminava em ${dataCurta(atrasado.atrasadoDesde)}. Registre a devolução para liberar novos aluguéis.`;
  }
  const periodos = conflitos.map((c) => `${dataCurta(c.dataRetirada)} a ${dataCurta(c.dataDevolucao)}`);
  return `Essa peça já está alugada de ${periodos.join(' e de ')}. Escolha um período que não passe por esses dias.`;
}

// Os períodos em conflito como as telas mostram: a devolução de um atrasado é a data prevista.
export function periodosEmConflito(conflitos) {
  return conflitos.map((c) => ({ dataRetirada: c.dataRetirada, dataDevolucao: c.atrasadoDesde ?? c.dataDevolucao }));
}

export function garantirSemConflito(periodo, alugueisDaPeca, hoje) {
  const conflitos = encontrarConflitos(periodo, alugueisDaPeca, hoje);
  if (conflitos.length > 0) {
    throw new Conflito('periodo_indisponivel', mensagemDeConflito(conflitos), { conflitos: periodosEmConflito(conflitos) });
  }
}

export function calcularValorTotal(valorDiariaCentavos, dias) {
  return valorDiariaCentavos * dias;
}

export function situacaoDoAluguel(aluguel, hoje) {
  if (aluguel.status === 'cancelado') return { codigo: 'cancelado', texto: 'Cancelado', detalhe: '' };
  if (aluguel.status === 'devolvido') {
    return { codigo: 'devolvido', texto: 'Devolvido', detalhe: `Devolvido em ${dataCurta(aluguel.devolvidoEm ?? aluguel.dataDevolucao)}` };
  }
  if (hoje < aluguel.dataRetirada) {
    return { codigo: 'agendado', texto: 'Agendado', detalhe: `Retirada em ${dataCurta(aluguel.dataRetirada)}` };
  }
  if (hoje > aluguel.dataDevolucao) {
    const atraso = diasEntre(aluguel.dataDevolucao, hoje);
    return { codigo: 'atrasado', texto: 'Atrasado', detalhe: atraso === 1 ? 'Há 1 dia' : `Há ${atraso} dias`, diasDeAtraso: atraso };
  }
  const faltam = diasEntre(hoje, aluguel.dataDevolucao);
  const detalhe = faltam === 0 ? 'Devolve hoje' : faltam === 1 ? 'Devolve amanhã' : `Devolve em ${dataCurta(aluguel.dataDevolucao)}`;
  return { codigo: 'em_andamento', texto: 'Em andamento', detalhe };
}

// O backend diz quais botões a tela pode mostrar para cada aluguel.
export function acoesPermitidas(aluguel, hoje) {
  const ativo = aluguel.status === 'ativo';
  return {
    registrarDevolucao: ativo && hoje >= aluguel.dataRetirada,
    cancelar: ativo && hoje < aluguel.dataRetirada
  };
}

export function garantirQuePodeDevolver(aluguel, hoje) {
  if (aluguel.status !== 'ativo') throw new ErroDeNegocio(409, 'aluguel_encerrado', 'Esse aluguel já foi encerrado.');
  if (hoje < aluguel.dataRetirada) {
    throw new ErroDeNegocio(409, 'aluguel_nao_iniciado', 'A peça ainda não foi retirada. Para desistir de um aluguel agendado, cancele o aluguel.');
  }
}

export function garantirQuePodeCancelar(aluguel, hoje) {
  if (aluguel.status !== 'ativo') throw new ErroDeNegocio(409, 'aluguel_encerrado', 'Esse aluguel já foi encerrado.');
  if (hoje >= aluguel.dataRetirada) {
    throw new ErroDeNegocio(409, 'aluguel_iniciado', 'Só dá para cancelar antes do dia da retirada. Se a peça já saiu, registre a devolução.');
  }
}

export const ORDEM_DAS_SITUACOES = ['atrasado', 'em_andamento', 'agendado', 'devolvido', 'cancelado'];

// Atrasados primeiro, depois em andamento e agendados (por data de retirada); encerrados por último, do mais recente.
export function compararAlugueis(a, b) {
  const diferenca = ORDEM_DAS_SITUACOES.indexOf(a.situacao.codigo) - ORDEM_DAS_SITUACOES.indexOf(b.situacao.codigo);
  if (diferenca !== 0) return diferenca;
  const encerrado = a.situacao.codigo === 'devolvido' || a.situacao.codigo === 'cancelado';
  return encerrado ? b.dataRetirada.localeCompare(a.dataRetirada) : a.dataRetirada.localeCompare(b.dataRetirada);
}

export function textoDosDias(dias) {
  return plural(dias, 'dia', 'dias');
}

// contagem: { total, atrasado, em_andamento, agendado, devolvido, cancelado }
export function resumoDosAlugueis(contagem) {
  if (contagem.total === 0) return 'Nenhum aluguel ainda';
  const fora = contagem.atrasado + contagem.em_andamento;
  const foraTexto = fora === 0 ? 'nenhuma peça fora da loja' : plural(fora, 'peça fora da loja', 'peças fora da loja');
  const agendados = contagem.agendado === 0 ? 'nenhum agendado' : plural(contagem.agendado, 'agendado', 'agendados');
  return `${plural(contagem.total, 'aluguel', 'aluguéis')} · ${foraTexto} · ${agendados}`;
}

export function tituloDosAtrasados(quantidade) {
  return quantidade === 1 ? '1 devolução atrasada' : `${quantidade} devoluções atrasadas`;
}

// codigos: a situação de cada aluguel. Quantos há no total e em cada situação.
export function contagemDosAlugueis(codigos) {
  const contagem = { total: codigos.length, atrasado: 0, em_andamento: 0, agendado: 0, devolvido: 0, cancelado: 0 };
  for (const codigo of codigos) contagem[codigo] += 1;
  return contagem;
}

// Uma linha do aviso de atrasos. detalhe: o detalhe da situação atrasada ("Há 4 dias").
export function avisoDeAtraso({ peca, cliente, dataDevolucao, detalhe }) {
  return `${peca}, com ${cliente}, devia ter voltado em ${dataCurta(dataDevolucao)} (${detalhe.toLowerCase()}).`;
}

// Texto para quando a lista de aluguéis vem vazia; null quando há aluguéis na lista.
export function listaDeAlugueisVazia({ encontrados, total }) {
  if (encontrados > 0) return null;
  if (total === 0) return 'Nenhum aluguel ainda. Use Novo aluguel para registrar o primeiro.';
  return 'Nenhum aluguel encontrado. Confira a busca ou escolha outro filtro.';
}

const FILTROS_DOS_ALUGUEIS = [
  { id: 'todos', rotulo: 'Todos', chave: 'total' },
  { id: 'atrasado', rotulo: 'Atrasados', chave: 'atrasado' },
  { id: 'em_andamento', rotulo: 'Em andamento', chave: 'em_andamento' },
  { id: 'agendado', rotulo: 'Agendados', chave: 'agendado' },
  { id: 'devolvido', rotulo: 'Devolvidos', chave: 'devolvido' },
  { id: 'cancelado', rotulo: 'Cancelados', chave: 'cancelado' }
];

// Cancelados só aparecem como filtro quando existe algum.
function filtrosVisiveis(contagem) {
  return FILTROS_DOS_ALUGUEIS.filter((f) => f.id !== 'cancelado' || contagem.cancelado > 0);
}

// O filtro que vale para a lista: o pedido no endereço, se for um dos que aparecem na tela.
// Qualquer outro (desconhecido, repetido ou Cancelados escondido) vale como Todos, para a
// lista e o filtro marcado sempre concordarem.
export function filtroDosAlugueis(contagem, pedido) {
  return filtrosVisiveis(contagem).some((f) => f.id === pedido) ? pedido : 'todos';
}

export function filtrosDosAlugueis(contagem, filtroAtual) {
  const atual = filtroDosAlugueis(contagem, filtroAtual);
  return filtrosVisiveis(contagem).map(({ id, rotulo, chave }) => ({ id, rotulo, quantidade: contagem[chave], ativo: id === atual }));
}

// Tudo o que a tela de novo aluguel mostra além do calendário: resumo, valor, conflito,
// a dica embaixo do botão e se o botão de confirmar fica liberado.
// peca: { valorDiariaCentavos, caucaoCentavos } ou null; reservas: aluguéis da peça; selecao: { retirada, devolucao }.
export function planejarAluguel({ hoje, peca, cliente, reservas = [], selecao = {} }) {
  const retirada = selecao.retirada || null;
  const devolucao = selecao.devolucao || null;

  let periodo = null;
  let erro = null;
  if (retirada) {
    try {
      periodo = validarPeriodo({ dataRetirada: retirada, dataDevolucao: devolucao ?? retirada }, hoje);
    } catch (falha) {
      if (!(falha instanceof ErroDeValidacao)) throw falha;
      const { dataRetirada, dataDevolucao } = falha.detalhes.campos;
      erro = { mensagem: dataRetirada ?? dataDevolucao };
    }
  }

  // Peça que ainda não voltou de um aluguel atrasado: bloqueada antes mesmo de escolher as datas.
  const atrasos = peca ? atrasosDaPeca(reservas, hoje) : [];
  const conflitos = atrasos.length > 0 ? atrasos : periodo ? encontrarConflitos(periodo, reservas, hoje) : [];
  const conflito = conflitos.length > 0 ? { mensagem: mensagemDeConflito(conflitos) } : null;
  const completo = Boolean(peca && periodo && devolucao);

  const resumo = {
    retirada: ehDataValida(retirada) ? dataComSemana(retirada) : 'Escolha no calendário',
    devolucao: ehDataValida(devolucao) ? dataComSemana(devolucao) : 'Escolha no calendário',
    valorRotulo: completo ? `${textoDosDias(periodo.dias)} × ${formatarReais(peca.valorDiariaCentavos)}` : 'Valor do aluguel',
    valor: completo ? formatarReais(calcularValorTotal(peca.valorDiariaCentavos, periodo.dias)) : '—',
    caucao: !peca ? '—' : peca.caucaoCentavos > 0 ? formatarReais(peca.caucaoCentavos) : 'Sem caução'
  };

  let dica;
  if (!peca) dica = 'Escolha a peça.';
  else if (atrasos.length > 0) dica = 'Registre a devolução da peça para liberar novos aluguéis.';
  else if (erro || conflito) dica = 'Mude as datas para liberar a confirmação.';
  else if (!retirada) dica = 'Escolha o dia da retirada.';
  else if (!devolucao) dica = 'Agora escolha o dia da devolução.';
  else if (!cliente) dica = 'Escolha o cliente para confirmar.';
  else dica = 'Os dias escolhidos ficam bloqueados para outros clientes.';

  return { resumo, conflito, erro, dica, podeConfirmar: Boolean(completo && cliente && !conflito && !erro) };
}
