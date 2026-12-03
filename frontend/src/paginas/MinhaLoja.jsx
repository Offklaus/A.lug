// Minha loja: os dados da loja (editáveis), a conta que entra nela e o que a A.lug garante sobre os
// dados. Tudo vem pronto da API (GET /api/loja); toda validação é dela.
import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';

import { ErroDaApi, api, arquivoEmBase64, mensagemGeral } from '../api.js';
import { AvisoDeErro, AvisoDeSucesso } from '../componentes/base.jsx';
import { CAMPOS_DA_LOJA, SecoesDaLoja } from '../componentes/CamposDaLoja.jsx';
import { BotaoSair } from '../componentes/Conta.jsx';
import { useApi, useTitulo } from '../ganchos.js';
import { useSessao } from '../sessao.jsx';

const GARANTIAS = [
  'Peças, clientes e aluguéis ficam guardados só para esta loja.',
  'Nenhuma outra loja vê, busca ou recebe esses dados.',
  'Um endereço de outra loja aberto aqui aparece como não encontrado.',
  'O CPF dos clientes continua sempre mascarado.'
];

// A logo: a atual (endereço da API), uma nova escolhida (prévia local) ou nenhuma.
function CartaoDaLoja({ loja, logo, erro, aoEscolher, aoTirar }) {
  return (
    <section className="cartao cartao-da-loja" aria-label="Logo da loja">
      <span className="avatar avatar--loja avatar--enorme" aria-hidden="true">
        {logo ? <img src={logo.url} alt="" /> : loja.iniciais}
      </span>
      <div className="pilha-curta cartao-da-loja__textos">
        <span className="cartao-da-loja__nome">{loja.nome}</span>
        <span className="legenda">{loja.desde}</span>
        {erro && <p className="campo__erro" id="erro-logo">{erro}</p>}
      </div>
      <div className="acoes-da-peca">
        <label className="botao botao--secundario" htmlFor="logo">
          {logo ? 'Trocar logo' : 'Escolher logo'}
          <input
            id="logo"
            className="esconder"
            type="file"
            accept="image/png, image/jpeg"
            aria-invalid={erro ? true : undefined}
            aria-describedby={erro ? 'erro-logo' : undefined}
            onChange={(evento) => {
              aoEscolher(evento.target.files?.[0] ?? null);
              evento.target.value = '';
            }}
          />
        </label>
        {logo && (
          <button type="button" className="botao-texto" onClick={aoTirar}>
            Tirar logo
          </button>
        )}
      </div>
    </section>
  );
}

