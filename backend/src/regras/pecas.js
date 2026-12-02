// Regras das peças do acervo.
import { situacaoDoAluguel } from './alugueis.js';
import { ErroDeValidacao, dataCompleta, dataCurta, formatarReais, paraCentavos, plural } from '../util.js';

export const CATEGORIAS = ['Vestido', 'Terno', 'Blazer', 'Saia', 'Macacão', 'Acessório'];
export const OCASIOES = ['Casamento', 'Formatura', 'Festa', 'Trabalho', 'Dia a dia'];
export const TAMANHOS = ['PP', 'P', 'M', 'G', 'GG'];
export const CARACTERISTICAS_SUGERIDAS = ['Com forro', 'Bordado à mão', 'Fenda lateral', 'Alça regulável', 'Zíper invisível', 'Com bojo'];
const MAX_CARACTERISTICAS = 20;

function texto(valor) {
  return typeof valor === 'string' ? valor.trim() : '';
}

function vazio(valor) {
  return valor === undefined || valor === null || (typeof valor === 'string' && valor.trim() === '');
}

export function validarPeca(dados = {}) {
  const campos = {};

  const nome = texto(dados.nome);
  if (!nome) campos.nome = 'Dê um nome para a peça.';
  else if (nome.length > 120) campos.nome = 'Use no máximo 120 caracteres no nome.';

  const categoria = texto(dados.categoria);
  if (!CATEGORIAS.includes(categoria)) campos.categoria = `Escolha uma categoria: ${CATEGORIAS.join(', ')}.`;

  const ocasiao = texto(dados.ocasiao) || null;
  if (ocasiao && !OCASIOES.includes(ocasiao)) campos.ocasiao = `Escolha uma ocasião: ${OCASIOES.join(', ')}.`;

  const tamanho = texto(dados.tamanho).toUpperCase();
  if (!TAMANHOS.includes(tamanho)) campos.tamanho = 'Escolha um tamanho: PP, P, M, G ou GG.';

  const cor = texto(dados.cor) || null;
  if (cor && cor.length > 60) campos.cor = 'Use no máximo 60 caracteres na cor.';

  const tecido = texto(dados.tecido) || null;
  if (tecido && tecido.length > 60) campos.tecido = 'Use no máximo 60 caracteres no tecido.';

  const cuidados = texto(dados.cuidados) || null;
  if (cuidados && cuidados.length > 500) campos.cuidados = 'Use no máximo 500 caracteres nos cuidados.';

  const caracteristicas = [];
  if (!vazio(dados.caracteristicas)) {
    if (!Array.isArray(dados.caracteristicas)) {
      campos.caracteristicas = 'Envie as características como uma lista.';
    } else {
      const vistas = new Set();
      for (const item of dados.caracteristicas) {
        const caracteristica = texto(item);
        const chave = caracteristica.toLowerCase();
        if (!caracteristica || vistas.has(chave)) continue;
        vistas.add(chave);
        caracteristicas.push(caracteristica);
      }
      if (caracteristicas.length > MAX_CARACTERISTICAS) campos.caracteristicas = `Use no máximo ${MAX_CARACTERISTICAS} características.`;
      else if (caracteristicas.some((c) => c.length > 60)) campos.caracteristicas = 'Cada característica pode ter até 60 caracteres.';
    }
  }

  const valorDiariaCentavos = paraCentavos(dados.valorDiaria);
  if (valorDiariaCentavos === null || valorDiariaCentavos <= 0) campos.valorDiaria = 'Informe o valor da diária, por exemplo 180,00.';

  const caucaoCentavos = vazio(dados.caucao) ? 0 : paraCentavos(dados.caucao);
  if (caucaoCentavos === null || caucaoCentavos < 0) campos.caucao = 'Informe a caução, por exemplo 300,00, ou deixe em branco.';

  if (Object.keys(campos).length > 0) throw new ErroDeValidacao(campos);
  return { nome, categoria, ocasiao, tamanho, cor, tecido, caracteristicas, cuidados, valorDiariaCentavos, caucaoCentavos };
}

