// Tela de aluguéis: lista com situação, valor e as ações que a API libera para cada aluguel.
import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Link } from 'react-router';

import { api, comParametros } from '../api.js';
import { AvisoDeErro, AvisoDeSucesso, Busca, Filtros, Foto, Icone } from '../componentes/base.jsx';
import { useAdiado, useApi, useParametros, useTitulo } from '../ganchos.js';

// Cancelar pede uma segunda confirmação no mesmo botão (o foco não sai do lugar).
function LinhaDoAluguel({ aluguel, confirmandoCancelamento, aoDevolver, aoPedirCancelamento, aoConfirmarCancelamento, aoVoltar }) {
  return (
    <tr>
      <td className="tabela__numero">{aluguel.numero}</td>
      <td>
        <div className="tabela__peca">
          <Foto url={aluguel.peca.capa} classe="foto foto--linha" />
          {aluguel.peca.nome}
        </div>
      </td>
      <td>{aluguel.cliente.nome}</td>
      <td>
        <div className="tabela__duas-linhas numeros">
          <span>{aluguel.periodo}</span>
          <span className="detalhe">{aluguel.diasTexto}</span>
        </div>
      </td>
      <td className="direita numeros">{aluguel.valorTotal}</td>
      <td>
        <div className="tabela__duas-linhas">
          <span className={`selo selo--${aluguel.situacao.codigo}`}>{aluguel.situacao.texto}</span>
          {aluguel.situacao.detalhe && <span className={`detalhe detalhe--${aluguel.situacao.codigo}`}>{aluguel.situacao.detalhe}</span>}
        </div>
      </td>
      <td>
        <div className="tabela__acoes">
          {aluguel.acoes.registrarDevolucao && (
            <button
              type="button"
              className="botao botao--secundario botao--pequeno"
              aria-label={`Registrar devolução do aluguel ${aluguel.numero}, ${aluguel.peca.nome}`}
              onClick={aoDevolver}
            >
              Registrar devolução
            </button>
          )}
          {aluguel.acoes.cancelar && (
            <button
              type="button"
              className={confirmandoCancelamento ? 'botao botao--secundario botao--alerta botao--pequeno' : 'botao botao--secundario botao--pequeno'}
              aria-label={confirmandoCancelamento
                ? `Confirmar o cancelamento do aluguel ${aluguel.numero}`
                : `Cancelar o aluguel ${aluguel.numero}, ${aluguel.peca.nome}`}
              onClick={confirmandoCancelamento ? aoConfirmarCancelamento : aoPedirCancelamento}
            >
              {confirmandoCancelamento ? 'Confirmar cancelamento' : 'Cancelar'}
            </button>
          )}
          {aluguel.acoes.cancelar && confirmandoCancelamento && (
            <button type="button" className="botao-texto" onClick={aoVoltar}>Voltar</button>
          )}
        </div>
      </td>
    </tr>
  );
}

