# Feature Specification: Várias lojas, cada uma no seu ambiente

**Feature Branch**: `feat/sistema-inicial`

**Created**: 2026-12-01

**Status**: Draft

**Input**: User description: "Várias lojas no A.lug (multi-loja). Cada loja tem o próprio ambiente: entra com a conta Google; no primeiro acesso cadastra a loja; pode ver e editar os dados da loja em Minha loja e sair da conta. CRUD completo de roupas: cadastrar, ver o detalhe, editar (inclusive fotos) e excluir (só sem aluguel ativo ou agendado). Os dados de uma loja nunca cruzam com outra loja e ficam protegidos. Uma conta tem uma loja nesta versão. Os dados que já existem passam para a primeira loja. Todas as regras da 001-sistema-inicial continuam valendo dentro de cada loja."

## User Scenarios & Testing *(mandatory)*

Quem usa é a dona da loja ou quem atende por ela, sempre entrando com a conta Google da loja.
As telas estão desenhadas no canva do projeto (fileira "A.lug · várias lojas"): Entrar, Cadastrar a
loja, Detalhe da peça, Editar roupa, Excluir peça e Minha loja.

### User Story 1 - Entrar com Google e cadastrar a loja (Priority: P1)

A pessoa abre o A.lug, entra com a conta Google e, se a conta ainda não tem loja, cadastra a loja
antes de qualquer outra coisa. Nas próximas vezes, entra direto no acervo da loja.

**Why this priority**: sem conta e sem loja não existe ambiente próprio; é a porta de entrada de
todo o resto.

**Independent Test**: com uma conta Google nova, entrar, cadastrar a loja e chegar ao acervo vazio
da loja; sair, entrar de novo e cair direto no acervo.

**Acceptance Scenarios**:

1. **Dado** alguém sem sessão, **Quando** abre qualquer tela do sistema, **Então** vê a tela Entrar
   e nenhum dado de loja.
2. **Dado** uma conta Google sem loja, **Quando** entra, **Então** vai para Cadastrar a loja e não
   consegue abrir acervo, clientes ou aluguéis antes de concluir o cadastro.
3. **Dado** o cadastro da loja com nome, WhatsApp, e-mail e endereço completo, **Quando** clica em
   "Criar minha loja", **Então** a loja é criada, o nome aparece no menu e o acervo começa vazio.
4. **Dado** um campo obrigatório vazio, **Quando** tenta criar a loja, **Então** o campo é
   apontado com "Preencha este campo." e nada é criado.
5. **Dado** uma conta que já tem loja, **Quando** entra, **Então** vai direto para o acervo dela.
6. **Dado** alguém que cancela no Google ou o Google não responde, **Quando** volta ao A.lug,
   **Então** vê "Não foi possível entrar com o Google. Tente de novo." e continua sem acesso.

---

### User Story 2 - Os dados de cada loja ficam separados e protegidos (Priority: P1)

Peças, fotos, clientes e aluguéis de uma loja só aparecem para quem entra com a conta dela. Outra
loja não vê, não busca e não abre nada disso, nem conhecendo o endereço.

**Why this priority**: é a condição para mais de uma loja usar o sistema; um vazamento entre lojas
expõe dados pessoais de clientes.

**Independent Test**: com as lojas A e B, cadastrar uma peça, um cliente e um aluguel em A; entrando
em B, nenhuma lista, busca, contagem ou calendário mostra esses itens, e abrir o endereço da peça de
A responde "não encontrado".

**Acceptance Scenarios**:

1. **Dado** as lojas A e B com acervos diferentes, **Quando** B abre o acervo, os clientes ou os
   aluguéis, **Então** vê só os dela, e as quantidades contam só os dela.
2. **Dado** uma peça de A, **Quando** alguém entrando em B abre o endereço dessa peça (ou da foto,
   do cliente ou do aluguel), **Então** recebe "não encontrado", igual a um item que não existe.
3. **Dado** um cliente com o mesmo CPF nas lojas A e B, **Quando** cada loja cadastra esse cliente,
   **Então** as duas conseguem, e cada uma vê só o seu cadastro e os seus aluguéis.
4. **Dado** uma busca por nome, telefone ou CPF em B, **Quando** o termo só existe em A, **Então** a
   busca não encontra nada.

---

### User Story 3 - Ver o detalhe e editar uma roupa (Priority: P2)

A atendente abre uma peça do acervo, vê ficha, fotos, valores e aluguéis dela, e corrige o que
precisar: dados, valores e fotos.

**Why this priority**: completa o cadastro de roupas (hoje só dá para criar); erros de cadastro
precisam ser corrigidos sem recriar a peça.

**Independent Test**: abrir uma peça, mudar a cor e a diária, remover uma foto e trocar a capa;
salvar e ver as mudanças no acervo e no detalhe.

**Acceptance Scenarios**:

1. **Dado** o acervo, **Quando** a atendente abre uma peça, **Então** vê fotos, ficha (categoria,
   ocasião, tamanho, cor, tecido, características, cuidados), diária, caução, situação, os
   aluguéis da peça e as datas de cadastro e da última alteração.
