// Base das telas: monta elementos, fala com a API e desenha o menu lateral.
// As telas não calculam nada: mostram os textos, números e ações que a API devolve.

// ---------- Elementos ----------

// h('a', { class: 'botao', href: '/' }, 'Texto', outroElemento). Texto vira nó de texto, nunca HTML.
export function h(tag, atributos = {}, ...filhos) {
  const elemento = document.createElement(tag);
  for (const [nome, valor] of Object.entries(atributos ?? {})) {
    if (valor === null || valor === undefined) continue;
    if (nome.startsWith('on') && typeof valor === 'function') {
      elemento.addEventListener(nome.slice(2).toLowerCase(), valor);
    } else if (nome.startsWith('aria-') || nome.startsWith('data-')) {
      elemento.setAttribute(nome, String(valor));
    } else if (typeof valor === 'boolean') {
      if (valor) elemento.setAttribute(nome, '');
    } else {
      elemento.setAttribute(nome, String(valor));
    }
  }
  for (const filho of filhos.flat(Infinity)) {
    if (filho === null || filho === undefined || filho === false) continue;
    elemento.append(filho instanceof Node ? filho : document.createTextNode(String(filho)));
  }
  return elemento;
}

const ICONES = {
  cabide: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M20.5 14a3.5 3.5 0 1 1 3.5 3.5V21"/><path d="M24 21 7 32.5c-1 .7-.5 2.5.8 2.5h32.4c1.3 0 1.8-1.8.8-2.5L24 21z"/></svg>',
  calendario: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4.5" width="14" height="12.5" rx="2"/><path d="M3 8.5h14M7 2.5v4M13 2.5v4"/></svg>',
  cliente: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><circle cx="10" cy="7" r="3.2"/><path d="M3.8 17c.8-3.2 3.3-5 6.2-5s5.4 1.8 6.2 5"/></svg>',
  mais: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-linecap="round"><path d="M8 3v10M3 8h10"/></svg>',
  busca: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
  alerta: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-linecap="round"><circle cx="10" cy="10" r="8"/><path d="M10 6v5M10 14h.01"/></svg>',
  camera: '<svg viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="9" width="30" height="24" rx="4"/><circle cx="20" cy="21" r="6"/><path d="M14 9l2-4h8l2 4"/></svg>',
  certo: '<svg viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7.5 6 10l5-6"/></svg>',
  fechar: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-linecap="round"><path d="M4 4l8 8M12 4l-8 8"/></svg>',
  anterior: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M10 3 5 8l5 5"/></svg>',
  proximo: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="m6 3 5 5-5 5"/></svg>'
};

// Ícones fixos, escritos aqui mesmo (nunca vindos da API).
export function icone(nome, { tamanho = 20, traco = 1.5 } = {}) {
  const modelo = document.createElement('template');
  modelo.innerHTML = ICONES[nome];
  const svg = modelo.content.firstElementChild;
  svg.setAttribute('width', tamanho);
  svg.setAttribute('height', tamanho);
  svg.setAttribute('stroke-width', traco);
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  return svg;
}

// Foto da peça, ou o cabide quando ela ainda não tem foto.
export function foto(url, { classe = 'foto', alt = '', comTexto = false } = {}) {
  if (url) return h('div', { class: classe }, h('img', { src: url, alt, loading: 'lazy', decoding: 'async' }));
  return h('div', { class: classe }, icone('cabide', { tamanho: classe === 'foto' ? 44 : 28, traco: 1.2 }), comTexto ? h('span', {}, 'Sem foto') : null);
}

export function avisoDeSucesso(mensagem, ...extras) {
  return h('div', { class: 'aviso', role: 'status' },
    h('p', { class: 'aviso__texto' }, h('span', { class: 'ponto ponto--salvia', 'aria-hidden': 'true' }), mensagem),
    ...extras);
}

export function avisoDeErro(mensagem, aoTentarDeNovo) {
  return h('div', { class: 'aviso aviso--alerta', role: 'alert' },
    icone('alerta'),
    h('div', { class: 'bloco' },
      h('p', {}, mensagem),
      aoTentarDeNovo ? h('button', { type: 'button', class: 'botao botao--secundario botao--pequeno', onclick: aoTentarDeNovo }, 'Tentar de novo') : null));
}

export function adiar(funcao, espera = 250) {
  let relogio;
  return (...argumentos) => {
    clearTimeout(relogio);
    relogio = setTimeout(() => funcao(...argumentos), espera);
  };
}

