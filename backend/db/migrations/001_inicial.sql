-- Estrutura inicial do A.lug: peças, clientes e aluguéis.

-- Necessária para a constraint que impede períodos sobrepostos (peca_id WITH =).
CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE TABLE pecas (
  id                    integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  nome                  text NOT NULL CHECK (char_length(nome) BETWEEN 1 AND 120),
  categoria             text NOT NULL,
  ocasiao               text,
  tamanho               text NOT NULL CHECK (tamanho IN ('PP', 'P', 'M', 'G', 'GG')),
  cor                   text,
  tecido                text,
  caracteristicas       text[] NOT NULL DEFAULT '{}',
  cuidados              text,
  valor_diaria_centavos integer NOT NULL CHECK (valor_diaria_centavos > 0),
  caucao_centavos       integer NOT NULL DEFAULT 0 CHECK (caucao_centavos >= 0),
  criado_em             timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE clientes (
  id          integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  nome        text NOT NULL CHECK (char_length(nome) BETWEEN 1 AND 120),
  cpf         char(11) UNIQUE,
  telefone    text NOT NULL,
  email       text,
  busto_cm    numeric(5, 1),
  cintura_cm  numeric(5, 1),
  quadril_cm  numeric(5, 1),
  altura_m    numeric(3, 2),
  criado_em   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE alugueis (
  id                    integer GENERATED ALWAYS AS IDENTITY (START WITH 1001) PRIMARY KEY,
  peca_id               integer NOT NULL REFERENCES pecas (id),
  cliente_id            integer NOT NULL REFERENCES clientes (id),
  data_retirada         date NOT NULL,
  data_devolucao        date NOT NULL,
  -- Valores copiados da peça no momento do aluguel: mudar o preço depois não altera aluguéis já feitos.
  valor_diaria_centavos integer NOT NULL CHECK (valor_diaria_centavos > 0),
  valor_total_centavos  integer NOT NULL CHECK (valor_total_centavos > 0),
  caucao_centavos       integer NOT NULL DEFAULT 0 CHECK (caucao_centavos >= 0),
  status                text NOT NULL DEFAULT 'ativo' CHECK (status IN ('ativo', 'devolvido', 'cancelado')),
  devolvido_em          date,
  criado_em             timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT alugueis_periodo_valido CHECK (data_devolucao >= data_retirada),
  -- A regra principal também vale dentro do banco: a mesma peça não pode ter dois aluguéis ativos com dias em comum.
  -- '[]' inclui o dia da retirada e o dia da devolução.
  CONSTRAINT alugueis_sem_sobreposicao EXCLUDE USING gist (
    peca_id WITH =,
    daterange(data_retirada, data_devolucao, '[]') WITH &&
  ) WHERE (status = 'ativo')
);

CREATE INDEX alugueis_cliente_idx ON alugueis (cliente_id);
