// Conversa com a API. As telas não calculam nada: mostram os textos, números e ações que ela devolve.

export class ErroDaApi extends Error {
  constructor(status, erro) {
    super(erro?.mensagem ?? 'Não foi possível concluir. Tente de novo em instantes.');
    this.name = 'ErroDaApi';
    this.status = status;
    this.codigo = erro?.codigo ?? 'desconhecido';
    this.campos = erro?.campos ?? {};
    // O resto do que a API mandou junto com o erro (por exemplo, o título e os aluguéis de um 409).
    this.dados = erro ?? {};
  }
}

// Sem sessão (401), a pessoa vai para Entrar; com conta e sem loja (sem_loja), para o cadastro da
// loja. O endereço vem do código que a API devolve: a tela não decide quem pode entrar.
function destinoDoErro(status, erro) {
  if (status === 401) return '/entrar';
  if (erro?.codigo === 'sem_loja') return '/nova-loja';
  return null;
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
  if (!resposta.ok) {
    const destino = destinoDoErro(resposta.status, dados?.erro);
    if (destino && window.location.pathname !== destino) window.location.assign(destino);
    throw new ErroDaApi(resposta.status, dados?.erro);
  }
  return dados;
}

// Conteúdo de um arquivo escolhido (foto ou logo) em base64, como a API recebe. Tipo e tamanho quem confere é ela.
export function arquivoEmBase64(arquivo) {
  return new Promise((pronto, falha) => {
    const leitor = new FileReader();
    leitor.onload = () => pronto(String(leitor.result).split(',')[1] ?? '');
    leitor.onerror = () => falha(leitor.error);
    leitor.readAsDataURL(arquivo);
  });
}

// comParametros('/pecas', { situacao: 'alugada', busca: '' }) -> '/pecas?situacao=alugada'
export function comParametros(caminho, parametros) {
  const busca = new URLSearchParams();
  for (const [nome, valor] of Object.entries(parametros)) {
    if (valor !== null && valor !== undefined && valor !== '') busca.set(nome, valor);
  }
  const texto = busca.toString();
  return texto ? `${caminho}?${texto}` : caminho;
}

// Mensagem geral de um erro de validação, com os erros que não têm campo na tela.
export function mensagemGeral(erro, camposDaTela) {
  const semCampo = Object.entries(erro.campos ?? {})
    .filter(([nome]) => !camposDaTela.includes(nome))
    .map(([, mensagem]) => mensagem);
  return [erro.message, ...semCampo].join(' ');
}
