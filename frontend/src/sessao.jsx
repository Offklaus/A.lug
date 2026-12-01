// Sessão nas telas: a conta e a loja de quem está entrando, como a API devolve (GET /api/sessao).
// Sem sessão, o api.js já leva para /entrar; aqui só se escolhe qual parte das telas mostrar.
import { createContext, use, useCallback, useEffect, useState } from 'react';
import { Navigate, Outlet } from 'react-router';

import { api } from './api.js';
import { AvisoDeErro } from './componentes/base.jsx';

const ContextoDaSessao = createContext(null);

// { conta, loja, recarregar }: recarregar() busca a sessão de novo (depois de cadastrar a loja, por exemplo).
export function useSessao() {
  return use(ContextoDaSessao);
}

export function ComSessao() {
  const [estado, setEstado] = useState({ sessao: null, erro: null });
  const recarregar = useCallback(async () => {
    try {
      setEstado({ sessao: await api('/sessao'), erro: null });
    } catch (erro) {
      setEstado({ sessao: null, erro });
    }
  }, []);

  useEffect(() => {
    recarregar();
  }, [recarregar]);

  if (estado.erro) {
    // 401: o api.js já está levando para Entrar.
    if (estado.erro.status === 401) return null;
    return (
      <main className="conteudo">
        <AvisoDeErro mensagem={estado.erro.message} aoTentarDeNovo={recarregar} />
      </main>
    );
  }
  if (!estado.sessao) {
    return (
      <main className="conteudo">
        <p className="texto-suave">Carregando…</p>
      </main>
    );
  }
  return (
    <ContextoDaSessao value={{ ...estado.sessao, recarregar }}>
      <Outlet />
    </ContextoDaSessao>
  );
}

// As telas da loja só aparecem para quem já cadastrou a loja (loja vem null da API antes disso).
export function SoComLoja() {
  const { loja } = useSessao();
  return loja ? <Outlet /> : <Navigate to="/nova-loja" replace />;
}

// O cadastro da loja só aparece para quem ainda não tem loja.
export function SoSemLoja() {
  const { loja } = useSessao();
  return loja ? <Navigate to="/" replace /> : <Outlet />;
}