// Tela de aluguéis: lista com situação, valor e as ações que a API libera para cada aluguel.
import { adiar, api, avisoDeErro, avisoDeSucesso, cargaUnica, comParametros, foto, guardarNoEndereco, h, icone, montarMenu } from './base.js';

montarMenu();

const parametros = new URLSearchParams(window.location.search);
const estado = { situacao: parametros.get('situacao') ?? '', busca: parametros.get('busca') ?? '' };

const elemento = (id) => document.getElementById(id);
const resumo = elemento('resumo');
const atrasos = elemento('atrasos');
const aviso = elemento('aviso');
const filtros = elemento('filtros');
const busca = elemento('busca');
const tabela = elemento('tabela');
const linhas = elemento('linhas');
const mensagem = elemento('mensagem');
const novaCarga = cargaUnica();

let ultimo = null;
let avisoAtual = null; // { tipo: 'sucesso' | 'erro', mensagem }
let confirmandoCancelamento = null; // id do aluguel com o cancelamento aberto
let ocupado = false;

busca.value = estado.busca;

function mostrarAtrasados() {
  estado.situacao = 'atrasado';
  estado.busca = '';
  busca.value = '';
  carregar();
}

async function executar(caminho) {
  if (ocupado) return;
  ocupado = true;
  try {
    const resposta = await api(caminho, { metodo: 'POST' });
    avisoAtual = { tipo: 'sucesso', mensagem: resposta.mensagem };
  } catch (erro) {
    avisoAtual = { tipo: 'erro', mensagem: erro.message };
  } finally {
    ocupado = false;
    confirmandoCancelamento = null;
  }
  await carregar();
  aviso.querySelector('[role]')?.setAttribute('tabindex', '-1');
  aviso.querySelector('[role]')?.focus();
}

function acoesDoAluguel(aluguel) {
  const botoes = [];
  if (aluguel.acoes.registrarDevolucao) {
    botoes.push(h('button', {
      type: 'button',
      class: 'botao botao--secundario botao--pequeno',
      'data-foco': `devolver-${aluguel.id}`,
      'aria-label': `Registrar devolução do aluguel ${aluguel.numero}, ${aluguel.peca.nome}`,
      onclick: () => executar(`/alugueis/${aluguel.id}/devolucao`)
    }, 'Registrar devolução'));
  }
  if (aluguel.acoes.cancelar) {
    if (confirmandoCancelamento === aluguel.id) {
      botoes.push(
        h('button', {
          type: 'button',
          class: 'botao botao--secundario botao--alerta botao--pequeno',
          'data-foco': `cancelar-${aluguel.id}`,
          onclick: () => executar(`/alugueis/${aluguel.id}/cancelamento`)
        }, 'Confirmar cancelamento'),
        h('button', {
          type: 'button',
          class: 'botao-texto',
          onclick: () => {
            confirmandoCancelamento = null;
            desenhar(ultimo, `cancelar-${aluguel.id}`);
          }
        }, 'Voltar'));
    } else {
      botoes.push(h('button', {
        type: 'button',
        class: 'botao botao--secundario botao--pequeno',
        'data-foco': `cancelar-${aluguel.id}`,
        'aria-label': `Cancelar o aluguel ${aluguel.numero}, ${aluguel.peca.nome}`,
        onclick: () => {
          confirmandoCancelamento = aluguel.id;
          desenhar(ultimo, `cancelar-${aluguel.id}`);
        }
      }, 'Cancelar'));
    }
  }
  return botoes;
}

function linha(aluguel) {
  return h('tr', {},
    h('td', { class: 'tabela__numero' }, aluguel.numero),
    h('td', {}, h('div', { class: 'tabela__peca' }, foto(aluguel.peca.capa, { classe: 'foto foto--linha' }), aluguel.peca.nome)),
    h('td', {}, aluguel.cliente.nome),
    h('td', {}, h('div', { class: 'tabela__duas-linhas numeros' },
      h('span', {}, aluguel.periodo),
      h('span', { class: 'detalhe' }, aluguel.diasTexto))),
    h('td', { class: 'direita numeros' }, aluguel.valorTotal),
    h('td', {}, h('div', { class: 'tabela__duas-linhas' },
      h('span', { class: `selo selo--${aluguel.situacao.codigo}` }, aluguel.situacao.texto),
      aluguel.situacao.detalhe ? h('span', { class: `detalhe detalhe--${aluguel.situacao.codigo}` }, aluguel.situacao.detalhe) : null)),
    h('td', {}, h('div', { class: 'tabela__acoes' }, acoesDoAluguel(aluguel))));
}

function desenhar(dados, focarEm) {
  const foco = focarEm ?? document.activeElement?.dataset?.foco;
  resumo.textContent = dados.resumo.texto;

  atrasos.replaceChildren(...(dados.atrasados.length > 0
    ? [h('div', { class: 'aviso aviso-atraso' },
      h('div', { class: 'aviso-atraso__corpo' },
        icone('alerta'),
        h('div', { class: 'pilha-curta' },
          h('p', { class: 'aviso-atraso__titulo' }, dados.tituloDosAtrasados),
          dados.atrasados.map((atrasado) => h('p', {}, atrasado.texto)))),
      h('button', { type: 'button', class: 'botao botao--secundario', onclick: mostrarAtrasados }, 'Ver atrasados'))]
    : []));

  aviso.replaceChildren(...(avisoAtual
    ? [avisoAtual.tipo === 'sucesso' ? avisoDeSucesso(avisoAtual.mensagem) : avisoDeErro(avisoAtual.mensagem)]
    : []));

  filtros.replaceChildren(...dados.filtros.map((filtro) => h('button', {
    type: 'button',
    class: 'chip',
    'data-foco': `filtro-${filtro.id}`,
    'aria-pressed': filtro.ativo,
    onclick: () => {
      estado.situacao = filtro.id === 'todos' ? '' : filtro.id;
      avisoAtual = null;
      carregar();
    }
  }, filtro.rotulo, h('span', { class: 'chip__numero' }, filtro.quantidade))));

  linhas.replaceChildren(...dados.alugueis.map(linha));
  tabela.parentElement.hidden = dados.alugueis.length === 0;
  mensagem.replaceChildren(...(dados.alugueis.length === 0
    ? [h('p', { class: 'vazio' }, dados.resumo.total === 0
      ? 'Nenhum aluguel ainda. Use Novo aluguel para registrar o primeiro.'
      : 'Nenhum aluguel encontrado. Confira a busca ou escolha outro filtro.')]
    : []));

  if (foco) document.querySelector(`[data-foco="${foco}"]`)?.focus();
}

async function carregar() {
  const sinal = novaCarga();
  guardarNoEndereco(estado);
  try {
    ultimo = await api(comParametros('/alugueis', estado), { sinal });
    tabela.hidden = false;
    desenhar(ultimo);
  } catch (erro) {
    if (erro.name === 'AbortError') return;
    resumo.textContent = '';
    mensagem.replaceChildren(avisoDeErro(erro.message, carregar));
  }
}

busca.addEventListener('input', adiar(() => {
  estado.busca = busca.value.trim();
  avisoAtual = null;
  carregar();
}));

carregar();
