// Regras das peças do acervo.
import { ErroDeValidacao, dataCurta, formatarReais, paraCentavos, plural } from '../util.js';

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
export function acoesDaPeca(situacao) {
  return { alugar: situacao.codigo !== 'atrasada' };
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
