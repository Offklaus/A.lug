# Tasks: Várias lojas, cada uma no seu ambiente

**Input**: Design documents from `specs/002-varias-lojas/`
**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/api.md, quickstart.md

**Tests**: obrigatórios pelo princípio II da constituição (teste antes do código). Em cada fase, os
testes vêm primeiro e precisam falhar antes da implementação.

**Organization**: tarefas agrupadas por história de usuário da spec, para cada uma ser feita e
testada sozinha.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: pode rodar em paralelo (arquivos diferentes, sem depender de tarefa incompleta)
- **[Story]**: história da spec (US1 a US5)

## Path Conventions

Aplicação web: `backend/src/`, `backend/test/`, `backend/db/migrations/` e `frontend/src/`.

---

## Phase 1: Setup (Shared Infrastructure)

- [X] T001 Emendar a constituição para 1.1.0 com `/speckit-constitution` em .specify/memory/constitution.md: princípio V passa a permitir acesso pela internet só com login, HTTPS e cookie seguro; novo princípio VI "Cada loja só vê os próprios dados" (filtro nas consultas e RLS no banco)
- [X] T002 [P] Adicionar a dependência `openid-client` em backend/package.json
- [X] T003 [P] Documentar as variáveis novas em backend/.env.example: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `URL_PUBLICA`, `EMAIL_DA_PRIMEIRA_LOJA` e a `DATABASE_URL` com o papel `alug_app` (só valores de exemplo)
- [X] T004 [P] Atualizar CLAUDE.md com login, loja da sessão, `comLoja`, papel `alug_app` e a regra nova de `HOST`

---

## Phase 2: Foundational (Blocking Prerequisites)

**⚠️ CRITICAL**: nenhuma história começa antes desta fase.

### Testes da fundação (escrever primeiro, ver falhar)

- [X] T005 [P] Testes das regras de sessão e de destino em backend/test/regras.test.js: `sessaoExpirada` e `novaExpiracao` (data-model.md sessoes.expira_em) e `destinoDepoisDoLogin`
- [X] T006 [P] Teste de `comLoja` em backend/test/db.test.js com pool falso: `BEGIN`, `set_config('alug.loja_id', …, true)`, trabalho, `COMMIT`, e o mesmo tratamento de falha de `transacao`
- [X] T007 [P] Testes de RLS em backend/test/isolamento.test.js (com banco): com a loja A configurada, consultas em pecas, pecas_fotos, clientes e alugueis não veem linhas da loja B; sem configuração não veem nada; inserir com `loja_id` de outra loja é recusado

### Implementação da fundação

- [X] T008 Criar a migração backend/db/migrations/003_lojas.sql: tabelas contas (data-model.md contas.google_sub), lojas (data-model.md lojas.dona_id, lojas.nome, lojas.logo_tipo, lojas.documento, lojas.cep, lojas.uf) e sessoes (data-model.md sessoes.token_hash, sessoes.conta_id, sessoes.expira_em); loja 1 "Loja inicial" sem dona; `loja_id` em pecas, pecas_fotos, clientes e alugueis preenchido com 1 e depois obrigatório (data-model.md pecas.loja_id, pecas_fotos.loja_id, clientes.loja_id, alugueis.loja_id); `UNIQUE (id, loja_id)` em pecas e clientes; FKs compostas em alugueis; CPF único por loja (data-model.md clientes.cpf); pecas.alterada_em e pecas.excluida_em (data-model.md pecas.excluida_em); RLS com `FORCE` e políticas por `alug.loja_id`; permissões para `alug_app`
- [X] T009 [P] Implementar `sessaoExpirada` e `novaExpiracao` em backend/src/regras/sessao.js e `destinoDepoisDoLogin` em backend/src/regras/lojas.js
- [X] T010 Implementar `comLoja(pool, lojaId, trabalho)` em backend/src/db.js
- [X] T011 Implementar backend/src/sessao.js: cookie `alug_sessao` (HttpOnly, SameSite=Lax, Secure em produção), hash SHA-256 do token, busca e renovação da sessão, middlewares `exigirSessao` (401 `sem_sessao`) e `exigirLoja` (403 `sem_loja`), conferência de `Origin` nos pedidos que mudam dados
- [X] T012 Ligar a sessão em backend/src/app.js: `/api` exige sessão, menos `/api/auth`; a loja da sessão chega às rotas; CSP mantida
- [X] T013 Fazer as rotas existentes rodarem em `comLoja` e filtrarem pela loja em backend/src/rotas/pecas.js, backend/src/rotas/clientes.js e backend/src/rotas/alugueis.js (inserções com `loja_id`)
- [X] T014 Adaptar backend/test/api.test.js: helper `criarSessaoDeTeste` (conta, loja e cookie, sem passar pelo Google) usado em todas as chamadas; os testes atuais continuam verdes
- [X] T015 [P] Tratar 401 (vai para `/entrar`) e 403 `sem_loja` (vai para `/nova-loja`) em frontend/src/api.js

