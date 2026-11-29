// Tela de novo aluguel. A API diz tudo: o estado de cada dia, o que muda ao tocar num dia,
// o valor, o conflito, a dica e se o botão de confirmar fica liberado. A tela só guarda as escolhas.
import { ErroDaApi, adiar, api, avisoDeErro, avisoDeSucesso, cargaUnica, comParametros, foto, guardarNoEndereco, h, icone, montarMenu } from './base.js';

montarMenu();

const parametros = new URLSearchParams(window.location.search);
const estado = {
  peca: parametros.get('peca') ?? '',
  cliente: parametros.get('cliente') ?? '',
  retirada: parametros.get('retirada') ?? '',
  devolucao: parametros.get('devolucao') ?? '',
  mes: parametros.get('mes') ?? ''
};

const elemento = (id) => document.getElementById(id);
const falha = elemento('falha');
const areaPeca = elemento('area-peca');
const areaCliente = elemento('area-cliente');
const resumo = elemento('resumo');
const avisos = elemento('avisos');
const confirmar = elemento('confirmar');
const dica = elemento('dica');
const calendario = elemento('area-calendario');

const novaCarga = cargaUnica();
const novaBuscaDeClientes = cargaUnica();

let ultimo = null;
let aviso = null; // { tipo: 'sucesso' | 'erro', mensagem } depois de confirmar
let enviando = false;
let trocandoPeca = false;
let trocandoCliente = false;
let listaDePecas = null;
let carregandoPecas = false;
let chaveDaPeca = null;
let chaveDoCliente = null;

avisos.className = 'bloco';

// ---------- Peça ----------

function garantirListaDePecas() {
  if (listaDePecas || carregandoPecas) return;
  carregandoPecas = true;
  api('/pecas')
    .then((dados) => {
      listaDePecas = dados.pecas;
      chaveDaPeca = null;
      if (ultimo) desenharPeca(ultimo);
    })
    .catch((erro) => falha.replaceChildren(avisoDeErro(erro.message)))
    .finally(() => { carregandoPecas = false; });
}

function desenharPeca(dados) {
  const chave = `${dados.peca?.id ?? ''}|${trocandoPeca}|${Boolean(listaDePecas)}`;
  if (chave === chaveDaPeca) return;
  chaveDaPeca = chave;

  if (dados.peca && !trocandoPeca) {
    const peca = dados.peca;
    areaPeca.replaceChildren(h('div', { class: 'cartao cartao-peca' },
      foto(peca.capa, { classe: 'foto foto--miniatura' }),
      h('div', { class: 'cartao-peca__textos' },
        h('span', { class: 'rotulo' }, 'Peça'),
        h('h2', { class: 'peca__nome' }, peca.nome),
        h('p', { class: 'legenda' }, peca.ficha.detalhes),
        h('p', { class: 'legenda numeros' }, peca.ficha.precos),
        h('div', {}, h('button', {
          type: 'button',
          class: 'botao-texto',
          onclick: () => {
            trocandoPeca = true;
            garantirListaDePecas();
            desenharPeca(ultimo);
            elemento('escolha-peca')?.focus();
          }
        }, 'Trocar peça')))));
    return;
  }

  areaPeca.replaceChildren(h('div', { class: 'campo' },
    h('label', { class: 'campo__rotulo', for: 'escolha-peca' }, 'Peça'),
    h('select', {
      class: 'entrada',
      id: 'escolha-peca',
      onchange: (evento) => {
        if (!evento.target.value) return;
        estado.peca = evento.target.value;
        trocandoPeca = false;
        aviso = null;
        carregar();
      }
    },
    h('option', { value: '' }, listaDePecas ? 'Escolha a peça' : 'Carregando as peças…'),
    (listaDePecas ?? []).map((peca) => h('option', { value: peca.id, selected: String(peca.id) === estado.peca }, `${peca.nome} · ${peca.ficha.resumo}`))),
    dados.peca
      ? h('div', {}, h('button', { type: 'button', class: 'botao-texto', onclick: () => { trocandoPeca = false; desenharPeca(ultimo); } }, `Manter ${dados.peca.nome}`))
      : null));
}

// ---------- Cliente ----------

function escolherCliente(id) {
  estado.cliente = String(id);
  trocandoCliente = false;
  aviso = null;
  carregar();
}

