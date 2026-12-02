// Regras das lojas: o cadastro, a loja inicial e para onde a pessoa vai depois do login.
import { cpfValido, formatarTelefone, mascararCpf } from './clientes.js';
import { validarLogo } from './fotos.js';
import { ErroDeValidacao, mesPorExtenso, soDigitos, validarJuntos } from '../util.js';

export const UFS = ['AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO'];

function texto(valor) {
  return typeof valor === 'string' ? valor.trim() : '';
}

// Pesos 5,4,3,2,9,8,7,6,5,4,3,2 para o primeiro dígito e 6,5,4,...,2 para o segundo.
function digitoDoCnpj(base) {
  let soma = 0;
  let peso = base.length - 7;
  for (const caractere of base) {
    soma += Number(caractere) * peso;
    peso = peso === 2 ? 9 : peso - 1;
  }
  const resto = soma % 11;
  return resto < 2 ? 0 : 11 - resto;
}

export function cnpjValido(cnpj) {
  const digitos = soDigitos(cnpj);
  if (digitos.length !== 14 || /^(\d)\1{13}$/.test(digitos)) return false;
  return digitoDoCnpj(digitos.slice(0, 12)) === Number(digitos[12])
    && digitoDoCnpj(digitos.slice(0, 13)) === Number(digitos[13]);
}

// Os campos de texto da loja: [nome do campo, mensagem se faltar (null = opcional), tamanho máximo, mensagem do tamanho].
const CAMPOS_DE_TEXTO = [
  ['nome', 'Informe o nome da loja.', 120, 'Use no máximo 120 caracteres no nome.'],
  ['razaoSocial', null, 200, 'Use no máximo 200 caracteres na razão social.'],
  ['rua', 'Informe a rua.', 200, 'Use no máximo 200 caracteres na rua.'],
  ['numero', 'Informe o número.', 20, 'Use no máximo 20 caracteres no número.'],
  ['complemento', null, 100, 'Use no máximo 100 caracteres no complemento.'],
  ['bairro', 'Informe o bairro.', 100, 'Use no máximo 100 caracteres no bairro.'],
  ['cidade', 'Informe a cidade.', 100, 'Use no máximo 100 caracteres na cidade.']
];

function validarDados(dados) {
  const campos = {};
  const loja = {};

  for (const [nome, seFaltar, maximo, seGrande] of CAMPOS_DE_TEXTO) {
    const valor = texto(dados[nome]);
    if (!valor && seFaltar) campos[nome] = seFaltar;
    else if (valor.length > maximo) campos[nome] = seGrande;
    loja[nome] = valor || null;
  }

  // CNPJ (14 dígitos) ou CPF (11), opcional; se vier, os dígitos verificadores precisam bater.
  const documento = texto(dados.documento);
  loja.documento = documento ? soDigitos(documento) : null;
  if (documento && !cnpjValido(documento) && !cpfValido(documento)) {
    campos.documento = 'Esse CNPJ ou CPF não é válido. Confira os números.';
  }

  loja.whatsapp = soDigitos(dados.whatsapp);
  if (loja.whatsapp.length !== 10 && loja.whatsapp.length !== 11) {
    campos.whatsapp = 'Informe o WhatsApp com DDD, por exemplo (11) 98765-4321.';
  }

  loja.email = texto(dados.email).toLowerCase();
  if (!loja.email) campos.email = 'Informe o e-mail da loja.';
  else if (loja.email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(loja.email)) {
    campos.email = 'Informe um e-mail válido, por exemplo contato@sualoja.com.br.';
  }

  loja.instagram = texto(dados.instagram).replace(/^@/, '') || null;
  if (loja.instagram && !/^[A-Za-z0-9._]{1,30}$/.test(loja.instagram)) {
    campos.instagram = 'Use só letras, números, ponto e sublinhado no Instagram, por exemplo @sualoja.';
  }

  loja.cep = soDigitos(dados.cep);
  if (loja.cep.length !== 8) campos.cep = 'Informe o CEP com 8 números, por exemplo 01310-100.';

  loja.uf = texto(dados.uf).toUpperCase();
  if (!UFS.includes(loja.uf)) campos.uf = 'Informe a UF com 2 letras, por exemplo SP.';

  if (Object.keys(campos).length > 0) throw new ErroDeValidacao(campos);
  return loja;
}

// Dados da loja (cadastro e Minha loja), já no formato do banco: só dígitos no documento, no
// WhatsApp e no CEP; UF maiúscula; Instagram sem @. Os erros dos campos e da logo vêm juntos.
export function validarLoja(dados = {}) {
  const [loja, logo] = validarJuntos(() => validarDados(dados ?? {}), () => validarLogo(dados?.logo));
  return { ...loja, logo };
}

function formatarCnpj(digitos) {
  return `${digitos.slice(0, 2)}.${digitos.slice(2, 5)}.${digitos.slice(5, 8)}/${digitos.slice(8, 12)}-${digitos.slice(12)}`;
}

// Os dados guardados da loja (como validarLoja os deixa) no formato de digitar, para Minha loja.
// O CPF não sai inteiro (princípio V): o campo vem em branco e documento traz só o mascarado; sem
// o campo documento no pedido, o que está guardado continua.
export function formularioDaLoja(loja) {
  let campoDoDocumento = '';
  let documento = null;
  if (loja.documento?.length === 14) {
    campoDoDocumento = formatarCnpj(loja.documento);
    documento = { texto: `CNPJ ${campoDoDocumento}`, mascarado: false };
  } else if (loja.documento?.length === 11) {
    documento = { texto: `CPF ${mascararCpf(loja.documento)}`, mascarado: true };
  }
  return {
    formulario: {
      nome: loja.nome,
      razaoSocial: loja.razaoSocial ?? '',
      documento: campoDoDocumento,
      whatsapp: loja.whatsapp ? formatarTelefone(loja.whatsapp) : '',
      email: loja.email ?? '',
      instagram: loja.instagram ? `@${loja.instagram}` : '',
      cep: loja.cep ? `${loja.cep.slice(0, 5)}-${loja.cep.slice(5)}` : '',
      rua: loja.rua ?? '',
      numero: loja.numero ?? '',
      complemento: loja.complemento ?? '',
      bairro: loja.bairro ?? '',
      cidade: loja.cidade ?? '',
      uf: loja.uf ?? ''
    },
    documento
  };
}

// dataCivil: AAAA-MM-DD do cadastro da loja, no fuso da loja.
export function textoDesde(dataCivil) {
  return `Na A.lug desde ${mesPorExtenso(dataCivil.slice(0, 7))} de ${dataCivil.slice(0, 4)}`;
}

// A loja inicial (os dados de antes das várias lojas) fica com quem entrar com o e-mail configurado
// em EMAIL_DA_PRIMEIRA_LOJA. Sem e-mail configurado, ninguém a assume.
export function assumeLojaInicial({ email, emailDaPrimeiraLoja }) {
  const esperado = texto(emailDaPrimeiraLoja).toLowerCase();
  return esperado !== '' && texto(email).toLowerCase() === esperado;
}

// Sem conta, o login falhou: volta para Entrar com o aviso. Conta sem loja cadastra a loja primeiro.
export function destinoDepoisDoLogin({ conta, loja }) {
  if (!conta) return '/entrar?erro=1';
  return loja ? '/' : '/nova-loja';
}