# A.lug Constitution

## Core Principles

### I. Regras de negócio só no backend

- Toda regra de negócio (valores, situação, conflito de datas, ações liberadas, textos
  derivados) MUST viver em `backend/src/regras/`, como função pura: sem banco, rede ou relógio.
- As rotas em `backend/src/rotas/` MUST apenas ler o pedido, chamar as regras, falar com o banco
  e responder. Uma decisão de negócio encontrada numa rota MUST virar função em `regras/`.
- "Hoje" MUST chegar às regras como parâmetro, calculado no fuso America/Sao_Paulo e fixável nos
  testes por `criarApp({ hoje })`.

Motivo: cada regra tem um único lugar, é testável sem banco e dá a mesma resposta para qualquer
tela.

### II. Teste antes do código (inegociável)

- Regra nova ou alterada MUST entrar primeiro como teste em `backend/test/regras.test.js`, e esse
  teste MUST falhar antes da implementação.
- Comportamento que depende de banco ou HTTP MUST ter teste com banco (`backend/test/api.test.js`
  ou arquivo próprio), que roda quando `TEST_DATABASE_URL` está definido, num banco terminado em
  `_test`.
- Correção de bug MUST vir com o teste que reproduz o bug.
- `npm test` MUST passar inteiro antes de qualquer commit.

Motivo: os testes são os critérios de aceite executáveis do sistema; sem eles a especificação não
é verificável.

### III. Regras críticas também no banco

- A regra principal (uma peça não pode ser alugada num período em que já está alugada) MUST ser
  garantida no PostgreSQL pela constraint `alugueis_sem_sobreposicao`, além da regra no backend.
  Pedidos simultâneos para a mesma peça MUST esperar um pelo outro (`FOR UPDATE`).
- Limites de dados que o banco consegue expressar (tamanhos, valores positivos, CPF único na loja,
  até 5 fotos por peça) MUST ter `CHECK` ou `UNIQUE` correspondente.
- Mudança de esquema MUST entrar como nova migração numerada em `backend/db/migrations/`; uma
  migração já aplicada MUST NOT ser editada.
- Operação com mais de um comando no banco MUST rodar em transação: uma falha MUST desfazer tudo
  e repassar o erro original, e uma conexão quebrada MUST NOT voltar para o pool.

Motivo: a regra mais cara de quebrar continua valendo mesmo com bug no código ou corrida entre
pedidos.

### IV. A tela só mostra o que a API devolve

- O frontend MUST NOT calcular valores, decidir situação, validar conflito de datas, escolher
  quais ações estão liberadas ou montar textos derivados, inclusive os de lista vazia.
- Quando uma tela precisa de algo derivado, a rota MUST devolvê-lo pronto. Exemplo:
  `GET /api/alugueis/novo` traz o calendário com o estado de cada dia, o valor, o conflito, a
  dica e se o botão de confirmar fica liberado.
- Estado de formulário ainda não enviado (exemplo: o contador de características marcadas) MAY
  ser mostrado pelo React; cada exceção MUST ficar registrada em comentário no código.
- Filtros, buscas e escolhas de cada tela MUST ficar no endereço da página.

Motivo: uma só fonte da verdade; as telas nunca divergem das regras.

### V. Privacidade e segurança

- O CPF MUST NOT sair inteiro da API, só mascarado (`•••.444.777-••`), e a busca por CPF MUST
  exigir os 11 dígitos.
- A API MUST escutar só em `127.0.0.1` (`HOST`), a menos que valham juntos: login ativo, HTTPS na
  frente (`URL_PUBLICA` começando com `https://`) e cookie de sessão `HttpOnly`, `SameSite=Lax` e
  `Secure`. O servidor MUST se recusar a subir aberto para a rede sem HTTPS.
- O login MUST ser feito pelo Google (OpenID Connect no backend) e exigir e-mail verificado; a API
  MUST NOT guardar senhas.
- A sessão MUST ficar no banco só como hash do token, nunca o token; ela expira após 7 dias sem
  uso, e Sair MUST apagá-la.
- Pedidos que mudam dados (`POST`, `PUT`, `DELETE`) MUST trazer `Origin` igual à do sistema.
- Senhas, URLs de banco e segredos do OAuth (`GOOGLE_CLIENT_SECRET`) MUST ficar no `.env`, fora do
  git; o `.env.example` traz só valores de exemplo.