function desenharCliente(dados) {
  const chave = `${dados.cliente?.id ?? ''}|${trocandoCliente}`;
  if (chave === chaveDoCliente) return;
  chaveDoCliente = chave;

  if (dados.cliente && !trocandoCliente) {
    areaCliente.replaceChildren(h('div', { class: 'campo' },
      h('span', { class: 'campo__rotulo' }, 'Cliente'),
      h('div', { class: 'escolhido' },
        h('span', { class: 'peca__nome' }, dados.cliente.nome),
        h('button', {
          type: 'button',
          class: 'botao-texto',
          onclick: () => {
            trocandoCliente = true;
            desenharCliente(ultimo);
            elemento('busca-cliente')?.focus();
          }
        }, 'Trocar cliente'))));
    return;
  }

  const resultados = h('ul', { class: 'resultados', 'aria-label': 'Clientes encontrados' });
  const entrada = h('input', {
    class: 'entrada',
    id: 'busca-cliente',
    type: 'search',
    placeholder: 'Nome, CPF ou telefone',
    autocomplete: 'off',
    'aria-describedby': 'ajuda-cliente'
  });
  entrada.addEventListener('input', adiar(async () => {
    const termo = entrada.value.trim();
    if (!termo) {
      resultados.replaceChildren();
      return;
    }
    try {
      const { clientes } = await api(comParametros('/clientes', { busca: termo }), { sinal: novaBuscaDeClientes() });
      resultados.replaceChildren(...(clientes.length === 0
        ? [h('li', { class: 'legenda' }, 'Nenhum cliente encontrado com essa busca.')]
        : clientes.slice(0, 6).map((cliente) => h('li', {},
          h('button', { type: 'button', class: 'resultado', onclick: () => escolherCliente(cliente.id) },
            h('span', { class: 'linha-cliente__nome' }, cliente.nome),
            h('span', { class: 'legenda numeros' }, cliente.telefone))))));
    } catch (erro) {
      if (erro.name !== 'AbortError') resultados.replaceChildren(h('li', { class: 'campo__erro' }, erro.message));
    }
  }));

  areaCliente.replaceChildren(h('div', { class: 'campo' },
    h('label', { class: 'campo__rotulo', for: 'busca-cliente' }, 'Cliente'),
    entrada,
    h('p', { class: 'legenda', id: 'ajuda-cliente' }, 'Busque pelo nome, CPF ou telefone. Cliente novo? ', h('a', { href: '/clientes.html?novo=1' }, 'Cadastre aqui'), '.'),
    resultados,
    dados.cliente
      ? h('div', {}, h('button', { type: 'button', class: 'botao-texto', onclick: () => { trocandoCliente = false; desenharCliente(ultimo); } }, `Manter ${dados.cliente.nome}`))
      : null));
}

// ---------- Resumo, avisos e botão ----------

function desenharResumo(dados) {
  const linhas = [
    ['Retirada', dados.resumo.retirada],
    ['Devolução', dados.resumo.devolucao],
    [dados.resumo.valorRotulo, dados.resumo.valor],
    ['Caução, devolvida na entrega', dados.resumo.caucao]
  ];
  resumo.replaceChildren(...linhas.flatMap(([titulo, valor]) => [h('dt', {}, titulo), h('dd', {}, valor)]));

  const lista = [];
  if (aviso?.tipo === 'sucesso') lista.push(avisoDeSucesso(aviso.mensagem, h('a', { class: 'botao-texto', href: '/alugueis.html' }, 'Ver aluguéis')));
  if (aviso?.tipo === 'erro') lista.push(avisoDeErro(aviso.mensagem));
  if (dados.erro) lista.push(avisoDeErro(dados.erro.mensagem));
  if (dados.conflito) lista.push(avisoDeErro(dados.conflito.mensagem));
  avisos.replaceChildren(...lista);
  avisos.hidden = lista.length === 0;

  confirmar.disabled = enviando || !dados.podeConfirmar;
  dica.textContent = dados.dica;
}

// ---------- Calendário ----------

function tocarDia(dia) {
  if (!dia.aoTocar) return;
  estado.retirada = dia.aoTocar.retirada;
  estado.devolucao = dia.aoTocar.devolucao ?? '';
  aviso = null;
  carregar();
}

function irParaMes(mes) {
  if (!mes) return;
  estado.mes = mes;
  carregar();
}

