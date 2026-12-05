// Primeiro acesso: o cadastro da loja. Toda validação é da API; a tela junta o que foi digitado,
// envia e mostra as mensagens de volta em cada campo.
import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useNavigate } from 'react-router';

import { ErroDaApi, api, arquivoEmBase64, mensagemGeral } from '../api.js';
import { AvisoDeErro, AvisoDeSucesso, Icone } from '../componentes/base.jsx';
import { CAMPOS_DA_LOJA, LOJA_VAZIA, SecoesDaLoja } from '../componentes/CamposDaLoja.jsx';
import { BotaoSair, Conta } from '../componentes/Conta.jsx';
import { Logo } from '../componentes/Logo.jsx';
import { useTitulo } from '../ganchos.js';
import { useSessao } from '../sessao.jsx';

const CAMPOS_DA_TELA = CAMPOS_DA_LOJA;

// A logo escolhida, com a prévia local (blob:). Tipo e tamanho quem confere é a API.
function EscolherLogo({ logo, erro, aoEscolher }) {
  return (
    <div className="campo">
      <label className={logo ? 'logo-da-loja logo-da-loja--com-imagem' : 'logo-da-loja'} htmlFor="logo">
        {logo ? <img src={logo.url} alt="" /> : <Icone nome="camera" tamanho={28} />}
        <span className={logo ? 'esconder' : undefined}>{logo ? 'Trocar a logo' : 'Logo'}</span>
        <input
          id="logo"
          className="esconder"
          type="file"
          accept="image/png, image/jpeg"
          aria-invalid={erro ? true : undefined}
          aria-describedby={erro ? 'erro-logo' : undefined}
          onChange={(evento) => aoEscolher(evento.target.files?.[0] ?? null)}
        />
      </label>
      {erro && (
        <p className="campo__erro" id="erro-logo">
          {erro}
        </p>
      )}
    </div>
  );
}

export function NovaLoja() {
  useTitulo('Cadastrar a loja');
  const { conta, recarregar } = useSessao();
  const navegar = useNavigate();
  const formulario = useRef(null);
  const avisoDeSucesso = useRef(null);
  const [campos, setCampos] = useState(LOJA_VAZIA);
  const [logo, setLogo] = useState(null);
  const [erros, setErros] = useState({});
  const [mensagem, setMensagem] = useState(null);
  const [enviando, setEnviando] = useState(false);
  const [criada, setCriada] = useState(null);

  // A prévia da logo usa um endereço blob: que precisa ser liberado quando sai da tela.
  useEffect(() => () => logo && URL.revokeObjectURL(logo.url), [logo]);

  function mudar(id) {
    return (valor) => {
      setCampos((anteriores) => ({ ...anteriores, [id]: valor }));
      setErros(({ [id]: _corrigido, ...outros }) => outros);
    };
  }

  function escolherLogo(arquivo) {
    setLogo(arquivo ? { arquivo, url: URL.createObjectURL(arquivo) } : null);
    setErros(({ logo: _corrigido, ...outros }) => outros);
  }

  async function criar(evento) {
    evento.preventDefault();
    if (enviando || criada) return;
    setEnviando(true);
    setMensagem(null);
    try {
      const corpo = { ...campos, logo: logo ? { conteudo: await arquivoEmBase64(logo.arquivo) } : null };
      const resposta = await api('/lojas', { metodo: 'POST', corpo });
      flushSync(() => {
        setErros({});
        setCriada(resposta.mensagem);
      });
      avisoDeSucesso.current?.focus();
    } catch (erro) {
      if (erro instanceof ErroDaApi && Object.keys(erro.campos).length > 0) {
        flushSync(() => {
          setErros(erro.campos);
          setMensagem(mensagemGeral(erro, CAMPOS_DA_TELA));
        });
        formulario.current?.querySelector('[aria-invalid="true"]')?.focus();
      } else {
        setMensagem(erro.message);
      }
    } finally {
      setEnviando(false);
    }
  }

  async function irParaOAcervo() {
    await recarregar();
    navegar('/', { replace: true });
  }

  return (
    <div className="pagina-solta">
      <header className="topo">
        <span className="marca marca--pequena">
          <Logo />
        </span>
        <div className="topo__conta">
          <Conta conta={conta} />
          <BotaoSair />
        </div>
      </header>

      <main className="pagina-central">
        <div className="cabecalho__titulos">
          <span className="rotulo">Primeiro acesso</span>
          <h1 className="titulo">Cadastre sua loja</h1>
          <p className="texto-suave">
            Esses dados identificam a loja. O acervo, os clientes e os aluguéis que você cadastrar ficam só nela: nenhuma outra loja vê.
          </p>
        </div>

        <form ref={formulario} className="formulario" onSubmit={criar} noValidate aria-busy={enviando}>
          {/* Depois de criada, nada muda aqui: os dados passam a ser editados em Minha loja. */}
          <fieldset className="campos-da-loja" disabled={Boolean(criada)}>
            <SecoesDaLoja
              valores={campos}
              erros={erros}
              aoMudar={mudar}
              logo={<EscolherLogo logo={logo} erro={erros.logo} aoEscolher={escolherLogo} />}
            />
          </fieldset>

          <div aria-live="polite">
            {criada && (
              <AvisoDeSucesso mensagem={criada} ref={avisoDeSucesso}>
                <button type="button" className="botao-texto" onClick={irParaOAcervo}>
                  Ir para o acervo
                </button>
              </AvisoDeSucesso>
            )}
          </div>
          <div>{mensagem && <AvisoDeErro mensagem={mensagem} />}</div>

          {!criada && (
            <div className="acoes-do-formulario">
              <button type="submit" className="botao" disabled={enviando}>
                {enviando ? 'Criando…' : 'Criar minha loja'}
              </button>
              <span className="legenda">Dá para mudar tudo depois em Minha loja.</span>
            </div>
          )}
        </form>
      </main>
    </div>
  );
}