// ---------- API ----------

export class ErroDaApi extends Error {
  constructor(status, erro) {
    super(erro?.mensagem ?? 'Não foi possível concluir. Tente de novo em instantes.');
    this.name = 'ErroDaApi';
    this.status = status;
    this.codigo = erro?.codigo ?? 'desconhecido';
    this.campos = erro?.campos ?? {};
  }
}

export async function api(caminho, { metodo = 'GET', corpo, sinal } = {}) {
  let resposta;
  try {
    resposta = await fetch(`/api${caminho}`, {
      method: metodo,
      headers: corpo === undefined ? {} : { 'content-type': 'application/json' },
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
      signal: sinal
    });
  } catch (falha) {
    if (falha.name === 'AbortError') throw falha;
    throw new ErroDaApi(0, { codigo: 'sem_conexao', mensagem: 'Não consegui falar com o sistema. Confira se ele está ligado e tente de novo.' });
  }
  const dados = await resposta.json().catch(() => null);
  if (!resposta.ok) throw new ErroDaApi(resposta.status, dados?.erro);
  return dados;
}

export function comParametros(caminho, parametros) {
  const busca = new URLSearchParams();
  for (const [nome, valor] of Object.entries(parametros)) {
    if (valor !== null && valor !== undefined && valor !== '') busca.set(nome, valor);
  }
  const texto = busca.toString();
  return texto ? `${caminho}?${texto}` : caminho;
}

// Guarda o estado da tela no endereço, para recarregar a página sem perder filtro ou seleção.
export function guardarNoEndereco(parametros) {
  const endereco = comParametros(window.location.pathname, parametros);
  window.history.replaceState(null, '', endereco);
}

// Cada carga nova cancela a anterior, para uma resposta atrasada não sobrescrever a mais recente.
export function cargaUnica() {
  let controle = null;
  return () => {
    controle?.abort();
    controle = new AbortController();
    return controle.signal;
  };
}

// ---------- Erros de campo ----------
// Cada campo tem [data-entrada="nome"] no controle e [data-erro="nome"] onde a mensagem aparece.

export function limparErros(raiz) {
  raiz.querySelectorAll('[data-erro]').forEach((caixa) => {
    caixa.textContent = '';
    caixa.hidden = true;
  });
  raiz.querySelectorAll('[aria-invalid]').forEach((entrada) => entrada.removeAttribute('aria-invalid'));
}

export function mostrarErros(raiz, campos) {
  limparErros(raiz);
  const semLugar = [];
  let primeiro = null;
  for (const [nome, mensagem] of Object.entries(campos ?? {})) {
    const caixa = raiz.querySelector(`[data-erro="${nome}"]`);
    if (!caixa) {
      semLugar.push(mensagem);
      continue;
    }
    caixa.textContent = mensagem;
    caixa.hidden = false;
    const entrada = raiz.querySelector(`[data-entrada="${nome}"]`);
    if (entrada) entrada.setAttribute('aria-invalid', 'true');
    primeiro ??= entrada ?? caixa;
  }
  return { primeiro, semLugar };
}

// ---------- Menu lateral ----------

const ITENS_DO_MENU = [
  { secao: 'acervo', href: '/', rotulo: 'Acervo', icone: 'cabide', traco: 3 },
  { secao: 'alugueis', href: '/alugueis.html', rotulo: 'Aluguéis', icone: 'calendario', traco: 1.3 },
  { secao: 'clientes', href: '/clientes.html', rotulo: 'Clientes', icone: 'cliente', traco: 1.3 }
];

// <body data-secao="acervo"> marca o item; data-subpagina indica uma tela dentro da seção.
export function montarMenu() {
  const { secao, subpagina } = document.body.dataset;
  document.getElementById('menu').replaceChildren(
    h('div', { class: 'menu__marca' },
      h('a', { class: 'marca', href: '/' }, 'A.lug'),
      h('span', { class: 'menu__sub' }, 'Aluguel de roupas')),
    h('nav', { class: 'menu__nav', 'aria-label': 'Principal' },
      h('span', { class: 'menu__rotulo' }, 'Menu'),
      ITENS_DO_MENU.map((item) => h('a', {
        class: 'menu__item',
        href: item.href,
        'aria-current': item.secao === secao ? (subpagina ? 'true' : 'page') : null
      }, icone(item.icone, { traco: item.traco }), item.rotulo)))
  );
}
