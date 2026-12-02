// Detalhe da peça: fotos, ficha, valores, situação, aluguéis e as ações liberadas, como a API devolve.
import { Fragment, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';

import { AvisoDeErro, AvisoDeSucesso, Foto } from '../componentes/base.jsx';
import { ExcluirPeca } from '../componentes/ExcluirPeca.jsx';
import { useApi, useParametros, useTitulo } from '../ganchos.js';

// A foto escolhida fica no endereço (?foto=2); a primeira é a capa.
function FotosDaPeca({ peca, indice, aoEscolher }) {
  const fotos = peca.fotos;
  return (
    <section className="coluna-fotos" aria-label="Fotos">
      <div className="foto-principal">
        <Foto url={fotos[indice]?.url} alt={fotos.length > 0 ? `Foto ${indice + 1} de ${peca.nome}` : ''} comTexto />
        {fotos.length > 0 && indice === 0 && <span className="miniatura__capa">Capa</span>}
      </div>
      {fotos.length > 1 && (
        <div className="miniaturas" role="group" aria-label="Escolher a foto">
          {fotos.map((foto, i) => (
            <button key={foto.id} type="button" className="miniatura" aria-pressed={i === indice} aria-label={`Ver a foto ${i + 1}`} onClick={() => aoEscolher(i)}>
              <img src={foto.url} alt="" loading="lazy" />
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

export function Peca() {
  const { id } = useParams();
  const { dados, erro, recarregar } = useApi(`/pecas/${encodeURIComponent(id)}`);
  const [ler, gravar] = useParametros();
  const { state, pathname, search } = useLocation();
  const navegar = useNavigate();
  const aviso = useRef(null);
  const peca = dados?.peca;
  useTitulo(peca?.nome ?? 'Peça');

  // Mensagem da edição ("Alterações salvas."), que a API devolveu ao salvar. Fica guardada aqui e sai
  // do histórico, para não aparecer de novo quando a página for recarregada.
  const [mensagem] = useState(() => state?.mensagem ?? null);
  useEffect(() => {
    if (state?.mensagem) navegar({ pathname, search }, { replace: true, state: null });
  }, [state, pathname, search, navegar]);
  useEffect(() => {
    if (mensagem && peca) aviso.current?.focus();
  }, [mensagem, peca]);

  // ?foto= vem do endereço: fora da lista (negativo, fracionado, grande demais), mostra a mais próxima.
  const pedida = Math.max(0, Math.trunc(Number(ler('foto')) || 0));
  const indice = peca ? Math.min(pedida, Math.max(peca.fotos.length - 1, 0)) : 0;

  return (
    <main className="conteudo conteudo--compacto">
      <div className="cabecalho__titulos">
        <nav className="caminho" aria-label="Caminho">
          <Link to="/">Acervo</Link> / {peca?.nome ?? 'Peça'}
        </nav>
        <div className="cabecalho__linha">
          <div className="cabecalho__titulos">
            <h1 className="titulo">{peca?.nome ?? (erro ? 'Peça' : 'Carregando a peça…')}</h1>
            {peca && (
              <span className={`situacao situacao--${peca.situacao.codigo}`}>
                <span className="ponto" aria-hidden="true" />
                {peca.situacao.texto}
              </span>
            )}
          </div>
          {peca && (
            <div className="acoes-da-peca">
              {/* O diálogo abre pelo endereço (?excluir=1) e diz, vindo da API, se a peça pode sair. */}
              <button type="button" className="botao botao--secundario botao--alerta" onClick={() => gravar({ excluir: 1 })}>
                Excluir
              </button>
              {peca.acoes.editar && (
                <Link className="botao botao--secundario" to={`/pecas/${peca.id}/editar`}>
                  Editar
                </Link>
              )}
              {peca.acoes.alugar && (
                <Link className="botao" to={`/novo-aluguel?peca=${peca.id}`}>
                  Alugar
                </Link>
              )}
            </div>
          )}
        </div>
      </div>

      {mensagem && peca && <AvisoDeSucesso mensagem={mensagem} ref={aviso} />}
      {peca && ler('excluir') === '1' && (
        <ExcluirPeca peca={peca} aoMudar={recarregar} aoFechar={(excluida) => (excluida ? navegar('/', { replace: true }) : gravar({ excluir: '' }))} />
      )}
      {erro && <AvisoDeErro mensagem={erro.message} aoTentarDeNovo={erro.status === 404 ? undefined : recarregar} />}

      {dados && (
        <div className="duas-colunas">
          <FotosDaPeca peca={peca} indice={indice} aoEscolher={(i) => gravar({ foto: i === 0 ? '' : i })} />

          <div className="coluna-formulario pilha">
            <section className="cartao secao-da-peca" aria-labelledby="titulo-ficha">
              <h2 className="subtitulo-secao" id="titulo-ficha">Ficha</h2>
              <dl className="ficha">
                {dados.detalhes.map(({ rotulo, valor }) => (
                  <Fragment key={rotulo}>
                    <dt>{rotulo}</dt>
                    <dd>{valor}</dd>
                  </Fragment>
                ))}
                {peca.caracteristicas.length > 0 && (
                  <>
                    <dt>Características</dt>
                    <dd className="etiquetas">
                      {peca.caracteristicas.map((caracteristica) => (
                        <span key={caracteristica} className="etiqueta">{caracteristica}</span>
                      ))}
                    </dd>
                  </>
                )}
              </dl>
            </section>

            <section className="cartao secao-da-peca" aria-labelledby="titulo-valores">
              <h2 className="subtitulo-secao" id="titulo-valores">Valores</h2>
              <div className="valores">
                <div className="pilha-curta">
                  <span className="rotulo">Diária</span>
                  <span className="valores__numero numeros">{peca.valorDiaria}</span>
                </div>
                <div className="pilha-curta">
                  <span className="rotulo">Caução</span>
                  <span className="valores__numero numeros">{peca.caucao}</span>
                </div>
              </div>
              <p className="legenda">Mudar a diária vale para aluguéis novos. Os já registrados mantêm o valor combinado.</p>
            </section>

            <section className="cartao secao-da-peca" aria-labelledby="titulo-alugueis">
              <h2 className="subtitulo-secao" id="titulo-alugueis">Aluguéis desta peça</h2>
              {dados.alugueisVazio ? (
                <p className="texto-suave">{dados.alugueisVazio}</p>
              ) : (
                <ul className="lista-alugueis">
                  {dados.alugueis.map((aluguel) => (
                    <li key={aluguel.id}>
                      <span className="numeros">{aluguel.periodo} · {aluguel.cliente}</span>
                      <span className={`selo selo--${aluguel.situacao.codigo}`}>{aluguel.situacao.texto}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <p className="legenda">{dados.datas}</p>
          </div>
        </div>
      )}
    </main>
  );
}