- Fotos e logos MUST ser conferidas pelos bytes do arquivo (JPG ou PNG), não pelo tipo que o
  navegador informa.
- IDs fora do limite do banco MUST ser tratados como não encontrados.

Motivo: dados pessoais de clientes e um sistema aberto na internet exigem o mínimo de exposição.

### VI. Cada loja só vê os próprios dados

- Toda tabela de negócio (peças, fotos, clientes, aluguéis e as que vierem) MUST ter
  `loja_id NOT NULL`, e relações entre elas MUST usar chaves compostas com `loja_id` (a peça e o
  cliente de um aluguel são da mesma loja do aluguel).
- Toda consulta de uma requisição com loja MUST rodar em `comLoja(pool, lojaId, trabalho)`
  (transação com `alug.loja_id`) e filtrar pela loja da sessão. Uma consulta fora de `comLoja`
  numa rota com loja é bug de isolamento.
- O PostgreSQL MUST garantir a separação com Row Level Security (`ENABLE` e `FORCE`) em toda
  tabela com `loja_id`; sem a loja configurada, nenhuma linha aparece (falha fechada).
- A API MUST conectar com um papel sem `SUPERUSER` nem `BYPASSRLS`, e MUST se recusar a subir com
  um papel assim. Em produção, SHOULD usar o papel `alug_app`, que não é dono das tabelas.
- Um id de outra loja MUST responder 404, igual a um que não existe.
- Toda rota nova MUST ter teste de isolamento com duas lojas em `backend/test/isolamento.test.js`.

Motivo: os clientes e o movimento de uma loja só interessam a ela; um esquecimento numa consulta
não pode vazar dados para outra loja.

## Restrições técnicas e convenções

- Backend: Node.js 22 (JavaScript, ES modules) e Express 5.
- Banco: PostgreSQL 17 com SQL puro pela biblioteca `pg`, sem ORM.
- Login: Google, por OpenID Connect com `openid-client`, feito no backend.
- Frontend: React 19, React Router 8 e Vite 8, em JavaScript (JSX). O build (`frontend/dist`) é
  publicado pelo próprio backend.
- Dinheiro MUST ser inteiro em centavos; datas MUST ser texto `AAAA-MM-DD`; "hoje" MUST usar o
  fuso America/Sao_Paulo, inclusive nos dados de exemplo.
- Textos da interface, mensagens da API e documentação MUST estar em português do Brasil.
- Fotos das peças ficam no banco (`pecas_fotos`): até 5 por peça, JPG ou PNG de até 5 MB cada.
- O visual MUST seguir o design system A.lug: malva como única cor de marca, campos só com a linha
  de baixo, separação por bordas finas e sem sombras de elevação.

## Fluxo de desenvolvimento e verificação

- Antes de cada commit: `npm test` verde no backend e `npm run build` sem erros no frontend.
- Mudança visível na tela MUST ser conferida no navegador (pelo Vite), com o console sem erros,
  antes de ser dada como pronta.
- Mudança de convenção do projeto MUST atualizar o `CLAUDE.md` na mesma entrega.
- Toda revisão de código MUST verificar os princípios I a VI; um desvio MUST ser corrigido ou
  justificado na seção de complexidade do plano.
- Funcionalidade nova MUST seguir o fluxo do Spec Kit, nesta ordem: especificação (`spec.md`),
  plano (`plan.md`), tarefas (`tasks.md`) e implementação.

## Governance

- Esta constituição prevalece sobre as demais práticas do projeto. O `CLAUDE.md` é o guia do dia a
  dia e MUST permanecer coerente com ela.
- Emendas são feitas alterando este arquivo, com o motivo da mudança, e aprovadas pelo responsável
  pelo projeto. Emenda que torna código existente fora de conformidade MUST vir com o plano de
  migração desse código.
- Versionamento semântico: MAJOR para remover ou redefinir um princípio; MINOR para princípio ou
  seção nova, ou orientação ampliada; PATCH para redação e correções sem mudança de sentido.
- Conformidade: todo plano (`/speckit-plan`) MUST passar pela checagem desta constituição, e toda
  revisão MUST conferir os princípios I a VI.

**Version**: 1.1.0 | **Ratified**: 2026-11-30 | **Last Amended**: 2026-12-01