**Checkpoint**: sistema atual funcionando atrás do login, na loja 1, com RLS ligado.

---

## Phase 3: User Story 1 - Entrar com Google e cadastrar a loja (Priority: P1) 🎯 MVP

**Goal**: entrar com Google e, no primeiro acesso, cadastrar a loja.

**Independent Test**: conta nova entra, cadastra a loja e chega ao acervo vazio; ao sair e entrar de novo, cai direto no acervo.

### Tests for User Story 1 ⚠️

- [X] T016 [P] [US1] Testes de `validarLoja` em backend/test/regras.test.js (data-model.md lojas.nome, lojas.whatsapp, lojas.email, lojas.cep, lojas.rua, lojas.numero, lojas.bairro, lojas.cidade, lojas.uf, lojas.documento, lojas.logo_tipo): obrigatórios, CNPJ e CPF pelos dígitos verificadores, UF entre as 27
- [X] T017 [P] [US1] Testes de API em backend/test/login.test.js (com um Google falso): sem sessão, 401; `GET /api/sessao` com conta sem loja devolve `loja: null`; `POST /api/lojas` 201, 409 `conta_ja_tem_loja` e 422; conta com o e-mail de `EMAIL_DA_PRIMEIRA_LOJA` vira dona da loja 1

### Implementation for User Story 1

- [X] T018 [US1] Implementar `validarLoja` em backend/src/regras/lojas.js (data-model.md lojas.nome, lojas.whatsapp, lojas.email, lojas.cep, lojas.rua, lojas.numero, lojas.bairro, lojas.cidade, lojas.uf, lojas.documento, lojas.logo_tipo)
- [X] T019 [US1] Implementar backend/src/auth/google.js: início (state, nonce e PKCE num cookie curto) e retorno (troca do código, validação do ID token, `email_verified`), criação ou atualização da conta (data-model.md contas.google_sub), regra da primeira loja e criação da sessão
- [X] T020 [US1] Criar backend/src/rotas/auth.js: `GET /api/auth/google`, `GET /api/auth/google/retorno`, `POST /api/sessao/sair` e `GET /api/sessao` (contracts/api.md)
- [X] T021 [US1] Criar `POST /api/lojas` em backend/src/rotas/lojas.js, com a logo conferida pelos bytes
- [X] T022 [P] [US1] Criar frontend/src/sessao.jsx: contexto da sessão (`GET /api/sessao`) e guarda das rotas
- [X] T023 [P] [US1] Criar frontend/src/paginas/Entrar.jsx conforme a tela Entrar do canva, com o erro de `?erro=1`
- [X] T024 [P] [US1] Criar frontend/src/paginas/NovaLoja.jsx conforme a tela Cadastrar a loja do canva, com os erros de campo da API
- [X] T025 [US1] Ligar `/entrar` e `/nova-loja` e proteger as telas internas em frontend/src/main.jsx; mostrar a loja e a conta com Sair em frontend/src/componentes/Layout.jsx

**Checkpoint**: US1 funciona e pode ser demonstrada sozinha.

---

## Phase 4: User Story 2 - Os dados de cada loja ficam separados e protegidos (Priority: P1)

**Goal**: nenhuma loja vê, busca ou abre dados de outra.

**Independent Test**: com as lojas A e B, nada de A aparece em B, e ids de A respondem 404 em B.

### Tests for User Story 2 ⚠️

- [X] T026 [US2] Testes de API com duas lojas em backend/test/isolamento.test.js: listas, buscas (nome, telefone, CPF), contagens, calendário e aviso de atrasos só da própria loja; ids de A em B dão 404 (os casos de `PUT` e `DELETE` entram com essas rotas, em T030 e T037); foto de A em B dá 404; mesmo CPF em A e B permitido; aluguel com cliente de outra loja recusado

