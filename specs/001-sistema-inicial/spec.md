# Feature Specification: Sistema A.lug — aluguel de roupas

**Feature Branch**: `feat/sistema-inicial`

**Created**: 2026-11-30

**Status**: Draft (especificação retroativa: descreve o sistema já implementado)

**Input**: User description: "Sistema A.lug, já implementado, especificado a partir do comportamento atual (código, CLAUDE.md, migrações e testes). Loja que aluga roupas: acervo de peças, clientes e aluguéis; uma peça não pode ser alugada num período em que já está alugada. Histórias: US1 (P1) alugar uma peça sem conflito de datas, com calendário que mostra o estado de cada dia, valor e conflito antes de confirmar; US2 (P1) cadastrar roupa no acervo com até 5 fotos; US3 (P2) cadastrar e consultar clientes, com CPF sempre mascarado; US4 (P2) acompanhar aluguéis: registrar devolução, cancelar e ver atrasados; US5 (P3) ver o acervo com situação de cada peça, filtros e busca. Requisitos FR-01 a FR-18 e não funcionais (concorrência, transação, API só local, fuso de São Paulo), entidades Peça, Foto, Cliente e Aluguel, critérios de sucesso."

## User Scenarios & Testing *(mandatory)*

Quem usa o sistema é a atendente da loja. As histórias estão em ordem de importância; cada uma
pode ser testada sozinha.

### User Story 1 - Alugar uma peça sem conflito de datas (Priority: P1)

A atendente escolhe a peça, o cliente e o período num calendário. O calendário mostra, para cada
dia do mês, se ele está livre, já alugado, escolhido, em conflito ou se já passou. Antes de
confirmar, ela vê o valor total, a caução e, se houver, a mensagem de conflito dizendo quais dias
estão ocupados. A confirmação só é liberada quando o pedido está completo e sem conflito.

**Why this priority**: é a regra central da loja: dois clientes nunca podem ficar com a mesma
peça nos mesmos dias. Sem isso o sistema não tem razão de existir.

**Independent Test**: com uma peça e um cliente cadastrados e um aluguel ativo da peça de 12/12 a
15/12, pedir a mesma peça de 14/12 a 16/12 deve ser recusado com a mensagem dos dias ocupados; pedir
de 20/12 a 21/12 deve registrar o aluguel com o valor de 2 diárias.

**Acceptance Scenarios**:

1. **Dado** um aluguel ativo da peça de 12/12 a 15/12, **Quando** a atendente escolhe 14/12 a
   16/12, **Então** os dias 14 e 15 aparecem em conflito, a mensagem diz "Essa peça já está alugada
   de 12/12 a 15/12. Escolha um período que não passe por esses dias." e a confirmação fica
   bloqueada.
2. **Dado** a peça livre de 20/12 a 21/12, com diária de R$ 180,00, **Quando** a atendente escolhe
   esse período, **Então** o resumo mostra R$ 360,00 e a confirmação fica liberada.
3. **Dado** o calendário aberto, **Quando** a atendente toca num dia e depois num dia igual ou
   posterior, **Então** o primeiro vira a retirada e o segundo a devolução; tocar num dia anterior
   à retirada recomeça a escolha.
4. **Dado** um dia que já passou, **Quando** a atendente olha o calendário, **Então** esse dia não
   pode ser escolhido e não é possível voltar para um mês anterior ao atual.
5. **Dado** dois pedidos feitos ao mesmo tempo para a mesma peça e dias em comum, **Quando** os
   dois são confirmados, **Então** só um aluguel é registrado e o outro recebe a mensagem de
   conflito.
6. **Dado** uma peça com devolução atrasada, **Quando** a atendente tenta alugá-la para qualquer
   período (hoje, amanhã ou meses depois), **Então** o pedido é recusado com "Essa peça ainda não
   voltou do aluguel que terminava em 26/11. Registre a devolução para liberar novos aluguéis.",
   todos os dias aparecem ocupados no calendário e a confirmação fica bloqueada.
