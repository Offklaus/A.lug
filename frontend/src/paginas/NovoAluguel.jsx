// Tela de novo aluguel. A API diz tudo: o estado de cada dia, o que muda ao tocar num dia,
// o valor, o conflito, a dica e se o botão de confirmar fica liberado. A tela só guarda as escolhas,
// e guarda no endereço (?peca=&cliente=&retirada=&devolucao=&mes=).
import { useEffect, useState } from 'react';
import { Link } from 'react-router';

import { ErroDaApi, api, comParametros } from '../api.js';
import { AvisoDeErro, AvisoDeSucesso, Foto, Icone } from '../componentes/base.jsx';
import { useAdiado, useApi, useParametros, useTitulo } from '../ganchos.js';

function PecaEscolhida({ peca, aoTrocar }) {
  return (
    <div className="cartao cartao-peca">
      <Foto url={peca.capa} classe="foto foto--miniatura" />
      <div className="cartao-peca__textos">
        <span className="rotulo">Peça</span>
        <h2 className="peca__nome">{peca.nome}</h2>
        <p className="legenda">{peca.ficha.detalhes}</p>
        <p className="legenda numeros">{peca.ficha.precos}</p>
        <div>
          <button type="button" className="botao-texto" onClick={aoTrocar}>Trocar peça</button>
        </div>
      </div>
    </div>
  );
}

function EscolhaDePeca({ pecaAtual, aoEscolher, aoManter }) {
  const { dados, erro } = useApi('/pecas');
  return (
    <div className="campo">
      <label className="campo__rotulo" htmlFor="escolha-peca">Peça</label>
      <select
        className="entrada"
        id="escolha-peca"
        value=""
        autoFocus={Boolean(pecaAtual)}
        onChange={(evento) => evento.target.value && aoEscolher(evento.target.value)}
      >
        <option value="">{dados ? 'Escolha a peça' : erro ? '' : 'Carregando as peças…'}</option>
        {/* Peça que a API não deixa alugar (devolução atrasada) aparece, mas não pode ser escolhida. */}
        {dados?.pecas.map((peca) => (
          <option key={peca.id} value={peca.id} disabled={!peca.acoes.alugar}>
            {`${peca.nome} · ${peca.acoes.alugar ? peca.ficha.resumo : peca.situacao.texto}`}
          </option>
        ))}
      </select>
      {erro && <p className="campo__erro">{erro.message}</p>}
      {pecaAtual && (
        <div>
          <button type="button" className="botao-texto" onClick={aoManter}>Manter {pecaAtual.nome}</button>
        </div>
      )}
    </div>
  );
}

function ClienteEscolhido({ cliente, aoTrocar }) {
  return (
    <div className="campo">
      <span className="campo__rotulo">Cliente</span>
      <div className="escolhido">
        <span className="peca__nome">{cliente.nome}</span>
        <button type="button" className="botao-texto" onClick={aoTrocar}>Trocar cliente</button>
      </div>
    </div>
  );
}

