// Regras das fotos das peças: até 5 fotos JPG ou PNG de até 5 MB cada. A primeira vira a capa.
import { ErroDeValidacao } from '../util.js';

export const FOTOS_POR_PECA = 5;
export const TAMANHO_MAXIMO_DA_FOTO = 5 * 1024 * 1024;
export const TIPOS_DE_FOTO = ['image/jpeg', 'image/png'];
export const TEXTO_DAS_FOTOS = `JPG ou PNG, até ${FOTOS_POR_PECA} fotos de até 5 MB cada`;

// O tipo vem dos primeiros bytes do arquivo, não do que o navegador informa.
const ASSINATURAS = [
  { tipo: 'image/jpeg', bytes: [0xff, 0xd8, 0xff] },
  { tipo: 'image/png', bytes: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] }
];

export function tipoDaImagem(conteudo) {
  const assinatura = ASSINATURAS.find(({ bytes }) => bytes.every((byte, i) => conteudo[i] === byte));
  return assinatura ? assinatura.tipo : null;
}

const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;
const TAMANHO_MAXIMO_EM_BASE64 = Math.ceil(TAMANHO_MAXIMO_DA_FOTO / 3) * 4;

function lerFoto(foto, numero) {
  const texto = typeof foto?.conteudo === 'string' ? foto.conteudo : '';
  if (texto.length > TAMANHO_MAXIMO_EM_BASE64) return { erro: `A foto ${numero} passa de 5 MB. Escolha uma foto menor.` };
  if (!BASE64.test(texto)) return { erro: `A foto ${numero} não pôde ser lida. Escolha o arquivo de novo.` };

  const conteudo = Buffer.from(texto, 'base64');
  if (conteudo.length > TAMANHO_MAXIMO_DA_FOTO) return { erro: `A foto ${numero} passa de 5 MB. Escolha uma foto menor.` };
  const tipo = tipoDaImagem(conteudo);
  if (!tipo) return { erro: `A foto ${numero} não é JPG nem PNG.` };
  return { foto: { tipo, conteudo, tamanhoBytes: conteudo.length } };
}

// fotos: [{ conteudo: '<base64>' }], na ordem em que devem aparecer.
export function validarFotos(fotos) {
  if (fotos === undefined || fotos === null) return [];
  if (!Array.isArray(fotos)) throw new ErroDeValidacao({ fotos: 'Envie as fotos como uma lista.' });
  if (fotos.length > FOTOS_POR_PECA) throw new ErroDeValidacao({ fotos: `Envie no máximo ${FOTOS_POR_PECA} fotos.` });

  const lidas = fotos.map((foto, i) => lerFoto(foto, i + 1));
  const erros = lidas.filter((lida) => lida.erro).map((lida) => lida.erro);
  if (erros.length > 0) throw new ErroDeValidacao({ fotos: erros.join(' ') });
  return lidas.map((lida) => lida.foto);
}
