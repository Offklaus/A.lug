// Tela do acervo: as peças, a situação de cada uma e os filtros, tudo como a API devolve.
import { Link } from 'react-router';

import { comParametros } from '../api.js';
import { AvisoDeErro, Busca, Filtros, Foto, Icone } from '../componentes/base.jsx';
import { useApi, useBuscaNoEndereco, useParametros, useTitulo } from '../ganchos.js';

function CartaoDaPeca({ peca }) {
  return (
    <article className="peca">
      {/* A foto também abre o detalhe; o link que conta para o teclado e o leitor de tela é o do nome. */}
      <Link to={`/pecas/${peca.id}`} tabIndex={-1} aria-hidden="true" className="peca__foto">
        <Foto url={peca.capa} alt="" comTexto />
      </Link>
      <div className="peca__textos">
        <h2 className="peca__nome">
          <Link to={`/pecas/${peca.id}`}>{peca.nome}</Link>
        </h2>
        <p className="legenda numeros">{peca.ficha.resumo}</p>
        <div className="peca__rodape">
          <span className={`situacao situacao--${peca.situacao.codigo}`}>
            <span className="ponto" aria-hidden="true" />
            {peca.situacao.texto}
          </span>
          {peca.acoes.alugar && (
            <Link className="botao-texto" to={`/novo-aluguel?peca=${peca.id}`} aria-label={`Alugar ${peca.nome}`}>
              Alugar
            </Link>
          )}
        </div>
      </div>
    </article>
  );
}

export function Acervo() {
  useTitulo('Acervo');
  const [ler, gravar] = useParametros();
  const situacao = ler('situacao');
  const [busca, setBusca, buscaAplicada] = useBuscaNoEndereco(ler, gravar);

  const { dados, erro, recarregar } = useApi(comParametros('/pecas', { situacao, busca: buscaAplicada }));

  return (
    <main className="conteudo">
      <section className="cabecalho">
        <div className="cabecalho__linha">
          <div className="cabecalho__titulos">
            <h1 className="titulo">Acervo</h1>
            <p className="texto-suave">{dados ? dados.resumo.texto : erro ? '' : 'Carregando o acervo…'}</p>
          </div>
          <Link className="botao" to="/cadastrar-roupa">
            <Icone nome="mais" tamanho={16} />
            Cadastrar roupa
          </Link>
        </div>
        <div className="cabecalho__linha cabecalho__linha--centro">
          <Filtros filtros={dados?.filtros} aoEscolher={(id) => gravar({ situacao: id === 'todas' ? '' : id })} />
          <Busca valor={busca} aoMudar={setBusca} rotulo="Buscar peça pelo nome" placeholder="Buscar pelo nome" />
        </div>
      </section>

      {erro && <AvisoDeErro mensagem={erro.message} aoTentarDeNovo={recarregar} />}
      {dados?.vazio && <p className="vazio">{dados.vazio}</p>}

      <div className="grade-acervo" aria-live="polite">
        {dados?.pecas.map((peca) => (
          <CartaoDaPeca key={peca.id} peca={peca} />
        ))}
      </div>
    </main>
  );
}