// alugueis: [{ dataRetirada, dataDevolucao, status }]. Só aluguéis ativos já retirados tiram a peça da loja.
export function situacaoDaPeca(alugueis, hoje) {
  const fora = alugueis.filter((a) => a.status === 'ativo' && a.dataRetirada <= hoje);

  const atrasado = fora
    .filter((a) => a.dataDevolucao < hoje)
    .sort((a, b) => a.dataDevolucao.localeCompare(b.dataDevolucao))[0];
  if (atrasado) {
    return { codigo: 'atrasada', texto: `Devolução atrasada desde ${dataCurta(atrasado.dataDevolucao)}`, data: atrasado.dataDevolucao };
  }

  const emCurso = fora.find((a) => a.dataDevolucao >= hoje);
  if (emCurso) {
    return { codigo: 'alugada', texto: `Alugada até ${dataCurta(emCurso.dataDevolucao)}`, data: emCurso.dataDevolucao };
  }

  return { codigo: 'disponivel', texto: 'Disponível', data: null };
}

// Peça disponível ou alugada no prazo pode receber um aluguel novo nos dias livres (uma peça
// alugada hoje pode ser reservada para depois da devolução). Peça com devolução atrasada não:
// só volta a ser alugada depois que a devolução for registrada.
// Editar vale em qualquer situação: mudar a diária só vale para aluguéis novos.
export function acoesDaPeca(situacao) {
  return { alugar: situacao.codigo !== 'atrasada', editar: true };
}

// codigos: a situação de cada peça. "Alugadas" é tudo o que está fora da loja, inclusive as atrasadas.
export function contagemDoAcervo(codigos) {
  const disponiveis = codigos.filter((codigo) => codigo === 'disponivel').length;
  return { total: codigos.length, disponiveis, alugadas: codigos.length - disponiveis };
}

// Disponíveis: só as que estão na loja. Alugadas: as fora da loja, atrasadas incluídas.
// Qualquer outro filtro (Todas, vazio ou desconhecido) mostra todas, como o filtro marcado.
export function pecaPassaNoFiltro(codigo, filtro) {
  if (filtro === 'disponivel') return codigo === 'disponivel';
  if (filtro === 'alugada') return codigo !== 'disponivel';
  return true;
}

// Texto para quando a lista do acervo vem vazia; null quando há peças na lista.
export function acervoVazio({ encontradas, total, busca }) {
  if (encontradas > 0) return null;
  if (total === 0) return 'Nenhuma peça cadastrada ainda. Use Cadastrar roupa para começar o acervo.';
  if (busca) return 'Nenhuma peça encontrada com esse nome. Confira a grafia ou limpe a busca.';
  return 'Nenhuma peça nessa situação agora.';
}

export function resumoDoAcervo({ total, disponiveis }) {
  if (total === 0) return 'Nenhuma peça cadastrada ainda';
  return `${plural(total, 'peça cadastrada', 'peças cadastradas')} · ${plural(disponiveis, 'disponível', 'disponíveis')} hoje`;
}

const FILTROS_DO_ACERVO = [
  { id: 'todas', rotulo: 'Todas', chave: 'total' },
  { id: 'disponivel', rotulo: 'Disponíveis', chave: 'disponiveis' },
  { id: 'alugada', rotulo: 'Alugadas', chave: 'alugadas' }
];

export function filtrosDoAcervo(resumo, filtroAtual) {
  const atual = FILTROS_DO_ACERVO.some((f) => f.id === filtroAtual) ? filtroAtual : 'todas';
  return FILTROS_DO_ACERVO.map(({ id, rotulo, chave }) => ({ id, rotulo, quantidade: resumo[chave], ativo: id === atual }));
}

// Textos prontos da peça: cartão do acervo (resumo) e cartão do novo aluguel (detalhes e preços).
export function fichaDaPeca({ tamanho, tecido, cor, valorDiariaCentavos, caucaoCentavos }) {
  const diaria = `${formatarReais(valorDiariaCentavos)} por dia`;
  return {
    resumo: `Tamanho ${tamanho} · ${diaria}`,
    detalhes: [`Tamanho ${tamanho}`, tecido, cor].filter(Boolean).join(' · '),
    precos: `${diaria} · ${caucaoCentavos > 0 ? `caução ${formatarReais(caucaoCentavos)}` : 'sem caução'}`
  };
}

