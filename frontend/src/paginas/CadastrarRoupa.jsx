// Tela de cadastro de roupa. As listas vêm da API e toda validação é feita por ela:
// a tela só junta o que foi digitado, envia e mostra as mensagens de volta em cada campo.
import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Link } from 'react-router';

import { ErroDaApi, api, mensagemGeral } from '../api.js';
import { AvisoDeErro, AvisoDeSucesso, CampoDeTexto, Icone } from '../componentes/base.jsx';
import { useApi, useTitulo } from '../ganchos.js';

const CAMPOS_DA_TELA = ['nome', 'categoria', 'ocasiao', 'tamanho', 'cor', 'tecido', 'caracteristicas', 'cuidados', 'valorDiaria', 'caucao', 'fotos'];
const VAZIO = { nome: '', categoria: '', ocasiao: '', cor: '', tecido: '', cuidados: '', valorDiaria: '', caucao: '' };

function paraBase64(arquivo) {
  return new Promise((pronto, falha) => {
    const leitor = new FileReader();
    leitor.onload = () => pronto(String(leitor.result).split(',')[1] ?? '');
    leitor.onerror = () => falha(leitor.error);
    leitor.readAsDataURL(arquivo);
  });
}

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

  const [campos, setCampos] = useState(VAZIO);
  const [tamanho, setTamanho] = useState(null);
  const [extras, setExtras] = useState([]);
  const [marcadas, setMarcadas] = useState([]);
  const [novaCaracteristica, setNovaCaracteristica] = useState('');
  const [fotos, setFotos] = useState([]);
  const [erros, setErros] = useState({});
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

  const sugeridas = opcoes.dados?.caracteristicasSugeridas ?? [];
  const lista = [...sugeridas, ...extras];
  const categoria = campos.categoria || opcoes.dados?.categorias[0] || '';

  function limparErro(nome) {
    setErros((atuais) => {
      if (!atuais[nome]) return atuais;
      const { [nome]: _removido, ...resto } = atuais;
      return resto;
    });
  }

  const mudar = (nome) => (valor) => {
    setCampos((atuais) => ({ ...atuais, [nome]: valor }));
    limparErro(nome);
  };

  function escolherTamanho(valor) {
    setTamanho(valor);
    limparErro('tamanho');
  }

  function alternarCaracteristica(nome) {
    setMarcadas((atuais) => (atuais.includes(nome) ? atuais.filter((c) => c !== nome) : [...atuais, nome]));
    limparErro('caracteristicas');
  }

  function adicionarCaracteristica() {
    const nome = novaCaracteristica.trim();
    if (!nome) return;
    const existente = lista.find((c) => c.toLowerCase() === nome.toLowerCase());
    if (!existente) setExtras((atuais) => [...atuais, nome]);
    const escolhida = existente ?? nome;
    setMarcadas((atuais) => (atuais.includes(escolhida) ? atuais : [...atuais, escolhida]));
    setNovaCaracteristica('');
  }

  function adicionarFotos(arquivos) {
    // O fieldset travado não segura fotos soltas na área de arrastar: durante o envio, elas ficam de fora.
    if (salvando) return;
    const novas = Array.from(arquivos, (arquivo) => ({ arquivo, url: URL.createObjectURL(arquivo) }));
    setFotos((atuais) => [...atuais, ...novas]);
    limparErro('fotos');
  }

  function removerFoto(indice) {
    URL.revokeObjectURL(fotos[indice].url);
    setFotos(fotos.filter((_, i) => i !== indice));
    entradaDeFotos.current?.focus();
  }

  function recomecar() {
    fotos.forEach((foto) => URL.revokeObjectURL(foto.url));
    setCampos(VAZIO);
    setTamanho(null);
    setExtras([]);
    setMarcadas([]);
    setNovaCaracteristica('');
    setFotos([]);
    setErros({});
  }

  async function salvar(evento) {
    evento.preventDefault();
    if (salvando) return;
    setSalvando(true);
    setMensagem(null);
    try {
      const fotosEmTexto = await Promise.all(fotos.map(async (foto) => ({ conteudo: await paraBase64(foto.arquivo) })));
      const resposta = await api('/pecas', {
        metodo: 'POST',
        corpo: { ...campos, categoria, tamanho, caracteristicas: marcadas, fotos: fotosEmTexto }
      });
      flushSync(() => {
        recomecar();
        setMensagem({ tipo: 'sucesso', texto: resposta.mensagem });
      });
      avisoDeSucesso.current?.focus();
    } catch (erro) {
      if (erro instanceof ErroDaApi && Object.keys(erro.campos).length > 0) {
        flushSync(() => {
          setErros(erro.campos);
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

  const totalMarcadas = marcadas.length;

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
            erro={erros.fotos}
            aoAdicionar={adicionarFotos}
            aoRemover={removerFoto}
            entrada={entradaDeFotos}
          />

          <div className="coluna-formulario formulario">
            <CampoDeTexto id="nome" rotulo="Nome da peça" erro={erros.nome} valor={campos.nome} aoMudar={mudar('nome')} maxLength={120} placeholder="Ex.: Vestido longo Serena" autoComplete="off" />

            <div className="grupo">
              <CampoDeTexto id="categoria" como="select" rotulo="Categoria" erro={erros.categoria} valor={categoria} aoMudar={mudar('categoria')}>
                {(opcoes.dados?.categorias ?? []).map((item) => (
                  <option key={item} value={item}>{item}</option>
                ))}
              </CampoDeTexto>
              <CampoDeTexto id="ocasiao" como="select" rotulo="Ocasião" erro={erros.ocasiao} valor={campos.ocasiao} aoMudar={mudar('ocasiao')}>
                <option value="">Sem ocasião definida</option>
                {(opcoes.dados?.ocasioes ?? []).map((item) => (
                  <option key={item} value={item}>{item}</option>
                ))}
              </CampoDeTexto>
            </div>

            <div className="campo">
              <span className="campo__rotulo" id="rotulo-tamanho">Tamanho</span>
              <div
                className="chips"
                role="group"
                tabIndex={-1}
                aria-labelledby="rotulo-tamanho"
                aria-invalid={erros.tamanho ? true : undefined}
                aria-describedby={erros.tamanho ? 'erro-tamanho' : undefined}
              >
                {(opcoes.dados?.tamanhos ?? []).map((item) => (
                  <button key={item} type="button" className="chip chip--tamanho" aria-pressed={item === tamanho} onClick={() => escolherTamanho(item)}>
                    {item}
                  </button>
                ))}
              </div>
              {erros.tamanho && <p className="campo__erro" id="erro-tamanho">{erros.tamanho}</p>}
            </div>

            <div className="grupo">
              <CampoDeTexto id="cor" rotulo="Cor" erro={erros.cor} valor={campos.cor} aoMudar={mudar('cor')} maxLength={60} placeholder="Ex.: Azul serenata" />
              <CampoDeTexto id="tecido" rotulo="Tecido" erro={erros.tecido} valor={campos.tecido} aoMudar={mudar('tecido')} maxLength={60} placeholder="Ex.: Crepe de seda" />
            </div>

            <div className="campo">
              <div className="caracteristicas__topo">
                <span className="campo__rotulo" id="rotulo-caracteristicas">Características</span>
                {/* Exceção decidida: o contador só conta o que está marcado no formulário, antes de ir para a API. */}
                <span className="legenda" aria-live="polite">
                  {totalMarcadas === 1 ? '1 selecionada' : `${totalMarcadas} selecionadas`}
                </span>
              </div>
              <div
                className="chips"
                role="group"
                tabIndex={-1}
                aria-labelledby="rotulo-caracteristicas"
                aria-invalid={erros.caracteristicas ? true : undefined}
                aria-describedby={erros.caracteristicas ? 'erro-caracteristicas' : undefined}
              >
                {lista.map((nome) => {
                  const marcada = marcadas.includes(nome);
                  return (
                    <button key={nome} type="button" className="chip" aria-pressed={marcada} onClick={() => alternarCaracteristica(nome)}>
                      {marcada && <Icone nome="certo" tamanho={14} traco={1.6} />}
                      {nome}
                    </button>
                  );
                })}
              </div>
              {erros.caracteristicas && <p className="campo__erro" id="erro-caracteristicas">{erros.caracteristicas}</p>}
              <div className="nova-caracteristica">
                <CampoDeTexto
                  id="nova-caracteristica"
                  rotulo="Outra característica"
                  leve
                  valor={novaCaracteristica}
                  aoMudar={setNovaCaracteristica}
                  maxLength={60}
                  placeholder="Ex.: Cauda removível"
                  autoComplete="off"
                  onKeyDown={(evento) => {
                    if (evento.key === 'Enter') {
                      evento.preventDefault();
                      adicionarCaracteristica();
                    }
                  }}
                />
                <button className="botao botao--secundario" type="button" onClick={adicionarCaracteristica}>
                  Adicionar
                </button>
              </div>
            </div>

            <CampoDeTexto id="cuidados" como="textarea" rows={2} rotulo="Cuidados com a peça" erro={erros.cuidados} valor={campos.cuidados} aoMudar={mudar('cuidados')} maxLength={500} />

            <div className="grupo">
              <CampoDeTexto id="diaria" rotulo="Valor da diária" prefixo="R$" erro={erros.valorDiaria} valor={campos.valorDiaria} aoMudar={mudar('valorDiaria')} inputMode="decimal" placeholder="0,00" autoComplete="off" />
              <CampoDeTexto id="caucao" rotulo="Caução" prefixo="R$" erro={erros.caucao} valor={campos.caucao} aoMudar={mudar('caucao')} inputMode="decimal" placeholder="0,00" autoComplete="off" />
            </div>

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
