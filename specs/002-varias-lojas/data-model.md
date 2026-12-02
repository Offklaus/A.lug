# Data Model: Várias lojas

## Tabelas novas

**contas**: `id`, `google_sub` (único), `email`, `nome`, `foto_url`, `criada_em`.

**lojas**: `id`, `dona_id` (→ contas, único, nulo só na loja inicial até a dona entrar), `nome`
(1 a 120), `logo` (bytea, opcional) e `logo_tipo` (`image/jpeg` | `image/png`), `razao_social`,
`documento` (CNPJ ou CPF, só dígitos, opcional), `whatsapp`, `email`, `instagram`, `cep` (8
dígitos), `rua`, `numero`, `complemento`, `bairro`, `cidade`, `uf` (2 letras), `criada_em`,
`alterada_em`.

**sessoes**: `id`, `token_hash` (bytea, único), `conta_id` (→ contas), `criada_em`, `ultimo_uso`,
`expira_em` (= último uso + 7 dias).

## Tabelas que mudam

| Tabela | Muda |
|---|---|
| pecas | `loja_id` (→ lojas), `alterada_em`, `excluida_em`; `UNIQUE (id, loja_id)` |
| pecas_fotos | `loja_id`, igual ao da peça; a chave `(peca_id, ordem)` passa a ser conferida no fim de cada comando (migração 004) |
| clientes | `loja_id`; `UNIQUE (id, loja_id)`; `UNIQUE (cpf)` vira `UNIQUE (loja_id, cpf)` |
| alugueis | `loja_id`; FKs compostas `(peca_id, loja_id)` e `(cliente_id, loja_id)`; `alugueis_sem_sobreposicao` continua |

Todas com RLS: `loja_id = current_setting('alug.loja_id', true)::int`.

## Regras novas (funções puras em `regras/`)

- `validarLoja(dados)`: obrigatórios (nome, WhatsApp, e-mail, CEP, rua, número, bairro, cidade, UF);
  CNPJ ou CPF opcional, mas válido; UF entre as 27; logo como as fotos.
- `destinoDepoisDoLogin({ conta, loja })`: `/nova-loja` sem loja; `/` com loja.
- `sessaoExpirada(sessao, agora)` e `novaExpiracao(agora)`: 7 dias sem uso.
- `podeExcluirPeca(alugueis, hoje)`: `{ pode, bloqueios[] }` com os aluguéis ativos ou agendados.
- `planejarFotos(atuais, pedidas)` (em `regras/fotos.js`): até 5, só ids da peça, ordem final; devolve manter, apagar, inserir (null sem a lista).
- `acoesDaPeca(situacao)`: passa a incluir `editar`; no detalhe, `acoes.excluir` vem de `podeExcluirPeca`, com título e texto prontos.

## Estados

- Conta: sem loja → com loja (no cadastro da loja, ou como dona da loja inicial pelo e-mail).
- Sessão: ativa → expirada (7 dias sem uso) ou encerrada (Sair).
- Peça: ativa → excluída (só sem aluguel ativo ou agendado; não volta nesta versão).