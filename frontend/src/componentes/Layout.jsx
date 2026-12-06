// Estrutura das telas da loja: menu lateral (com a loja da sessão no fim) e o conteúdo da rota atual.
import { useEffect, useRef } from 'react';
import { Link, Outlet, useLocation } from 'react-router';

import { useTema } from '../ganchos.js';
import { useSessao } from '../sessao.jsx';
import { Icone } from './base.jsx';
import { Logo } from './Logo.jsx';

// Cada item marca a sua seção, inclusive as telas de dentro dela (telas exatas e começos de endereço).
const ITENS_DO_MENU = [
  { para: '/painel', rotulo: 'Painel', icone: 'painel', traco: 1.3, telas: ['/painel'] },
  { para: '/', rotulo: 'Acervo', icone: 'cabide', traco: 3, telas: ['/', '/cadastrar-roupa'], comecos: ['/pecas/'] },
  { para: '/alugueis', rotulo: 'Aluguéis', icone: 'calendario', traco: 1.3, telas: ['/alugueis', '/novo-aluguel'] },
  { para: '/clientes', rotulo: 'Clientes', icone: 'cliente', traco: 1.3, telas: ['/clientes'] }
];

// Interruptor do modo escuro, logo abaixo dos itens do menu. Desligado é o modo claro (o do canva).
function BotaoDeTema() {
  const [escuro, alternar] = useTema();
  return (
    <button type="button" className="botao-tema" role="switch" aria-checked={escuro} onClick={alternar}>
      <Icone nome="lua" />
      <span className="botao-tema__texto">Modo escuro</span>
      <span className="interruptor" aria-hidden="true" />
    </button>
  );
}

function Menu() {
  const { pathname } = useLocation();
  const { loja } = useSessao();
  return (
    <aside className="menu">
      <div className="menu__marca">
        <Link className="marca" to="/">
          <Logo />
        </Link>
      </div>
      <nav className="menu__nav" aria-label="Principal">
        <span className="menu__rotulo">Menu</span>
        {ITENS_DO_MENU.map((item) => {
          const naSecao = item.telas.includes(pathname) || (item.comecos ?? []).some((comeco) => pathname.startsWith(comeco));
          return (
            <Link
              key={item.para}
              className="menu__item"
              to={item.para}
              aria-current={naSecao ? (pathname === item.para ? 'page' : 'true') : undefined}
            >
              <Icone nome={item.icone} traco={item.traco} />
              {item.rotulo}
            </Link>
          );
        })}
      </nav>
      <div className="menu__tema">
        <BotaoDeTema />
      </div>
      <div className="menu__rodape">
        {/* O ícone e o nome da loja levam a Minha loja, que por isso não é um item do menu. O Sair fica lá. */}
        <Link
          className="menu__loja"
          to="/minha-loja"
          aria-label={`Minha loja: ${loja.nome}`}
          aria-current={pathname === '/minha-loja' ? 'page' : undefined}
        >
          <span className="avatar avatar--loja" aria-hidden="true">
            {loja.logo ? <img src={loja.logo} alt="" /> : loja.iniciais}
          </span>
          <span className="menu__loja-nome">{loja.nome}</span>
        </Link>
      </div>
    </aside>
  );
}

export function Layout() {
  const { pathname } = useLocation();
  const telaAnterior = useRef(pathname);

  // Ao trocar de tela, o foco vai para o título dela (quem usa leitor de tela sabe onde está).
  useEffect(() => {
    if (telaAnterior.current === pathname) return;
    telaAnterior.current = pathname;
    const titulo = document.querySelector('main h1');
    if (titulo) {
      titulo.tabIndex = -1;
      titulo.focus();
    }
  }, [pathname]);

  return (
    <div className="app">
      <Menu />
      <Outlet />
    </div>
  );
}