7. **Dado** essa mesma peça, **Quando** a devolução do aluguel atrasado é registrada, **Então** ela
   volta a aceitar aluguéis nos dias livres.

---

### User Story 2 - Cadastrar roupa com fotos no acervo (Priority: P1)

A atendente cadastra uma peça com nome, categoria, ocasião, tamanho, cor, tecido, características,
cuidados, valor da diária, caução e até 5 fotos. A primeira foto vira a capa da peça no acervo.

**Why this priority**: sem peças cadastradas não há o que alugar; junto com a história 1, forma o
núcleo mínimo do sistema.

**Independent Test**: cadastrar uma peça com nome, categoria, tamanho e diária e ver a peça no
acervo como Disponível; repetir com o nome em branco e ver o campo apontado, sem nada gravado.

**Acceptance Scenarios**:

1. **Dado** o formulário com nome, categoria, tamanho e diária válidos, **Quando** a atendente
   salva, **Então** a peça entra no acervo como Disponível e aparece "Roupa cadastrada. Ela já
   aparece no acervo como Disponível."
2. **Dado** o nome em branco, **Quando** a atendente salva, **Então** o sistema aponta o campo a
   corrigir, junto com os demais erros do formulário, e não grava nada.
3. **Dado** duas fotos JPG ou PNG, **Quando** a atendente salva, **Então** a primeira foto aparece
   como capa da peça no acervo.
4. **Dado** um arquivo que não é imagem, mais de 5 fotos ou uma foto acima de 5 MB, **Quando** a
   atendente salva, **Então** o cadastro é recusado com a explicação no campo de fotos e nada é
   gravado.
5. **Dado** um cadastro sendo salvo, **Quando** a atendente tenta mudar algum campo ou soltar uma
   foto nova, **Então** nada muda até o salvamento terminar.

---

### User Story 3 - Cadastrar e consultar clientes (Priority: P2)

A atendente cadastra clientes (nome, telefone, CPF, e-mail e medidas) e consulta a lista, com a
situação de cada um, e o detalhe, com medidas e histórico de aluguéis.

**Why this priority**: todo aluguel precisa de um cliente, mas o cadastro pode começar mínimo
(nome e telefone) e ser completado depois.

**Independent Test**: cadastrar um cliente com nome, telefone e CPF e ver na lista o CPF
mascarado; tentar cadastrar outro cliente com o mesmo CPF e ver a recusa.

**Acceptance Scenarios**:

1. **Dado** nome e telefone preenchidos, **Quando** a atendente salva, **Então** o cliente aparece
   na lista e, se tiver CPF, ele aparece mascarado (por exemplo, •••.444.777-••).
2. **Dado** um CPF já cadastrado, **Quando** a atendente salva outro cliente com ele, **Então** o
   cadastro é recusado com "Já existe um cliente com esse CPF."
3. **Dado** um CPF com dígitos verificadores errados, um e-mail ou medidas inválidos, **Quando** a
   atendente salva, **Então** cada campo errado é apontado.
4. **Dado** a lista de clientes, **Quando** a atendente busca por nome (com ou sem acento), por um
   trecho do telefone ou pelo CPF completo, **Então** o cliente aparece; um trecho do CPF não
   encontra ninguém.
5. **Dado** um cliente com aluguéis, **Quando** a atendente abre o detalhe, **Então** vê as
   medidas, o histórico e a situação pelo aluguel mais urgente (atrasado, com peça em mãos,
   agendado ou sem aluguel ativo).

---

### User Story 4 - Acompanhar aluguéis: devolução, cancelamento e atrasos (Priority: P2)

A atendente vê todos os aluguéis com a situação de cada um, é avisada das devoluções atrasadas,
registra devoluções e cancela aluguéis que ainda não começaram.

**Why this priority**: mantém a agenda das peças correta no dia a dia; sem devoluções e
cancelamentos, os dias ocupados nunca seriam liberados.

