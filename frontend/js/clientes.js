// Tela de clientes: lista com a situação de cada um, detalhes com medidas e histórico, e cadastro.
// Situação, textos, iniciais e o CPF mascarado vêm prontos da API.
import { adiar, api, avisoDeErro, avisoDeSucesso, cargaUnica, comParametros, guardarNoEndereco, h, limparErros, montarMenu, mostrarErros } from './base.js';

montarMenu();

const parametros = new URLSearchParams(window.location.search);
const estado = { busca: parametros.get('busca') ?? '', cliente: parametros.get('cliente') ?? '' };
let modo = parametros.has('novo') ? 'novo' : 'ver';
let clientesDaLista = [];
let mensagemDeCadastro = null;

const elemento = (id) => document.getElementById(id);
const resumo = elemento('resumo');
const busca = elemento('busca');
const falha = elemento('falha');
const lista = elemento('lista');
const detalhe = elemento('detalhe');
const formulario = elemento('formulario');
const abrirCadastro = elemento('abrir-cadastro');
const salvar = elemento('salvar');
const resultadoDoCadastro = elemento('resultado-cadastro');

const novaCargaDaLista = cargaUnica();
const novaCargaDoDetalhe = cargaUnica();

busca.value = estado.busca;

function guardar() {
  guardarNoEndereco({ busca: estado.busca, cliente: estado.cliente, novo: modo === 'novo' ? '1' : '' });
}

function mostrarModo() {
  abrirCadastro.hidden = modo !== 'ver';
  detalhe.hidden = modo !== 'ver';
  formulario.hidden = modo !== 'novo';
  guardar();
}

// ---------- Lista ----------

function desenharLista() {
  const focado = document.activeElement?.dataset?.cliente;
  lista.replaceChildren(...(clientesDaLista.length > 0
    ? clientesDaLista.map((cliente) => h('button', {
      type: 'button',
      class: 'linha-cliente',
      'data-cliente': cliente.id,
      'aria-pressed': modo === 'ver' && String(cliente.id) === estado.cliente,
      onclick: () => selecionar(cliente.id)
    },
    h('span', { class: 'avatar', 'aria-hidden': 'true' }, cliente.iniciais),
    h('span', { class: 'linha-cliente__textos' },
      h('span', { class: 'linha-cliente__nome' }, cliente.nome),
      h('span', { class: 'legenda numeros' }, `${cliente.telefone} · ${cliente.quantidadeTexto}`)),
    h('span', { class: `selo selo--${cliente.situacao.codigo}` }, cliente.situacao.texto)))
    : [h('p', { class: 'vazio' }, estado.busca
      ? 'Nenhum cliente encontrado. Confira a grafia ou cadastre um cliente novo.'
      : 'Nenhum cliente cadastrado ainda. Use Cadastrar cliente para começar.')]));
  if (focado) lista.querySelector(`[data-cliente="${focado}"]`)?.focus();
}

async function carregarLista() {
  const sinal = novaCargaDaLista();
  guardar();
  try {
    const dados = await api(comParametros('/clientes', { busca: estado.busca }), { sinal });
    falha.replaceChildren();
    resumo.textContent = dados.resumo.texto;
    clientesDaLista = dados.clientes;
    if (!estado.cliente && clientesDaLista.length > 0) {
      estado.cliente = String(clientesDaLista[0].id);
      if (modo === 'ver') carregarDetalhe();
    }
    desenharLista();
  } catch (erro) {
    if (erro.name === 'AbortError') return;
    falha.replaceChildren(avisoDeErro(erro.message, carregarLista));
  }
}

function selecionar(id) {
  estado.cliente = String(id);
  modo = 'ver';
  mensagemDeCadastro = null;
  mostrarModo();
  desenharLista();
  carregarDetalhe();
}

// ---------- Detalhe ----------