2. **Dado** a tela Editar roupa, **Quando** muda os campos e salva, **Então** aparece "Alterações
   salvas." e o acervo mostra os dados novos.
3. **Dado** o nome em branco ou um valor inválido, **Quando** salva, **Então** o campo é apontado,
   com as mesmas regras do cadastro, e nada muda.
4. **Dado** uma peça com 3 fotos, **Quando** a atendente remove uma, usa outra como capa e adiciona
   uma nova, **Então** a peça fica com as fotos na nova ordem; nunca passa de 5.
5. **Dado** um aluguel já registrado a R$ 180,00 por dia, **Quando** a diária muda para R$ 200,00,
   **Então** esse aluguel mantém R$ 180,00 e só os aluguéis novos usam R$ 200,00.

---

### User Story 4 - Excluir uma roupa (Priority: P2)

A atendente tira do acervo uma peça que a loja não aluga mais, desde que ela não tenha aluguel em
andamento ou marcado.

**Why this priority**: o acervo muda com o tempo; peças vendidas ou estragadas precisam sair sem
apagar o histórico dos clientes.

**Independent Test**: excluir uma peça sem aluguéis pendentes e ver que ela some do acervo e da
escolha de peça, mas continua no histórico do cliente que já a alugou; tentar excluir uma peça com
aluguel agendado e ver a recusa.

**Acceptance Scenarios**:

1. **Dado** uma peça sem aluguel ativo nem agendado, **Quando** a atendente pede para excluir e
   confirma, **Então** a peça sai do acervo, das buscas e da escolha de peça do novo aluguel.
2. **Dado** essa peça com aluguéis já devolvidos, **Quando** alguém abre o cliente que a alugou,
   **Então** o histórico continua mostrando esses aluguéis com o nome da peça.
3. **Dado** uma peça com aluguel agendado, em andamento ou atrasado, **Quando** a atendente tenta
   excluir, **Então** a exclusão é recusada com "Essa peça ainda não pode ser excluída" e a lista
   dos aluguéis que impedem.
4. **Dado** o pedido de exclusão, **Quando** a atendente cancela, **Então** nada muda.

---

### User Story 5 - Ver e editar os dados da loja e sair (Priority: P3)

Em Minha loja, a dona vê e corrige os dados da loja, vê qual conta entra nela e sai da conta.

**Why this priority**: os dados mudam pouco; o essencial já foi preenchido no primeiro acesso.

**Independent Test**: mudar o WhatsApp em Minha loja, salvar e ver o novo número; clicar em "Sair
desta conta" e voltar à tela Entrar.

**Acceptance Scenarios**:

1. **Dado** Minha loja, **Quando** a dona muda um dado e salva, **Então** aparece "Dados da loja
   salvos." e o novo nome ou logo já aparece no menu.
2. **Dado** um campo obrigatório vazio, **Quando** salva, **Então** o campo é apontado e nada muda.
3. **Dado** alguém dentro da loja, **Quando** clica em Sair, **Então** volta para a tela Entrar, e
   voltar pelo navegador não mostra dados da loja.

---

### Edge Cases

- Conta Google sem e-mail verificado: o acesso é recusado.
- Cadastro da loja abandonado no meio: ao entrar de novo, a pessoa volta ao cadastro da loja.
- Sessão expirada no meio de um formulário: o envio pede para entrar de novo e não grava nada.
- Remover a foto que é a capa: a próxima foto vira a capa; sem fotos, a peça aparece com o cabide e
  "Sem foto".
- Excluir uma peça com devolução atrasada: recusado, como qualquer aluguel ainda ativo.
- Endereço de peça excluída: responde "não encontrado".
- CNPJ ou CPF da loja preenchido com dígitos verificadores errados: apontado no campo.
- Duas lojas com o mesmo nome: permitido; cada uma só vê a própria.

## Requirements *(mandatory)*

### Functional Requirements

**Acesso e conta**

- **FR-001**: O sistema MUST permitir entrar só com conta Google; sem sessão, só a tela Entrar fica
  disponível e nenhum dado de loja é mostrado ou devolvido.
- **FR-002**: Uma conta sem loja MUST passar pelo cadastro da loja antes de qualquer outra tela.
- **FR-003**: Nesta versão, cada conta MUST ter no máximo uma loja, e cada loja exatamente uma conta
  dona.
- **FR-004**: Sair MUST encerrar a sessão neste computador; para voltar, é preciso entrar de novo.
- **FR-005**: A sessão MUST expirar após 7 dias sem uso.

**Loja**

- **FR-006**: O cadastro da loja MUST pedir nome, WhatsApp, e-mail e endereço (CEP, rua, número,
  bairro, cidade, UF) como obrigatórios, e aceitar logo (JPG ou PNG de até 5 MB, conferida pelo
  conteúdo), razão social, CNPJ ou CPF (válido pelos dígitos verificadores), Instagram e
  complemento como opcionais.
