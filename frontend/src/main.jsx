// Entrada do React: as rotas das telas do A.lug.
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes } from 'react-router';

import { Layout } from './componentes/Layout.jsx';
import { Acervo } from './paginas/Acervo.jsx';
import { Alugueis } from './paginas/Alugueis.jsx';
import { CadastrarRoupa } from './paginas/CadastrarRoupa.jsx';
import { Clientes } from './paginas/Clientes.jsx';
import { NaoEncontrada } from './paginas/NaoEncontrada.jsx';
import { NovoAluguel } from './paginas/NovoAluguel.jsx';
import './estilos/alug.css';

createRoot(document.getElementById('raiz')).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Acervo />} />
          <Route path="cadastrar-roupa" element={<CadastrarRoupa />} />
          <Route path="novo-aluguel" element={<NovoAluguel />} />
          <Route path="clientes" element={<Clientes />} />
          <Route path="alugueis" element={<Alugueis />} />
          <Route path="*" element={<NaoEncontrada />} />
        </Route>
      </Routes>
    </BrowserRouter>
  </StrictMode>
);
