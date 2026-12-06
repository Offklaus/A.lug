// Painel da loja: os números do mês, o que falta voltar e o gráfico dos meses. Tudo vem pronto da API
// (GET /api/painel): a tela não conta, não soma e não decide o alerta.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Chart } from 'react-google-charts';
import { comParametros } from '../api.js';
import { AvisoDeErro, CampoDeTexto, Filtros, Icone } from '../componentes/base.jsx';
import { useApi, useParametros, useTitulo } from '../ganchos.js';

// O campo Mês: escolhe o que o painel mostra (fica no endereço, ?mes=AAAA-MM ou ?mes=todos). As opções e
// a escolhida vêm da API: Todos os meses e, depois, do mês atual até o do primeiro aluguel.
function EscolhaDoMes({ navegacao, aoEscolher }) {
  return (
    <div className="escolha-do-mes">
      <CampoDeTexto id="mes-do-painel" rotulo="Mês" como="select" compacto valor={navegacao.valor} aoMudar={aoEscolher}>
        {navegacao.opcoes.map((opcao) => (
          <option key={opcao.nome} value={opcao.valor}>{opcao.nome}</option>
        ))}
      </CampoDeTexto>
    </div>
  );
}

function Indicador({ indicador }) {
  return (
    <li className={indicador.alerta ? 'cartao indicador indicador--alerta' : 'cartao indicador'}>
      <p className="indicador__rotulo">{indicador.rotulo}</p>
      <p className="indicador__valor">{indicador.valor}</p>
      <p className="indicador__detalhe">
        {indicador.alerta && <Icone nome="alerta" tamanho={16} />}
        {indicador.detalhe}
      </p>
    </li>
  );
}

// As cores do gráfico saem dos tokens do CSS (o Google Charts não entende var(--...)) e mudam junto com o
// modo claro ou escuro (data-tema no <html>).
function useCoresDoTema() {
  const [tema, setTema] = useState(() => document.documentElement.dataset.tema);
  useEffect(() => {
    const observador = new MutationObserver(() => setTema(document.documentElement.dataset.tema));
    observador.observe(document.documentElement, { attributes: true, attributeFilter: ['data-tema'] });
    return () => observador.disconnect();
  }, []);
  return useMemo(() => {
    const estilo = getComputedStyle(document.documentElement);
    const cor = (token) => estilo.getPropertyValue(token).trim();
    return { tema, malva: cor('--malva'), linha: cor('--linha'), suave: cor('--tinta-suave') };
  }, [tema]);
}

// O Google Charts vem do Google (www.gstatic.com/charts/, o único caminho liberado na política de conteúdo),
// fixado na versão conferida com essa política: versão nova só entra trocando este número e conferindo a tela.
const VERSAO_DO_GOOGLE_CHARTS = '51';
const CARREGADOR_DO_GOOGLE_CHARTS = 'https://www.gstatic.com/charts/loader.js';
// Sem o gráfico carregado nesse tempo (rede lenta, sem internet ou o Google bloqueado), a tela avisa.
const ESPERA_DO_GRAFICO_MS = 15000;

function scriptDoCarregador() {
  return document.querySelector(`script[src="${CARREGADOR_DO_GOOGLE_CHARTS}"]`);
}

// A react-google-charts não mostra o errorElement quando o carregador do Google falha: fica em "Carregando"
// para sempre. Então a tela confere sozinha: erro no script do carregador ou o gráfico sem carregar a tempo.
// Tentar de novo tira o script que falhou (a biblioteca põe outro) e monta o gráfico de novo.
function useCarregamentoDoGrafico() {
  // Um script que já falhou numa visita anterior ao painel não avisa de novo: começa como falha.
  const [situacao, setSituacao] = useState(() => (scriptDoCarregador()?.dataset.falhou ? 'falhou' : 'carregando'));
  const [tentativa, setTentativa] = useState(0);

  useEffect(() => {
    if (situacao !== 'carregando') return undefined;
    // Os efeitos dos filhos rodam antes: aqui a biblioteca já pôs o <script> do carregador na página.
    const script = scriptDoCarregador();
    const marcarFalha = () => {
      script.dataset.falhou = '1';
      setSituacao('falhou');
    };
    script?.addEventListener('error', marcarFalha);
    const relogio = setTimeout(() => setSituacao('falhou'), ESPERA_DO_GRAFICO_MS);
    return () => {
      script?.removeEventListener('error', marcarFalha);
      clearTimeout(relogio);
    };
  }, [situacao]);

  const aoCarregar = useCallback(() => setSituacao('carregado'), []);
  const tentarDeNovo = useCallback(() => {
    const script = scriptDoCarregador();
    if (script && !script.dataset.loaded) script.remove();
    setTentativa((atual) => atual + 1);
    setSituacao('carregando');
  }, []);

  return { situacao, tentativa, aoCarregar, tentarDeNovo };
}

