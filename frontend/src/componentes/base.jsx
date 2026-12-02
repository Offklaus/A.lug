// Componentes pequenos usados por todas as telas. Só exibem o que recebem.

const ICONES = {
  cabide: {
    caixa: '0 0 48 48',
    desenho: (
      <>
        <path d="M20.5 14a3.5 3.5 0 1 1 3.5 3.5V21" />
        <path d="M24 21 7 32.5c-1 .7-.5 2.5.8 2.5h32.4c1.3 0 1.8-1.8.8-2.5L24 21z" />
      </>
    )
  },
  calendario: {
    caixa: '0 0 20 20',
    desenho: (
      <>
        <rect x="3" y="4.5" width="14" height="12.5" rx="2" />
        <path d="M3 8.5h14M7 2.5v4M13 2.5v4" />
      </>
    )
  },
  cliente: {
    caixa: '0 0 20 20',
    desenho: (
      <>
        <circle cx="10" cy="7" r="3.2" />
        <path d="M3.8 17c.8-3.2 3.3-5 6.2-5s5.4 1.8 6.2 5" />
      </>
    )
  },
  mais: { caixa: '0 0 16 16', desenho: <path d="M8 3v10M3 8h10" /> },
  busca: {
    caixa: '0 0 24 24',
    desenho: (
      <>
        <circle cx="11" cy="11" r="7" />
        <path d="m20 20-3.5-3.5" />
      </>
    )
  },
  alerta: {
    caixa: '0 0 20 20',
    desenho: (
      <>
        <circle cx="10" cy="10" r="8" />
        <path d="M10 6v5M10 14h.01" />
      </>
    )
  },
  camera: {
    caixa: '0 0 40 40',
    desenho: (
      <>
        <rect x="5" y="9" width="30" height="24" rx="4" />
        <circle cx="20" cy="21" r="6" />
        <path d="M14 9l2-4h8l2 4" />
      </>
    )
  },
  certo: { caixa: '0 0 14 14', desenho: <path d="M3 7.5 6 10l5-6" /> },
  fechar: { caixa: '0 0 16 16', desenho: <path d="M4 4l8 8M12 4l-8 8" /> },
  lua: { caixa: '0 0 20 20', desenho: <path d="M16.5 12.4A6.8 6.8 0 0 1 7.6 3.5a6.8 6.8 0 1 0 8.9 8.9z" /> },
  loja: {
    caixa: '0 0 20 20',
    desenho: (
      <>
        <path d="M3.5 8 5 3.5h10L16.5 8" />
        <path d="M3.5 8h13v1.2a2.2 2.2 0 0 1-4.3 0 2.2 2.2 0 0 1-4.4 0 2.2 2.2 0 0 1-4.3 0z" />
        <path d="M4.8 11v6h10.4v-6" />
        <path d="M8.5 17v-3.5h3V17" />
      </>
    )
  },
  anterior: { caixa: '0 0 16 16', desenho: <path d="M10 3 5 8l5 5" /> },
  proximo: { caixa: '0 0 16 16', desenho: <path d="m6 3 5 5-5 5" /> }
};

export function Icone({ nome, tamanho = 20, traco = 1.5 }) {
  const { caixa, desenho } = ICONES[nome];
  return (
    <svg
      width={tamanho}
      height={tamanho}
      viewBox={caixa}
      fill="none"
      stroke="currentColor"
      strokeWidth={traco}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {desenho}
    </svg>
  );
}

// Foto da peça, ou o cabide quando ela ainda não tem foto.
export function Foto({ url, classe = 'foto', alt = '', comTexto = false }) {
  return (
    <div className={classe}>
      {url ? (
        <img src={url} alt={alt} loading="lazy" decoding="async" />
      ) : (
        <>
          <Icone nome="cabide" tamanho={classe === 'foto' ? 44 : 28} traco={1.2} />
          {comTexto && <span>Sem foto</span>}
        </>
      )}
    </div>
  );
}

export function AvisoDeSucesso({ mensagem, children, ref }) {
  return (
    <div className="aviso" role="status" tabIndex={ref ? -1 : undefined} ref={ref}>
      <p className="aviso__texto">
        <span className="ponto ponto--salvia" aria-hidden="true" />
        {mensagem}
      </p>
      {children}
    </div>
  );
}

export function AvisoDeErro({ mensagem, aoTentarDeNovo }) {
  return (
    <div className="aviso aviso--alerta" role="alert">
      <Icone nome="alerta" />
      <div className="bloco">
        <p>{mensagem}</p>
        {aoTentarDeNovo && (
          <button type="button" className="botao botao--secundario botao--pequeno" onClick={aoTentarDeNovo}>
            Tentar de novo
          </button>
        )}
      </div>
    </div>
  );
}

// Chips de filtro: rótulo, quantidade e qual está ativo vêm da API.
export function Filtros({ filtros = [], aoEscolher, rotulo = 'Filtrar por situação' }) {
  return (
    <div className="chips" role="group" aria-label={rotulo}>
      {filtros.map((filtro) => (
        <button key={filtro.id} type="button" className="chip" aria-pressed={filtro.ativo} onClick={() => aoEscolher(filtro.id)}>
          {filtro.rotulo}
          <span className="chip__numero">{filtro.quantidade}</span>
        </button>
      ))}
    </div>
  );
}

export function Busca({ valor, aoMudar, rotulo, placeholder, larga = false }) {
  return (
    <label className={larga ? 'busca busca--larga' : 'busca'}>
      <Icone nome="busca" tamanho={18} />
      <span className="esconder">{rotulo}</span>
      <input
        className="entrada"
        type="search"
        value={valor}
        onChange={(evento) => aoMudar(evento.target.value)}
        placeholder={placeholder}
        autoComplete="off"
      />
    </label>
  );
}

// Rótulo, controle e a mensagem de erro que a API devolveu para o campo.
export function Campo({ id, rotulo, erro, leve = false, compacto = false, children }) {
  return (
    <div className={compacto ? 'campo campo--compacto' : 'campo'}>
      <label className={leve ? 'campo__rotulo campo__rotulo--leve' : 'campo__rotulo'} htmlFor={id}>
        {rotulo}
      </label>
      {children}
      {erro && (
        <p className="campo__erro" id={`erro-${id}`}>
          {erro}
        </p>
      )}
    </div>
  );
}

// Campo com só a linha de baixo. `como` troca o controle (input, select ou textarea); `prefixo` mostra "R$".
export function CampoDeTexto({ id, rotulo, erro, valor, aoMudar, leve, compacto, prefixo, como: Controle = 'input', children, ...resto }) {
  const controle = (
    <Controle
      id={id}
      className="entrada"
      value={valor}
      onChange={(evento) => aoMudar(evento.target.value)}
      aria-invalid={erro ? true : undefined}
      aria-describedby={erro ? `erro-${id}` : undefined}
      {...resto}
    >
      {children}
    </Controle>
  );
  return (
    <Campo id={id} rotulo={rotulo} erro={erro} leve={leve} compacto={compacto}>
      {prefixo ? (
        <div className="dinheiro">
          <span className="dinheiro__prefixo" aria-hidden="true">
            {prefixo}
          </span>
          {controle}
        </div>
      ) : (
        controle
      )}
    </Campo>
  );
}
