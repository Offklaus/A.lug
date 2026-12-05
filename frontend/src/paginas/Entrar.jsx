// Tela de entrada. O login é com a conta Google e acontece todo na API (/api/auth/google):
// a tela só leva até lá e mostra o aviso quando a API volta com ?erro=1.
import { useState } from 'react';
import { useSearchParams } from 'react-router';

import { AvisoDeErro, Icone } from '../componentes/base.jsx';
import { Logo } from '../componentes/Logo.jsx';
import { useTitulo } from '../ganchos.js';

const VANTAGENS = [
  'Acervo, clientes e aluguéis da loja num só lugar.',
  'Uma peça nunca é alugada duas vezes nos mesmos dias.',
  'Os dados da sua loja não aparecem para nenhuma outra loja.'
];

export function Entrar() {
  useTitulo('Entrar');
  const [parametros] = useSearchParams();
  const [entrando, setEntrando] = useState(false);

  return (
    <div className="entrar">
      <section className="entrar__apresentacao" aria-label="Sobre a A.lug">
        <span className="marca marca--grande">
          <Logo />
        </span>
        <div className="entrar__chamada">
          <p className="entrar__frase">Cada loja no seu próprio ambiente.</p>
          <ul className="entrar__lista">
            {VANTAGENS.map((vantagem) => (
              <li key={vantagem}>
                <span className="ponto" aria-hidden="true" />
                {vantagem}
              </li>
            ))}
          </ul>
        </div>
        <p className="legenda">Aluguel de roupas, do cadastro da peça à devolução.</p>
      </section>

      <main className="entrar__principal">
        <div className="entrar__cartao">
          <div className="pilha-curta entrar__titulos">
            <h1 className="titulo">Entrar na sua loja</h1>
            <p className="texto-suave">Use a conta Google da loja. No primeiro acesso, você cadastra os dados da loja.</p>
          </div>

          {parametros.get('erro') === '1' && <AvisoDeErro mensagem="Não foi possível entrar com o Google. Tente de novo." />}

          <a
            className="botao botao--secundario botao--largo"
            href="/api/auth/google"
            aria-disabled={entrando || undefined}
            onClick={(evento) => {
              if (entrando) evento.preventDefault();
              setEntrando(true);
            }}
          >
            <Icone nome="cliente" />
            {entrando ? 'Entrando…' : 'Continuar com Google'}
          </a>

          <p className="legenda">A A.lug recebe da conta Google só o nome, o e-mail e a foto. A senha fica com o Google.</p>

          <div className="entrar__primeira-vez">
            <span className="entrar__primeira-vez-titulo">Primeira vez aqui?</span>
            <span className="legenda">Entre com a conta Google da loja: se ela ainda não tem loja, você vai direto para o cadastro.</span>
          </div>
        </div>
      </main>
    </div>
  );
}