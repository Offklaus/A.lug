// Rotas do acervo: /api/pecas
import { Router } from 'express';

import { transacao } from '../db.js';
import { FOTOS_POR_PECA, TAMANHO_MAXIMO_DA_FOTO, TEXTO_DAS_FOTOS, TIPOS_DE_FOTO, validarFotos } from '../regras/fotos.js';
import {
  CARACTERISTICAS_SUGERIDAS,
  CATEGORIAS,
  OCASIOES,
  TAMANHOS,
  acoesDaPeca,
  fichaDaPeca,
  filtrosDoAcervo,
  resumoDoAcervo,
  situacaoDaPeca,
  validarPeca
} from '../regras/pecas.js';
import { NaoEncontrado, dataCurta, formatarReais, idDaRota, semAcento, validarJuntos } from '../util.js';

// O cadastro leva as fotos em base64 (4/3 do tamanho original), então aceita um corpo maior que o resto da API.
export const LIMITE_DO_CADASTRO_DE_PECA = Math.ceil((FOTOS_POR_PECA * TAMANHO_MAXIMO_DA_FOTO * 4) / 3) + 1024 * 1024;

// Peças com o id da capa (a foto de ordem 1), sem trazer o conteúdo das fotos.
export const SELECT_DE_PECAS = `
  SELECT p.*, (SELECT f.id FROM pecas_fotos f WHERE f.peca_id = p.id ORDER BY f.ordem LIMIT 1) AS capa_id
    FROM pecas p`;

export function urlDaFoto(pecaId, fotoId) {
  return `/api/pecas/${pecaId}/fotos/${fotoId}`;
}

export function apresentarPeca(linha) {
  const peca = {
    id: linha.id,
    nome: linha.nome,
    categoria: linha.categoria,
    ocasiao: linha.ocasiao,
    tamanho: linha.tamanho,
    cor: linha.cor,
    tecido: linha.tecido,
    caracteristicas: linha.caracteristicas,
    cuidados: linha.cuidados,
    valorDiariaCentavos: linha.valor_diaria_centavos,
    valorDiaria: formatarReais(linha.valor_diaria_centavos),
    caucaoCentavos: linha.caucao_centavos,
    caucao: formatarReais(linha.caucao_centavos),
    capa: linha.capa_id ? urlDaFoto(linha.id, linha.capa_id) : null
  };
  return { ...peca, ficha: fichaDaPeca(peca) };
}

function paraRegra(linha) {
  return { id: linha.id, dataRetirada: linha.data_retirada, dataDevolucao: linha.data_devolucao, status: linha.status };
}

function comSituacao(peca, alugueis, dia) {
  const situacao = situacaoDaPeca(alugueis, dia);
  return { ...peca, situacao, acoes: acoesDaPeca(situacao) };
}