// Ficha completa do detalhe: só o que foi preenchido, na ordem da tela. As características vão à parte.
const CAMPOS_DA_FICHA = [
  ['categoria', 'Categoria'],
  ['ocasiao', 'Ocasião'],
  ['tamanho', 'Tamanho'],
  ['cor', 'Cor'],
  ['tecido', 'Tecido'],
  ['cuidados', 'Cuidados']
];

export function detalhesDaPeca(peca) {
  return CAMPOS_DA_FICHA.filter(([campo]) => peca[campo]).map(([campo, rotulo]) => ({ rotulo, valor: peca[campo] }));
}

export function alugueisDaPecaVazio(quantidade) {
  return quantidade > 0 ? null : 'Esta peça ainda não foi alugada.';
}

// criadaEm e alteradaEm: datas AAAA-MM-DD no fuso da loja; alteradaEm é null se a peça nunca mudou.
export function datasDaPeca({ criadaEm, alteradaEm }) {
  const cadastro = `Cadastrada em ${dataCompleta(criadaEm)}`;
  return alteradaEm ? `${cadastro} · última alteração em ${dataCompleta(alteradaEm)}` : cadastro;
}

// Valor em centavos no formato dos campos de dinheiro ("1.234,56"), que validarPeca aceita de volta.
// Zero fica em branco: a caução em branco é "sem caução".
export function valorParaCampo(centavos) {
  return centavos > 0 ? formatarReais(centavos).replace('R$ ', '') : '';
}

// Como cada tipo de aluguel que impede a exclusão aparece no motivo.
const DESCRICAO_DO_BLOQUEIO = {
  agendado: ['aluguel agendado', 'aluguéis agendados'],
  em_andamento: ['aluguel em andamento', 'aluguéis em andamento'],
  atrasado: ['aluguel atrasado', 'aluguéis atrasados']
};

// alugueis: os da peça, sem os cancelados ({ id, dataRetirada, dataDevolucao, status, devolvidoEm, cliente }).
// Só sai do acervo a peça sem aluguel ativo (em andamento ou atrasado) nem agendado; os devolvidos
// continuam no histórico dos clientes. Devolve o título e o texto do diálogo, prontos.
export function podeExcluirPeca({ nome, alugueis }, hoje) {
  const bloqueios = alugueis
    .filter((aluguel) => aluguel.status === 'ativo')
    .sort((a, b) => a.dataRetirada.localeCompare(b.dataRetirada))
    .map((aluguel) => ({
      id: aluguel.id,
      periodo: `${dataCurta(aluguel.dataRetirada)} a ${dataCurta(aluguel.dataDevolucao)}`,
      cliente: aluguel.cliente,
      situacao: situacaoDoAluguel(aluguel, hoje)
    }));

  if (bloqueios.length > 0) {
    const codigos = new Set(bloqueios.map((bloqueio) => bloqueio.situacao.codigo));
    const [um, varios] = codigos.size === 1 ? DESCRICAO_DO_BLOQUEIO[[...codigos][0]] : ['aluguel ativo ou agendado', 'aluguéis ativos ou agendados'];
    const lista = bloqueios.map((bloqueio) => `${bloqueio.periodo} · ${bloqueio.cliente}`).join('; ');
    return {
      pode: false,
      titulo: 'Essa peça ainda não pode ser excluída',
      texto: `Ela tem ${plural(bloqueios.length, um, varios)}: ${lista}. Cancele ou conclua os aluguéis ativos e agendados antes de excluir.`,
      bloqueios
    };
  }

  const devolvidos = alugueis.filter((aluguel) => aluguel.status === 'devolvido').length;
  let historico = '';
  if (devolvidos === 1) historico = ' O aluguel já devolvido continua no histórico do cliente.';
  if (devolvidos > 1) historico = ` Os ${devolvidos} aluguéis já devolvidos continuam no histórico dos clientes.`;
  return { pode: true, titulo: `Excluir ${nome}?`, texto: `A peça sai do acervo e não pode mais ser alugada.${historico}`, bloqueios: [] };
}

export function textoDaPecaExcluida(nome) {
  return `${nome} não aparece mais no acervo.`;
}