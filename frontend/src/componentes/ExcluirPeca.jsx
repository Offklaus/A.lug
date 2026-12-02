// Diálogo de exclusão da peça. Se pode excluir, o título e o texto (com o motivo, quando não pode)
// vêm prontos da API em acoes.excluir; a tela só pergunta, envia e mostra a resposta.
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';

import { api } from '../api.js';
import { AvisoDeErro } from './base.jsx';

// aoFechar(excluida): excluida diz se a peça saiu do acervo (aí não há mais detalhe para voltar).
// aoMudar: a API recusou porque a peça mudou (um aluguel novo, por exemplo); o detalhe busca de novo.
export function ExcluirPeca({ peca, aoFechar, aoMudar }) {
  const dialogo = useRef(null);
  const [excluindo, setExcluindo] = useState(false);
  const [excluida, setExcluida] = useState(null); // a mensagem da API depois de excluir
  const [erro, setErro] = useState(null);
  // Começa com o que o detalhe trouxe; se a API recusar a exclusão, passa a ser o motivo dela.
  const [exclusao, setExclusao] = useState(peca.acoes.excluir);

  // showModal: o resto da tela fica inerte e o Esc fecha (evento close). Sem close() na limpeza: no
  // StrictMode o efeito roda duas vezes, e o close da primeira limpeza fecharia o diálogo recém-aberto.
  // Ao sair da tela, o React tira o diálogo da página, e isso já encerra o modo modal.
  useEffect(() => {
    if (!dialogo.current.open) dialogo.current.showModal();
  }, []);

  async function excluir() {
    setExcluindo(true);
    setErro(null);
    try {
      const resposta = await api(`/pecas/${peca.id}`, { metodo: 'DELETE' });
      setExcluida(resposta.mensagem);
    } catch (falha) {
      if (falha.codigo === 'peca_com_alugueis') {
        setExclusao({ pode: false, titulo: falha.dados.titulo, texto: falha.message, bloqueios: falha.dados.alugueis ?? [] });
        aoMudar?.();
      } else {
        setErro(falha);
      }
    } finally {
      setExcluindo(false);
    }
  }

  const fechar = () => dialogo.current?.close();

  return (
    <dialog ref={dialogo} className="dialogo" aria-labelledby="titulo-dialogo" aria-describedby="texto-dialogo" onClose={() => aoFechar(Boolean(excluida))}>
      {excluida ? (
        <>
          <h2 className="subtitulo-secao" id="titulo-dialogo">Peça excluída</h2>
          <p id="texto-dialogo" role="status">{excluida}</p>
          <div className="dialogo__acoes">
            <button type="button" className="botao" onClick={fechar}>Voltar ao acervo</button>
          </div>
        </>
      ) : (
        <>
          <h2 className="subtitulo-secao" id="titulo-dialogo">{exclusao.titulo}</h2>
          <p id="texto-dialogo">{exclusao.texto}</p>
          {erro && <AvisoDeErro mensagem={erro.message} />}
          <div className="dialogo__acoes">
            {exclusao.pode ? (
              <>
                <button type="button" className="botao botao--secundario botao--alerta" onClick={excluir} disabled={excluindo}>
                  {excluindo ? 'Excluindo…' : 'Excluir peça'}
                </button>
                <button type="button" className="botao botao--secundario" onClick={fechar}>Cancelar</button>
              </>
            ) : (
              <>
                <Link className="botao" to={`/alugueis?busca=${encodeURIComponent(peca.nome)}`}>Ver aluguéis</Link>
                <button type="button" className="botao botao--secundario" onClick={fechar}>Voltar</button>
              </>
            )}
          </div>
        </>
      )}
    </dialog>
  );
}