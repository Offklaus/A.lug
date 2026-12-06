// Entrada do React: as rotas das telas do A.lug. Entrar fica aberta; o resto exige a sessão
// (ComSessao) e, menos o cadastro da loja, uma loja já cadastrada.
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes } from 'react-router';

import { Layout } from './componentes/Layout.jsx';
import { Acervo } from './paginas/Acervo.jsx';
import { Alugueis } from './paginas/Alugueis.jsx';
import { CadastrarRoupa } from './paginas/CadastrarRoupa.jsx';
import { Clientes } from './paginas/Clientes.jsx';
import { EditarRoupa } from './paginas/EditarRoupa.jsx';
import { Entrar } from './paginas/Entrar.jsx';
import { MinhaLoja } from './paginas/MinhaLoja.jsx';
import { NaoEncontrada } from './paginas/NaoEncontrada.jsx';
import { NovaLoja } from './paginas/NovaLoja.jsx';
import { NovoAluguel } from './paginas/NovoAluguel.jsx';
import { Painel } from './paginas/Painel.jsx';
import { Peca } from './paginas/Peca.jsx';
import { ComSessao, SoComLoja, SoSemLoja } from './sessao.jsx';
import './estilos/alug.css';

createRoot(document.getElementById('raiz')).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="entrar" element={<Entrar />} />
        <Route element={<ComSessao />}>
          <Route element={<SoSemLoja />}>
            <Route path="nova-loja" element={<NovaLoja />} />
          </Route>
          <Route element={<SoComLoja />}>
            <Route element={<Layout />}>
              <Route index element={<Acervo />} />
              <Route path="painel" element={<Painel />} />
              <Route path="cadastrar-roupa" element={<CadastrarRoupa />} />
              <Route path="pecas/:id" element={<Peca />} />
              <Route path="pecas/:id/editar" element={<EditarRoupa />} />
              <Route path="novo-aluguel" element={<NovoAluguel />} />
              <Route path="clientes" element={<Clientes />} />
              <Route path="alugueis" element={<Alugueis />} />
              <Route path="minha-loja" element={<MinhaLoja />} />
              <Route path="*" element={<NaoEncontrada />} />
            </Route>
          </Route>
        </Route>
      </Routes>
    </BrowserRouter>
  </StrictMode>
);