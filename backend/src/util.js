// Utilidades compartilhadas: erros de negócio, datas civis e dinheiro.

export class ErroDeNegocio extends Error {
  constructor(status, codigo, mensagem, detalhes = {}) {
    super(mensagem);
    this.name = 'ErroDeNegocio';
    this.status = status;
    this.codigo = codigo;
    this.detalhes = detalhes;
  }
}

export class ErroDeValidacao extends ErroDeNegocio {
  constructor(campos) {
    super(422, 'dados_invalidos', 'Confira os campos destacados.', { campos });
    this.name = 'ErroDeValidacao';
  }
}

export class NaoEncontrado extends ErroDeNegocio {
  constructor(mensagem) {
    super(404, 'nao_encontrado', mensagem);
    this.name = 'NaoEncontrado';
  }
}

export class Conflito extends ErroDeNegocio {
  constructor(codigo, mensagem, detalhes = {}) {
    super(409, codigo, mensagem, detalhes);
    this.name = 'Conflito';
  }
}

// IDs são colunas `integer` no PostgreSQL: de 1 a 2147483647. Fora disso o banco recusaria a
// consulta com erro, então aqui viram "não existe". Aceita número ou texto só com dígitos.
const MAIOR_ID = 2_147_483_647;

export function idPositivo(valor) {
  const texto = typeof valor === 'number' ? String(valor) : typeof valor === 'string' ? valor.trim() : '';
  if (!/^\d+$/.test(texto)) return null;
  const id = Number(texto);
  return id >= 1 && id <= MAIOR_ID ? id : null;
}

export function idDaRota(valor, mensagemSeNaoExistir) {
  const id = idPositivo(valor);
  if (id === null) throw new NaoEncontrado(mensagemSeNaoExistir);
  return id;
}

// Datas civis no formato AAAA-MM-DD: sem hora e sem fuso, comparáveis como texto.
const FORMATO_DATA = /^\d{4}-\d{2}-\d{2}$/;
const UM_DIA_MS = 86_400_000;
export const FUSO_DA_LOJA = 'America/Sao_Paulo';

function emMs(data) {
  return Date.parse(`${data}T00:00:00Z`);
}

export function ehDataValida(texto) {
  if (typeof texto !== 'string' || !FORMATO_DATA.test(texto)) return false;
  const [ano, mes, dia] = texto.split('-').map(Number);
  const data = new Date(Date.UTC(ano, mes - 1, dia));
  return data.getUTCFullYear() === ano && data.getUTCMonth() === mes - 1 && data.getUTCDate() === dia;
}

export function diasEntre(inicio, fim) {
  return Math.round((emMs(fim) - emMs(inicio)) / UM_DIA_MS);
}

export function somarDias(data, dias) {
  return new Date(emMs(data) + dias * UM_DIA_MS).toISOString().slice(0, 10);
}

export function dataCurta(data) {
  const [, mes, dia] = data.split('-');
  return `${dia}/${mes}`;
}

export function dataCompleta(data) {
  const [ano, mes, dia] = data.split('-');
  return `${dia}/${mes}/${ano}`;
}

export function hojeNaLoja(agora = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: FUSO_DA_LOJA, year: 'numeric', month: '2-digit', day: '2-digit' }).format(agora);
}

export function mesAnoNaLoja(momento) {
  return new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO_DA_LOJA, month: '2-digit', year: 'numeric' }).format(momento);
}

// Meses no formato AAAA-MM, para o calendário.
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const SEMANA_CURTA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const SEMANA_LONGA = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];

export function ehMesValido(texto) {
  return typeof texto === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(texto);
}

// 0 = domingo ... 6 = sábado
export function diaDaSemana(data) {
  return new Date(emMs(data)).getUTCDay();
}

export function somarMeses(mes, quantidade) {
  const [ano, numero] = mes.split('-').map(Number);
  const total = ano * 12 + (numero - 1) + quantidade;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}`;
}

export function diasDoMes(mes) {
  const [ano, numero] = mes.split('-').map(Number);
  const quantidade = new Date(Date.UTC(ano, numero, 0)).getUTCDate();
  return Array.from({ length: quantidade }, (_, i) => `${mes}-${String(i + 1).padStart(2, '0')}`);
}

export function mesPorExtenso(mes) {
  return MESES[Number(mes.slice(5, 7)) - 1];
}

export function nomeDoMes(mes) {
  const nome = mesPorExtenso(mes);
  return `${nome[0].toUpperCase()}${nome.slice(1)} de ${mes.slice(0, 4)}`;
}

export function dataComSemana(data) {
  return `${SEMANA_CURTA[diaDaSemana(data)]}, ${dataCompleta(data)}`;
}

export function diaPorExtenso(data) {
  return `${Number(data.slice(8, 10))} de ${mesPorExtenso(data.slice(0, 7))}, ${SEMANA_LONGA[diaDaSemana(data)]}`;
}

export function plural(quantidade, singular, varios) {
  return `${quantidade} ${quantidade === 1 ? singular : varios}`;
}

// Roda várias validações e junta os erros de campo de todas num só ErroDeValidacao.
export function validarJuntos(...validacoes) {
  const campos = {};
  const resultados = validacoes.map((validar) => {
    try {
      return validar();
    } catch (erro) {
      if (!(erro instanceof ErroDeValidacao)) throw erro;
      Object.assign(campos, erro.detalhes.campos);
      return null;
    }
  });
  if (Object.keys(campos).length > 0) throw new ErroDeValidacao(campos);
  return resultados;
}

// Dinheiro sempre em centavos (número inteiro).
export function formatarReais(centavos) {
  const sinal = centavos < 0 ? '-' : '';
  const absoluto = Math.abs(centavos);
  const inteiro = Math.floor(absoluto / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const resto = String(absoluto % 100).padStart(2, '0');
  return `${sinal}R$ ${inteiro},${resto}`;
}

// Aceita 180, "180", "180,00", "R$ 1.234,56" ou "99.9". Devolve null se não for um valor positivo legível.
export function paraCentavos(valor) {
  if (typeof valor === 'number') return Number.isFinite(valor) ? Math.round(valor * 100) : null;
  if (typeof valor !== 'string') return null;
  let texto = valor.replace(/R\$/i, '').replace(/\s/g, '');
  if (texto.includes(',')) texto = texto.replace(/\./g, '').replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(texto)) return null;
  return Math.round(Number(texto) * 100);
}

export function paraNumero(valor) {
  if (typeof valor === 'number') return Number.isFinite(valor) ? valor : null;
  if (typeof valor !== 'string') return null;
  const texto = valor.trim().replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(texto)) return null;
  return Number(texto);
}

export function formatarNumero(numero) {
  return numero.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
}

export function semAcento(texto) {
  return String(texto ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}

export function soDigitos(texto) {
  return String(texto ?? '').replace(/\D/g, '');
}
