// Tela de clientes: lista com a situação de cada um, detalhes com medidas e histórico, e cadastro.
// Situação, textos, iniciais e o CPF mascarado vêm prontos da API.
import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Link } from 'react-router';

import { ErroDaApi, api, comParametros, mensagemGeral } from '../api.js';
import { AvisoDeErro, AvisoDeSucesso, Busca, CampoDeTexto, Icone } from '../componentes/base.jsx';
import { useAdiado, useApi, useParametros, useTitulo } from '../ganchos.js';

const CAMPOS_DA_TELA = ['nome', 'cpf', 'telefone', 'email', 'bustoCm', 'cinturaCm', 'quadrilCm', 'alturaM'];
const VAZIO = { nome: '', cpf: '', telefone: '', email: '', bustoCm: '', cinturaCm: '', quadrilCm: '', alturaM: '' };

function LinhaDoCliente({ cliente, selecionado, aoSelecionar }) {
  return (
    <button type="button" className="linha-cliente" aria-pressed={selecionado} onClick={aoSelecionar}>
      <span className="avatar" aria-hidden="true">{cliente.iniciais}</span>
      <span className="linha-cliente__textos">
        <span className="linha-cliente__nome">{cliente.nome}</span>
        <span className="legenda numeros">{`${cliente.telefone} · ${cliente.quantidadeTexto}`}</span>
      </span>
      <span className={`selo selo--${cliente.situacao.codigo}`}>{cliente.situacao.texto}</span>
    </button>
  );
}

