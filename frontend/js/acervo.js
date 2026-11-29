// Tela do acervo: mostra as peças, a situação de cada uma e os filtros, tudo como a API devolve.
import { adiar, api, avisoDeErro, cargaUnica, comParametros, foto, guardarNoEndereco, h, montarMenu } from './base.js';

montarMenu();

const parametros = new URLSearchParams(window.location.search);
const estado = { situacao: parametros.get('situacao') ?? '', busca: parametros.get('busca') ?? '' };

const resumo = document.getElementById('resumo');
const filtros = document.getElementById('filtros');
const busca = document.getElementById('busca');
const mensagem = document.getElementById('mensagem');
const pecas = document.getElementById('pecas');
const novaCarga = cargaUnica();

busca.value = estado.busca;

function cartao(peca) {
  return h('article', { class: 'peca' },
    foto(peca.capa, { alt: `Foto de ${peca.nome}`, comTexto: true }),
    h('div', { class: 'peca__textos' },
      h('h2', { class: 'peca__nome' }, peca.nome),
      h('p', { class: 'legenda numeros' }, peca.ficha.resumo),
      h('div', { class: 'peca__rodape' },
        h('span', { class: `situacao situacao--${peca.situacao.codigo}` },
          h('span', { class: 'ponto', 'aria-hidden': 'true' }),
          peca.situacao.texto),
        peca.acoes.alugar
          ? h('a', { class: 'botao-texto', href: `/novo-aluguel.html?peca=${peca.id}`, 'aria-label': `Alugar ${peca.nome}` }, 'Alugar')
          : null)));
}

function textoSemPecas(dados) {
  if (dados.resumo.total === 0) return 'Nenhuma peça cadastrada ainda. Use Cadastrar roupa para começar o acervo.';
  if (estado.busca) return 'Nenhuma peça encontrada com esse nome. Confira a grafia ou limpe a busca.';
  return 'Nenhuma peça nessa situação agora.';
}

function desenhar(dados) {
  const filtroFocado = document.activeElement?.dataset?.filtro;

  resumo.textContent = dados.resumo.texto;
  filtros.replaceChildren(...dados.filtros.map((filtro) => h('button', {
    type: 'button',
    class: 'chip',
    'data-filtro': filtro.id,
    'aria-pressed': filtro.ativo,
    onclick: () => {
      estado.situacao = filtro.id === 'todas' ? '' : filtro.id;
      carregar();
    }
  }, filtro.rotulo, h('span', { class: 'chip__numero' }, filtro.quantidade))));
  if (filtroFocado) filtros.querySelector(`[data-filtro="${filtroFocado}"]`)?.focus();

  pecas.replaceChildren(...dados.pecas.map(cartao));
  mensagem.replaceChildren(...(dados.pecas.length === 0 ? [h('p', { class: 'vazio' }, textoSemPecas(dados))] : []));
}

async function carregar() {
  const sinal = novaCarga();
  guardarNoEndereco(estado);
  try {
    desenhar(await api(comParametros('/pecas', estado), { sinal }));
  } catch (erro) {
    if (erro.name === 'AbortError') return;
    resumo.textContent = '';
    mensagem.replaceChildren(avisoDeErro(erro.message, carregar));
  }
}

busca.addEventListener('input', adiar(() => {
  estado.busca = busca.value.trim();
  carregar();
}));

carregar();
