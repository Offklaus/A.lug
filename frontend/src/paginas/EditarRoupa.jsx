// Edição da roupa: os mesmos campos do cadastro, já com os valores atuais (como a API devolve em
// formulario), e as fotos: tirar, trocar a capa e adicionar. Toda validação é da API.
import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Link, useNavigate, useParams } from 'react-router';

import { ErroDaApi, api, arquivoEmBase64, mensagemGeral } from '../api.js';
import { AvisoDeErro, Icone } from '../componentes/base.jsx';
import { CAMPOS_DA_ROUPA, CamposDaRoupa, useCamposDaRoupa } from '../componentes/CamposDaRoupa.jsx';
import { useApi, useTitulo } from '../ganchos.js';

const CAMPOS_DA_TELA = [...CAMPOS_DA_ROUPA, 'fotos'];

// As fotos da peça (com id) e as novas (com o arquivo), na ordem em que vão ficar. A primeira é a capa.
function FotosDaEdicao({ fotos, opcoes, erro, entrada, aoAdicionar, aoRemover, aoUsarComoCapa }) {
  // Exceção decidida (estado do formulário ainda não enviado): Adicionar foto some quando a lista chega ao
  // máximo que a API informa em /pecas/opcoes. Quem recusa de verdade uma lista grande demais é a API.
  const podeAdicionar = !opcoes || fotos.length < opcoes.fotos.maximo;
  return (
    <section className="coluna-fotos" aria-labelledby="titulo-fotos">
      <div className="caracteristicas__topo">
        <h2 className="rotulo" id="titulo-fotos">Fotos</h2>
        {/* Exceção decidida: o contador conta as fotos da lista que ainda não foi enviada. */}
        {opcoes && <span className="legenda">{fotos.length} de {opcoes.fotos.maximo} fotos</span>}
      </div>
      <div className="grade-fotos">
        {fotos.map((foto, indice) => (
          <div key={foto.url} className="foto-editavel">
            <img src={foto.url} alt={`Foto ${indice + 1}`} />
            {indice === 0 && <span className="miniatura__capa">Capa</span>}
            <button type="button" className="miniatura__remover" aria-label={`Remover a foto ${indice + 1}`} onClick={() => aoRemover(indice)}>
              <Icone nome="fechar" tamanho={16} />
            </button>
            {indice > 0 && (
              <button type="button" className="foto-editavel__capa" onClick={() => aoUsarComoCapa(indice)}>
                Usar como capa
              </button>
            )}
          </div>
        ))}
        {podeAdicionar && (
          <label className="foto-editavel foto-editavel--adicionar" htmlFor="mais-fotos">
            <Icone nome="mais" />
            Adicionar foto
            <input
              ref={entrada}
              id="mais-fotos"
              className="esconder"
              type="file"
              accept={opcoes?.fotos.tipos.join(', ') ?? 'image/png, image/jpeg'}
              multiple
              aria-invalid={erro ? true : undefined}
              aria-describedby={erro ? 'erro-fotos' : undefined}
              onChange={(evento) => {
                aoAdicionar(evento.target.files);
                evento.target.value = '';
              }}
            />
          </label>
        )}
      </div>
      {erro && <p className="campo__erro" id="erro-fotos">{erro}</p>}
      <p className="legenda">A primeira foto é a capa no acervo.{opcoes ? ` ${opcoes.fotos.texto}.` : ''}</p>
    </section>
  );
}

