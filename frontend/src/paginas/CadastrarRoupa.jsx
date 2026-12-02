// Tela de cadastro de roupa. As listas vêm da API e toda validação é feita por ela:
// a tela só junta o que foi digitado, envia e mostra as mensagens de volta em cada campo.
import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Link } from 'react-router';

import { ErroDaApi, api, arquivoEmBase64, mensagemGeral } from '../api.js';
import { AvisoDeErro, AvisoDeSucesso, Icone } from '../componentes/base.jsx';
import { CAMPOS_DA_ROUPA, CamposDaRoupa, useCamposDaRoupa } from '../componentes/CamposDaRoupa.jsx';
import { useApi, useTitulo } from '../ganchos.js';

const CAMPOS_DA_TELA = [...CAMPOS_DA_ROUPA, 'fotos'];
// Prévia das fotos escolhidas. Tipo, tamanho e quantidade quem confere é a API.
function AreaDeFotos({ fotos, texto, tipos, erro, aoAdicionar, aoRemover, entrada }) {
  const [arrastando, setArrastando] = useState(false);
  return (
    <section className="coluna-fotos" aria-labelledby="titulo-fotos">
      <h2 className="rotulo" id="titulo-fotos">Fotos</h2>
      <label
        className={arrastando ? 'area-fotos area-fotos--arrastando' : 'area-fotos'}
        htmlFor="fotos"
        onDragOver={(evento) => {
          evento.preventDefault();
          setArrastando(true);
        }}
        onDragLeave={() => setArrastando(false)}
        onDrop={(evento) => {
          evento.preventDefault();
          setArrastando(false);
          aoAdicionar(evento.dataTransfer.files);
        }}
      >
        <Icone nome="camera" tamanho={40} traco={1.2} />
        <span className="area-fotos__titulo">Arraste as fotos aqui</span>
        <span className="legenda">ou escolha do computador{texto ? ` · ${texto}` : ''}</span>
        <input
          ref={entrada}
          className="area-fotos__entrada"
          id="fotos"
          type="file"
          accept={tipos}
          multiple
          aria-invalid={erro ? true : undefined}
          aria-describedby={erro ? 'erro-fotos' : undefined}
          onChange={(evento) => {
            aoAdicionar(evento.target.files);
            evento.target.value = '';
          }}
        />
      </label>
      <div className="miniaturas">
        {fotos.length === 0
          ? ['Frente', 'Costas', 'Detalhe'].map((texto) => (
            <div key={texto} className="miniatura">{texto}</div>
          ))
          : fotos.map((foto, indice) => (
            <div key={foto.url} className="miniatura">
              <img src={foto.url} alt={`Foto ${indice + 1}: ${foto.arquivo.name}`} />
              {indice === 0 && <span className="miniatura__capa">Capa</span>}
              <button type="button" className="miniatura__remover" aria-label={`Remover a foto ${indice + 1}`} onClick={() => aoRemover(indice)}>
                <Icone nome="fechar" tamanho={16} />
              </button>
            </div>
          ))}
      </div>
      {erro && <p className="campo__erro" id="erro-fotos">{erro}</p>}
      <p className="legenda">A primeira foto vira a capa da peça no acervo.</p>
    </section>
  );
}