**Independent Test**: com um aluguel agendado para o futuro, tentar registrar a devolução deve ser
recusado; cancelá-lo deve funcionar e liberar os mesmos dias para um novo aluguel.

**Acceptance Scenarios**:

1. **Dado** aluguéis em várias situações, **Quando** a atendente abre a lista, **Então** os
   atrasados aparecem primeiro e os devolvidos por último, com o aviso "N devoluções atrasadas"
   listando peça, cliente e data prevista de cada uma.
2. **Dado** um aluguel que ainda não foi retirado, **Quando** a atendente tenta registrar a
   devolução, **Então** a ação é recusada.
3. **Dado** um aluguel ainda não retirado, **Quando** a atendente cancela e confirma o
   cancelamento, **Então** ele fica cancelado e os dias voltam a ficar livres para outro aluguel.
4. **Dado** os filtros por situação, **Quando** a atendente escolhe um, **Então** a lista mostra
   só aquela situação, com a quantidade em cada filtro; um filtro desconhecido mostra todos.
5. **Dado** uma busca sem resultado, **Quando** a lista fica vazia, **Então** aparece um texto
   explicando o motivo e o que fazer.

---

### User Story 5 - Ver o acervo com situação, filtros e busca (Priority: P3)

A atendente vê todas as peças, cada uma com foto, nome, tamanho, diária e situação, e filtra por
Disponíveis ou Alugadas ou busca pelo nome.

**Why this priority**: facilita o atendimento, mas o aluguel funciona mesmo sem a vitrine do
acervo.

**Independent Test**: com uma peça disponível e outra com devolução atrasada, o filtro Alugadas
deve mostrar só a atrasada, e a busca por parte do nome deve achar a peça certa.

**Acceptance Scenarios**:

1. **Dado** o acervo, **Quando** a atendente o abre, **Então** cada peça mostra a capa (ou o
   cabide com "Sem foto"), o nome, o tamanho, a diária e a situação: Disponível, "Alugada até
   01/12" ou "Devolução atrasada desde 26/11".
2. **Dado** os filtros Todas, Disponíveis e Alugadas, **Quando** a atendente escolhe Alugadas,
   **Então** aparecem também as peças com devolução atrasada.
3. **Dado** uma peça alugada dentro do prazo, **Quando** a atendente escolhe alugá-la, **Então**
   pode reservar dias livres depois da devolução prevista; uma peça com devolução atrasada não
   mostra a opção Alugar e não pode ser escolhida no novo aluguel.
4. **Dado** um acervo sem peças, uma busca sem resultado ou uma situação sem peças, **Quando** a
   lista fica vazia, **Então** o texto diz qual é o caso.

---

### User Story 6 - Escolher modo claro ou escuro (Priority: P3)

A atendente troca a aparência das telas entre o modo claro (fundo branco, como no canva do
projeto) e o modo escuro, por um botão no menu.

**Why this priority**: conforto visual; o sistema funciona igual nos dois modos.

**Independent Test**: em qualquer tela, ligar o modo escuro pelo menu, recarregar a página e ver
que ele continua; desligar e ver o modo claro.

**Acceptance Scenarios**:

1. **Dado** o modo claro, **Quando** a atendente liga "Modo escuro" no menu, **Então** todas as
   telas passam para as cores escuras na hora.
2. **Dado** uma escolha feita, **Quando** a página é recarregada ou aberta de novo neste
   computador, **Então** a escolha continua valendo, sem mostrar o outro modo antes.
3. **Dado** que nenhuma escolha foi feita, **Quando** a atendente abre o sistema, **Então** ele
   segue o modo claro ou escuro do sistema operacional.

---

### Edge Cases

- Retirada e devolução no mesmo dia: vale como 1 diária.
- Aluguel com mais de 30 dias: recusado com "Um aluguel pode durar no máximo 30 dias."
- Retirada num dia que já passou: recusada.
- Peça atrasada: fica bloqueada para qualquer aluguel novo, em qualquer data, até a devolução ser
  registrada. Aluguéis futuros marcados antes do atraso continuam registrados.