// Montado só depois que a peça chega, para começar com os valores dela.
function FormularioDeEdicao({ dados, opcoes }) {
  const navegar = useNavigate();
  const { peca } = dados;
  const roupa = useCamposDaRoupa(dados.formulario);
  const [fotos, setFotos] = useState(() => peca.fotos.map((foto) => ({ id: foto.id, url: foto.url })));
  const [mensagem, setMensagem] = useState(null);
  const [salvando, setSalvando] = useState(false);
  const formulario = useRef(null);
  const entradaDeFotos = useRef(null);
  const novas = useRef([]);

  // As fotos novas usam endereços temporários do navegador; eles são liberados ao sair da tela.
  useEffect(() => {
    novas.current = fotos.filter((foto) => foto.arquivo);
  }, [fotos]);
  useEffect(() => () => novas.current.forEach((foto) => URL.revokeObjectURL(foto.url)), []);

  function adicionarFotos(arquivos) {
    if (salvando) return;
    const escolhidas = Array.from(arquivos, (arquivo) => ({ arquivo, url: URL.createObjectURL(arquivo) }));
    setFotos((atuais) => [...atuais, ...escolhidas]);
    roupa.limparErro('fotos');
  }

  function removerFoto(indice) {
    if (fotos[indice].arquivo) URL.revokeObjectURL(fotos[indice].url);
    // O botão removido some: o foco vai para Adicionar foto, que reaparece se a lista estava cheia.
    flushSync(() => setFotos(fotos.filter((_, i) => i !== indice)));
    roupa.limparErro('fotos');
    entradaDeFotos.current?.focus();
  }

  function usarComoCapa(indice) {
    setFotos([fotos[indice], ...fotos.filter((_, i) => i !== indice)]);
    roupa.limparErro('fotos');
  }

  async function salvar(evento) {
    evento.preventDefault();
    if (salvando) return;
    setSalvando(true);
    setMensagem(null);
    try {
      const listaDeFotos = await Promise.all(fotos.map(async (foto) => (foto.arquivo ? { conteudo: await arquivoEmBase64(foto.arquivo) } : { id: foto.id })));
      const resposta = await api(`/pecas/${peca.id}`, { metodo: 'PUT', corpo: { ...roupa.corpo(opcoes), fotos: listaDeFotos } });
      // De volta ao detalhe, com a mensagem da API: lá a peça aparece como ficou.
      navegar(`/pecas/${peca.id}`, { state: { mensagem: resposta.mensagem } });
    } catch (erro) {
      if (erro instanceof ErroDaApi && Object.keys(erro.campos).length > 0) {
        // O formulário destrava antes do foco: um campo dentro de um fieldset travado não recebe foco.
        flushSync(() => {
          setSalvando(false);
          roupa.setErros(erro.campos);
          setMensagem(mensagemGeral(erro, CAMPOS_DA_TELA));
        });
        formulario.current?.querySelector('[aria-invalid="true"]')?.focus();
      } else {
        setMensagem(erro.message);
      }
    } finally {
      setSalvando(false);
    }
  }

  return (
    <form ref={formulario} onSubmit={salvar} noValidate>
      <fieldset className="duas-colunas campos-do-envio" disabled={salvando} aria-busy={salvando}>
        <FotosDaEdicao
          fotos={fotos}
          opcoes={opcoes}
          erro={roupa.erros.fotos}
          entrada={entradaDeFotos}
          aoAdicionar={adicionarFotos}
          aoRemover={removerFoto}
          aoUsarComoCapa={usarComoCapa}
        />

        <div className="coluna-formulario formulario">
          <CamposDaRoupa opcoes={opcoes} roupa={roupa} />
          <p className="legenda">Mudar a diária vale para aluguéis novos. Os já registrados mantêm o valor combinado.</p>

          {mensagem && <AvisoDeErro mensagem={mensagem} />}

          <div className="acoes-do-formulario">
            <button className="botao" type="submit" disabled={salvando}>
              {salvando ? 'Salvando…' : 'Salvar alterações'}
            </button>
            <Link className="botao botao--secundario" to={`/pecas/${peca.id}`}>
              Cancelar
            </Link>
          </div>
        </div>
      </fieldset>
    </form>
  );
}

export function EditarRoupa() {
  useTitulo('Editar roupa');
  const { id } = useParams();
  const peca = useApi(`/pecas/${encodeURIComponent(id)}`);
  const opcoes = useApi('/pecas/opcoes');
  const nome = peca.dados?.peca.nome;

  return (
    <main className="conteudo">
      <div className="cabecalho__titulos">
        <nav className="caminho" aria-label="Caminho">
          <Link to="/">Acervo</Link> / {nome && (<><Link to={`/pecas/${id}`}>{nome}</Link> / </>)}Editar
        </nav>
        <h1 className="titulo">Editar roupa</h1>
        <p className="texto-suave">As mudanças aparecem no acervo e nos aluguéis novos.</p>
      </div>

      {peca.erro && <AvisoDeErro mensagem={peca.erro.message} aoTentarDeNovo={peca.erro.status === 404 ? undefined : peca.recarregar} />}
      {opcoes.erro && <AvisoDeErro mensagem={opcoes.erro.message} aoTentarDeNovo={opcoes.recarregar} />}
      {peca.dados ? <FormularioDeEdicao dados={peca.dados} opcoes={opcoes.dados} /> : !peca.erro && <p className="texto-suave">Carregando a peça…</p>}

      {peca.dados && (
        <section className="cartao secao-excluir" aria-labelledby="titulo-excluir">
          <div className="pilha-curta">
            <h2 className="subtitulo-secao" id="titulo-excluir">Excluir peça</h2>
            <p className="texto-suave">A peça sai do acervo e não pode mais ser alugada. Os aluguéis já devolvidos continuam no histórico.</p>
          </div>
          <Link className="botao botao--secundario botao--alerta" to={`/pecas/${id}?excluir=1`}>
            Excluir peça
          </Link>
        </section>
      )}
    </main>
  );
}