// Regras dos clientes da loja.
import { ErroDeValidacao, formatarNumero, paraNumero, plural, semAcento, soDigitos } from '../util.js';

// Busca por nome, por trecho do telefone ou pelo CPF completo. Trecho de CPF não vale:
// serviria para descobrir os dígitos que a API esconde.
export function combinaComBusca(cliente, busca) {
  const termo = semAcento(busca);
  if (!termo) return true;
  if (semAcento(cliente.nome).includes(termo)) return true;
  const numeros = soDigitos(busca);
  if (numeros.length >= 3 && soDigitos(cliente.telefone).includes(numeros)) return true;
  return numeros.length === 11 && soDigitos(cliente.cpf) === numeros;
}

function texto(valor) {
  return typeof valor === 'string' ? valor.trim() : '';
}

function vazio(valor) {
  return valor === undefined || valor === null || (typeof valor === 'string' && valor.trim() === '');
}

function digitoVerificador(base) {
  let soma = 0;
  for (let i = 0; i < base.length; i += 1) soma += Number(base[i]) * (base.length + 1 - i);
  const resto = (soma * 10) % 11;
  return resto === 10 ? 0 : resto;
}

export function cpfValido(cpf) {
  const digitos = soDigitos(cpf);
  if (digitos.length !== 11 || /^(\d)\1{10}$/.test(digitos)) return false;
  return digitoVerificador(digitos.slice(0, 9)) === Number(digitos[9])
    && digitoVerificador(digitos.slice(0, 10)) === Number(digitos[10]);
}

// A API nunca devolve o CPF inteiro (LGPD): só os seis dígitos do meio.
export function mascararCpf(cpf) {
  const digitos = soDigitos(cpf);
  if (digitos.length !== 11) return null;
  return `•••.${digitos.slice(3, 6)}.${digitos.slice(6, 9)}-••`;
}

export function formatarTelefone(telefone) {
  const d = soDigitos(telefone);
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return telefone;
}

const MEDIDAS = [
  { campo: 'bustoCm', rotulo: 'Busto ou tórax', unidade: 'cm', minimo: 30, maximo: 250 },
  { campo: 'cinturaCm', rotulo: 'Cintura', unidade: 'cm', minimo: 30, maximo: 250 },
  { campo: 'quadrilCm', rotulo: 'Quadril', unidade: 'cm', minimo: 30, maximo: 250 },
  { campo: 'alturaM', rotulo: 'Altura', unidade: 'm', minimo: 0.5, maximo: 2.5 }
];

export function validarCliente(dados = {}) {
  const campos = {};

  const nome = texto(dados.nome);
  if (!nome) campos.nome = 'Informe o nome do cliente.';
  else if (nome.length > 120) campos.nome = 'Use no máximo 120 caracteres no nome.';

  const telefone = soDigitos(dados.telefone);
  if (telefone.length !== 10 && telefone.length !== 11) campos.telefone = 'Informe o telefone com DDD, por exemplo (11) 98765-4321.';

  let cpf = null;
  if (!vazio(dados.cpf)) {
    cpf = soDigitos(dados.cpf);
    if (!cpfValido(cpf)) campos.cpf = 'Esse CPF não é válido. Confira os números.';
  }

  const email = texto(dados.email).toLowerCase() || null;
  if (email && (email.length > 160 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
    campos.email = 'Informe um e-mail válido, por exemplo nome@exemplo.com.';
  }

  const medidas = {};
  for (const medida of MEDIDAS) {
    if (vazio(dados[medida.campo])) {
      medidas[medida.campo] = null;
      continue;
    }
    const valor = paraNumero(dados[medida.campo]);
    if (valor === null || valor < medida.minimo || valor > medida.maximo) {
      campos[medida.campo] = `${medida.rotulo}: informe um valor entre ${formatarNumero(medida.minimo)} e ${formatarNumero(medida.maximo)} ${medida.unidade}.`;
    } else {
      medidas[medida.campo] = valor;
    }
  }

  if (Object.keys(campos).length > 0) throw new ErroDeValidacao(campos);
  return { nome, cpf, telefone, email, ...medidas };
}

export function medidasParaExibir(cliente) {
  return MEDIDAS.map((medida) => {
    const valor = cliente[medida.campo] ?? null;
    return {
      campo: medida.campo,
      rotulo: medida.rotulo,
      valor,
      texto: valor === null ? '—' : `${formatarNumero(valor)} ${medida.unidade}`
    };
  });
}

const PRIORIDADE = ['atrasado', 'em_andamento', 'agendado'];
const TEXTOS = {
  atrasado: 'Devolução atrasada',
  em_andamento: 'Com peça em mãos',
  agendado: 'Aluguel agendado',
  nenhum: 'Sem aluguel ativo'
};

// codigosDosAlugueis: os códigos de situação de cada aluguel do cliente.
export function situacaoDoCliente(codigosDosAlugueis) {
  const codigo = PRIORIDADE.find((c) => codigosDosAlugueis.includes(c)) ?? 'nenhum';
  return { codigo, texto: TEXTOS[codigo] };
}

function partesDoNome(nome) {
  return String(nome ?? '').trim().split(/\s+/).filter(Boolean);
}

// Primeira letra do primeiro e do último nome: "Marina Albuquerque" vira "MA".
export function iniciais(nome) {
  const partes = partesDoNome(nome);
  if (partes.length === 0) return '';
  const ultima = partes.length > 1 ? partes[partes.length - 1][0] : '';
  return `${partes[0][0]}${ultima}`.toUpperCase();
}

export function primeiroNome(nome) {
  return partesDoNome(nome)[0] ?? '';
}

// codigos: a situação de cada cliente. Com peça em mãos é quem tem aluguel em andamento ou atrasado.
const COM_PECA_EM_MAOS = ['atrasado', 'em_andamento'];

export function contagemDosClientes(codigos) {
  return { total: codigos.length, comPecaEmMaos: codigos.filter((codigo) => COM_PECA_EM_MAOS.includes(codigo)).length };
}

export function textoDaQuantidadeDeAlugueis(total) {
  if (total === 0) return 'nenhum aluguel';
  return total === 1 ? '1 aluguel' : `${total} aluguéis`;
}

// Texto para quando a lista de clientes vem vazia; null quando há clientes na lista.
export function listaDeClientesVazia({ encontrados, total }) {
  if (encontrados > 0) return null;
  if (total === 0) return 'Nenhum cliente cadastrado ainda. Use Cadastrar cliente para começar.';
  return 'Nenhum cliente encontrado. Confira a grafia ou cadastre um cliente novo.';
}

export function resumoDosClientes({ total, comPecaEmMaos }) {
  if (total === 0) return 'Nenhum cliente cadastrado ainda';
  const emMaos = comPecaEmMaos === 0 ? 'nenhum com peça em mãos' : comPecaEmMaos === 1 ? '1 com peça em mãos' : `${comPecaEmMaos} com peças em mãos`;
  return `${plural(total, 'cliente', 'clientes')} · ${emMaos}`;
}