function desenharDetalhe({ cliente, alugueis }) {
  detalhe.replaceChildren(
    ...(mensagemDeCadastro ? [avisoDeSucesso(mensagemDeCadastro)] : []),
    h('div', { class: 'identidade' },
      h('span', { class: 'avatar avatar--grande', 'aria-hidden': 'true' }, cliente.iniciais),
      h('div', { class: 'identidade__textos' },
        h('h2', { class: 'subtitulo-secao' }, cliente.nome),
        h('span', { class: 'legenda' }, `Cliente desde ${cliente.clienteDesde}`))),
    h('dl', { class: 'dados-cliente' },
      h('dt', {}, 'CPF'), h('dd', {}, cliente.cpf ?? '—'),
      h('dt', {}, 'Telefone'), h('dd', {}, cliente.telefone),
      h('dt', {}, 'E-mail'), h('dd', {}, cliente.email ?? '—')),
    h('div', { class: 'bloco' },
      h('div', { class: 'bloco__topo' },
        h('h3', { class: 'rotulo' }, 'Medidas'),
        h('span', { class: 'legenda' }, 'Ajudam a acertar o tamanho')),
      h('div', { class: 'medidas' }, cliente.medidas.map((medida) => h('div', { class: 'medida' },
        h('span', { class: 'medida__valor' }, medida.texto),
        h('span', { class: 'legenda' }, medida.rotulo))))),
    h('div', { class: 'bloco' },
      h('h3', { class: 'rotulo' }, 'Aluguéis'),
      alugueis.length > 0
        ? alugueis.map((aluguel) => h('div', { class: 'historico__item' },
          h('div', { class: 'historico__textos' },
            h('span', { class: 'peca__nome' }, aluguel.peca.nome),
            h('span', { class: 'legenda numeros' }, aluguel.periodo)),
          h('span', { class: `selo selo--${aluguel.situacao.codigo}` }, aluguel.situacao.texto)))
        : h('p', { class: 'texto-suave' }, 'Nenhum aluguel ainda.')),
    h('div', {}, h('a', { class: 'botao botao--secundario', href: `/novo-aluguel.html?cliente=${cliente.id}` }, `Novo aluguel para ${cliente.primeiroNome}`)));
}

async function carregarDetalhe() {
  if (!estado.cliente) {
    detalhe.replaceChildren(h('p', { class: 'texto-suave' }, 'Escolha um cliente na lista para ver os detalhes.'));
    return;
  }
  const sinal = novaCargaDoDetalhe();
  try {
    desenharDetalhe(await api(`/clientes/${encodeURIComponent(estado.cliente)}`, { sinal }));
  } catch (erro) {
    if (erro.name === 'AbortError') return;
    if (erro.status === 404) {
      estado.cliente = '';
      guardar();
    }
    detalhe.replaceChildren(avisoDeErro(erro.message));
  }
}

// ---------- Cadastro ----------

function abrirFormulario() {
  modo = 'novo';
  mensagemDeCadastro = null;
  resultadoDoCadastro.replaceChildren();
  limparErros(formulario);
  mostrarModo();
  desenharLista();
  elemento('cli-nome').focus();
}

function fecharFormulario() {
  modo = 'ver';
  formulario.reset();
  limparErros(formulario);
  resultadoDoCadastro.replaceChildren();
  mostrarModo();
  desenharLista();
  carregarDetalhe();
  abrirCadastro.focus();
}

let salvando = false;

formulario.addEventListener('submit', async (evento) => {
  evento.preventDefault();
  if (salvando) return;
  salvando = true;
  salvar.disabled = true;
  salvar.textContent = 'Salvando…';
  resultadoDoCadastro.replaceChildren();
  try {
    const resposta = await api('/clientes', {
      metodo: 'POST',
      corpo: {
        nome: elemento('cli-nome').value,
        cpf: elemento('cli-cpf').value,
        telefone: elemento('cli-telefone').value,
        email: elemento('cli-email').value,
        bustoCm: elemento('cli-busto').value,
        cinturaCm: elemento('cli-cintura').value,
        quadrilCm: elemento('cli-quadril').value,
        alturaM: elemento('cli-altura').value
      }
    });
    formulario.reset();
    limparErros(formulario);
    mensagemDeCadastro = resposta.mensagem;
    estado.cliente = String(resposta.cliente.id);
    estado.busca = '';
    busca.value = '';
    modo = 'ver';
    mostrarModo();
    await Promise.all([carregarLista(), carregarDetalhe()]);
    lista.querySelector(`[data-cliente="${estado.cliente}"]`)?.focus();
  } catch (erro) {
    if (Object.keys(erro.campos ?? {}).length > 0) {
      const { primeiro, semLugar } = mostrarErros(formulario, erro.campos);
      resultadoDoCadastro.replaceChildren(avisoDeErro([erro.message, ...semLugar].join(' ')));
      primeiro?.focus();
    } else {
      resultadoDoCadastro.replaceChildren(avisoDeErro(erro.message));
    }
  } finally {
    salvando = false;
    salvar.disabled = false;
    salvar.textContent = 'Salvar cliente';
  }
});

abrirCadastro.addEventListener('click', abrirFormulario);
elemento('cancelar').addEventListener('click', fecharFormulario);
busca.addEventListener('input', adiar(() => {
  estado.busca = busca.value.trim();
  carregarLista();
}));

mostrarModo();
carregarLista();
if (modo === 'ver' && estado.cliente) carregarDetalhe();
if (modo === 'novo') elemento('cli-nome').focus();
