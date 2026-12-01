-- Várias lojas: contas (login com Google), lojas, sessões e a loja dona de cada dado.
-- Os dados que já existiam vão para a loja 1 ("Loja inicial"), que fica sem dona até alguém entrar
-- com o e-mail de EMAIL_DA_PRIMEIRA_LOJA.

-- A loja da requisição. A API a configura em cada transação (comLoja, em src/db.js). Sem ela o
-- resultado é nulo, e as políticas abaixo não deixam ver nem gravar nada (falha fechada).
-- NULLIF: depois da primeira transação da conexão, a configuração volta como '' e não como nulo.
CREATE FUNCTION loja_da_requisicao() RETURNS integer
  LANGUAGE sql STABLE
  AS $$ SELECT NULLIF(current_setting('alug.loja_id', true), '')::integer $$;

CREATE TABLE contas (
  id         integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  -- Identificador da conta no Google: não muda, mesmo se o e-mail mudar.
  google_sub text NOT NULL UNIQUE CHECK (char_length(google_sub) BETWEEN 1 AND 255),
  email      text NOT NULL CHECK (char_length(email) BETWEEN 3 AND 254),
  nome       text NOT NULL CHECK (char_length(nome) BETWEEN 1 AND 200),
  foto_url   text,
  criada_em  timestamptz NOT NULL DEFAULT now()
);

-- Os campos obrigatórios da loja (WhatsApp, e-mail e endereço) são conferidos por validarLoja:
-- a loja inicial nasce sem eles, e a dona completa em Minha loja.
CREATE TABLE lojas (
  id           integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  dona_id      integer UNIQUE REFERENCES contas (id),
  nome         text NOT NULL CHECK (char_length(nome) BETWEEN 1 AND 120),
  logo         bytea,
  logo_tipo    text CHECK (logo_tipo IN ('image/jpeg', 'image/png')),
  razao_social text CHECK (char_length(razao_social) <= 200),
  -- CPF (11 dígitos) ou CNPJ (14), só os dígitos.
  documento    text CHECK (documento ~ '^([0-9]{11}|[0-9]{14})$'),
  whatsapp     text CHECK (whatsapp ~ '^[0-9]{10,11}$'),
  email        text CHECK (char_length(email) BETWEEN 3 AND 254),
  instagram    text CHECK (char_length(instagram) <= 60),
  cep          char(8) CHECK (cep ~ '^[0-9]{8}$'),
  rua          text CHECK (char_length(rua) <= 200),
  numero       text CHECK (char_length(numero) <= 20),
  complemento  text CHECK (char_length(complemento) <= 100),
  bairro       text CHECK (char_length(bairro) <= 100),
  cidade       text CHECK (char_length(cidade) <= 100),
  uf           char(2) CHECK (uf ~ '^[A-Z]{2}$'),
  criada_em    timestamptz NOT NULL DEFAULT now(),
  alterada_em  timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT lojas_logo_com_tipo CHECK ((logo IS NULL) = (logo_tipo IS NULL)),
  -- Só a loja inicial (id 1) pode ficar sem dona.
  CONSTRAINT lojas_dona_obrigatoria CHECK (dona_id IS NOT NULL OR id = 1)
);

CREATE TABLE sessoes (
  id         integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  -- Só o hash SHA-256 do token do cookie: quem lê o banco não consegue usar a sessão.
  token_hash bytea NOT NULL UNIQUE CHECK (octet_length(token_hash) = 32),
  conta_id   integer NOT NULL REFERENCES contas (id) ON DELETE CASCADE,
  criada_em  timestamptz NOT NULL DEFAULT now(),
  ultimo_uso timestamptz NOT NULL DEFAULT now(),
  -- Último uso + 7 dias: cada pedido renova.
  expira_em  timestamptz NOT NULL
);

CREATE INDEX sessoes_conta_idx ON sessoes (conta_id);

-- Numa tabela nova, a primeira linha recebe o id 1.
INSERT INTO lojas (nome) VALUES ('Loja inicial');