// Montado com os dados que a API devolveu; depois de salvar, a tela busca de novo e ele recomeça.
function FormularioDaLoja({ dados, mensagem, aoSalvar, aoEditar }) {
  const [campos, setCampos] = useState(dados.formulario);
  const [logo, setLogo] = useState(dados.loja.logo ? { url: dados.loja.logo } : null);
  const [logoMudou, setLogoMudou] = useState(false);
  const [erros, setErros] = useState({});
  const [falha, setFalha] = useState(null);
  const [salvando, setSalvando] = useState(false);
  const formulario = useRef(null);
  const avisoDeSucesso = useRef(null);

  // A prévia da logo nova usa um endereço blob: que precisa ser liberado.
  useEffect(() => () => logo?.arquivo && URL.revokeObjectURL(logo.url), [logo]);
  useEffect(() => {
    if (mensagem) avisoDeSucesso.current?.focus();
  }, [mensagem]);

  function limparErro(id) {
    setErros(({ [id]: _corrigido, ...outros }) => outros);
    aoEditar();
  }

  function mudar(id) {
    return (valor) => {
      setCampos((anteriores) => ({ ...anteriores, [id]: valor }));
      limparErro(id);
    };
  }

  function escolherLogo(arquivo) {
    if (!arquivo) return;
    setLogo({ arquivo, url: URL.createObjectURL(arquivo) });
    setLogoMudou(true);
    limparErro('logo');
  }

  function tirarLogo() {
    setLogo(null);
    setLogoMudou(true);
    limparErro('logo');
  }

  async function salvar(evento) {
    evento.preventDefault();
    if (salvando) return;
    setSalvando(true);
    setFalha(null);
    try {
      const corpo = { ...campos };
      // CPF guardado: a API só manda o mascarado. Campo em branco quer dizer "continua o mesmo".
      if (dados.documento?.mascarado && !campos.documento.trim()) delete corpo.documento;
      if (logoMudou) corpo.logo = logo ? { conteudo: await arquivoEmBase64(logo.arquivo) } : null;
      const resposta = await api('/loja', { metodo: 'PUT', corpo });
      setSalvando(false);
      aoSalvar(resposta.mensagem);
    } catch (erro) {
      if (erro instanceof ErroDaApi && Object.keys(erro.campos).length > 0) {
        flushSync(() => {
          setSalvando(false);
          setErros(erro.campos);
          setFalha(mensagemGeral(erro, CAMPOS_DA_LOJA));
        });
        formulario.current?.querySelector('[aria-invalid="true"]')?.focus();
      } else {
        setFalha(erro.message);
      }
    } finally {
      setSalvando(false);
    }
  }

  const dicas = dados.documento?.mascarado
    ? { documento: `Guardado: ${dados.documento.texto}. Em branco, continua o mesmo; para trocar, digite o novo.` }
    : {};

  return (
    <form ref={formulario} className="formulario formulario-da-loja" onSubmit={salvar} noValidate aria-busy={salvando}>
      <CartaoDaLoja loja={dados.loja} logo={logo} erro={erros.logo} aoEscolher={escolherLogo} aoTirar={tirarLogo} />
      <SecoesDaLoja valores={campos} erros={erros} aoMudar={mudar} dicas={dicas} />

      <div aria-live="polite">{mensagem && <AvisoDeSucesso mensagem={mensagem} ref={avisoDeSucesso} />}</div>
      <div>{falha && <AvisoDeErro mensagem={falha} />}</div>

      <div className="acoes-do-formulario">
        <button type="submit" className="botao" disabled={salvando}>
          {salvando ? 'Salvando…' : 'Salvar alterações'}
        </button>
      </div>
    </form>
  );
}

export function MinhaLoja() {
  useTitulo('Minha loja');
  const { dados, erro, recarregar } = useApi('/loja');
  const sessao = useSessao();
  const [mensagem, setMensagem] = useState(null);

  function salvo(texto) {
    setMensagem(texto);
    recarregar();
    sessao.recarregar(); // o menu mostra o nome e a logo novos
  }

  return (
    <main className="conteudo">
      <div className="cabecalho__titulos">
        <h1 className="titulo">Minha loja</h1>
        <p className="texto-suave">Os dados da loja e a conta que entra nela.</p>
      </div>

      {erro && <AvisoDeErro mensagem={erro.message} aoTentarDeNovo={recarregar} />}
      {dados ? (
        <FormularioDaLoja
          key={JSON.stringify([dados.formulario, dados.loja.logo, dados.documento])}
          dados={dados}
          mensagem={mensagem}
          aoSalvar={salvo}
          aoEditar={() => setMensagem(null)}
        />
      ) : (
        !erro && <p className="texto-suave">Carregando os dados da loja…</p>
      )}

      {/* A conta vem da sessão, e não de /loja: este é o único Sair das telas da loja e aparece mesmo se a busca falhar. */}
      <section className="cartao secao-da-loja" aria-labelledby="titulo-conta">
        <h2 className="subtitulo-secao" id="titulo-conta">Conta</h2>
        <div className="conta conta--grande">
          <span className="avatar avatar--conta" aria-hidden="true">{sessao.conta.iniciais}</span>
          <span className="conta__textos">
            <span className="conta__nome">{sessao.conta.nome}</span>
            <span className="conta__email">{sessao.conta.email} · entra com Google</span>
          </span>
          <span className="etiqueta">Dona da loja</span>
        </div>
        <p className="texto-suave">Só quem entra com esta conta vê e muda os dados da loja. A senha fica com o Google: a A.lug não guarda senha.</p>
        <div>
          <BotaoSair rotulo="Sair desta conta" classe="botao botao--secundario" />
        </div>
      </section>

      <section className="cartao secao-da-loja" aria-labelledby="titulo-privacidade">
        <h2 className="subtitulo-secao" id="titulo-privacidade">Privacidade dos dados</h2>
        <ul className="garantias">
          {GARANTIAS.map((garantia) => (
            <li key={garantia}>
              <span className="ponto ponto--salvia" aria-hidden="true" />
              {garantia}
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}