// Regras das fotos das peças: até 5 fotos JPG ou PNG de até 5 MB cada. A primeira vira a capa.
import { ErroDeValidacao, idPositivo } from '../util.js';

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

// nome: como a imagem aparece na mensagem ("A foto 2", "A logo"); menor: o que escolher no lugar.
function lerImagem(imagem, { nome, menor }) {
  const texto = typeof imagem?.conteudo === 'string' ? imagem.conteudo : '';
  if (texto.length > TAMANHO_MAXIMO_EM_BASE64) return { erro: `${nome} passa de 5 MB. Escolha ${menor}.` };
  if (!BASE64.test(texto)) return { erro: `${nome} não pôde ser lida. Escolha o arquivo de novo.` };

  const conteudo = Buffer.from(texto, 'base64');
  if (conteudo.length > TAMANHO_MAXIMO_DA_FOTO) return { erro: `${nome} passa de 5 MB. Escolha ${menor}.` };
  const tipo = tipoDaImagem(conteudo);
  if (!tipo) return { erro: `${nome} não é JPG nem PNG.` };
  return { foto: { tipo, conteudo, tamanhoBytes: conteudo.length } };
}

function lerFoto(foto, numero) {
  return lerImagem(foto, { nome: `A foto ${numero}`, menor: 'uma foto menor' });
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

// Edição das fotos de uma peça. atuais: os ids das fotos dela hoje. pedidas: a lista final, em ordem:
// { id } mantém uma foto da peça, { conteudo } é uma foto nova. Sem lista, as fotos não mudam (null).
export function planejarFotos(atuais, pedidas) {
  if (pedidas === undefined || pedidas === null) return null;
  if (!Array.isArray(pedidas)) throw new ErroDeValidacao({ fotos: 'Envie as fotos como uma lista.' });
  if (pedidas.length > FOTOS_POR_PECA) throw new ErroDeValidacao({ fotos: `Envie no máximo ${FOTOS_POR_PECA} fotos.` });

  const erros = [];
  const manter = [];
  const inserir = [];
  const usadas = new Set();
  pedidas.forEach((pedida, indice) => {
    const ordem = indice + 1;
    if (pedida?.id !== undefined) {
      const id = idPositivo(pedida.id);
      if (id === null || !atuais.includes(id)) erros.push(`A foto ${ordem} não é desta peça.`);
      else if (usadas.has(id)) erros.push(`A foto ${ordem} repete uma foto da lista.`);
      else {
        usadas.add(id);
        manter.push({ id, ordem });
      }
      return;
    }
    const lida = lerFoto(pedida, ordem);
    if (lida.erro) erros.push(lida.erro);
    else inserir.push({ ordem, ...lida.foto });
  });
  if (erros.length > 0) throw new ErroDeValidacao({ fotos: erros.join(' ') });
  return { manter, apagar: atuais.filter((id) => !usadas.has(id)), inserir };
}

// A logo da loja segue as regras das fotos: opcional, JPG ou PNG de até 5 MB, conferida pelos bytes.
export function validarLogo(logo) {
  if (logo === undefined || logo === null) return null;
  const lida = lerImagem(logo, { nome: 'A logo', menor: 'uma imagem menor' });
  if (lida.erro) throw new ErroDeValidacao({ logo: lida.erro });
  return lida.foto;
}
