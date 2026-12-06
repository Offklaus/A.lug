// Regras do painel da loja: peças alugadas e valor de cada mês, o gráfico de linha e o que falta voltar para a loja.
import { situacaoDoAluguel } from './alugueis.js';
import { ehMesValido, formatarReais, mesPorExtenso, nomeDoMes, plural, somarMeses } from '../util.js';

export const MESES_DO_PAINEL = 6;

// No campo Mês, a opção que mostra do mês do primeiro aluguel até o atual (?mes=todos).
const TODOS = 'todos';

const NOTA = 'Cada aluguel conta no mês da retirada, inclusive os agendados. Cancelados não contam.';

// O que o gráfico pode mostrar (?grafico=valor); sem pedido, as peças.
const MEDIDAS = {
  pecas: { rotulo: 'Peças alugadas', titulo: 'Peças alugadas por mês' },
  valor: { rotulo: 'Valor (R$)', titulo: 'Valor dos aluguéis por mês' }
};

function maiuscula(texto) {
  return `${texto[0].toUpperCase()}${texto.slice(1)}`;
}

// "Julho a dezembro de 2026", "Agosto de 2026 a janeiro de 2027" ou, num mês só, "Dezembro de 2026".
function textoDoPeriodo(primeiro, ultimo) {
  if (primeiro === ultimo) return nomeDoMes(ultimo);
  if (primeiro.slice(0, 4) === ultimo.slice(0, 4)) {
    return `${maiuscula(mesPorExtenso(primeiro))} a ${mesPorExtenso(ultimo)} de ${ultimo.slice(0, 4)}`;
  }
  return `${nomeDoMes(primeiro)} a ${mesPorExtenso(ultimo)} de ${ultimo.slice(0, 4)}`;
}

// "jul/26": o nome curto do mês, embaixo do gráfico.
function mesCurto(mes) {
  return `${mesPorExtenso(mes).slice(0, 3)}/${mes.slice(2, 4)}`;
}

