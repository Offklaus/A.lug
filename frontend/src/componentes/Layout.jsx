// Estrutura de todas as telas: menu lateral e o conteúdo da rota atual.
import { useEffect, useRef } from 'react';
import { Link, Outlet, useLocation } from 'react-router';

import { Icone } from './base.jsx';

// Cada item marca a sua seção, inclusive as telas de dentro dela.
const ITENS_DO_MENU = [
  { para: '/', rotulo: 'Acervo', icone: 'cabide', traco: 3, telas: ['/', '/cadastrar-roupa'] },
  { para: '/alugueis', rotulo: 'Aluguéis', icone: 'calendario', traco: 1.3, telas: ['/alugueis', '/novo-aluguel'] },
  { para: '/clientes', rotulo: 'Clientes', icone: 'cliente', traco: 1.3, telas: ['/clientes'] }
];

function Menu() {
  const { pathname } = useLocation();
  return (
    <aside className="menu">
      <div className="menu__marca">
        <Link className="marca" to="/">
          A.lug
        </Link>
        <span className="menu__sub">Aluguel de roupas</span>
      </div>
      <nav className="menu__nav" aria-label="Principal">
        <span className="menu__rotulo">Menu</span>
        {ITENS_DO_MENU.map((item) => {
          const naSecao = item.telas.includes(pathname);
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
