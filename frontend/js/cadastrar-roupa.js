// Tela de cadastro de roupa. As listas vêm da API e toda validação é feita por ela:
// a tela só junta o que foi digitado, envia e mostra as mensagens de volta em cada campo.
import { ErroDaApi, api, avisoDeErro, avisoDeSucesso, h, icone, limparErros, montarMenu, mostrarErros } from './base.js';

montarMenu();

const formulario = document.getElementById('formulario');
const campo = (id) => document.getElementById(id);
const resultado = campo('resultado');
const salvar = campo('salvar');

const estado = {
  tamanhos: [],
  sugeridas: [],
  lista: [],
  tamanho: null,
  marcadas: [],
  fotos: [] // [{ arquivo, url }]
};

function preencherSelect(select, itens, rotuloVazio) {
  select.replaceChildren(
    ...(rotuloVazio ? [h('option', { value: '' }, rotuloVazio)] : []),
    ...itens.map((item) => h('option', { value: item }, item))
  );
}

function desenharTamanhos() {
  campo('tamanhos').replaceChildren(...estado.tamanhos.map((tamanho) => h('button', {
    type: 'button',
    class: 'chip chip--tamanho',
    'aria-pressed': tamanho === estado.tamanho,
    onclick: (evento) => {
      estado.tamanho = tamanho;
      desenharTamanhos();
      campo('tamanhos').querySelector(`[data-valor="${evento.currentTarget.dataset.valor}"]`)?.focus();
    },
    'data-valor': tamanho
  }, tamanho)));
}

function desenharCaracteristicas(focar) {
  const grupo = campo('caracteristicas');
  grupo.replaceChildren(...estado.lista.map((nome, indice) => {
    const marcada = estado.marcadas.includes(nome);
    return h('button', {
      type: 'button',
      class: 'chip',
      'aria-pressed': marcada,
      'data-indice': indice,
      onclick: () => {
        estado.marcadas = marcada ? estado.marcadas.filter((c) => c !== nome) : [...estado.marcadas, nome];
        desenharCaracteristicas(indice);
      }
    }, marcada ? icone('certo', { tamanho: 14, traco: 1.6 }) : null, nome);
  }));
  const total = estado.marcadas.length;
  campo('contagem-caracteristicas').textContent = total === 1 ? '1 selecionada' : `${total} selecionadas`;
  if (focar !== undefined) grupo.querySelector(`[data-indice="${focar}"]`)?.focus();
}

function adicionarCaracteristica() {
  const entrada = campo('nova-caracteristica');
  const nome = entrada.value.trim();
  if (!nome) return;
  const existente = estado.lista.find((c) => c.toLowerCase() === nome.toLowerCase());
  if (!existente) estado.lista = [...estado.lista, nome];
  const escolhida = existente ?? nome;
  if (!estado.marcadas.includes(escolhida)) estado.marcadas = [...estado.marcadas, escolhida];
  entrada.value = '';
  desenharCaracteristicas();
  entrada.focus();
}

// ---------- Fotos: só a prévia é feita aqui; tipo, tamanho e quantidade quem confere é a API ----------

function desenharFotos() {
  const miniaturas = campo('miniaturas');
  if (estado.fotos.length === 0) {
    miniaturas.replaceChildren(...['Frente', 'Costas', 'Detalhe'].map((texto) => h('div', { class: 'miniatura' }, texto)));
    return;
  }
  miniaturas.replaceChildren(...estado.fotos.map((foto, indice) => h('div', { class: 'miniatura' },
    h('img', { src: foto.url, alt: `Foto ${indice + 1}: ${foto.arquivo.name}` }),
    indice === 0 ? h('span', { class: 'miniatura__capa' }, 'Capa') : null,
    h('button', {
      type: 'button',
      class: 'miniatura__remover',
      'aria-label': `Remover a foto ${indice + 1}`,
      onclick: () => removerFoto(indice)
    }, icone('fechar', { tamanho: 16 })))));
}

function adicionarFotos(arquivos) {
  for (const arquivo of arquivos) estado.fotos.push({ arquivo, url: URL.createObjectURL(arquivo) });
  desenharFotos();
}

