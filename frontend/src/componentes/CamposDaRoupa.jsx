// Campos de uma roupa, os mesmos no cadastro e na edição. As listas vêm da API (/pecas/opcoes) e toda
// validação é dela: aqui só se junta o que foi digitado e se mostram de volta os erros de cada campo.
import { useState } from 'react';

import { CampoDeTexto, Icone } from './base.jsx';

// Os campos que a API valida em validarPeca (para separar os erros sem campo na tela).
export const CAMPOS_DA_ROUPA = ['nome', 'categoria', 'ocasiao', 'tamanho', 'cor', 'tecido', 'caracteristicas', 'cuidados', 'valorDiaria', 'caucao'];

const VAZIO = { nome: '', categoria: '', ocasiao: '', tamanho: null, cor: '', tecido: '', caracteristicas: [], cuidados: '', valorDiaria: '', caucao: '' };

// inicial: na edição, os valores que a API devolve em formulario; no cadastro, nada.
export function useCamposDaRoupa(inicial = VAZIO) {
  const [valores, setValores] = useState(inicial);
  // Características digitadas pela pessoa: continuam na lista mesmo depois de desmarcadas.
  const [extras, setExtras] = useState([]);
  const [nova, setNova] = useState('');
  const [erros, setErros] = useState({});

  function limparErro(nome) {
    setErros((atuais) => {
      if (!atuais[nome]) return atuais;
      const { [nome]: _removido, ...resto } = atuais;
      return resto;
    });
  }

  const mudar = (nome) => (valor) => {
    setValores((atuais) => ({ ...atuais, [nome]: valor }));
    limparErro(nome);
  };

  function alternarCaracteristica(nome) {
    setValores((atuais) => ({
      ...atuais,
      caracteristicas: atuais.caracteristicas.includes(nome) ? atuais.caracteristicas.filter((c) => c !== nome) : [...atuais.caracteristicas, nome]
    }));
    limparErro('caracteristicas');
  }

  function adicionarCaracteristica(lista) {
    const nome = nova.trim();
    if (!nome) return;
    const existente = lista.find((c) => c.toLowerCase() === nome.toLowerCase());
    if (!existente) setExtras((atuais) => [...atuais, nome]);
    const escolhida = existente ?? nome;
    setValores((atuais) => (atuais.caracteristicas.includes(escolhida) ? atuais : { ...atuais, caracteristicas: [...atuais.caracteristicas, escolhida] }));
    setNova('');
  }

  function recomecar() {
    setValores(VAZIO);
    setExtras([]);
    setNova('');
    setErros({});
  }

  // O corpo do pedido. A categoria vazia é a que o seletor mostra primeiro.
  function corpo(opcoes) {
    return { ...valores, categoria: valores.categoria || opcoes?.categorias[0] || '' };
  }

  return { valores, extras, nova, setNova, erros, setErros, limparErro, mudar, alternarCaracteristica, adicionarCaracteristica, recomecar, corpo };
}

