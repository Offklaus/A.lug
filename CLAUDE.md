# A.lug

Sistema de uma loja que aluga roupas: acervo de peças, clientes e aluguéis. Uma peça não pode ser alugada num período que já está alugado.

Responda sempre em português do Brasil.

## Stack

- Backend em `backend/`: Node.js 22 (JavaScript, ES modules) e Express 5.
- Banco: PostgreSQL 17 com SQL puro pela biblioteca `pg`, sem ORM. Migrações em `backend/db/migrations/`, numeradas (`002_...sql`) e nunca editadas depois de aplicadas.
- Frontend em `frontend/`: HTML, CSS e JavaScript com Vite 8 (várias páginas, listadas em `frontend/vite.config.js`). Em desenvolvimento o Vite serve as telas e repassa `/api` para o backend; o build (`frontend/dist`, fora do git) é publicado pelo próprio backend.
  - Uma página por tela (`index.html` é o Acervo) e um script por tela em `frontend/js/`. `js/base.js` tem `h()` (monta elementos; texto vindo da API nunca vira HTML), `api()` e o menu lateral. Estilos em `frontend/estilos/alug.css`, com os tokens do design system.
  - Quando uma tela precisa de algo derivado, a rota devolve pronto. Exemplo: `GET /api/alugueis/novo` traz o calendário com o estado de cada dia, o valor, o conflito, a dica e se o botão de confirmar fica liberado.
- Fotos das peças ficam no banco (`pecas_fotos`, bytea): até 5 por peça, JPG ou PNG de até 5 MB, conferidos pelos bytes do arquivo em `regras/fotos.js`.

## Regra principal: toda regra de negócio fica no backend

- As regras ficam em `backend/src/regras/`, em funções puras e testadas. As rotas em `backend/src/rotas/` só leem o pedido, chamam as regras, falam com o banco e respondem.
- O frontend não calcula valores, não decide situação, não valida conflito de datas e não escolhe quais ações estão liberadas. Quando a tela precisa de um texto ou número derivado ("Devolve amanhã", "R$ 540,00", se o botão de devolução aparece), a API devolve pronto.
- Regras críticas também são garantidas no banco. Exemplo: a constraint `alugueis_sem_sobreposicao` impede dois aluguéis ativos da mesma peça com dias em comum.
- Dinheiro em centavos (inteiro). Datas como texto `AAAA-MM-DD`. "Hoje" é calculado no fuso `America/Sao_Paulo` e pode ser fixado nos testes por `criarApp({ hoje })`.
- O CPF nunca sai inteiro da API: só mascarado (`•••.444.777-••`).
- Regra nova ou alterada entra com teste em `backend/test/regras.test.js` antes do código.

## Design

- Telas: canva "Canva A.lug" (https://claude.ai/artifact/BQ6Zgsrf94yZHMoRazKsgd), com Acervo, Cadastrar roupa, Novo aluguel, Clientes e Aluguéis.
- Design system "A.lug" (https://claude.ai/artifact/MCJAnMgqB595XsuLfDmMXQ): minimalista e delicado, uma única cor de marca (malva) e campos só com a linha de baixo.

## Comandos

Dentro de `backend/`:

- `npm install`
- `npm test`: regras de negócio sempre; testes com banco só quando `TEST_DATABASE_URL` está no `.env`.
- `npm run db:migrar` e `npm run db:semear` (dados de exemplo, só num banco vazio).
- `npm run dev`: API em http://localhost:3000, junto com as telas do último build do frontend.

Dentro de `frontend/`:

- `npm install`
- `npm run dev`: telas pelo Vite em http://localhost:5173, com recarga automática. Precisa da API rodando (`npm run dev` no backend).
- `npm run build`: gera `frontend/dist`, que o backend publica em http://localhost:3000.
