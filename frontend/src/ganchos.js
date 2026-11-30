// Hooks das telas: buscar na API, esperar a digitação parar e guardar o estado no endereço.
import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';

import { api } from './api.js';

// Busca `caminho` na API sempre que ele muda e cancela a busca anterior.
// Enquanto a nova resposta não chega, os dados anteriores continuam na tela (sem piscar).
// Com caminho vazio, não busca nada.
export function useApi(caminho) {
  const [resultado, setResultado] = useState({ dados: null, erro: null, carregando: Boolean(caminho) });
  const [versao, setVersao] = useState(0);

  useEffect(() => {
    if (!caminho) {
      setResultado({ dados: null, erro: null, carregando: false });
      return undefined;
    }
    const controle = new AbortController();
    setResultado((anterior) => ({ ...anterior, carregando: true }));
    api(caminho, { sinal: controle.signal })
      .then((dados) => setResultado({ dados, erro: null, carregando: false }))
      .catch((erro) => {
        if (erro.name !== 'AbortError') setResultado((anterior) => ({ ...anterior, erro, carregando: false }));
      });
    return () => controle.abort();
  }, [caminho, versao]);

  const recarregar = useCallback(() => setVersao((atual) => atual + 1), []);
  return { ...resultado, recarregar };
}

// Devolve o valor só depois que ele para de mudar por `espera` ms (para buscas enquanto se digita).
export function useAdiado(valor, espera = 250) {
  const [adiado, setAdiado] = useState(valor);
  useEffect(() => {
    const relogio = setTimeout(() => setAdiado(valor), espera);
    return () => clearTimeout(relogio);
  }, [valor, espera]);
  return adiado;
}

// Estado da tela no endereço, para recarregar a página sem perder filtro ou seleção.
// gravar({ nome: valor }): '' ou null apaga o parâmetro; undefined deixa como está.
export function useParametros() {
  const [parametros, setParametros] = useSearchParams();
  const definir = useRef(setParametros);
  useEffect(() => {
    definir.current = setParametros;
  }, [setParametros]);

  const ler = useCallback((nome) => parametros.get(nome) ?? '', [parametros]);
  const gravar = useCallback((novos) => {
    const atuais = new URLSearchParams(window.location.search);
    const proximos = new URLSearchParams(atuais);
    for (const [nome, valor] of Object.entries(novos)) {
      if (valor === undefined) continue;
      if (valor === null || valor === '') proximos.delete(nome);
      else proximos.set(nome, String(valor));
    }
    if (proximos.toString() !== atuais.toString()) definir.current(proximos, { replace: true });
  }, []);

  return [ler, gravar];
}

export function useTitulo(titulo) {
  useEffect(() => {
    document.title = `${titulo} · A.lug`;
  }, [titulo]);
}
