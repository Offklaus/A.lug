# Quickstart: validar as várias lojas

## Pré-requisitos

- Credenciais OAuth de um cliente Google (tipo "Aplicativo da Web") com o endereço de retorno
  `http://localhost:3000/api/auth/google/retorno`; no `backend/.env`: `GOOGLE_CLIENT_ID`,
  `GOOGLE_CLIENT_SECRET`, `URL_PUBLICA=http://localhost:3000` e `EMAIL_DA_PRIMEIRA_LOJA`.
- O papel da `DATABASE_URL` não pode ser `SUPERUSER` nem ter `BYPASSRLS` (a API se recusa a subir).
  Em produção, crie com um superusuário o papel da API, que não é dono das tabelas:
  `CREATE ROLE alug_app LOGIN PASSWORD '<senha>';`. Depois, com o papel dono em
  `DATABASE_URL_DAS_MIGRACOES`, `npm run db:migrar` dá as permissões ao `alug_app`, e a `DATABASE_URL`
  passa a usar o `alug_app`.

## Login em desenvolvimento pelo Vite

Pelo Vite (http://localhost:5173), o Google devolve a pessoa para a `URL_PUBLICA` (porta 3000), que publica o último build. O cookie da sessão vale para as duas portas: depois de entrar, dá para voltar à 5173 já com a sessão. Sem `GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET`, a API sobe, avisa no console e Entrar volta com o aviso de erro.

## Passos

1. `npm run db:migrar` no backend: a migração 003 cria contas, lojas e sessões e põe os dados atuais
   na loja 1.
2. `npm test`: regras novas, API com duas lojas (`isolamento.test.js`) e RLS passam.
3. `npm run dev` e abrir http://localhost:3000: sem sessão, aparece a tela Entrar.
4. Entrar com a conta de `EMAIL_DA_PRIMEIRA_LOJA`: cai no acervo com os dados de antes.
5. Sair e entrar com outra conta Google: vai para Cadastrar a loja; depois de criar, o acervo está
   vazio e nenhuma busca encontra peças ou clientes da primeira loja.
6. Na segunda loja, abrir `/pecas/<id de uma peça da primeira loja>`: "não encontrado".
7. Editar uma peça (diária, cor, fotos) e excluir outra sem aluguéis; tentar excluir uma com
   aluguel agendado e ver a recusa.

## Resultado esperado

Os cenários de aceite da [spec](spec.md) passam, conforme o [contrato](contracts/api.md) e o
[modelo de dados](data-model.md).