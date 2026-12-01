# Research: Várias lojas

## 1. Login com Google

- **Decision**: OpenID Connect, fluxo de código com PKCE, feito no backend com `openid-client`.
  `GET /api/auth/google` gera `state`, `nonce` e `code_verifier` (guardados num cookie curto,
  HttpOnly) e redireciona ao Google; `GET /api/auth/google/retorno` troca o código, valida o ID token
  (emissor, audiência, validade, nonce) e exige `email_verified`.
- **Rationale**: o segredo do cliente fica no servidor; nada de token do Google no navegador;
  biblioteca certificada para OIDC.
- **Alternatives considered**: botão do Google com ID token validado no backend (mais simples, mas
  depende de script do Google na página e da CSP); Passport (camada a mais sem ganho).

## 2. Sessão

- **Decision**: token aleatório de 32 bytes no cookie `alug_sessao` (HttpOnly, SameSite=Lax, Secure
  em produção); no banco, só o hash SHA-256 do token, com a conta, o último uso e a expiração
  (7 dias sem uso, renovada a cada pedido). Sair apaga a sessão. Pedidos que mudam dados exigem
  `Origin` igual ao do sistema.
- **Rationale**: sair e expirar funcionam de verdade (estado no servidor); vazamento do banco não
  revela tokens válidos.
- **Alternatives considered**: JWT sem estado (não dá para encerrar sessão); `express-session`
  (pacote a mais para algo pequeno).

## 3. Separação entre lojas

- **Decision**: `loja_id NOT NULL` em `pecas`, `pecas_fotos`, `clientes` e `alugueis`; consultas
  sempre filtram pela loja da sessão; além disso, Row Level Security com a política
  `loja_id = current_setting('alug.loja_id')::int` e `FORCE ROW LEVEL SECURITY`. Cada requisição
  com loja roda em `comLoja(pool, lojaId, trabalho)`: transação que faz
  `set_config('alug.loja_id', $1, true)`. `FORCE` faz a política valer também para o dono das
  tabelas; só `SUPERUSER` e `BYPASSRLS` escapam, e a API se recusa a subir com um papel assim. Em
  produção, a API usa o papel `alug_app`, que não é dono das tabelas e por isso nem consegue desligar
  o RLS; cada `db:migrar` acerta as permissões dele, e as migrações rodam com o dono
  (`DATABASE_URL_DAS_MIGRACOES`).
- **Nota da implementação**: o papel `alug` do ambiente local não pode criar papéis, então o
  `alug_app` é opcional em desenvolvimento; os testes de RLS rodam com o `alug`, sujeito ao `FORCE`.
- **Rationale**: dupla garantia exigida pela NFR-001; sem a configuração, a política não devolve
  nada (falha fechada).
- **Alternatives considered**: um schema por loja (migrações multiplicadas); um banco por loja
  (caro para dezenas de lojas).

## 4. Integridade entre peça, cliente e aluguel

- **Decision**: `UNIQUE (id, loja_id)` em `pecas` e `clientes`; `alugueis` referencia
  `(peca_id, loja_id)` e `(cliente_id, loja_id)`. CPF passa a ser `UNIQUE (loja_id, cpf)`.
- **Rationale**: o banco impede aluguel com peça de uma loja e cliente de outra (FR-012).

## 5. Exclusão de peça

- **Decision**: exclusão lógica (`pecas.excluida_em`); a regra `podeExcluirPeca(alugueis, hoje)`
  recusa com aluguel ativo (em andamento ou atrasado) ou agendado. Peça excluída some de listas,
  buscas e escolha de peça e responde 404 no detalhe; o histórico usa o nome guardado.
- **Rationale**: preserva o histórico (FR-017) e a constraint de sobreposição continua válida.

## 6. Edição de fotos

- **Decision**: `PUT /api/pecas/:id` recebe a lista final de fotos em ordem: `{ "id": 12 }` para
  manter uma existente e `{ "conteudo": "<base64>" }` para uma nova; a regra `planejarFotos` valida
  (máximo 5, só fotos da própria peça, novas conferidas pelos bytes) e devolve o que apagar, manter
  e inserir.

## 7. Migração dos dados atuais

- **Decision**: a migração `003_lojas.sql` cria a loja 1 ("Loja inicial", sem dona) e põe
  `loja_id = 1` em tudo o que existe antes de tornar a coluna obrigatória. No primeiro login de uma
  conta com o e-mail de `EMAIL_DA_PRIMEIRA_LOJA` (variável de ambiente), essa conta vira dona da
  loja 1 e completa os dados em Minha loja.
- **Rationale**: nenhum dado fica sem loja (FR-018) e a migração não depende de dados do Google.

## 8. Frontend

- **Decision**: `GET /api/sessao` ao abrir; sem sessão, vai para `/entrar`; com conta sem loja,
  `/nova-loja`. Qualquer 401 da API leva para `/entrar`. A foto do Google não é mostrada (iniciais
  no lugar), para não abrir a CSP para outro domínio de imagens.