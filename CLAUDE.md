# A.lug

Sistema para lojas que alugam roupas: acervo de peças, clientes e aluguéis. Cada loja entra com a conta Google e só vê os próprios dados. Uma peça não pode ser alugada num período que já está alugado.

Responda sempre em português do Brasil.

## Stack

- Backend em `backend/`: Node.js 22 (JavaScript, ES modules) e Express 5.
- Banco: PostgreSQL 17 com SQL puro pela biblioteca `pg`, sem ORM. Migrações em `backend/db/migrations/`, numeradas (`002_...sql`) e nunca editadas depois de aplicadas.
- Login com Google (OpenID Connect pelo `openid-client`, no backend: `src/auth/google.js` e as rotas `/api/auth` e `/api/sessao` em `src/rotas/auth.js`; o cadastro da loja é `POST /api/lojas`) e sessão em `src/sessao.js`: cookie `alug_sessao` HttpOnly com um token aleatório; no banco (`sessoes`) só o hash dele, que expira após 7 dias sem uso. Pedidos que mudam dados precisam da `Origin` do sistema. Variáveis (`URL_PUBLICA`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `EMAIL_DA_PRIMEIRA_LOJA`) em `backend/.env.example`.
- Frontend em `frontend/`: React 19 com React Router 8 e Vite 8, em JavaScript (JSX). Em desenvolvimento o Vite serve as telas e repassa `/api` para o backend; o build (`frontend/dist`, fora do git) é publicado pelo próprio backend, que devolve o `index.html` para as rotas das telas (`/`, `/alugueis`, `/clientes`...).
  - Rotas em `src/main.jsx` e uma página por tela em `src/paginas/`. `/entrar` fica aberta; as outras telas passam por `src/sessao.jsx` (`ComSessao` carrega `GET /api/sessao`; sem loja, só `/nova-loja`). `src/componentes/Conta.jsx` mostra a conta (no cadastro da loja) e o botão Sair. `Logo.jsx` é a logo do A.lug (a assinatura com o monograma Marcador, em `currentColor`, que pega a `--tinta` nos dois temas), no topo do menu, em Entrar e no cadastro da loja; o favicon é `public/favicon.svg`. `paginas/Painel.jsx` (`/painel`, primeiro item do menu) mostra o que `GET /api/painel` devolve pronto de `regras/painel.js`: peças alugadas e valor do mês atual, comparados com o anterior, quantas peças faltam voltar (com as atrasadas) e os últimos 6 meses num gráfico de linha; cada aluguel conta no mês da retirada, inclusive os agendados, e cancelados não contam. O campo Mês do topo escolhe o mês (`?mes=AAAA-MM`) ou Todos os meses (`?mes=todos`, do mês do primeiro aluguel até o atual); a API manda a lista e o escolhido. O que falta devolver é sempre o de hoje. O gráfico usa `react-google-charts`, que carrega o Google Charts de `www.gstatic.com/charts/` (só esse caminho é liberado na CSP de `app.js`, porque o domínio inteiro hospeda outras bibliotecas; o Google não deixa hospedar a biblioteca junto), na versão fixada em `Painel.jsx` (51): versão nova só entra trocando esse número e conferindo a tela. A biblioteca não avisa quando o carregador falha, então `Painel.jsx` confere sozinho (erro no script ou 15 s sem carregar) e mostra o aviso com Tentar de novo. Os chips do gráfico trocam entre peças e R$ (`?grafico=valor`), e a API devolve os pontos (em R$, em centavos), as dicas e as marcas do eixo prontos; o eixo vai até a marca seguinte ao maior valor. A dica é em SVG porque a em HTML escreve `style` inline, que a CSP bloqueia; as cores saem dos tokens do CSS e acompanham o modo escuro. `CamposDaRoupa.jsx` (cadastro e edição de roupa) e `CamposDaLoja.jsx` (cadastro da loja e Minha loja) têm os campos de cada formulário; `ExcluirPeca.jsx` é o diálogo de exclusão, aberto pelo endereço (`?excluir=1`). Componentes comuns em `src/componentes/` (`base.jsx`: ícones, campos, avisos, filtros e busca; `Layout.jsx`: menu lateral, travado na tela acima de 800px; no fim dele, o ícone e o nome da loja levam a Minha loja, que não é um item do menu). `src/api.js` fala com a API (um 401 leva para `/entrar`; `sem_loja`, para `/nova-loja`); `src/ganchos.js` tem `useApi`, `useAdiado`, `useParametros` (filtros e escolhas ficam no endereço da página), `useBuscaNoEndereco` (campo de busca que acompanha o `?busca=`, inclusive quando o endereço muda pelo menu ou pelo botão voltar) e `useTema` (botão Modo escuro do menu). Estilos em `src/estilos/alug.css`, com os tokens do design system: o modo claro é o padrão (cores do canva) e o escuro vale com `data-tema="escuro"` no `<html>`. Esse atributo é aplicado por `public/tema.js` antes de a tela aparecer (escolha guardada em `localStorage['alug-tema']`, senão o modo do sistema); fica num arquivo à parte porque a CSP não aceita script dentro do HTML.
  - Os componentes só mostram o que a API devolve: nada de calcular valor, decidir situação ou liberar ação no React.
  - Quando uma tela precisa de algo derivado, a rota devolve pronto. Exemplo: `GET /api/alugueis/novo` traz o calendário com o estado de cada dia, o valor, o conflito, a dica e se o botão de confirmar fica liberado.