- Aluguéis devolvidos ou cancelados: não ocupam a peça.
- Endereço com filtro inexistente ou repetido: a lista mostra todos, com Todos marcado.
- Peça, cliente ou aluguel inexistente (inclusive com número fora do limite): "não encontrado".
- Sistema fora do ar: a tela mostra o aviso com Tentar de novo, sem ficar carregando para sempre.
- Virada do dia: "hoje" é a data de São Paulo, mesmo que o servidor esteja em outro fuso.

## Requirements *(mandatory)*

### Functional Requirements

**Aluguéis**

- **FR-001**: O sistema MUST impedir que uma peça seja alugada em dias em que já tem um aluguel
  ativo; os dias de retirada e de devolução contam como ocupados.
- **FR-002**: O sistema MUST aceitar só períodos em que a devolução não é antes da retirada, a
  retirada não é num dia que já passou e a duração é de no máximo 30 dias.
- **FR-003**: O sistema MUST calcular o valor total como diária × número de dias e guardar a
  diária e o valor do momento do aluguel.
- **FR-004**: O sistema MUST bloquear qualquer aluguel novo de uma peça com devolução atrasada, em
  qualquer período, até que a devolução seja registrada, e MUST NOT oferecer a ação Alugar para
  essa peça.
- **FR-005**: O sistema MUST permitir registrar a devolução só depois da retirada.
- **FR-006**: O sistema MUST permitir cancelar só antes da retirada, com uma segunda confirmação,
  e liberar os dias do aluguel cancelado.
- **FR-007**: O sistema MUST listar os aluguéis com os atrasados primeiro e os devolvidos por
  último, avisar das devoluções atrasadas e oferecer filtros por situação e busca por peça ou
  cliente.

**Novo aluguel (calendário)**

- **FR-008**: O sistema MUST mostrar, para cada dia do mês, se ele está livre, já alugado,
  escolhido, em conflito ou se já passou, e listar os aluguéis da peça naquele mês.
- **FR-009**: O sistema MUST mostrar o valor, a caução e o conflito antes da confirmação, sem
  registrar nada.
- **FR-010**: O sistema MUST liberar a confirmação só quando peça, cliente e período estão
  escolhidos e não há conflito, e dizer o que falta enquanto não está liberada.
- **FR-011**: O sistema MUST NOT mostrar um mês que já passou no calendário.

**Acervo**

- **FR-012**: O sistema MUST cadastrar peças com nome (até 120 caracteres), categoria, tamanho de
  PP a GG, diária maior que zero e caução maior ou igual a zero (em branco vale zero); ocasião, cor,
  tecido, características (no máximo 20) e cuidados são opcionais.
- **FR-013**: O sistema MUST aceitar até 5 fotos por peça, só JPG ou PNG de até 5 MB cada,
  conferidas pelo conteúdo do arquivo, e usar a primeira como capa.
- **FR-014**: O sistema MUST mostrar a situação de cada peça: Disponível, Alugada (com a data de
  devolução) ou Devolução atrasada (com a data prevista).
- **FR-015**: O sistema MUST oferecer os filtros Todas, Disponíveis e Alugadas (incluindo as
  atrasadas), com a quantidade em cada um, e a busca pelo nome.

**Clientes**

- **FR-016**: O sistema MUST cadastrar clientes com nome (até 120 caracteres) e telefone
  obrigatórios; CPF opcional,
  válido e único; e-mail e medidas (busto, cintura, quadril, altura) opcionais e validados.
- **FR-017**: O sistema MUST NOT mostrar nem devolver o CPF inteiro, só mascarado, e MUST aceitar a
  busca por CPF só com os 11 dígitos.
- **FR-018**: O sistema MUST mostrar a situação do cliente pelo aluguel mais urgente e o histórico
  de aluguéis dele.

**Aparência**