- **FR-007**: Minha loja MUST mostrar e permitir editar os mesmos dados, com as mesmas regras.
- **FR-008**: O nome e a logo da loja MUST aparecer no menu de todas as telas internas.

**Separação entre lojas**

- **FR-009**: Toda peça, foto, cliente e aluguel MUST pertencer a exatamente uma loja, definida
  quando é criado, e nunca mudar de loja.
- **FR-010**: Listas, buscas, filtros, contagens, resumos, calendário, avisos e detalhes MUST
  considerar só os dados da loja de quem entrou.
- **FR-011**: Pedir um item de outra loja (pelo endereço ou diretamente) MUST ter a mesma resposta
  de um item que não existe ("não encontrado"), sem revelar que ele existe.
- **FR-012**: Um aluguel MUST ligar peça e cliente da mesma loja; o CPF de cliente MUST ser único
  dentro de cada loja, e não entre lojas.

**Roupas: detalhe, edição e exclusão**

- **FR-013**: O detalhe da peça MUST mostrar fotos, ficha, diária, caução, situação, aluguéis da
  peça e as datas de cadastro e da última alteração.
- **FR-014**: A edição MUST permitir mudar todos os dados do cadastro, com as mesmas regras, e as
  fotos: remover, escolher a capa e adicionar, até 5 no total.
- **FR-015**: Mudar diária ou caução MUST valer só para aluguéis novos; os já registrados mantêm os
  valores combinados.
- **FR-016**: Excluir uma peça MUST pedir confirmação e MUST ser recusado enquanto ela tiver aluguel
  ativo (em andamento ou atrasado) ou agendado, listando esses aluguéis.
- **FR-017**: A peça excluída MUST sair do acervo, das buscas, das contagens e da escolha de peça, e
  não pode mais ser alugada; os aluguéis devolvidos e cancelados dela continuam no histórico, com o
  nome da peça.

**Dados que já existem**

- **FR-018**: Os dados já cadastrados MUST passar para uma única loja (a primeira), ligada à conta
  Google da dona informada na instalação; nenhum dado pode ficar sem loja.
- **FR-019**: Todas as regras da especificação 001-sistema-inicial MUST continuar valendo dentro de
  cada loja.

### Non-Functional Requirements

- **NFR-001**: A separação entre lojas MUST valer mesmo diante de pedidos feitos fora das telas: não
  pode depender só de esconder botões ou links.
- **NFR-002**: O A.lug MUST NOT guardar senhas; da conta Google, só nome, e-mail, foto e o
  identificador da conta.
- **NFR-003**: Com o login, o sistema MAY ficar acessível pela internet, sempre por conexão segura.
- **NFR-004**: O CPF dos clientes continua sempre mascarado, em todas as lojas.

### Key Entities *(include if feature involves data)*

- **Conta**: quem entra no sistema, identificada pela conta Google (nome, e-mail, foto). Nesta
  versão, dona de no máximo uma loja.
- **Loja**: o ambiente de uma loja: nome, logo, razão social, CNPJ ou CPF, WhatsApp, e-mail,
  Instagram e endereço; tem uma conta dona e data de criação.
- **Peça**: como na 001, agora de uma loja, com data de cadastro, data da última alteração e, se
  excluída, a data da exclusão.
- **Foto**: imagem de uma peça (até 5, em ordem, a primeira é a capa), da mesma loja da peça.
- **Cliente**: como na 001, agora de uma loja; o CPF é único dentro da loja.
- **Aluguel**: como na 001; liga peça e cliente da mesma loja.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Em 100% das verificações com duas lojas (todas as telas, buscas e endereços), nenhuma
  loja vê, encontra ou abre dados da outra.
- **SC-002**: Uma loja nova entra com Google e conclui o cadastro da loja em menos de 3 minutos.
- **SC-003**: Uma correção numa peça aparece no acervo assim que é salva, em menos de 1 minuto do
  começo ao fim.
- **SC-004**: Nenhuma peça com aluguel ativo ou agendado é excluída.
- **SC-005**: Depois da migração, 100% das peças, fotos, clientes e aluguéis que já existiam
  aparecem na primeira loja, sem perda.
- **SC-006**: Nenhuma senha é guardada pelo A.lug.

## Assumptions

- Uma conta Google entra em uma loja; equipe (mais de uma conta por loja) e uma conta com várias
  lojas ficam para uma próxima versão.
- A loja que já usa o sistema vira a primeira loja; a conta Google da dona é informada na
  instalação da nova versão.
- Excluir uma peça a tira do acervo, mas o registro continua guardado para o histórico de
  aluguéis; não há "desfazer exclusão" nesta versão.
- Excluir a loja ou a conta, e exportar os dados, ficam fora desta versão.
- O princípio V da constituição (API só no próprio computador enquanto não houver login) precisa de
  emenda para permitir o acesso pela internet com login.
- As telas e os textos seguem o canva do projeto e o design system A.lug.