### Implementation for User Story 2

- [X] T027 [US2] Revisar as consultas que faltam (fotos, detalhe e busca de clientes, novo aluguel, simulação, devolução e cancelamento) para o filtro de loja e o 404 uniforme em backend/src/rotas/pecas.js, backend/src/rotas/clientes.js e backend/src/rotas/alugueis.js
- [X] T028 [US2] Tratar como erro de negócio a violação das FKs compostas e do CPF por loja em backend/src/rotas/alugueis.js e backend/src/rotas/clientes.js (CPF repetido na loja já dá 409; peça ou cliente de outra loja é barrado antes do banco com 422, e as FKs compostas ficam como última barreira, testada no RLS)

**Checkpoint**: US1 e US2 juntas: várias lojas usam o sistema com segurança.

---

## Phase 5: User Story 3 - Ver o detalhe e editar uma roupa (Priority: P2)

**Goal**: abrir uma peça e corrigir dados, valores e fotos.

**Independent Test**: mudar a cor e a diária, remover uma foto e trocar a capa; as mudanças aparecem no acervo e no detalhe.

### Tests for User Story 3 ⚠️

- [X] T029 [P] [US3] Testes de `planejarFotos` e da nova `acoesDaPeca` em backend/test/regras.test.js (data-model.md pecas_fotos.loja_id; até 5 fotos, só ids da própria peça, ordem e capa)
- [X] T030 [P] [US3] Testes de API em backend/test/api.test.js (e o `PUT` de id de outra loja dando 404 em backend/test/isolamento.test.js): `GET /api/pecas/:id` com o detalhe completo; `PUT /api/pecas/:id` com campos e fotos; diária nova não muda aluguel já registrado; 422

### Implementation for User Story 3

- [X] T031 [US3] Implementar `planejarFotos` e a nova `acoesDaPeca` em backend/src/regras/pecas.js (`planejarFotos` ficou em backend/src/regras/fotos.js, junto das outras regras de foto; a migração backend/db/migrations/004_ordem_das_fotos.sql deixa a chave (peca_id, ordem) ser conferida no fim do comando, para a troca de ordem caber num UPDATE)
- [X] T032 [US3] Criar `GET` e `PUT /api/pecas/:id` em backend/src/rotas/pecas.js, atualizando pecas.alterada_em (data-model.md pecas.alterada_em)
- [X] T033 [P] [US3] Criar frontend/src/paginas/Peca.jsx conforme a tela Detalhe da peça do canva
- [X] T034 [P] [US3] Criar frontend/src/paginas/EditarRoupa.jsx conforme a tela Editar roupa do canva
- [X] T035 [US3] Ligar `/pecas/:id` e `/pecas/:id/editar` em frontend/src/main.jsx e abrir o detalhe pelo cartão em frontend/src/paginas/Acervo.jsx

**Checkpoint**: CRUD de roupas sem a exclusão.

---

## Phase 6: User Story 4 - Excluir uma roupa (Priority: P2)

**Goal**: tirar do acervo uma peça sem aluguel ativo ou agendado, sem perder o histórico.

**Independent Test**: excluir uma peça sem pendências (some do acervo, fica no histórico) e ver a recusa numa peça com aluguel agendado.

### Tests for User Story 4 ⚠️

- [X] T036 [P] [US4] Testes de `podeExcluirPeca` em backend/test/regras.test.js: em andamento, atrasado e agendado bloqueiam; devolvido e cancelado não
- [X] T037 [P] [US4] Testes de API em backend/test/api.test.js (e o `DELETE` de id de outra loja dando 404 em backend/test/isolamento.test.js): `DELETE` 200 e a peça some de acervo, busca e escolha de peça; 409 `peca_com_alugueis` com a lista; histórico do cliente mantém a peça; detalhe da excluída dá 404

### Implementation for User Story 4

- [X] T038 [US4] Implementar `podeExcluirPeca` em backend/src/regras/pecas.js
- [X] T039 [US4] Criar `DELETE /api/pecas/:id` (data-model.md pecas.excluida_em) e esconder as peças excluídas das listas e do novo aluguel em backend/src/rotas/pecas.js e backend/src/rotas/alugueis.js
- [X] T040 [US4] Criar frontend/src/componentes/ExcluirPeca.jsx conforme a tela Excluir peça do canva, aberto pelo detalhe