function desenharCalendario(dados) {
  if (!dados.calendario) {
    calendario.replaceChildren(
      h('h2', { class: 'subtitulo-secao', id: 'titulo-mes' }, 'Calendário'),
      h('p', { class: 'texto-suave' }, 'Escolha a peça para ver os dias livres e os já alugados.'));
    return;
  }

  const mes = dados.calendario;
  calendario.replaceChildren(
    h('div', { class: 'calendario__topo' },
      h('div', { class: 'cabecalho__titulos' },
        h('h2', { class: 'subtitulo-secao', id: 'titulo-mes' }, mes.titulo),
        h('p', { class: 'legenda' }, mes.instrucao)),
      h('div', { class: 'calendario__navegacao' },
        h('button', { type: 'button', class: 'calendario__seta', 'data-foco': 'mes-anterior', 'aria-label': 'Mês anterior', disabled: !mes.anterior, onclick: () => irParaMes(mes.anterior) }, icone('anterior', { tamanho: 16 })),
        h('button', { type: 'button', class: 'calendario__seta', 'data-foco': 'mes-proximo', 'aria-label': 'Próximo mês', onclick: () => irParaMes(mes.proximo) }, icone('proximo', { tamanho: 16 })))),
    h('div', { class: 'semana', 'aria-hidden': 'true' }, mes.cabecalho.map((dia) => h('span', {}, dia))),
    h('div', { class: 'dias' },
      Array.from({ length: mes.diasVazios }, () => h('span', { 'aria-hidden': 'true' })),
      mes.dias.map((dia) => h('button', {
        type: 'button',
        class: `dia dia--${dia.estado}${dia.hoje ? ' dia--hoje' : ''}`,
        'data-foco': `dia-${dia.data}`,
        'aria-label': dia.rotulo,
        'aria-pressed': dia.estado === 'escolhido' || dia.estado === 'conflito',
        disabled: !dia.selecionavel,
        onclick: () => tocarDia(dia)
      }, dia.numero))),
    h('div', { class: 'legenda-calendario' },
      h('span', {}, h('span', { class: 'amostra amostra--reservado', 'aria-hidden': 'true' }), 'Já alugado'),
      h('span', {}, h('span', { class: 'amostra amostra--escolhido', 'aria-hidden': 'true' }), 'Período escolhido'),
      h('span', {}, h('span', { class: 'amostra amostra--conflito', 'aria-hidden': 'true' }), 'Conflito com outro aluguel')),
    h('div', { class: 'reservas' },
      h('span', { class: 'rotulo' }, mes.tituloDasReservas),
      mes.reservas.length > 0 ? mes.reservas.map((reserva) => h('p', {}, reserva.texto)) : h('p', { class: 'legenda' }, mes.semReservas)));
}

// ---------- Carga ----------

async function carregar() {
  const sinal = novaCarga();
  guardarNoEndereco(estado);
  try {
    const dados = await api(comParametros('/alugueis/novo', estado), { sinal });
    ultimo = dados;
    falha.replaceChildren();

    const foco = document.activeElement?.dataset?.foco;
    desenharPeca(dados);
    desenharCliente(dados);
    desenharResumo(dados);
    desenharCalendario(dados);
    if (foco) {
      const alvo = document.querySelector(`[data-foco="${foco}"]:not(:disabled)`) ?? document.querySelector('[data-foco="mes-proximo"]');
      alvo?.focus();
    }
    if (!dados.peca || trocandoPeca) garantirListaDePecas();
  } catch (erro) {
    if (erro.name === 'AbortError') return;
    // Peça ou cliente do endereço que não existem mais: limpa a escolha e avisa.
    if (erro instanceof ErroDaApi && erro.status === 422 && (erro.campos.peca || erro.campos.cliente)) {
      if (erro.campos.peca) estado.peca = '';
      if (erro.campos.cliente) estado.cliente = '';
      aviso = { tipo: 'erro', mensagem: Object.values(erro.campos).join(' ') };
      carregar();
      return;
    }
    falha.replaceChildren(avisoDeErro(erro.message, carregar));
  }
}

confirmar.addEventListener('click', async () => {
  if (!ultimo?.podeConfirmar || enviando) return;
  enviando = true;
  confirmar.disabled = true;
  confirmar.textContent = 'Confirmando…';
  try {
    const resposta = await api('/alugueis', {
      metodo: 'POST',
      corpo: {
        pecaId: ultimo.peca.id,
        clienteId: ultimo.cliente.id,
        dataRetirada: ultimo.selecao.retirada,
        dataDevolucao: ultimo.selecao.devolucao
      }
    });
    aviso = { tipo: 'sucesso', mensagem: resposta.mensagem };
    estado.retirada = '';
    estado.devolucao = '';
  } catch (erro) {
    aviso = { tipo: 'erro', mensagem: erro.message };
  } finally {
    enviando = false;
    confirmar.textContent = 'Confirmar aluguel';
  }
  await carregar();
});

carregar();
