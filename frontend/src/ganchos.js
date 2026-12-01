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

// Campo de busca ligado ao ?busca= do endereço. O que se digita filtra a lista e vai para o
// endereço depois de uma pausa; se o endereço mudar por fora (menu da mesma tela, voltar do
// navegador), o campo e a lista acompanham na hora.
// Devolve [texto do campo, mudar o texto, busca aplicada à lista].
export function useBuscaNoEndereco(ler, gravar, espera = 250) {
  const noEndereco = ler('busca');
  const [busca, setBusca] = useState(noEndereco);
  const [aplicada, setAplicada] = useState(noEndereco);
  const ultimaGravada = useRef(noEndereco);

  useEffect(() => {
    const termo = busca.trim();
    if (termo === aplicada) return undefined;
    const relogio = setTimeout(() => {
      ultimaGravada.current = termo;
      setAplicada(termo);
      gravar({ busca: termo });
    }, espera);
    return () => clearTimeout(relogio);
  }, [busca, aplicada, gravar, espera]);

  useEffect(() => {
    if (noEndereco === ultimaGravada.current) return;
    ultimaGravada.current = noEndereco;
    setBusca(noEndereco);
    setAplicada(noEndereco);
  }, [noEndereco]);

  return [busca, setBusca, aplicada];
}

// Modo claro ou escuro. O public/tema.js já aplicou o modo certo antes de a tela aparecer
// (data-tema no <html>); aqui só se lê esse modo e se troca, guardando a escolha neste computador.
const CHAVE_DO_TEMA = 'alug-tema';

export function useTema() {
  const [escuro, setEscuro] = useState(() => document.documentElement.dataset.tema === 'escuro');

  function alternar() {
    const proximo = escuro ? 'claro' : 'escuro';
    document.documentElement.dataset.tema = proximo;
    try {
      window.localStorage.setItem(CHAVE_DO_TEMA, proximo);
    } catch {
      // Sem armazenamento (navegação privada, por exemplo): a escolha vale só nesta visita.
    }
    setEscuro(!escuro);
  }

  return [escuro, alternar];
}

export function useTitulo(titulo) {
  useEffect(() => {
    document.title = `${titulo} · A.lug`;
  }, [titulo]);
}
