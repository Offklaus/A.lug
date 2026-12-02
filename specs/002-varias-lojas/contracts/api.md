# Contrato da API: Várias lojas

Todas as rotas de `/api`, menos as de `auth` e `GET /api/saude`, exigem sessão: sem ela, `401
{ "erro": { "codigo": "sem_sessao" } }`. Com sessão e sem loja, só `/api/sessao` e `POST
/api/lojas` respondem; o resto devolve `403 { "erro": { "codigo": "sem_loja" } }`. Um id de outra
loja ou de peça excluída responde `404`, igual a um que não existe. `POST`, `PUT` e `DELETE` sem a
`Origin` do sistema respondem `403 { "erro": { "codigo": "origem_invalida" } }`.

| Método e caminho | O que faz | Respostas |
|---|---|---|
| `GET /api/auth/google` | Começa o login (redireciona ao Google) | 302 |
| `GET /api/auth/google/retorno` | Termina o login, cria a sessão e redireciona para o destino | 302 para `/` ou `/nova-loja`; 302 para `/entrar?erro=1` |
| `POST /api/sessao/sair` | Encerra a sessão | 204 |
| `GET /api/sessao` | Conta e loja da sessão | 200 `{ conta: { nome, email, iniciais }, loja: { nome, iniciais, temLogo, logo } \| null }` (`logo`: endereço com `?v=` da última alteração, ou null) |
| `POST /api/lojas` | Cria a loja da conta | 201; 409 `conta_ja_tem_loja`; 422 campos |
| `GET /api/loja` | Dados da loja (Minha loja) | 200 `{ loja: { nome, iniciais, logo, desde }, conta, formulario, documento }`; o CPF da loja só vem mascarado em `documento` |
| `PUT /api/loja` | Atualiza os dados (e a logo) | 200 `{ mensagem: "Dados da loja salvos." }`; 422. Sem `documento`, o guardado continua; sem `logo`, a logo continua; `logo: null` tira |
| `GET /api/loja/logo` | A logo da loja da sessão | 200 imagem; 404 |
| `GET /api/pecas/:id` | Detalhe: `peca` (com `fotos` e `acoes.excluir`), `detalhes`, `alugueis`, `alugueisVazio`, `datas` e `formulario` (os valores no formato da edição) | 200; 404 |
| `PUT /api/pecas/:id` | Edita campos e fotos (`fotos: [{ id } \| { conteudo }]`) | 200 `{ mensagem: "Alterações salvas." }`; 422 |
| `DELETE /api/pecas/:id` | Exclui (lógica) | 200 `{ mensagem }`; 409 `peca_com_alugueis` com `alugueis` |

As rotas que já existem (peças, clientes, aluguéis, novo aluguel) mantêm o formato e passam a ver
só a loja da sessão.