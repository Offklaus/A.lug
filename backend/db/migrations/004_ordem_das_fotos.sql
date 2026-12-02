-- Editar as fotos de uma peça troca a ordem de várias de uma vez. A chave única (peca_id, ordem)
-- passa a ser conferida no fim de cada comando: assim um UPDATE que troca as posições não esbarra
-- numa posição que outra foto ainda ocupa no meio do comando. Continua impossível terminar um
-- comando com duas fotos na mesma posição.
ALTER TABLE pecas_fotos
  DROP CONSTRAINT pecas_fotos_ordem_unica,
  ADD CONSTRAINT pecas_fotos_ordem_unica UNIQUE (peca_id, ordem) DEFERRABLE INITIALLY IMMEDIATE;