-- Fotos das peças. Ficam no próprio banco, junto da peça: até 5 por peça, na ordem em que foram enviadas.
-- A foto de ordem 1 é a capa no acervo.

CREATE TABLE pecas_fotos (
  id            integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  peca_id       integer NOT NULL REFERENCES pecas (id) ON DELETE CASCADE,
  ordem         smallint NOT NULL CHECK (ordem BETWEEN 1 AND 5),
  tipo          text NOT NULL CHECK (tipo IN ('image/jpeg', 'image/png')),
  conteudo      bytea NOT NULL,
  tamanho_bytes integer NOT NULL CHECK (tamanho_bytes > 0),
  criado_em     timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT pecas_fotos_ordem_unica UNIQUE (peca_id, ordem)
);