**Checkpoint**: CRUD de roupas completo.

---

## Phase 7: User Story 5 - Ver e editar os dados da loja e sair (Priority: P3)

**Goal**: Minha loja com os dados editáveis, a conta e o Sair.

**Independent Test**: mudar o WhatsApp e ver salvo; Sair volta para Entrar.

### Tests for User Story 5 ⚠️

- [X] T041 [P] [US5] Testes de API em backend/test/login.test.js, onde as lojas são criadas com logo (e Minha loja com duas lojas em backend/test/isolamento.test.js): `GET` e `PUT /api/loja`, `GET /api/loja/logo`; `POST /api/sessao/sair` invalida a sessão

### Implementation for User Story 5

- [X] T042 [US5] Criar `GET` e `PUT /api/loja` e `GET /api/loja/logo` em backend/src/rotas/lojas.js, atualizando lojas.alterada_em (data-model.md lojas.alterada_em)
- [X] T043 [US5] Criar frontend/src/paginas/MinhaLoja.jsx conforme a tela Minha loja do canva e o item Minha loja em frontend/src/componentes/Layout.jsx

---

## Phase 8: Polish & Cross-Cutting Concerns

- [X] T044 [P] Ajustar os dados de exemplo em backend/db/dados-de-exemplo.sql para criar a loja e preencher `loja_id` (feito na fundação: `carregarExemplo` grava na loja inicial e o `loja_id` vem da transação, sem mudar o SQL)
- [X] T045 [P] Atualizar o README do design system e o CLAUDE.md com as telas novas (Entrar, Cadastrar a loja, Detalhe, Editar, Excluir, Minha loja)
- [X] T046 Validar seguindo specs/002-varias-lojas/quickstart.md com duas contas Google, rodar `npm test`, `npm run build` e `/code-review` (encerrada em 02/12/2026 por decisão do responsável pelo projeto. Conferido no banco: login das duas contas Google, loja inicial com os dados de antes, loja nova, cadastro e exclusão de roupa e separação entre as lojas. Sem registro no banco com conta real: a edição de roupa e as roupas na loja nova, cobertas pelos testes automáticos e pela conferência no navegador com uma loja de teste)

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (1)**: começa já; T001 antes de qualquer deploy.
- **Foundational (2)**: depende do Setup; bloqueia todas as histórias.
- **US1 e US2 (3 e 4)**: dependem da fundação; US2 usa a sessão e as lojas de US1 nos testes.
- **US3, US4 e US5 (5 a 7)**: dependem da fundação; US4 usa o detalhe de US3 na tela.
- **Polish (8)**: depois das histórias escolhidas.

### User Story Dependencies

- **US1 (P1)**: só a fundação.
- **US2 (P1)**: fundação; os testes criam duas lojas com o helper de T014.
- **US3 (P2)**: fundação.
- **US4 (P2)**: fundação; a tela se abre pelo detalhe de US3.
- **US5 (P3)**: US1 (a loja já existe).

### Within Each User Story

- Testes escritos e falhando antes do código.
- Regras puras antes das rotas; rotas antes das telas.

### Parallel Opportunities

- T002, T003 e T004 no Setup.
- T005, T006 e T007 (testes da fundação); T009 junto com T010.
- Em cada história, os testes [P] juntos e as telas [P] juntas.

---

## Parallel Example: User Story 1

```text
Testes juntos:   T016 (validarLoja) e T017 (API de sessão e lojas)
Telas juntas:    T022 (sessao.js), T023 (Entrar.jsx) e T024 (NovaLoja.jsx)
```

---

## Implementation Strategy

### MVP First (User Story 1 + User Story 2)

1. Setup e fundação (T001 a T015).
2. US1 (T016 a T025) e US2 (T026 a T028): várias lojas entram e ficam separadas.
3. **Parar e validar** pelos passos 1 a 6 do quickstart.

### Incremental Delivery

1. MVP (US1 + US2) → validar → commit.
2. US3 (detalhe e edição) → validar → commit.
3. US4 (exclusão) → validar → commit.
4. US5 (Minha loja) → validar → commit.

### Parallel Team Strategy

Depois da fundação, uma pessoa segue US1 e US2, e outra faz US3 e US4.

---

## Notes

- [P] = arquivos diferentes, sem dependência.
- Commit a cada fase concluída.
- Toda consulta nova roda em `comLoja`; uma rota sem loja é bug de isolamento.