// 1.000, 12.500: inteiro com o ponto dos milhares.
function comMilhares(numero) {
  return String(numero).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

function indicador(id, rotulo, valor, detalhe, alerta = false) {
  return { id, rotulo, valor, detalhe, alerta };
}

// O mês que o painel mostra: o escolhido no campo Mês (?mes=AAAA-MM), entre o mês do primeiro aluguel e o atual.
// Antes do primeiro aluguel vale o primeiro; inválido ou depois do atual, vale o atual.
function mesDoPainel(pedido, mesAtual, primeiroMes) {
  if (!ehMesValido(pedido) || pedido > mesAtual) return mesAtual;
  return pedido < primeiroMes ? primeiroMes : pedido;
}

// O valor de um mês no campo Mês e no endereço. O mês atual fica vazio: some do endereço.
function valorDoMes(mes, mesAtual) {
  return mes === mesAtual ? '' : mes;
}

// As opções do campo Mês: Todos os meses e, depois, do atual até o mês do primeiro aluguel.
function opcoesDoMes(mesAtual, primeiroMes) {
  const opcoes = [{ valor: TODOS, nome: 'Todos os meses' }];
  for (let mes = mesAtual; mes >= primeiroMes; mes = somarMeses(mes, -1)) {
    opcoes.push({ valor: valorDoMes(mes, mesAtual), nome: nomeDoMes(mes) });
  }
  return opcoes;
}

function mesesEntre(primeiro, ultimo) {
  const lista = [];
  for (let mes = primeiro; mes <= ultimo; mes = somarMeses(mes, 1)) lista.push(mes);
  return lista;
}

// O passo entre as marcas do eixo: 1, 2 ou 5 vezes uma potência de 10, nunca menor que 1.
function passoRedondo(bruto) {
  if (bruto <= 1) return 1;
  const potencia = 10 ** Math.floor(Math.log10(bruto));
  const fator = bruto / potencia;
  if (fator <= 1) return potencia;
  if (fator <= 2) return 2 * potencia;
  if (fator <= 5) return 5 * potencia;
  return 10 * potencia;
}

// As marcas do eixo vertical, em uns quatro passos redondos: do zero até a primeira marca acima do maior valor,
// para o ponto mais alto não encostar no topo do gráfico. Os passos são unidades inteiras (peças, ou reais
// inteiros no gráfico em R$); `escala` diz quanto vale uma unidade no valor dos pontos (100 centavos = R$ 1).
function marcasDoEixo(maior, escala, texto) {
  const maiorEmUnidades = maior / escala;
  const passo = passoRedondo(maiorEmUnidades / 4);
  const topo = (Math.floor(maiorEmUnidades / passo) + 1) * passo;
  const marcas = [];
  for (let unidades = 0; unidades <= topo; unidades += passo) marcas.push({ valor: unidades * escala, texto: texto(unidades) });
  return marcas;
}

// O gráfico de linha dos meses do painel: um ponto por mês, com o texto da dica e as marcas do eixo prontos.
// No gráfico em R$, os pontos e as marcas vêm em centavos, como todo dinheiro da API.
function montarGrafico(linhas, pedido) {
  const medida = pedido === 'valor' ? 'valor' : 'pecas';
  const emReais = medida === 'valor';
  const pontos = linhas.map((linha) => ({
    rotulo: mesCurto(linha.mes),
    valor: emReais ? linha.valorCentavos : linha.pecas,
    dica: `${linha.nome}: ${emReais ? linha.valor : linha.pecasTexto}`
  }));
  const maior = Math.max(...pontos.map((ponto) => ponto.valor));
  return {
    titulo: MEDIDAS[medida].titulo,
    serie: MEDIDAS[medida].rotulo,
    opcoes: Object.entries(MEDIDAS).map(([id, { rotulo }]) => ({ id, rotulo, ativo: id === medida })),
    pontos,
    marcas: emReais ? marcasDoEixo(maior, 100, (reais) => `R$ ${comMilhares(reais)}`) : marcasDoEixo(maior, 1, comMilhares)
  };
}

// alugueis: { dataRetirada, dataDevolucao, status, valorTotalCentavos } de todos os aluguéis da loja.
// pedido: o mês pedido no endereço (?mes=AAAA-MM ou ?mes=todos); sem ele, o painel mostra o mês atual.
// grafico: o que o gráfico mostra (?grafico=valor); sem ele, as peças alugadas.
export function montarPainel({ hoje, alugueis, pedido = '', grafico = '', meses = MESES_DO_PAINEL }) {
  const mesAtual = hoje.slice(0, 7);
  const validos = alugueis.filter((aluguel) => aluguel.status !== 'cancelado');
  const primeiroMes = validos.reduce((menor, aluguel) => {
    const mes = aluguel.dataRetirada.slice(0, 7);
    return mes < menor ? mes : menor;
  }, mesAtual);

  // Todos os meses: do mês do primeiro aluguel até o atual. Um mês: ele e os anteriores, até completar o painel.
  const todos = pedido === TODOS;
  const mes = todos ? mesAtual : mesDoPainel(pedido, mesAtual, primeiroMes);
  const mesAnterior = somarMeses(mes, -1);
  const listaDeMeses = todos
    ? mesesEntre(primeiroMes, mesAtual)
    : Array.from({ length: meses }, (_, i) => somarMeses(mes, i - (meses - 1)));

  // O mês anterior entra na conta mesmo que o painel mostre um mês só: o escolhido é comparado com ele.
  const porMes = new Map([...listaDeMeses, mesAnterior].map((m) => [m, { pecas: 0, centavos: 0 }]));
  let fora = 0;
  let atrasadas = 0;
  for (const aluguel of validos) {
    const doMes = porMes.get(aluguel.dataRetirada.slice(0, 7));
    if (doMes) {
      doMes.pecas += 1;
      doMes.centavos += aluguel.valorTotalCentavos;
    }
    // O que falta devolver é sempre o de hoje, qualquer que seja o mês escolhido.
    const { codigo } = situacaoDoAluguel(aluguel, hoje);
    if (codigo === 'em_andamento' || codigo === 'atrasado') fora += 1;
    if (codigo === 'atrasado') atrasadas += 1;
  }

  const linhas = listaDeMeses.map((m) => {
    const { pecas, centavos } = porMes.get(m);
    return {
      mes: m,
      nome: nomeDoMes(m),
      escolhido: !todos && m === mes,
      pecas,
      pecasTexto: plural(pecas, 'peça', 'peças'),
      valorCentavos: centavos,
      valor: formatarReais(centavos)
    };
  });
  const totalDePecas = linhas.reduce((soma, m) => soma + m.pecas, 0);
  const totalDeCentavos = linhas.reduce((soma, m) => soma + m.valorCentavos, 0);

  let numerosDoMes;
  if (todos) {
    const desde = `Desde ${mesPorExtenso(primeiroMes)} de ${primeiroMes.slice(0, 4)}`;
    numerosDoMes = [
      indicador('pecas', 'Peças alugadas no total', String(totalDePecas), desde),
      indicador('valor', 'Valor dos aluguéis no total', formatarReais(totalDeCentavos), desde)
    ];
  } else {
    const escolhido = linhas.at(-1);
    const anterior = porMes.get(mesAnterior);
    const nomeDoEscolhido = mesPorExtenso(mes);
    const nomeDoAnterior = mesPorExtenso(mesAnterior);
    numerosDoMes = [
      indicador('pecas', `Peças alugadas em ${nomeDoEscolhido}`, String(escolhido.pecas), `Em ${nomeDoAnterior}: ${anterior.pecas}`),
      indicador('valor', `Valor dos aluguéis em ${nomeDoEscolhido}`, escolhido.valor, `Em ${nomeDoAnterior}: ${formatarReais(anterior.centavos)}`)
    ];
  }

  let detalheDaDevolucao;
  if (atrasadas > 0) detalheDaDevolucao = plural(atrasadas, 'atrasada', 'atrasadas');
  else detalheDaDevolucao = fora === 0 ? 'Nenhuma peça fora da loja' : 'Nenhuma atrasada';
  const noMesAtual = !todos && mes === mesAtual;

  return {
    periodo: textoDoPeriodo(listaDeMeses[0], listaDeMeses.at(-1)),
    nota: NOTA,
    navegacao: { valor: todos ? TODOS : valorDoMes(mes, mesAtual), opcoes: opcoesDoMes(mesAtual, primeiroMes) },
    indicadores: [
      ...numerosDoMes,
      indicador('devolver', noMesAtual ? 'Falta devolver' : 'Falta devolver hoje', String(fora), detalheDaDevolucao, atrasadas > 0)
    ],
    meses: linhas,
    total: {
      pecasTexto: plural(totalDePecas, 'peça', 'peças'),
      valor: formatarReais(totalDeCentavos)
    },
    grafico: montarGrafico(linhas, grafico)
  };
}