export function Alugueis() {
  useTitulo('Aluguéis');
  const [ler, gravar] = useParametros();
  const situacao = ler('situacao');
  const [busca, setBusca] = useState(ler('busca'));
  const buscaAdiada = useAdiado(busca.trim());

  useEffect(() => {
    gravar({ busca: buscaAdiada });
  }, [buscaAdiada, gravar]);

  const { dados, erro, recarregar } = useApi(comParametros('/alugueis', { situacao, busca: buscaAdiada }));
  const [aviso, setAviso] = useState(null); // { tipo: 'sucesso' | 'erro', mensagem }
  const [confirmandoCancelamento, setConfirmandoCancelamento] = useState(null);
  const [ocupado, setOcupado] = useState(false);
  const areaDoAviso = useRef(null);

  async function executar(caminho) {
    if (ocupado) return;
    setOcupado(true);
    let resultado;
    try {
      const resposta = await api(caminho, { metodo: 'POST' });
      resultado = { tipo: 'sucesso', mensagem: resposta.mensagem };
    } catch (falha) {
      resultado = { tipo: 'erro', mensagem: falha.message };
    }
    flushSync(() => {
      setAviso(resultado);
      setConfirmandoCancelamento(null);
      setOcupado(false);
    });
    areaDoAviso.current?.focus();
    recarregar();
  }

  function filtrar(id) {
    setAviso(null);
    gravar({ situacao: id === 'todos' ? '' : id });
  }

  function verAtrasados() {
    setAviso(null);
    setBusca('');
    gravar({ situacao: 'atrasado', busca: '' });
  }

  const semAlugueis = dados && dados.alugueis.length === 0;

  return (
    <main className="conteudo conteudo--compacto">
      <div className="cabecalho__linha">
        <div className="cabecalho__titulos">
          <h1 className="titulo">Aluguéis</h1>
          <p className="texto-suave">{dados ? dados.resumo.texto : erro ? '' : 'Carregando os aluguéis…'}</p>
        </div>
        <Link className="botao" to="/novo-aluguel">
          <Icone nome="mais" tamanho={16} />
          Novo aluguel
        </Link>
      </div>

      {dados?.atrasados.length > 0 && (
        <div className="aviso aviso-atraso">
          <div className="aviso-atraso__corpo">
            <Icone nome="alerta" />
            <div className="pilha-curta">
              <p className="aviso-atraso__titulo">{dados.tituloDosAtrasados}</p>
              {dados.atrasados.map((atrasado) => <p key={atrasado.id}>{atrasado.texto}</p>)}
            </div>
          </div>
          <button type="button" className="botao botao--secundario" onClick={verAtrasados}>Ver atrasados</button>
        </div>
      )}

      <div ref={areaDoAviso} tabIndex={-1}>
        {aviso?.tipo === 'sucesso' && <AvisoDeSucesso mensagem={aviso.mensagem} />}
        {aviso?.tipo === 'erro' && <AvisoDeErro mensagem={aviso.mensagem} />}
      </div>

      <div className="cabecalho__linha cabecalho__linha--centro">
        <Filtros filtros={dados?.filtros} aoEscolher={filtrar} />
        <Busca valor={busca} aoMudar={setBusca} rotulo="Buscar aluguel por peça ou cliente" placeholder="Buscar por peça ou cliente" />
      </div>

      {erro && <AvisoDeErro mensagem={erro.message} aoTentarDeNovo={recarregar} />}

      <div className="rolagem" hidden={!dados || semAlugueis}>
        <table className="tabela">
          <caption className="esconder">Lista de aluguéis</caption>
          <thead>
            <tr>
              <th scope="col">Nº</th>
              <th scope="col">Peça</th>
              <th scope="col">Cliente</th>
              <th scope="col">Período</th>
              <th scope="col" className="direita">Valor</th>
              <th scope="col">Situação</th>
              <th scope="col"><span className="esconder">Ações</span></th>
            </tr>
          </thead>
          <tbody>
            {dados?.alugueis.map((aluguel) => (
              <LinhaDoAluguel
                key={aluguel.id}
                aluguel={aluguel}
                confirmandoCancelamento={confirmandoCancelamento === aluguel.id}
                aoDevolver={() => executar(`/alugueis/${aluguel.id}/devolucao`)}
                aoPedirCancelamento={() => setConfirmandoCancelamento(aluguel.id)}
                aoConfirmarCancelamento={() => executar(`/alugueis/${aluguel.id}/cancelamento`)}
                aoVoltar={() => setConfirmandoCancelamento(null)}
              />
            ))}
          </tbody>
        </table>
      </div>

      {semAlugueis && (
        <p className="vazio">
          {dados.resumo.total === 0
            ? 'Nenhum aluguel ainda. Use Novo aluguel para registrar o primeiro.'
            : 'Nenhum aluguel encontrado. Confira a busca ou escolha outro filtro.'}
        </p>
      )}
    </main>
  );
}