function DetalheDoCliente({ id, mensagem }) {
  const { dados, erro, recarregar } = useApi(`/clientes/${encodeURIComponent(id)}`);
  if (erro) return <AvisoDeErro mensagem={erro.message} aoTentarDeNovo={recarregar} />;
  if (!dados) return <p className="texto-suave">Carregando…</p>;

  const { cliente, alugueis } = dados;
  return (
    <div className="pilha">
      {mensagem && <AvisoDeSucesso mensagem={mensagem} />}

      <div className="identidade">
        <span className="avatar avatar--grande" aria-hidden="true">{cliente.iniciais}</span>
        <div className="identidade__textos">
          <h2 className="subtitulo-secao">{cliente.nome}</h2>
          <span className="legenda">Cliente desde {cliente.clienteDesde}</span>
        </div>
      </div>

      <dl className="dados-cliente">
        <dt>CPF</dt>
        <dd>{cliente.cpf ?? '—'}</dd>
        <dt>Telefone</dt>
        <dd>{cliente.telefone}</dd>
        <dt>E-mail</dt>
        <dd>{cliente.email ?? '—'}</dd>
      </dl>

      <div className="bloco">
        <div className="bloco__topo">
          <h3 className="rotulo">Medidas</h3>
          <span className="legenda">Ajudam a acertar o tamanho</span>
        </div>
        <div className="medidas">
          {cliente.medidas.map((medida) => (
            <div key={medida.campo} className="medida">
              <span className="medida__valor">{medida.texto}</span>
              <span className="legenda">{medida.rotulo}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="bloco">
        <h3 className="rotulo">Aluguéis</h3>
        {alugueis.length === 0 && <p className="texto-suave">Nenhum aluguel ainda.</p>}
        {alugueis.map((aluguel) => (
          <div key={aluguel.id} className="historico__item">
            <div className="historico__textos">
              <span className="peca__nome">{aluguel.peca.nome}</span>
              <span className="legenda numeros">{aluguel.periodo}</span>
            </div>
            <span className={`selo selo--${aluguel.situacao.codigo}`}>{aluguel.situacao.texto}</span>
          </div>
        ))}
      </div>

      <div>
        <Link className="botao botao--secundario" to={`/novo-aluguel?cliente=${cliente.id}`}>
          Novo aluguel para {cliente.primeiroNome}
        </Link>
      </div>
    </div>
  );
}

function FormularioDeCliente({ aoSalvar, aoCancelar }) {
  const [campos, setCampos] = useState(VAZIO);
  const [erros, setErros] = useState({});
  const [falha, setFalha] = useState(null);
  const [salvando, setSalvando] = useState(false);
  const formulario = useRef(null);

  const mudar = (nome) => (valor) => {
    setCampos((atuais) => ({ ...atuais, [nome]: valor }));
    setErros((atuais) => {
      if (!atuais[nome]) return atuais;
      const { [nome]: _removido, ...resto } = atuais;
      return resto;
    });
  };

  async function salvar(evento) {
    evento.preventDefault();
    if (salvando) return;
    setSalvando(true);
    setFalha(null);
    try {
      aoSalvar(await api('/clientes', { metodo: 'POST', corpo: campos }));
    } catch (erro) {
      if (erro instanceof ErroDaApi && Object.keys(erro.campos).length > 0) {
        flushSync(() => {
          setErros(erro.campos);
          setFalha(mensagemGeral(erro, CAMPOS_DA_TELA));
        });
        formulario.current?.querySelector('[aria-invalid="true"]')?.focus();
      } else {
        setFalha(erro.message);
      }
    } finally {
      setSalvando(false);
    }
  }

  return (
    <form className="formulario" ref={formulario} onSubmit={salvar} noValidate>
      <div className="pilha-curta">
        <h2 className="subtitulo-secao">Novo cliente</h2>
        <p className="legenda">Nome e telefone são obrigatórios. O resto pode ser preenchido depois.</p>
      </div>

      <CampoDeTexto id="cli-nome" rotulo="Nome completo" erro={erros.nome} valor={campos.nome} aoMudar={mudar('nome')} maxLength={120} placeholder="Ex.: Ana Ribeiro" autoComplete="off" autoFocus />

      <div className="grupo grupo--estreito">
        <CampoDeTexto id="cli-cpf" rotulo="CPF" erro={erros.cpf} valor={campos.cpf} aoMudar={mudar('cpf')} inputMode="numeric" placeholder="000.000.000-00" autoComplete="off" />
        <CampoDeTexto id="cli-telefone" rotulo="Telefone (WhatsApp)" erro={erros.telefone} valor={campos.telefone} aoMudar={mudar('telefone')} type="tel" placeholder="(11) 90000-0000" autoComplete="off" />
      </div>

      <CampoDeTexto id="cli-email" rotulo="E-mail" erro={erros.email} valor={campos.email} aoMudar={mudar('email')} type="email" placeholder="nome@exemplo.com" autoComplete="off" />

      <fieldset className="medidas-opcionais">
        <legend className="campo__rotulo">Medidas (opcional)</legend>
        <div className="grupo grupo--medidas">
          <CampoDeTexto id="cli-busto" rotulo="Busto ou tórax (cm)" leve compacto erro={erros.bustoCm} valor={campos.bustoCm} aoMudar={mudar('bustoCm')} inputMode="decimal" autoComplete="off" />
          <CampoDeTexto id="cli-cintura" rotulo="Cintura (cm)" leve compacto erro={erros.cinturaCm} valor={campos.cinturaCm} aoMudar={mudar('cinturaCm')} inputMode="decimal" autoComplete="off" />
          <CampoDeTexto id="cli-quadril" rotulo="Quadril (cm)" leve compacto erro={erros.quadrilCm} valor={campos.quadrilCm} aoMudar={mudar('quadrilCm')} inputMode="decimal" autoComplete="off" />
          <CampoDeTexto id="cli-altura" rotulo="Altura (m)" leve compacto erro={erros.alturaM} valor={campos.alturaM} aoMudar={mudar('alturaM')} inputMode="decimal" autoComplete="off" />
        </div>
      </fieldset>

      {falha && <AvisoDeErro mensagem={falha} />}

      <div className="acoes-do-formulario">
        <button className="botao" type="submit" disabled={salvando}>
          {salvando ? 'Salvando…' : 'Salvar cliente'}
        </button>
        <button className="botao botao--secundario" type="button" onClick={aoCancelar}>
          Cancelar
        </button>
      </div>
    </form>
  );
}

export function Clientes() {
  useTitulo('Clientes');
  const [ler, gravar] = useParametros();
  const cadastrando = ler('novo') !== '';
  const [busca, setBusca] = useState(ler('busca'));
  const buscaAdiada = useAdiado(busca.trim());
  const [mensagemDeCadastro, setMensagemDeCadastro] = useState(null);
  const botaoCadastrar = useRef(null);
  const estavaCadastrando = useRef(cadastrando);

  useEffect(() => {
    gravar({ busca: buscaAdiada });
  }, [buscaAdiada, gravar]);

  // Ao fechar o cadastro, o foco volta para o botão que o abriu.
  useEffect(() => {
    if (estavaCadastrando.current && !cadastrando) botaoCadastrar.current?.focus();
    estavaCadastrando.current = cadastrando;
  }, [cadastrando]);

  const lista = useApi(comParametros('/clientes', { busca: buscaAdiada }));
  const primeiro = lista.dados?.clientes[0];
  const clienteId = ler('cliente') || (primeiro ? String(primeiro.id) : '');

  function selecionar(id) {
    setMensagemDeCadastro(null);
    gravar({ cliente: id, novo: '' });
  }

  function aoSalvar(resposta) {
    setMensagemDeCadastro(resposta.mensagem);
    setBusca('');
    gravar({ cliente: resposta.cliente.id, novo: '', busca: '' });
    lista.recarregar();
  }

  return (
    <main className="conteudo">
      <section className="cabecalho">
        <div className="cabecalho__linha">
          <div className="cabecalho__titulos">
            <h1 className="titulo">Clientes</h1>
            <p className="texto-suave">{lista.dados ? lista.dados.resumo.texto : lista.erro ? '' : 'Carregando os clientes…'}</p>
          </div>
          <button
            ref={botaoCadastrar}
            className="botao"
            type="button"
            hidden={cadastrando}
            onClick={() => {
              setMensagemDeCadastro(null);
              gravar({ novo: '1' });
            }}
          >
            <Icone nome="mais" tamanho={16} />
            Cadastrar cliente
          </button>
        </div>
        <Busca larga valor={busca} aoMudar={setBusca} rotulo="Buscar cliente" placeholder="Buscar por nome, CPF ou telefone" />
      </section>

      {lista.erro && <AvisoDeErro mensagem={lista.erro.message} aoTentarDeNovo={lista.recarregar} />}

      <div className="clientes">
        <section className="lista-clientes" aria-label="Lista de clientes">
          {lista.dados?.clientes.length === 0 && (
            <p className="vazio">
              {buscaAdiada
                ? 'Nenhum cliente encontrado. Confira a grafia ou cadastre um cliente novo.'
                : 'Nenhum cliente cadastrado ainda. Use Cadastrar cliente para começar.'}
            </p>
          )}
          {lista.dados?.clientes.map((cliente) => (
            <LinhaDoCliente
              key={cliente.id}
              cliente={cliente}
              selecionado={!cadastrando && String(cliente.id) === clienteId}
              aoSelecionar={() => selecionar(cliente.id)}
            />
          ))}
        </section>

        <section className="painel-cliente cartao" aria-label="Detalhes do cliente">
          {cadastrando && <FormularioDeCliente aoSalvar={aoSalvar} aoCancelar={() => gravar({ novo: '' })} />}
          {!cadastrando && clienteId && <DetalheDoCliente key={clienteId} id={clienteId} mensagem={mensagemDeCadastro} />}
          {!cadastrando && !clienteId && (
            <p className="texto-suave">{lista.dados ? 'Escolha um cliente na lista para ver os detalhes.' : 'Carregando…'}</p>
          )}
        </section>
      </div>
    </main>
  );
}
