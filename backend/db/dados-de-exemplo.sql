-- Dados de exemplo, iguais aos do canva. As datas dos aluguéis são relativas a hoje,
-- para sempre haver um atrasado, aluguéis em andamento, agendados e devolvidos.
-- Carregado por: npm run db:semear (só num banco sem peças).

INSERT INTO pecas (nome, categoria, ocasiao, tamanho, cor, tecido, caracteristicas, cuidados, valor_diaria_centavos, caucao_centavos) VALUES
  ('Vestido longo Serena', 'Vestido', 'Casamento', 'M', 'Azul serenata', 'Crepe de seda', ARRAY['Com forro', 'Bordado à mão', 'Alça regulável'], 'Lavagem a seco. Passar pelo avesso, em temperatura baixa.', 18000, 30000),
  ('Terno slim Ônix', 'Terno', 'Formatura', 'G', 'Preto', 'Lã fria', ARRAY['Com forro'], 'Lavagem a seco.', 22000, 40000),
  ('Vestido midi Aurora', 'Vestido', 'Festa', 'P', 'Rosa chá', 'Chiffon', ARRAY['Com forro', 'Zíper invisível'], 'Lavagem a seco.', 15000, 25000),
  ('Macacão Lírio', 'Macacão', 'Festa', 'M', 'Branco', 'Crepe', ARRAY['Fenda lateral'], 'Lavar à mão com água fria.', 14000, 20000),
  ('Vestido de festa Celeste', 'Vestido', 'Formatura', 'G', 'Azul celeste', 'Tule bordado', ARRAY['Com bojo', 'Bordado à mão'], 'Lavagem a seco.', 26000, 45000),
  ('Blazer de linho Areia', 'Blazer', 'Trabalho', 'M', 'Areia', 'Linho', ARRAY[]::text[], 'Passar com vapor.', 9000, 15000),
  ('Saia plissada Rosé', 'Saia', 'Festa', 'PP', 'Rosé', 'Cetim', ARRAY['Zíper invisível'], 'Lavar à mão com água fria.', 8000, 12000),
  ('Vestido curto Margarida', 'Vestido', 'Dia a dia', 'P', 'Amarelo', 'Viscose', ARRAY['Alça regulável'], 'Lavar à mão com água fria.', 12000, 18000);

-- Clientes fictícios, sem CPF.
INSERT INTO clientes (nome, telefone, email, busto_cm, cintura_cm, quadril_cm, altura_m, criado_em) VALUES
  ('Marina Albuquerque', '11987654321', 'marina.albuquerque@exemplo.com', 88, 70, 96, 1.65, '2025-03-10'),
  ('Rafael Duarte', '11998123307', 'rafael.duarte@exemplo.com', 102, 86, 100, 1.82, '2025-08-05'),
  ('Helena Castro', '21976541290', 'helena.castro@exemplo.com', 84, 66, 92, 1.60, '2024-11-20'),
  ('Beatriz Lopes', '11965438812', 'beatriz.lopes@exemplo.com', 90, 72, 98, 1.70, '2025-06-14'),
  ('Joana Prado', '11954327765', 'joana.prado@exemplo.com', 86, 68, 94, 1.63, '2025-10-02'),
  ('Clara Menezes', '31983214456', 'clara.menezes@exemplo.com', 92, 74, 100, 1.68, '2025-01-18');

INSERT INTO alugueis (peca_id, cliente_id, data_retirada, data_devolucao, valor_diaria_centavos, valor_total_centavos, caucao_centavos, status, devolvido_em)
SELECT p.id, c.id, v.retirada, v.devolucao,
       p.valor_diaria_centavos,
       p.valor_diaria_centavos * (v.devolucao - v.retirada + 1),
       p.caucao_centavos, v.status, v.devolvido_em
  FROM (VALUES
    ('Blazer de linho Areia',    'Beatriz Lopes',      CURRENT_DATE - 109, CURRENT_DATE - 107, 'devolvido', CURRENT_DATE - 107),
    ('Vestido de festa Celeste', 'Helena Castro',      CURRENT_DATE - 85,  CURRENT_DATE - 83,  'devolvido', CURRENT_DATE - 83),
    ('Vestido midi Aurora',      'Marina Albuquerque', CURRENT_DATE - 57,  CURRENT_DATE - 55,  'devolvido', CURRENT_DATE - 55),
    ('Vestido de festa Celeste', 'Clara Menezes',      CURRENT_DATE - 15,  CURRENT_DATE - 13,  'devolvido', CURRENT_DATE - 13),
    ('Macacão Lírio',            'Beatriz Lopes',      CURRENT_DATE - 6,   CURRENT_DATE - 3,   'ativo',     NULL),
    ('Terno slim Ônix',          'Rafael Duarte',      CURRENT_DATE - 3,   CURRENT_DATE,       'ativo',     NULL),
    ('Saia plissada Rosé',       'Helena Castro',      CURRENT_DATE - 1,   CURRENT_DATE + 2,   'ativo',     NULL),
    ('Vestido longo Serena',     'Joana Prado',        CURRENT_DATE + 13,  CURRENT_DATE + 16,  'ativo',     NULL),
    ('Vestido longo Serena',     'Marina Albuquerque', CURRENT_DATE + 18,  CURRENT_DATE + 20,  'ativo',     NULL),
    ('Vestido longo Serena',     'Clara Menezes',      CURRENT_DATE + 25,  CURRENT_DATE + 28,  'ativo',     NULL)
  ) AS v (peca, cliente, retirada, devolucao, status, devolvido_em)
  JOIN pecas p ON p.nome = v.peca
  JOIN clientes c ON c.nome = v.cliente
 ORDER BY v.retirada;
