// Endereço que não é nenhuma tela do sistema.
import { Link } from 'react-router';

import { useTitulo } from '../ganchos.js';

export function NaoEncontrada() {
  useTitulo('Página não encontrada');
  return (
    <main className="conteudo">
      <div className="cabecalho__titulos">
        <h1 className="titulo">Página não encontrada</h1>
        <p className="texto-suave">Esse endereço não é nenhuma tela do A.lug.</p>
      </div>
      <div>
        <Link className="botao botao--secundario" to="/">Voltar para o acervo</Link>
      </div>
    </main>
  );
}