export function CamposDaRoupa({ opcoes, roupa }) {
  const { valores, erros, mudar } = roupa;
  // As sugeridas da API, as digitadas e as que a peça já tem: cada uma uma vez só.
  const lista = [...new Set([...(opcoes?.caracteristicasSugeridas ?? []), ...roupa.extras, ...valores.caracteristicas])];
  const categoria = valores.categoria || opcoes?.categorias[0] || '';
  const totalMarcadas = valores.caracteristicas.length;

  return (
    <>
      <CampoDeTexto id="nome" rotulo="Nome da peça" erro={erros.nome} valor={valores.nome} aoMudar={mudar('nome')} maxLength={120} placeholder="Ex.: Vestido longo Serena" autoComplete="off" />

      <div className="grupo">
        <CampoDeTexto id="categoria" como="select" rotulo="Categoria" erro={erros.categoria} valor={categoria} aoMudar={mudar('categoria')}>
          {(opcoes?.categorias ?? []).map((item) => (
            <option key={item} value={item}>{item}</option>
          ))}
        </CampoDeTexto>
        <CampoDeTexto id="ocasiao" como="select" rotulo="Ocasião" erro={erros.ocasiao} valor={valores.ocasiao} aoMudar={mudar('ocasiao')}>
          <option value="">Sem ocasião definida</option>
          {(opcoes?.ocasioes ?? []).map((item) => (
            <option key={item} value={item}>{item}</option>
          ))}
        </CampoDeTexto>
      </div>

      <div className="campo">
        <span className="campo__rotulo" id="rotulo-tamanho">Tamanho</span>
        <div
          className="chips"
          role="group"
          tabIndex={-1}
          aria-labelledby="rotulo-tamanho"
          aria-invalid={erros.tamanho ? true : undefined}
          aria-describedby={erros.tamanho ? 'erro-tamanho' : undefined}
        >
          {(opcoes?.tamanhos ?? []).map((item) => (
            <button key={item} type="button" className="chip chip--tamanho" aria-pressed={item === valores.tamanho} onClick={() => mudar('tamanho')(item)}>
              {item}
            </button>
          ))}
        </div>
        {erros.tamanho && <p className="campo__erro" id="erro-tamanho">{erros.tamanho}</p>}
      </div>

      <div className="grupo">
        <CampoDeTexto id="cor" rotulo="Cor" erro={erros.cor} valor={valores.cor} aoMudar={mudar('cor')} maxLength={60} placeholder="Ex.: Azul serenata" />
        <CampoDeTexto id="tecido" rotulo="Tecido" erro={erros.tecido} valor={valores.tecido} aoMudar={mudar('tecido')} maxLength={60} placeholder="Ex.: Crepe de seda" />
      </div>

      <div className="campo">
        <div className="caracteristicas__topo">
          <span className="campo__rotulo" id="rotulo-caracteristicas">Características</span>
          {/* Exceção decidida: o contador só conta o que está marcado no formulário, antes de ir para a API. */}
          <span className="legenda" aria-live="polite">
            {totalMarcadas === 1 ? '1 selecionada' : `${totalMarcadas} selecionadas`}
          </span>
        </div>
        <div
          className="chips"
          role="group"
          tabIndex={-1}
          aria-labelledby="rotulo-caracteristicas"
          aria-invalid={erros.caracteristicas ? true : undefined}
          aria-describedby={erros.caracteristicas ? 'erro-caracteristicas' : undefined}
        >
          {lista.map((nome) => {
            const marcada = valores.caracteristicas.includes(nome);
            return (
              <button key={nome} type="button" className="chip" aria-pressed={marcada} onClick={() => roupa.alternarCaracteristica(nome)}>
                {marcada && <Icone nome="certo" tamanho={14} traco={1.6} />}
                {nome}
              </button>
            );
          })}
        </div>
        {erros.caracteristicas && <p className="campo__erro" id="erro-caracteristicas">{erros.caracteristicas}</p>}
        <div className="nova-caracteristica">
          <CampoDeTexto
            id="nova-caracteristica"
            rotulo="Outra característica"
            leve
            valor={roupa.nova}
            aoMudar={roupa.setNova}
            maxLength={60}
            placeholder="Ex.: Cauda removível"
            autoComplete="off"
            onKeyDown={(evento) => {
              if (evento.key === 'Enter') {
                evento.preventDefault();
                roupa.adicionarCaracteristica(lista);
              }
            }}
          />
          <button className="botao botao--secundario" type="button" onClick={() => roupa.adicionarCaracteristica(lista)}>
            Adicionar
          </button>
        </div>
      </div>

      <CampoDeTexto id="cuidados" como="textarea" rows={2} rotulo="Cuidados com a peça" erro={erros.cuidados} valor={valores.cuidados} aoMudar={mudar('cuidados')} maxLength={500} />

      <div className="grupo">
        <CampoDeTexto id="diaria" rotulo="Valor da diária" prefixo="R$" erro={erros.valorDiaria} valor={valores.valorDiaria} aoMudar={mudar('valorDiaria')} inputMode="decimal" placeholder="0,00" autoComplete="off" />
        <CampoDeTexto id="caucao" rotulo="Caução" prefixo="R$" erro={erros.caucao} valor={valores.caucao} aoMudar={mudar('caucao')} inputMode="decimal" placeholder="0,00" autoComplete="off" />
      </div>
    </>
  );
}