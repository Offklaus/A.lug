// A conta que está entrando (iniciais, nome e e-mail, como a API devolve) e o botão de sair.
import { useState } from 'react';

import { api } from '../api.js';

export function Conta({ conta }) {
  return (
    <div className="conta">
      <span className="avatar avatar--conta" aria-hidden="true">
        {conta.iniciais}
      </span>
      <span className="conta__textos">
        <span className="conta__nome">{conta.nome}</span>
        <span className="conta__email">{conta.email}</span>
      </span>
    </div>
  );
}

// Sair apaga a sessão na API e volta para Entrar, recarregando a página: nada da loja fica na memória.
export function BotaoSair({ rotulo = 'Sair', classe = 'botao-texto' }) {
  const [saindo, setSaindo] = useState(false);
  const [erro, setErro] = useState(null);

  async function sair() {
    setSaindo(true);
    setErro(null);
    try {
      await api('/sessao/sair', { metodo: 'POST' });
      window.location.assign('/entrar');
    } catch (falha) {
      setErro(falha.message);
      setSaindo(false);
    }
  }

  return (
    <>
      <button type="button" className={classe} onClick={sair} disabled={saindo}>
        {saindo ? 'Saindo…' : rotulo}
      </button>
      {erro && (
        <p className="campo__erro" role="alert">
          {erro}
        </p>
      )}
    </>
  );
}