function BuscaDeCliente({ clienteAtual, aoEscolher, aoManter }) {
  const [termo, setTermo] = useState('');
  const termoAdiado = useAdiado(termo.trim());
  const { dados, erro } = useApi(termoAdiado ? comParametros('/clientes', { busca: termoAdiado }) : null);

  return (
    <div className="campo">
      <label className="campo__rotulo" htmlFor="busca-cliente">Cliente</label>
      <input
        className="entrada"
        id="busca-cliente"
        type="search"
        value={termo}
        onChange={(evento) => setTermo(evento.target.value)}
        placeholder="Nome, CPF ou telefone"
        autoComplete="off"
        autoFocus={Boolean(clienteAtual)}
        aria-describedby="ajuda-cliente"
      />
      <p className="legenda" id="ajuda-cliente">
        Busque pelo nome, CPF ou telefone. Cliente novo? <Link to="/clientes?novo=1">Cadastre aqui</Link>.
      </p>
      {termoAdiado && (
        <ul className="resultados" aria-label="Clientes encontrados">
          {erro && <li className="campo__erro">{erro.message}</li>}
          {dados && dados.clientes.length === 0 && <li className="legenda">Nenhum cliente encontrado com essa busca.</li>}
          {dados?.clientes.slice(0, 6).map((cliente) => (
            <li key={cliente.id}>
              <button type="button" className="resultado" onClick={() => aoEscolher(cliente.id)}>
                <span className="linha-cliente__nome">{cliente.nome}</span>
                <span className="legenda numeros">{cliente.telefone}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {clienteAtual && (
        <div>
          <button type="button" className="botao-texto" onClick={aoManter}>Manter {clienteAtual.nome}</button>
        </div>
      )}
    </div>
  );
}

function Calendario({ calendario, ocupado = false, aoTocarDia, aoIrParaMes }) {
  if (!calendario) {
    return (
      <section className="coluna-calendario cartao" aria-labelledby="titulo-mes">
        <h2 className="subtitulo-secao" id="titulo-mes">Calendário</h2>
        <p className="texto-suave">Escolha a peça para ver os dias livres e os já alugados.</p>
      </section>
    );
  }

  return (
    <section className="coluna-calendario cartao" aria-labelledby="titulo-mes">
      <div className="calendario__topo">
        <div className="cabecalho__titulos">
          <h2 className="subtitulo-secao" id="titulo-mes">{calendario.titulo}</h2>
          <p className="legenda">{calendario.instrucao}</p>
        </div>
        <div className="calendario__navegacao">
          <button type="button" className="calendario__seta" aria-label="Mês anterior" disabled={!calendario.anterior} onClick={() => aoIrParaMes(calendario.anterior)}>
            <Icone nome="anterior" tamanho={16} />
          </button>
          <button type="button" className="calendario__seta" aria-label="Próximo mês" onClick={() => aoIrParaMes(calendario.proximo)}>
            <Icone nome="proximo" tamanho={16} />
          </button>
        </div>
      </div>

      <div className="semana" aria-hidden="true">
        {calendario.cabecalho.map((dia) => <span key={dia}>{dia}</span>)}
      </div>
      <div className="dias" aria-busy={ocupado || undefined}>
        {Array.from({ length: calendario.diasVazios }, (_, indice) => <span key={`vazio-${indice}`} aria-hidden="true" />)}
        {calendario.dias.map((dia) => (
          <button
            key={dia.data}
            type="button"
            className={`dia dia--${dia.estado}${dia.hoje ? ' dia--hoje' : ''}`}
            aria-label={dia.rotulo}
            aria-pressed={dia.estado === 'escolhido' || dia.estado === 'conflito'}
            disabled={!dia.selecionavel}
            onClick={() => aoTocarDia(dia)}
          >
            {dia.numero}
          </button>
        ))}
      </div>

      <div className="legenda-calendario">
        <span><span className="amostra amostra--reservado" aria-hidden="true" />Já alugado</span>
        <span><span className="amostra amostra--escolhido" aria-hidden="true" />Período escolhido</span>
        <span><span className="amostra amostra--conflito" aria-hidden="true" />Conflito com outro aluguel</span>
      </div>

      <div className="reservas">
        <span className="rotulo">{calendario.tituloDasReservas}</span>
        {calendario.reservas.length > 0
          ? calendario.reservas.map((reserva, indice) => <p key={`${indice}-${reserva.texto}`}>{reserva.texto}</p>)
          : <p className="legenda">{calendario.semReservas}</p>}
      </div>
    </section>
  );
}

export function NovoAluguel() {
  useTitulo('Novo aluguel');
  const [ler, gravar] = useParametros();
  const escolhas = { peca: ler('peca'), cliente: ler('cliente'), retirada: ler('retirada'), devolucao: ler('devolucao'), mes: ler('mes') };
  const { dados, erro, recarregar } = useApi(comParametros('/alugueis/novo', escolhas));

  const [aviso, setAviso] = useState(null); // { tipo: 'sucesso' | 'erro', mensagem }
  const [trocandoPeca, setTrocandoPeca] = useState(false);
  const [trocandoCliente, setTrocandoCliente] = useState(false);
  const [enviando, setEnviando] = useState(false);

  // Peça ou cliente do endereço que não existem mais: a API avisa, a tela limpa a escolha.
  const escolhaInvalida = erro instanceof ErroDaApi && erro.status === 422 && Boolean(erro.campos.peca || erro.campos.cliente);
  useEffect(() => {
    if (!escolhaInvalida) return;
    const { peca, cliente } = erro.campos;
    setAviso({ tipo: 'erro', mensagem: [peca, cliente].filter(Boolean).join(' ') });
    gravar({ peca: peca ? '' : undefined, cliente: cliente ? '' : undefined });
  }, [escolhaInvalida, erro, gravar]);

  function escolherPeca(id) {
    setAviso(null);
    setTrocandoPeca(false);
    gravar({ peca: id });
  }

  function escolherCliente(id) {
    setAviso(null);
    setTrocandoCliente(false);
    gravar({ cliente: id });
  }

  // O que cada toque faz vem da API, calculado para a seleção atual. Se a resposta da última
  // escolha ainda não chegou, o toque espera na fila e é aplicado com a resposta nova, na ordem:
  // assim, tocar 20 e logo 22 vira retirada 20 e devolução 22, mesmo com a rede lenta.
  const [toquesNaFila, setToquesNaFila] = useState([]);

  function selecaoDesatualizada() {
    if (!dados) return true;
    const noEndereco = new URLSearchParams(window.location.search);
    return (noEndereco.get('retirada') ?? '') !== (dados.selecao.retirada ?? '')
      || (noEndereco.get('devolucao') ?? '') !== (dados.selecao.devolucao ?? '');
  }

  function aplicarToque(data) {
    const dia = dados?.calendario?.dias.find((d) => d.data === data);
    if (!dia?.aoTocar) return;
    gravar({ retirada: dia.aoTocar.retirada, devolucao: dia.aoTocar.devolucao ?? '' });
  }

  function tocarDia(dia) {
    if (!dia.aoTocar) return;
    setAviso(null);
    if (toquesNaFila.length > 0 || selecaoDesatualizada()) {
      setToquesNaFila((fila) => [...fila, dia.data]);
      return;
    }
    aplicarToque(dia.data);
  }

  useEffect(() => {
    if (toquesNaFila.length === 0 || selecaoDesatualizada()) return;
    const [proximo, ...resto] = toquesNaFila;
    setToquesNaFila(resto);
    aplicarToque(proximo);
    // aplicarToque e selecaoDesatualizada leem `dados`, que já está nas dependências.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dados, toquesNaFila]);

  const esperandoResposta = toquesNaFila.length > 0 || (Boolean(dados) && selecaoDesatualizada());

  async function confirmar() {
    if (!dados?.podeConfirmar || enviando || esperandoResposta) return;
    setEnviando(true);
    try {
      const resposta = await api('/alugueis', {
        metodo: 'POST',
        corpo: {
          pecaId: dados.peca.id,
          clienteId: dados.cliente.id,
          dataRetirada: dados.selecao.retirada,
          dataDevolucao: dados.selecao.devolucao
        }
      });
      setAviso({ tipo: 'sucesso', mensagem: resposta.mensagem });
      gravar({ retirada: '', devolucao: '' });
    } catch (falha) {
      setAviso({ tipo: 'erro', mensagem: falha.message });
    } finally {
      setEnviando(false);
      recarregar();
    }
  }

  const temAvisos = Boolean(aviso || dados?.erro || dados?.conflito);

  return (
    <main className="conteudo">
      <div className="cabecalho__titulos">
        <nav className="caminho" aria-label="Caminho">
          <Link to="/alugueis">Aluguéis</Link> / Novo aluguel
        </nav>
        <h1 className="titulo">Novo aluguel</h1>
        <p className="texto-suave">Escolha o período. Os dias em que a peça já está alugada não podem entrar em outro aluguel.</p>
      </div>

      {erro && !escolhaInvalida && <AvisoDeErro mensagem={erro.message} aoTentarDeNovo={recarregar} />}

      <div className="duas-colunas">
        <section className="coluna-pedido" aria-label="Peça e cliente">
          {dados && (dados.peca && !trocandoPeca
            ? <PecaEscolhida peca={dados.peca} aoTrocar={() => setTrocandoPeca(true)} />
            : <EscolhaDePeca pecaAtual={dados.peca} aoEscolher={escolherPeca} aoManter={() => setTrocandoPeca(false)} />)}

          {dados && (dados.cliente && !trocandoCliente
            ? <ClienteEscolhido cliente={dados.cliente} aoTrocar={() => setTrocandoCliente(true)} />
            : <BuscaDeCliente clienteAtual={dados.cliente} aoEscolher={escolherCliente} aoManter={() => setTrocandoCliente(false)} />)}

          {dados && (
            <dl className="resumo-pedido">
              <dt>Retirada</dt>
              <dd>{dados.resumo.retirada}</dd>
              <dt>Devolução</dt>
              <dd>{dados.resumo.devolucao}</dd>
              <dt>{dados.resumo.valorRotulo}</dt>
              <dd>{dados.resumo.valor}</dd>
              <dt>Caução, devolvida na entrega</dt>
              <dd>{dados.resumo.caucao}</dd>
            </dl>
          )}

          {temAvisos && (
            <div className="bloco">
              {aviso?.tipo === 'sucesso' && (
                <AvisoDeSucesso mensagem={aviso.mensagem}>
                  <Link className="botao-texto" to="/alugueis">Ver aluguéis</Link>
                </AvisoDeSucesso>
              )}
              {aviso?.tipo === 'erro' && <AvisoDeErro mensagem={aviso.mensagem} />}
              {dados?.erro && <AvisoDeErro mensagem={dados.erro.mensagem} />}
              {dados?.conflito && <AvisoDeErro mensagem={dados.conflito.mensagem} />}
            </div>
          )}

          <div className="bloco">
            <button className="botao botao--largo" type="button" disabled={enviando || esperandoResposta || !dados?.podeConfirmar} onClick={confirmar}>
              {enviando ? 'Confirmando…' : 'Confirmar aluguel'}
            </button>
            <p className="legenda" aria-live="polite">{dados ? dados.dica : erro ? '' : 'Carregando…'}</p>
          </div>
        </section>

        {dados && (
          <Calendario calendario={dados.calendario} ocupado={esperandoResposta} aoTocarDia={tocarDia} aoIrParaMes={(mes) => gravar({ mes })} />
        )}
      </div>
    </main>
  );
}
