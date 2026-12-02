// Os campos da loja, os mesmos no cadastro (primeiro acesso) e em Minha loja. Rótulos e exemplos são
// só texto da tela; toda validação é da API.
import { CampoDeTexto } from './base.jsx';

export const SECOES_DA_LOJA = [
  {
    id: 'identidade',
    titulo: 'Identidade',
    ajuda: 'O nome e a logo aparecem no menu. A logo é opcional (JPG ou PNG de até 5 MB).',
    comLogo: true,
    campos: [{ id: 'nome', rotulo: 'Nome da loja', exemplo: 'Ex.: Ateliê Malva', largo: true, maxLength: 120, autoComplete: 'organization' }]
  },
  {
    id: 'empresa',
    titulo: 'Empresa',
    ajuda: 'Sem empresa aberta, use o CPF do responsável.',
    campos: [
      { id: 'razaoSocial', rotulo: 'Razão social (opcional)', exemplo: 'Ex.: Ateliê Malva Aluguel de Roupas Ltda.', maxLength: 200 },
      { id: 'documento', rotulo: 'CNPJ ou CPF (opcional)', exemplo: '00.000.000/0000-00', inputMode: 'numeric' }
    ]
  },
  {
    id: 'contato',
    titulo: 'Contato',
    ajuda: 'Por onde os clientes falam com a loja.',
    campos: [
      { id: 'whatsapp', rotulo: 'WhatsApp', exemplo: '(11) 90000-0000', type: 'tel', autoComplete: 'tel' },
      { id: 'email', rotulo: 'E-mail da loja', exemplo: 'contato@sualoja.com.br', type: 'email', autoComplete: 'email' },
      { id: 'instagram', rotulo: 'Instagram (opcional)', exemplo: '@sualoja' }
    ]
  },
  {
    id: 'endereco',
    titulo: 'Endereço',
    ajuda: 'Onde os clientes retiram e devolvem as peças.',
    campos: [
      { id: 'cep', rotulo: 'CEP', exemplo: '00000-000', inputMode: 'numeric', autoComplete: 'postal-code' },
      { id: 'rua', rotulo: 'Rua', exemplo: 'Ex.: Rua das Flores', maxLength: 200, autoComplete: 'address-line1' },
      { id: 'numero', rotulo: 'Número', exemplo: '120', maxLength: 20 },
      { id: 'complemento', rotulo: 'Complemento (opcional)', exemplo: 'Sala 3', maxLength: 100, autoComplete: 'address-line2' },
      { id: 'bairro', rotulo: 'Bairro', exemplo: 'Centro', maxLength: 100 },
      { id: 'cidade', rotulo: 'Cidade', exemplo: 'São Paulo', maxLength: 100, autoComplete: 'address-level2' },
      { id: 'uf', rotulo: 'UF', exemplo: 'SP', maxLength: 2, autoComplete: 'address-level1' }
    ]
  }
];

const IDS = SECOES_DA_LOJA.flatMap((secao) => secao.campos.map((campo) => campo.id));
export const CAMPOS_DA_LOJA = [...IDS, 'logo'];
export const LOJA_VAZIA = Object.fromEntries(IDS.map((id) => [id, '']));

// logo: o que aparece na seção Identidade antes dos campos (no cadastro, o escolher a logo).
// dicas: um texto curto debaixo de um campo (em Minha loja, o documento guardado).
export function SecoesDaLoja({ valores, erros, aoMudar, logo = null, dicas = {} }) {
  return SECOES_DA_LOJA.map((secao) => (
    <section key={secao.id} className="secao-formulario" aria-labelledby={`secao-${secao.id}`}>
      <div className="pilha-curta">
        <h2 className="subtitulo-secao" id={`secao-${secao.id}`}>
          {secao.titulo}
        </h2>
        <p className="legenda">{secao.ajuda}</p>
      </div>
      {secao.comLogo && logo}
      <div className="grupo">
        {secao.campos.map(({ id, rotulo, exemplo, largo, ...atributos }) => (
          <div key={id} className={largo ? 'campo--largo' : undefined}>
            <CampoDeTexto id={id} rotulo={rotulo} erro={erros[id]} valor={valores[id]} aoMudar={aoMudar(id)} placeholder={exemplo} {...atributos} />
            {dicas[id] && <p className="legenda campo__dica">{dicas[id]}</p>}
          </div>
        ))}
      </div>
    </section>
  ));
}