export function rotasDePecas({ pool, hoje }) {
  const rotas = Router();

  // ?situacao=todas|disponivel|alugada  ?busca=texto
  rotas.get('/', async (req, res) => {
    const dia = hoje();
    const [pecas, alugueis] = await Promise.all([
      pool.query(SELECT_DE_PECAS),
      pool.query("SELECT peca_id, data_retirada, data_devolucao, status FROM alugueis WHERE status = 'ativo'")
    ]);

    const porPeca = new Map();
    for (const linha of alugueis.rows) {
      const lista = porPeca.get(linha.peca_id) ?? [];
      lista.push(paraRegra(linha));
      porPeca.set(linha.peca_id, lista);
    }

    const todas = pecas.rows
      .map((linha) => comSituacao(apresentarPeca(linha), porPeca.get(linha.id) ?? [], dia))
      .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    const disponiveis = todas.filter((peca) => peca.situacao.codigo === 'disponivel').length;
    const resumo = { total: todas.length, disponiveis, alugadas: todas.length - disponiveis };

    const filtro = req.query.situacao;
    const termo = semAcento(req.query.busca);
    const lista = todas.filter((peca) => {
      let passaFiltro = true;
      if (filtro === 'disponivel') passaFiltro = peca.situacao.codigo === 'disponivel';
      if (filtro === 'alugada') passaFiltro = peca.situacao.codigo !== 'disponivel';
      return passaFiltro && (!termo || semAcento(peca.nome).includes(termo));
    });

    res.json({ resumo: { ...resumo, texto: resumoDoAcervo(resumo) }, filtros: filtrosDoAcervo(resumo, filtro), pecas: lista });
  });

  // Listas do formulário de cadastro: as mesmas que a validação aceita.
  rotas.get('/opcoes', (req, res) => {
    res.json({
      categorias: CATEGORIAS,
      ocasioes: OCASIOES,
      tamanhos: TAMANHOS,
      caracteristicasSugeridas: CARACTERISTICAS_SUGERIDAS,
      fotos: { maximo: FOTOS_POR_PECA, tipos: TIPOS_DE_FOTO, texto: TEXTO_DAS_FOTOS }
    });
  });

  // Peça e fotos entram juntas: ou tudo é gravado, ou nada.
  rotas.post('/', async (req, res) => {
    const corpo = req.body ?? {};
    const [peca, fotos] = validarJuntos(() => validarPeca(corpo), () => validarFotos(corpo.fotos));

    const id = await transacao(pool, async (conexao) => {
      const { rows } = await conexao.query(
        `INSERT INTO pecas (nome, categoria, ocasiao, tamanho, cor, tecido, caracteristicas, cuidados, valor_diaria_centavos, caucao_centavos)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         RETURNING id`,
        [peca.nome, peca.categoria, peca.ocasiao, peca.tamanho, peca.cor, peca.tecido, peca.caracteristicas, peca.cuidados, peca.valorDiariaCentavos, peca.caucaoCentavos]
      );
      for (const [indice, foto] of fotos.entries()) {
        await conexao.query(
          'INSERT INTO pecas_fotos (peca_id, ordem, tipo, conteudo, tamanho_bytes) VALUES ($1, $2, $3, $4, $5)',
          [rows[0].id, indice + 1, foto.tipo, foto.conteudo, foto.tamanhoBytes]
        );
      }
      return rows[0].id;
    });

    const { rows } = await pool.query(`${SELECT_DE_PECAS} WHERE p.id = $1`, [id]);
    res.status(201).json({
      mensagem: 'Roupa cadastrada. Ela já aparece no acervo como Disponível.',
      peca: comSituacao(apresentarPeca(rows[0]), [], hoje())
    });
  });

  // Peça com as fotos e as reservas ativas.
  rotas.get('/:id', async (req, res) => {
    const id = idDaRota(req.params.id, 'Peça não encontrada.');
    const { rows } = await pool.query(`${SELECT_DE_PECAS} WHERE p.id = $1`, [id]);
    if (rows.length === 0) throw new NaoEncontrado('Peça não encontrada.');

    const [{ rows: fotos }, { rows: reservas }] = await Promise.all([
      pool.query('SELECT id FROM pecas_fotos WHERE peca_id = $1 ORDER BY ordem', [id]),
      pool.query(
        `SELECT a.id, a.data_retirada, a.data_devolucao, a.status, c.nome AS cliente_nome
           FROM alugueis a JOIN clientes c ON c.id = a.cliente_id
          WHERE a.peca_id = $1 AND a.status = 'ativo'
          ORDER BY a.data_retirada`,
        [id]
      )
    ]);

    res.json({
      peca: {
        ...comSituacao(apresentarPeca(rows[0]), reservas.map(paraRegra), hoje()),
        fotos: fotos.map((foto) => ({ id: foto.id, url: urlDaFoto(id, foto.id) }))
      },
      reservas: reservas.map((linha) => ({
        id: linha.id,
        dataRetirada: linha.data_retirada,
        dataDevolucao: linha.data_devolucao,
        periodo: `${dataCurta(linha.data_retirada)} a ${dataCurta(linha.data_devolucao)}`,
        cliente: linha.cliente_nome
      }))
    });
  });

  // A imagem em si. Fotos não mudam depois de enviadas, então o navegador pode guardar.
  rotas.get('/:id/fotos/:fotoId', async (req, res) => {
    const id = idDaRota(req.params.id, 'Foto não encontrada.');
    const fotoId = idDaRota(req.params.fotoId, 'Foto não encontrada.');
    const { rows } = await pool.query('SELECT tipo, conteudo FROM pecas_fotos WHERE id = $1 AND peca_id = $2', [fotoId, id]);
    if (rows.length === 0) throw new NaoEncontrado('Foto não encontrada.');

    res.set({ 'Content-Type': rows[0].tipo, 'Cache-Control': 'private, max-age=31536000, immutable' });
    res.send(rows[0].conteudo);
  });

  return rotas;
}
