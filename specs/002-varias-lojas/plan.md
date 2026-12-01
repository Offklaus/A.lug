# Implementation Plan: Várias lojas, cada uma no seu ambiente

**Branch**: `002-varias-lojas` | **Date**: 2026-12-01 | **Spec**: [spec.md](spec.md)
**Input**: Feature specification from `specs/002-varias-lojas/spec.md`

## Summary

Cada loja passa a ter o próprio ambiente: entra com Google (OpenID Connect, fluxo de código feito no
backend), cadastra a loja no primeiro acesso e só enxerga os próprios dados. Toda tabela de negócio
ganha `loja_id`, e a separação é garantida duas vezes: nas consultas (filtro pela loja da sessão) e
no PostgreSQL (Row Level Security com a loja da requisição). O acervo ganha detalhe, edição (com
fotos) e exclusão lógica. Os dados atuais migram para a primeira loja.

## Technical Context

**Language/Version**: JavaScript (ES modules) em Node.js 22; React 19 (JSX) no frontend
**Primary Dependencies**: Express 5, `pg`, `openid-client` (novo, login Google); React Router 8, Vite 8
**Storage**: PostgreSQL 17, SQL puro; migração nova `003_lojas.sql` (contas, lojas, sessões, `loja_id`, RLS)
**Testing**: `node:test` (`npm test`): regras puras sempre; API e banco com `TEST_DATABASE_URL`
**Target Platform**: servidor Linux ou Windows com HTTPS na frente; navegadores atuais
**Project Type**: aplicação web (backend + frontend no mesmo repositório)
**Performance Goals**: telas respondem em menos de 1 s para lojas com até alguns milhares de peças
**Constraints**: nenhum dado entre lojas; sem senhas; sessão expira após 7 dias sem uso; CSP atual mantida
**Scale/Scope**: dezenas de lojas; 6 telas novas ou mudadas (canva); ~10 endpoints novos

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Princípio | Como o plano cumpre | Situação |
|---|---|---|
| I. Regras só no backend | Regras novas em `regras/`: loja (validação), exclusão de peça, edição de fotos, destino depois do login, sessão (expiração) | Passa |
| II. Teste antes do código | Cada regra nova entra com teste em `regras.test.js`; isolamento com testes de API com duas lojas e teste de RLS | Passa |
| III. Regras críticas no banco | `loja_id NOT NULL`, chaves estrangeiras compostas (peça e cliente da mesma loja do aluguel), CPF único por loja, RLS por loja, migração nova numerada | Passa |
| IV. A tela só mostra | Sessão, loja, ações (alugar, editar, excluir) e motivo do bloqueio vêm prontos da API | Passa |
| V. Privacidade e segurança | Hoje: API só em 127.0.0.1 "enquanto não houver login". Esta feature cria o login; abrir para a rede exige HTTPS e cookie seguro. **Emenda 1.1.0** necessária (tarefa própria, antes do deploy) | Passa com emenda |

Depois do desenho (Phase 1): sem desvios novos. A emenda da constituição (V atualizado e um
princípio VI "Cada loja só vê os próprios dados") é a primeira tarefa.

## Project Structure

### Documentation (this feature)

```text
specs/002-varias-lojas/
├── plan.md              # este arquivo
├── research.md          # decisões (Phase 0)
├── data-model.md        # tabelas e regras (Phase 1)
├── quickstart.md        # como validar (Phase 1)
├── contracts/api.md     # endpoints novos e mudados (Phase 1)
└── tasks.md             # /speckit-tasks (ainda não criado)
```

### Source Code (repository root)

```text
backend/
├── db/migrations/003_lojas.sql        # contas, lojas, sessões, loja_id, RLS, migração dos dados
├── src/
│   ├── auth/google.js                 # início e retorno do login (openid-client)
│   ├── sessao.js                      # cookie, sessão no banco, middleware exigirSessao/exigirLoja
│   ├── db.js                          # + comLoja(pool, lojaId, trabalho): transação com a loja da requisição
│   ├── regras/lojas.js                # validarLoja, destinoDepoisDoLogin
│   ├── regras/pecas.js                # + podeExcluirPeca, planejarFotos (edição)
│   └── rotas/{auth,lojas,pecas,clientes,alugueis}.js
└── test/{regras,api,isolamento}.test.js

frontend/src/
├── paginas/{Entrar,NovaLoja,Peca,EditarRoupa,MinhaLoja}.jsx   # telas do canva
├── componentes/{Layout,ExcluirPeca}.jsx                        # menu com loja e conta; diálogo
├── sessao.js                                                   # contexto da sessão e guarda das rotas
└── api.js                                                      # 401 leva para /entrar
```

**Structure Decision**: continua a aplicação web atual (`backend/` + `frontend/`), sem pacotes novos
além do `openid-client`.

## Complexity Tracking

| Ponto | Por que é preciso | Alternativa mais simples recusada porque |
|---|---|---|
| RLS além do filtro nas consultas | NFR-001: a separação não pode depender só do código das rotas | Só o filtro `WHERE loja_id` deixa um esquecimento numa consulta vazar dados de outra loja |
| Papel de banco separado (`alug_app`), recomendado em produção | Com `FORCE` o RLS vale para o dono, mas o dono pode desligá-lo com `ALTER TABLE` | Usar só o papel das migrações deixaria um erro de SQL ou um invasor desligar a proteção |