export function CadastrarRoupa() {
  useTitulo('Cadastrar roupa');
  const opcoes = useApi('/pecas/opcoes');
  const roupa = useCamposDaRoupa();

  const [fotos, setFotos] = useState([]);
  const [mensagem, setMensagem] = useState(null); // { tipo: 'sucesso' | 'erro', texto }
  const [salvando, setSalvando] = useState(false);

  const formulario = useRef(null);
  const avisoDeSucesso = useRef(null);
  const entradaDeFotos = useRef(null);
  const fotosAtuais = useRef(fotos);

  // As prévias usam endereços temporários do navegador; eles são liberados ao sair da tela.
  useEffect(() => {
    fotosAtuais.current = fotos;
  }, [fotos]);
  useEffect(() => () => fotosAtuais.current.forEach((foto) => URL.revokeObjectURL(foto.url)), []);

  function adicionarFotos(arquivos) {
    // O fieldset travado não segura fotos soltas na área de arrastar: durante o envio, elas ficam de fora.
    if (salvando) return;
    const novas = Array.from(arquivos, (arquivo) => ({ arquivo, url: URL.createObjectURL(arquivo) }));
    setFotos((atuais) => [...atuais, ...novas]);
    roupa.limparErro('fotos');
  }

  function removerFoto(indice) {
    URL.revokeObjectURL(fotos[indice].url);
    setFotos(fotos.filter((_, i) => i !== indice));
    entradaDeFotos.current?.focus();
  }

  function recomecar() {
    fotos.forEach((foto) => URL.revokeObjectURL(foto.url));
    roupa.recomecar();
    setFotos([]);
  }

  async function salvar(evento) {
    evento.preventDefault();
    if (salvando) return;
    setSalvando(true);
    setMensagem(null);
    try {
      const fotosEmTexto = await Promise.all(fotos.map(async (foto) => ({ conteudo: await arquivoEmBase64(foto.arquivo) })));
      const resposta = await api('/pecas', { metodo: 'POST', corpo: { ...roupa.corpo(opcoes.dados), fotos: fotosEmTexto } });
      flushSync(() => {
        recomecar();
        setSalvando(false);
        setMensagem({ tipo: 'sucesso', texto: resposta.mensagem });
      });
      avisoDeSucesso.current?.focus();
    } catch (erro) {
      if (erro instanceof ErroDaApi && Object.keys(erro.campos).length > 0) {
        // O formulário destrava antes do foco: um campo dentro de um fieldset travado não recebe foco.
        flushSync(() => {
          setSalvando(false);
          roupa.setErros(erro.campos);
          setMensagem({ tipo: 'erro', texto: mensagemGeral(erro, CAMPOS_DA_TELA) });
        });
        formulario.current?.querySelector('[aria-invalid="true"]')?.focus();
      } else {
        setMensagem({ tipo: 'erro', texto: erro.message });
      }
    } finally {
      setSalvando(false);
    }
  }

  return (
    <main className="conteudo">
      <div className="cabecalho__titulos">
        <nav className="caminho" aria-label="Caminho">
          <Link to="/">Acervo</Link> / Cadastrar roupa
        </nav>
        <h1 className="titulo">Cadastrar roupa</h1>
        <p className="texto-suave">Essas informações aparecem no acervo e na tela de aluguel.</p>
      </div>

      {opcoes.erro && <AvisoDeErro mensagem={opcoes.erro.message} aoTentarDeNovo={opcoes.recarregar} />}

      <form ref={formulario} onSubmit={salvar} noValidate>
        {/* Enquanto salva, nada muda: o que fosse editado nesse meio-tempo seria apagado pelo recomeçar. */}
        <fieldset className="duas-colunas campos-do-envio" disabled={salvando} aria-busy={salvando}>
          <AreaDeFotos
            fotos={fotos}
            texto={opcoes.dados?.fotos.texto}
            tipos={opcoes.dados?.fotos.tipos.join(', ') ?? 'image/png, image/jpeg'}
            erro={roupa.erros.fotos}
            aoAdicionar={adicionarFotos}
            aoRemover={removerFoto}
            entrada={entradaDeFotos}
          />

          <div className="coluna-formulario formulario">
            <CamposDaRoupa opcoes={opcoes.dados} roupa={roupa} />

            {mensagem?.tipo === 'sucesso' && (
              <AvisoDeSucesso mensagem={mensagem.texto} ref={avisoDeSucesso}>
                <Link className="botao-texto" to="/">Ver acervo</Link>
              </AvisoDeSucesso>
            )}
            {mensagem?.tipo === 'erro' && <AvisoDeErro mensagem={mensagem.texto} />}

            <div className="acoes-do-formulario">
              <button className="botao" type="submit" disabled={salvando}>
                {salvando ? 'Salvando…' : 'Salvar roupa'}
              </button>
              <Link className="botao botao--secundario" to="/">Cancelar</Link>
            </div>
          </div>
        </fieldset>
      </form>
    </main>
  );
}