// O gráfico de linha: os pontos, o texto de cada dica e as marcas do eixo vêm prontos da API.
function GraficoDosMeses({ grafico }) {
  const cores = useCoresDoTema();
  const carregamento = useCarregamentoDoGrafico();
  const dados = useMemo(
    () => [['Mês', grafico.serie, { role: 'tooltip' }], ...grafico.pontos.map((ponto) => [ponto.rotulo, ponto.valor, ponto.dica])],
    [grafico]
  );
  const opcoes = useMemo(
    () => ({
      backgroundColor: 'transparent',
      colors: [cores.malva],
      lineWidth: 2,
      pointSize: 8,
      legend: { position: 'none' },
      fontName: 'Mulish',
      fontSize: 12,
      chartArea: { left: 72, right: 16, top: 16, bottom: 40, width: '100%', height: '100%' },
      // Dica em SVG (caixa branca nos dois modos): a dica em HTML do Google escreve style="..." no meio
      // do HTML, e a política de segurança da página não deixa.
      tooltip: { isHtml: false, textStyle: { fontSize: 13 } },
      hAxis: { textStyle: { color: cores.suave }, baselineColor: cores.linha, gridlines: { color: 'transparent' } },
      vAxis: {
        ticks: grafico.marcas.map((marca) => ({ v: marca.valor, f: marca.texto })),
        textStyle: { color: cores.suave },
        baselineColor: cores.linha,
        gridlines: { color: cores.linha },
        minorGridlines: { count: 0 }
      }
    }),
    [cores, grafico]
  );

  if (carregamento.situacao === 'falhou') {
    return (
      <div className="grafico-dos-meses grafico-dos-meses__aviso">
        <AvisoDeErro
          mensagem="Não foi possível carregar o gráfico. Confira a conexão com a internet e tente de novo."
          aoTentarDeNovo={carregamento.tentarDeNovo}
        />
      </div>
    );
  }

  return (
    <div className="grafico-dos-meses" aria-hidden="true">
      <Chart
        key={carregamento.tentativa}
        chartType="LineChart"
        chartVersion={VERSAO_DO_GOOGLE_CHARTS}
        chartLanguage="pt-BR"
        width="100%"
        height="100%"
        data={dados}
        options={opcoes}
        onLoad={carregamento.aoCarregar}
        loader={<p className="texto-suave grafico-dos-meses__aviso">Carregando o gráfico…</p>}
      />
    </div>
  );
}

// Mês a mês: os chips trocam o que o gráfico mostra (peças ou R$, no endereço: ?grafico=valor).
// A tabela escondida leva os mesmos números para quem usa leitor de tela.
function MesAMes({ dados, aoTrocarGrafico }) {
  const { grafico } = dados;
  return (
    <section className="cartao painel-meses" aria-labelledby="titulo-meses">
      <div className="painel-meses__topo">
        <div className="cabecalho__titulos">
          <h2 className="subtitulo-secao" id="titulo-meses">Mês a mês</h2>
          <p className="legenda">{dados.periodo}</p>
        </div>
        <Filtros filtros={grafico.opcoes} aoEscolher={aoTrocarGrafico} rotulo="Mostrar no gráfico" />
      </div>

      <GraficoDosMeses grafico={grafico} />

      <table className="esconder">
        <caption>{grafico.titulo}: {dados.periodo}</caption>
        <thead>
          <tr>
            <th scope="col">Mês</th>
            <th scope="col">Peças alugadas</th>
            <th scope="col">Valor</th>
          </tr>
        </thead>
        <tbody>
          {dados.meses.map((mes) => (
            <tr key={mes.mes} aria-current={mes.escolhido ? 'true' : undefined}>
              <th scope="row">{mes.nome}</th>
              <td>{mes.pecasTexto}</td>
              <td>{mes.valor}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <p className="painel-meses__total">
        Total no período: <strong>{dados.total.pecasTexto}</strong> · <strong>{dados.total.valor}</strong>
      </p>
      <p className="legenda">{dados.nota}</p>
    </section>
  );
}

export function Painel() {
  useTitulo('Painel');
  const [ler, gravar] = useParametros();
  const { dados, erro, recarregar } = useApi(comParametros('/painel', { mes: ler('mes'), grafico: ler('grafico') }));

  return (
    <main className="conteudo">
      <div className="cabecalho__linha cabecalho__linha--centro painel-topo">
        <div className="cabecalho__titulos">
          <h1 className="titulo">Painel</h1>
          <p className="texto-suave">Os aluguéis do mês, o valor deles e o que ainda falta voltar para a loja.</p>
        </div>
        {dados && <EscolhaDoMes navegacao={dados.navegacao} aoEscolher={(mes) => gravar({ mes })} />}
      </div>

      {erro && <AvisoDeErro mensagem={erro.message} aoTentarDeNovo={recarregar} />}
      {dados ? (
        <>
          <ul className="indicadores" aria-label="Números do mês">
            {dados.indicadores.map((indicador) => (
              <Indicador key={indicador.id} indicador={indicador} />
            ))}
          </ul>
          <MesAMes dados={dados} aoTrocarGrafico={(id) => gravar({ grafico: id === 'pecas' ? '' : id })} />
        </>
      ) : (
        !erro && <p className="texto-suave">Carregando o painel…</p>
      )}
    </main>
  );
}