-- loja_id: o que já existe vai para a loja 1; o que entrar depois recebe a loja da requisição.
ALTER TABLE pecas
  ADD COLUMN loja_id integer NOT NULL DEFAULT 1 REFERENCES lojas (id),
  ADD COLUMN alterada_em timestamptz,
  -- Exclusão lógica: a peça some do acervo, mas o histórico de aluguéis continua com ela.
  ADD COLUMN excluida_em timestamptz;
ALTER TABLE pecas ALTER COLUMN loja_id SET DEFAULT loja_da_requisicao();
ALTER TABLE pecas ADD CONSTRAINT pecas_id_loja_unica UNIQUE (id, loja_id);
CREATE INDEX pecas_loja_idx ON pecas (loja_id);

ALTER TABLE pecas_fotos ADD COLUMN loja_id integer NOT NULL DEFAULT 1;
ALTER TABLE pecas_fotos ALTER COLUMN loja_id SET DEFAULT loja_da_requisicao();
ALTER TABLE pecas_fotos
  DROP CONSTRAINT pecas_fotos_peca_id_fkey,
  ADD CONSTRAINT pecas_fotos_peca_da_loja FOREIGN KEY (peca_id, loja_id) REFERENCES pecas (id, loja_id) ON DELETE CASCADE;

ALTER TABLE clientes ADD COLUMN loja_id integer NOT NULL DEFAULT 1 REFERENCES lojas (id);
ALTER TABLE clientes ALTER COLUMN loja_id SET DEFAULT loja_da_requisicao();
-- O CPF é único dentro da loja: a mesma pessoa pode ser cliente de duas lojas.
ALTER TABLE clientes
  DROP CONSTRAINT clientes_cpf_key,
  ADD CONSTRAINT clientes_cpf_unico_na_loja UNIQUE (loja_id, cpf),
  ADD CONSTRAINT clientes_id_loja_unica UNIQUE (id, loja_id);

-- A peça e o cliente de um aluguel são da mesma loja do aluguel.
ALTER TABLE alugueis ADD COLUMN loja_id integer NOT NULL DEFAULT 1;
ALTER TABLE alugueis ALTER COLUMN loja_id SET DEFAULT loja_da_requisicao();
ALTER TABLE alugueis
  DROP CONSTRAINT alugueis_peca_id_fkey,
  DROP CONSTRAINT alugueis_cliente_id_fkey,
  ADD CONSTRAINT alugueis_peca_da_loja FOREIGN KEY (peca_id, loja_id) REFERENCES pecas (id, loja_id),
  ADD CONSTRAINT alugueis_cliente_da_loja FOREIGN KEY (cliente_id, loja_id) REFERENCES clientes (id, loja_id);
CREATE INDEX alugueis_loja_idx ON alugueis (loja_id);

-- Row Level Security: cada transação só vê e só grava linhas da loja configurada nela. FORCE faz a
-- regra valer também para o dono das tabelas (só SUPERUSER e BYPASSRLS escapam, e a API se recusa
-- a subir com eles). Migrações futuras que mexem nesses dados precisam configurar a loja.
ALTER TABLE pecas ENABLE ROW LEVEL SECURITY;
ALTER TABLE pecas FORCE ROW LEVEL SECURITY;
CREATE POLICY pecas_da_loja ON pecas
  USING (loja_id = loja_da_requisicao()) WITH CHECK (loja_id = loja_da_requisicao());

ALTER TABLE pecas_fotos ENABLE ROW LEVEL SECURITY;
ALTER TABLE pecas_fotos FORCE ROW LEVEL SECURITY;
CREATE POLICY pecas_fotos_da_loja ON pecas_fotos
  USING (loja_id = loja_da_requisicao()) WITH CHECK (loja_id = loja_da_requisicao());

ALTER TABLE clientes ENABLE ROW LEVEL SECURITY;
ALTER TABLE clientes FORCE ROW LEVEL SECURITY;
CREATE POLICY clientes_da_loja ON clientes
  USING (loja_id = loja_da_requisicao()) WITH CHECK (loja_id = loja_da_requisicao());

ALTER TABLE alugueis ENABLE ROW LEVEL SECURITY;
ALTER TABLE alugueis FORCE ROW LEVEL SECURITY;
CREATE POLICY alugueis_da_loja ON alugueis
  USING (loja_id = loja_da_requisicao()) WITH CHECK (loja_id = loja_da_requisicao());