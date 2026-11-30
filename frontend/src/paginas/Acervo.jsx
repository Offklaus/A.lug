// Tela do acervo: as peças, a situação de cada uma e os filtros, tudo como a API devolve.
import { useEffect, useState } from 'react';
import { Link } from 'react-router';

import { comParametros } from '../api.js';
import { AvisoDeErro, Busca, Filtros, Foto, Icone } from '../componentes/base.jsx';
import { useAdiado, useApi, useParametros, useTitulo } from '../ganchos.js';

function CartaoDaPeca({ peca }) {
  return (
    <article className="peca">
      <Foto url={peca.capa} alt={`Foto de ${peca.nome}`} comTexto />
      <div className="peca__textos">
        <h2 className="peca__nome">{peca.nome}</h2>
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

function textoSemPecas(dados, busca) {
  if (dados.resumo.total === 0) return 'Nenhuma peça cadastrada ainda. Use Cadastrar roupa para começar o acervo.';
  if (busca) return 'Nenhuma peça encontrada com esse nome. Confira a grafia ou limpe a busca.';
  return 'Nenhuma peça nessa situação agora.';
}

export function Acervo() {
  useTitulo('Acervo');
  const [ler, gravar] = useParametros();
  const situacao = ler('situacao');
  const [busca, setBusca] = useState(ler('busca'));
  const buscaAdiada = useAdiado(busca.trim());

  useEffect(() => {
    gravar({ busca: buscaAdiada });
  }, [buscaAdiada, gravar]);

  const { dados, erro, recarregar } = useApi(comParametros('/pecas', { situacao, busca: buscaAdiada }));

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
      {dados && dados.pecas.length === 0 && <p className="vazio">{textoSemPecas(dados, buscaAdiada)}</p>}

      <div className="grade-acervo" aria-live="polite">
        {dados?.pecas.map((peca) => (
          <CartaoDaPeca key={peca.id} peca={peca} />
        ))}
      </div>
    </main>
  );
}