- **FR-019**: O sistema MUST oferecer no menu a troca entre modo claro e modo escuro, valendo para
  todas as telas e guardada neste computador; sem escolha guardada, MUST seguir o modo do sistema
  operacional.

### Non-Functional Requirements

- **NFR-001**: Com pedidos simultâneos para a mesma peça e dias em comum, só um aluguel MUST ser
  registrado.
- **NFR-002**: Uma gravação que falha no meio MUST NOT deixar dados pela metade; a mensagem
  mostrada MUST corresponder à causa real, e o sistema MUST continuar atendendo os pedidos
  seguintes.
- **NFR-003**: Enquanto não houver login, o sistema MUST aceitar acesso só do próprio computador
  da loja.
- **NFR-004**: "Hoje" MUST ser sempre a data de São Paulo, inclusive nos dados de exemplo.
- **NFR-005**: Todo valor, situação, texto derivado e ação liberada MUST ser decidido num único
  lugar e chegar pronto às telas, que só os mostram.
- **NFR-006**: Textos MUST estar em português do Brasil; datas no formato 12/12/2026 e valores em
  reais (R$ 180,00).

### Key Entities *(include if feature involves data)*

- **Peça**: uma roupa do acervo. Tem nome, categoria, ocasião, tamanho (PP a GG), cor, tecido,
  características, cuidados, valor da diária e caução. A situação (Disponível, Alugada, Devolução
  atrasada) é calculada a partir dos aluguéis ativos e da data de hoje; com Devolução atrasada, a
  peça não aceita aluguel novo até voltar.
- **Foto**: imagem de uma peça, de 1 a 5 por peça, em ordem; a primeira é a capa. JPG ou PNG, até
  5 MB.
- **Cliente**: pessoa que aluga. Tem nome e telefone (obrigatórios), CPF (opcional, único, sempre
  mostrado mascarado), e-mail, medidas e a data de cadastro ("cliente desde"). A situação vem do
  aluguel mais urgente.
- **Aluguel**: liga uma peça a um cliente num período (retirada e devolução, ambas incluídas),
  com a diária, o valor total e a caução do momento. Guarda o estado ativo, devolvido ou cancelado
  e a data real da devolução. A situação mostrada (agendado, em andamento, atrasado, devolvido,
  cancelado) é calculada pela data de hoje. Uma peça tem vários aluguéis, nunca dois ativos com
  dia em comum; um cliente tem vários aluguéis.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Em 100% das tentativas, inclusive com pedidos simultâneos, nenhuma peça fica com dois
  aluguéis ativos que tenham um dia em comum.
- **SC-002**: A atendente registra um aluguel (escolher peça, cliente e período e confirmar) em
  menos de 2 minutos, sem consultar outra tela para saber se os dias estão livres.
- **SC-003**: Em 100% dos casos de conflito, a mensagem diz quais dias estão ocupados antes da
  confirmação.
- **SC-004**: Nenhuma tela mostra o CPF inteiro de um cliente.
- **SC-005**: Todo cenário de aceite desta especificação tem uma verificação automatizada, e todas
  passam antes de cada entrega.
- **SC-006**: Valores, situações e textos mostrados nas telas coincidem em 100% dos casos com os
  calculados pelo sistema; nenhuma tela faz conta própria.

## Assumptions

- Quem usa é a equipe da loja, num computador da própria loja; login, perfis de acesso e uso por
  clientes estão fora desta versão.
- Pagamentos, cobrança e devolução da caução, multa por atraso e mensagens ao cliente estão fora
  do escopo; a caução é só registrada.
- Edição e exclusão de peças e clientes estão fora desta versão; peças e clientes só são
  cadastrados e consultados.
- Um aluguel dura de 1 a 30 dias, e o valor é sempre diária × dias, sem descontos.
- A loja opera no fuso de São Paulo; datas são dias inteiros, sem horário de retirada ou
  devolução.
- Esta especificação foi escrita depois da implementação, a partir do comportamento atual e dos
  testes; mudanças futuras devem atualizá-la antes do código.
