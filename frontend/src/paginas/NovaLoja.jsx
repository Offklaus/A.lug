// Primeiro acesso: o cadastro da loja. Toda validação é da API; a tela junta o que foi digitado,
// envia e mostra as mensagens de volta em cada campo.
import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useNavigate } from 'react-router';

import { ErroDaApi, api, arquivoEmBase64, mensagemGeral } from '../api.js';
import { AvisoDeErro, AvisoDeSucesso, CampoDeTexto, Icone } from '../componentes/base.jsx';
import { BotaoSair, Conta } from '../componentes/Conta.jsx';
import { useTitulo } from '../ganchos.js';
import { useSessao } from '../sessao.jsx';

// Os campos de cada seção, como no canva. Rótulos e exemplos são só texto da tela.
const SECOES = [
  {
    id: 'identidade',
    titulo: 'Identidade',
    ajuda: 'O nome aparece no menu. A logo é opcional (JPG ou PNG de até 5 MB).',
    comLogo: true,
    campos: [{ id: 'nome', rotulo: 'Nome da loja', exemplo: 'Ex.: Ateliê Malva', largo: true, maxLength: 120, autoComplete: 'organization' }]
  },
  {
    id: 'empresa',
    titulo: 'Empresa',
    ajuda: 'Sem empresa aberta, use o CPF do responsável.',
    campos: [
      { id: 'razaoSocial', rotulo: 'Razão social (opcional)', exemplo: 'Ex.: Ateliê Malva Aluguel de Roupas Ltda.', maxLength: 200 },
      { id: 'documento', rotulo: 'CNPJ ou CPF (opcional)', exemplo: '00.000.000/0000-00', inputMode: 'numeric' }
    ]
  },
  {
    id: 'contato',
    titulo: 'Contato',
    ajuda: 'Por onde os clientes falam com a loja.',
    campos: [
      { id: 'whatsapp', rotulo: 'WhatsApp', exemplo: '(11) 90000-0000', type: 'tel', autoComplete: 'tel' },
      { id: 'email', rotulo: 'E-mail da loja', exemplo: 'contato@sualoja.com.br', type: 'email', autoComplete: 'email' },
      { id: 'instagram', rotulo: 'Instagram (opcional)', exemplo: '@sualoja' }
    ]
  },
  {
    id: 'endereco',
    titulo: 'Endereço',
    ajuda: 'Onde os clientes retiram e devolvem as peças.',
    campos: [
      { id: 'cep', rotulo: 'CEP', exemplo: '00000-000', inputMode: 'numeric', autoComplete: 'postal-code' },
      { id: 'rua', rotulo: 'Rua', exemplo: 'Ex.: Rua das Flores', maxLength: 200, autoComplete: 'address-line1' },
      { id: 'numero', rotulo: 'Número', exemplo: '120', maxLength: 20 },
      { id: 'complemento', rotulo: 'Complemento (opcional)', exemplo: 'Sala 3', maxLength: 100, autoComplete: 'address-line2' },
      { id: 'bairro', rotulo: 'Bairro', exemplo: 'Centro', maxLength: 100 },
      { id: 'cidade', rotulo: 'Cidade', exemplo: 'São Paulo', maxLength: 100, autoComplete: 'address-level2' },
      { id: 'uf', rotulo: 'UF', exemplo: 'SP', maxLength: 2, autoComplete: 'address-level1' }
    ]
  }
];

const CAMPOS_DA_TELA = [...SECOES.flatMap((secao) => secao.campos.map((campo) => campo.id)), 'logo'];
const VAZIO = Object.fromEntries(CAMPOS_DA_TELA.filter((id) => id !== 'logo').map((id) => [id, '']));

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
  const [campos, setCampos] = useState(VAZIO);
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
        <span className="marca marca--pequena">A.lug</span>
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
            {SECOES.map((secao) => (
              <section key={secao.id} className="secao-formulario" aria-labelledby={`secao-${secao.id}`}>
                <div className="pilha-curta">
                  <h2 className="subtitulo-secao" id={`secao-${secao.id}`}>
                    {secao.titulo}
                  </h2>
                  <p className="legenda">{secao.ajuda}</p>
                </div>
                {secao.comLogo && <EscolherLogo logo={logo} erro={erros.logo} aoEscolher={escolherLogo} />}
                <div className="grupo">
                  {secao.campos.map(({ id, rotulo, exemplo, largo, ...atributos }) => (
                    <div key={id} className={largo ? 'campo--largo' : undefined}>
                      <CampoDeTexto id={id} rotulo={rotulo} erro={erros[id]} valor={campos[id]} aoMudar={mudar(id)} placeholder={exemplo} {...atributos} />
                    </div>
                  ))}
                </div>
              </section>
            ))}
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