function removerFoto(indice) {
  URL.revokeObjectURL(estado.fotos[indice].url);
  estado.fotos.splice(indice, 1);
  desenharFotos();
  campo('fotos').focus();
}

function paraBase64(arquivo) {
  return new Promise((pronto, falha) => {
    const leitor = new FileReader();
    leitor.onload = () => pronto(String(leitor.result).split(',')[1] ?? '');
    leitor.onerror = () => falha(leitor.error);
    leitor.readAsDataURL(arquivo);
  });
}

const area = campo('area-fotos');
campo('fotos').addEventListener('change', (evento) => {
  adicionarFotos(evento.target.files);
  evento.target.value = '';
});
area.addEventListener('dragover', (evento) => {
  evento.preventDefault();
  area.classList.add('area-fotos--arrastando');
});
area.addEventListener('dragleave', () => area.classList.remove('area-fotos--arrastando'));
area.addEventListener('drop', (evento) => {
  evento.preventDefault();
  area.classList.remove('area-fotos--arrastando');
  adicionarFotos(evento.dataTransfer.files);
});

// ---------- Envio ----------

function recomecar() {
  formulario.reset();
  estado.tamanho = null;
  estado.marcadas = [];
  estado.lista = [...estado.sugeridas];
  estado.fotos.forEach((foto) => URL.revokeObjectURL(foto.url));
  estado.fotos = [];
  desenharTamanhos();
  desenharCaracteristicas();
  desenharFotos();
}

let salvando = false;

formulario.addEventListener('submit', async (evento) => {
  evento.preventDefault();
  if (salvando) return;
  salvando = true;
  salvar.disabled = true;
  salvar.textContent = 'Salvando…';
  resultado.replaceChildren();

  try {
    const fotos = await Promise.all(estado.fotos.map(async (foto) => ({ conteudo: await paraBase64(foto.arquivo) })));
    const resposta = await api('/pecas', {
      metodo: 'POST',
      corpo: {
        nome: campo('nome').value,
        categoria: campo('categoria').value,
        ocasiao: campo('ocasiao').value,
        tamanho: estado.tamanho,
        cor: campo('cor').value,
        tecido: campo('tecido').value,
        caracteristicas: estado.marcadas,
        cuidados: campo('cuidados').value,
        valorDiaria: campo('diaria').value,
        caucao: campo('caucao').value,
        fotos
      }
    });
    limparErros(formulario);
    recomecar();
    const aviso = avisoDeSucesso(resposta.mensagem, h('a', { class: 'botao-texto', href: '/' }, 'Ver acervo'));
    aviso.tabIndex = -1;
    resultado.replaceChildren(aviso);
    aviso.focus();
  } catch (erro) {
    if (erro instanceof ErroDaApi && erro.status === 422) {
      const { primeiro, semLugar } = mostrarErros(formulario, erro.campos);
      resultado.replaceChildren(avisoDeErro([erro.message, ...semLugar].join(' ')));
      primeiro?.focus();
    } else {
      resultado.replaceChildren(avisoDeErro(erro.message));
    }
  } finally {
    salvando = false;
    salvar.disabled = false;
    salvar.textContent = 'Salvar roupa';
  }
});

campo('adicionar-caracteristica').addEventListener('click', adicionarCaracteristica);
campo('nova-caracteristica').addEventListener('keydown', (evento) => {
  if (evento.key === 'Enter') {
    evento.preventDefault();
    adicionarCaracteristica();
  }
});

async function iniciar() {
  resultado.replaceChildren();
  try {
    const opcoes = await api('/pecas/opcoes');
    preencherSelect(campo('categoria'), opcoes.categorias);
    preencherSelect(campo('ocasiao'), opcoes.ocasioes, 'Sem ocasião definida');
    estado.tamanhos = opcoes.tamanhos;
    estado.sugeridas = opcoes.caracteristicasSugeridas;
    estado.lista = [...opcoes.caracteristicasSugeridas];
    campo('texto-fotos').textContent = `ou escolha do computador · ${opcoes.fotos.texto}`;
    campo('fotos').accept = opcoes.fotos.tipos.join(', ');
    desenharTamanhos();
    desenharCaracteristicas();
    desenharFotos();
  } catch (erro) {
    resultado.replaceChildren(avisoDeErro(erro.message, iniciar));
  }
}

iniciar();