- Fotos das peças ficam no banco (`pecas_fotos`, bytea): até 5 por peça, JPG ou PNG de até 5 MB, conferidos pelos bytes do arquivo em `regras/fotos.js`. Na edição (`PUT /api/pecas/:id`), a lista de fotos é a final, em ordem (`{ id }` mantém, `{ conteudo }` é nova), e `planejarFotos` decide o que manter, apagar e inserir. Peça excluída é lógica (`pecas.excluida_em`): some do acervo e do novo aluguel, mas fica no histórico. A logo da loja segue as mesmas regras.

## Regra principal: toda regra de negócio fica no backend

- As regras ficam em `backend/src/regras/`, em funções puras e testadas. As rotas em `backend/src/rotas/` só leem o pedido, chamam as regras, falam com o banco e respondem.
- O frontend não calcula valores, não decide situação, não valida conflito de datas e não escolhe quais ações estão liberadas. Quando a tela precisa de um texto ou número derivado ("Devolve amanhã", "R$ 540,00", se o botão de devolução aparece), a API devolve pronto.
- Cada loja só vê os próprios dados: `pecas`, `pecas_fotos`, `clientes` e `alugueis` têm `loja_id`, e toda consulta de uma rota roda em `comLoja(pool, lojaId, trabalho)` (`src/db.js`) e filtra pela loja da sessão (`req.sessao.loja.id`). O `loja_id` das linhas novas vem da loja da transação. O banco garante de novo com RLS (`FORCE`): sem a loja configurada, nada aparece. Id de outra loja responde 404. Os dados de antes das várias lojas ficam na loja 1 (Loja inicial).
- Regras críticas também são garantidas no banco. Exemplo: a constraint `alugueis_sem_sobreposicao` impede dois aluguéis ativos da mesma peça com dias em comum.
- Dinheiro em centavos (inteiro). Datas como texto `AAAA-MM-DD`. "Hoje" é calculado no fuso `America/Sao_Paulo` e pode ser fixado nos testes por `criarApp({ hoje })`.
- O CPF nunca sai inteiro da API: só mascarado (`•••.444.777-••`).
- Regra nova ou alterada entra com teste em `backend/test/regras.test.js` antes do código. Rota nova entra com teste de isolamento com duas lojas em `backend/test/isolamento.test.js`; os testes com banco criam lojas e sessões por `backend/test/apoio.js`, sem passar pelo Google.

## Design

- Telas: canva "Canva A.lug" (https://claude.ai/artifact/BQ6Zgsrf94yZHMoRazKsgd), com Acervo, Cadastrar roupa, Novo aluguel, Clientes e Aluguéis, e as da 002: Entrar, Cadastrar a loja, Detalhe da peça, Editar roupa, Excluir peça e Minha loja.
- Design system "A.lug" (https://claude.ai/artifact/MCJAnMgqB595XsuLfDmMXQ): minimalista e delicado, uma única cor de marca (malva) e campos só com a linha de baixo.

## Comandos

Dentro de `backend/`:

- `npm install`
- `npm test`: regras de negócio sempre; testes com banco só quando `TEST_DATABASE_URL` está no `.env`.
- `npm run db:migrar` e `npm run db:semear` (dados de exemplo na loja inicial, só se ela estiver vazia). Rodam com `DATABASE_URL_DAS_MIGRACOES` quando a API usa outro papel.
- `npm run dev`: API em http://localhost:3000, junto com as telas do último build do frontend. Escuta só neste computador (`HOST=127.0.0.1`); aberta para a rede, exige HTTPS (`URL_PUBLICA` com https) e se recusa a subir sem ele. Também se recusa a subir com um papel de banco `SUPERUSER` ou `BYPASSRLS`, que ignoraria a separação entre lojas.

Dentro de `frontend/`:

- `npm install`
- `npm run dev`: telas pelo Vite em http://localhost:5173, com recarga automática. Precisa da API rodando (`npm run dev` no backend).
- `npm run build`: gera `frontend/dist`, que o backend publica em http://localhost:3000.
