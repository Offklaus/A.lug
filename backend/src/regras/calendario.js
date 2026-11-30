// Calendário da tela de novo aluguel: o estado de cada dia e o que acontece quando ele é tocado.
import { dataCurta, diaDaSemana, diaPorExtenso, diasDoMes, ehDataValida, ehMesValido, mesPorExtenso, nomeDoMes, somarMeses } from '../util.js';
import { periodoOcupado } from './alugueis.js';

// Primeiro toque escolhe a retirada; o segundo, num dia igual ou depois dela, escolhe a devolução.
// Qualquer outro toque recomeça a escolha pela retirada.
export function proximaSelecao({ retirada = null, devolucao = null } = {}, data) {
  if (retirada && !devolucao && data >= retirada) return { retirada, devolucao: data };
  return { retirada: data, devolucao: null };
}

// O mês que o calendário mostra: o pedido, ou o da retirada, ou o de hoje. Nunca um mês que já passou.
export function mesDoCalendario({ pedido, retirada, hoje }) {
  const mesDeHoje = hoje.slice(0, 7);
  const mes = ehMesValido(pedido) ? pedido : ehDataValida(retirada) ? retirada.slice(0, 7) : mesDeHoje;
  return mes < mesDeHoje ? mesDeHoje : mes;
}

const DESCRICAO_DO_ESTADO = {
  livre: 'livre',
  reservado: 'já alugado',
  escolhido: 'no período escolhido',
  conflito: 'já alugado, em conflito com o período escolhido',
  passado: 'já passou'
};

const CABECALHO = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

function estaReservado(data, reservas) {
  return reservas.some((r) => r.dataRetirada <= data && data <= r.dataDevolucao);
}

// mes: 'AAAA-MM'; reservas: aluguéis da peça com o nome do cliente; selecao: { retirada, devolucao }.
export function montarCalendario({ mes, hoje, reservas = [], selecao = {} }) {
  // A peça atrasada fica ocupada em todos os dias até a devolução (periodoOcupado); o texto mostra as datas originais.
  const ativas = reservas.filter((r) => r.status === 'ativo').map((r) => ({ ...periodoOcupado(r, hoje), original: r }));
  const retirada = ehDataValida(selecao.retirada) ? selecao.retirada : null;
  const fimEscolhido = ehDataValida(selecao.devolucao) ? selecao.devolucao : retirada;
  const temPeriodo = Boolean(retirada && fimEscolhido && retirada <= fimEscolhido);

  const datas = diasDoMes(mes);
  const dias = datas.map((data) => {
    const passou = data < hoje;
    const reservado = estaReservado(data, ativas);
    const escolhido = temPeriodo && retirada <= data && data <= fimEscolhido;
    let estado = reservado ? 'reservado' : 'livre';
    if (escolhido) estado = reservado ? 'conflito' : 'escolhido';
    if (passou) estado = 'passado';
    const ehHoje = data === hoje;

    return {
      data,
      numero: Number(data.slice(8, 10)),
      estado,
      hoje: ehHoje,
      selecionavel: !passou,
      rotulo: `${diaPorExtenso(data)}, ${DESCRICAO_DO_ESTADO[estado]}${ehHoje ? ', hoje' : ''}`,
      aoTocar: passou ? null : proximaSelecao({ retirada: selecao.retirada, devolucao: selecao.devolucao }, data)
    };
  });

  const primeiro = datas[0];
  const ultimo = datas[datas.length - 1];
  const doMes = ativas
    .filter((r) => r.dataRetirada <= ultimo && primeiro <= r.dataDevolucao)
    .sort((a, b) => a.dataRetirada.localeCompare(b.dataRetirada))
    .map((r) => ({
      texto: `${dataCurta(r.original.dataRetirada)} a ${dataCurta(r.original.dataDevolucao)} · ${r.cliente}${r.atrasadoDesde ? ' · ainda não voltou' : ''}`
    }));

  const nome = mesPorExtenso(mes);
  return {
    mes,
    titulo: nomeDoMes(mes),
    instrucao: 'Toque no dia da retirada e depois no da devolução.',
    cabecalho: CABECALHO,
    diasVazios: diaDaSemana(primeiro),
    dias,
    anterior: mes > hoje.slice(0, 7) ? somarMeses(mes, -1) : null,
    proximo: somarMeses(mes, 1),
    tituloDasReservas: `Aluguéis desta peça em ${nome}`,
    semReservas: `Nenhum aluguel desta peça em ${nome}.`,
    reservas: doMes
  };
}
