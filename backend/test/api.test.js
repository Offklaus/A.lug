// Testes da API com um PostgreSQL de verdade, sempre com a sessão de uma loja.
// Só rodam com TEST_DATABASE_URL definido, e apagam esse banco a cada execução.
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';

import { comLoja } from '../src/db.js';
import { MOTIVO_PARA_PULAR, URL_DO_BANCO, chamador, criarSessaoDeTeste, prepararBanco, subirApp } from './apoio.js';

const HOJE = '2026-12-01';

describe('API com banco de dados', { skip: URL_DO_BANCO ? false : MOTIVO_PARA_PULAR }, () => {
  let pool;
  let api;
  let base;
  let sessao;
  let chamar;
  let pecaId;
  let clienteId;

  before(async () => {
    pool = await prepararBanco();
    api = await subirApp(pool, { hoje: () => HOJE });
    base = api.base;
    sessao = await criarSessaoDeTeste(pool, { nome: 'Ana Prado', loja: 'Ateliê Serena' });
    chamar = chamador(base, { cookie: sessao.cookie });
  });

  after(async () => {
    if (api) await api.fechar();
    if (pool) await pool.end();
  });

  test('sem sessão, ou com um cookie inventado, a API responde 401 e não mostra nada', async () => {
    for (const quem of [chamador(base), chamador(base, { cookie: 'alug_sessao=inventado' })]) {
      for (const caminho of ['/pecas', '/pecas/opcoes', '/clientes', '/alugueis', '/alugueis/novo', '/painel']) {
        const { status, corpo } = await quem('GET', caminho);
        assert.deepEqual([status, corpo.erro.codigo], [401, 'sem_sessao'], caminho);
      }
    }
  });

  test('a política de conteúdo só libera, além do sistema, as fontes do Google e o caminho do Google Charts', async () => {
    const { cabecalhos } = await chamar('GET', '/painel');
    const diretivas = Object.fromEntries(
      cabecalhos.get('content-security-policy').split('; ').map((diretiva) => {
        const [nome, ...origens] = diretiva.split(' ');
        return [nome, origens];
      })
    );
    assert.deepEqual(diretivas['default-src'], ["'self'"]);
    // Só /charts/ de www.gstatic.com: o domínio inteiro hospeda outras bibliotecas do Google, que abririam brecha na política.
    assert.deepEqual(diretivas['script-src'], ["'self'", 'https://www.gstatic.com/charts/']);
    assert.deepEqual(diretivas['style-src'], ["'self'", 'https://fonts.googleapis.com', 'https://www.gstatic.com/charts/']);
    assert.deepEqual(diretivas['font-src'], ['https://fonts.gstatic.com']);
    assert.deepEqual(diretivas['img-src'], ["'self'", 'blob:']);
    assert.deepEqual(diretivas['object-src'], ["'none'"]);
  });

  test('sessão expirada não vale mais', async () => {
    const outra = await criarSessaoDeTeste(pool, { loja: 'Loja que expira' });
    await pool.query("UPDATE sessoes SET expira_em = now() - interval '1 second' WHERE conta_id = $1", [outra.conta.id]);
    const { status, corpo } = await chamador(base, { cookie: outra.cookie })('GET', '/pecas');
    assert.deepEqual([status, corpo.erro.codigo], [401, 'sem_sessao']);
  });

  test('cada uso renova a sessão por mais 7 dias', async () => {
    const outra = await criarSessaoDeTeste(pool, { loja: 'Loja renovada' });
    await pool.query("UPDATE sessoes SET expira_em = now() + interval '1 day' WHERE conta_id = $1", [outra.conta.id]);
    assert.equal((await chamador(base, { cookie: outra.cookie })('GET', '/pecas')).status, 200);
    const { rows } = await pool.query("SELECT expira_em > now() + interval '6 days' AS renovada FROM sessoes WHERE conta_id = $1", [outra.conta.id]);
    assert.equal(rows[0].renovada, true);
  });

  test('pedido que muda dados sem a Origin do sistema é recusado', async () => {
    for (const origem of [null, 'https://outro-site.example']) {
      const { status, corpo } = await chamador(base, { cookie: sessao.cookie, origem })('POST', '/clientes', { nome: 'Fulana', telefone: '11987654321' });
      assert.deepEqual([status, corpo.erro.codigo], [403, 'origem_invalida'], `Origin ${origem}`);
    }
    assert.equal((await chamar('GET', '/clientes')).corpo.resumo.total, 0, 'nada foi gravado');
  });

  test('conta sem loja recebe 403 sem_loja nas telas da loja', async () => {
    const semLoja = await criarSessaoDeTeste(pool, { loja: null });
    const { status, corpo } = await chamador(base, { cookie: semLoja.cookie })('GET', '/pecas');
    assert.deepEqual([status, corpo.erro.codigo], [403, 'sem_loja']);
  });
  const alugar = (dataRetirada, dataDevolucao) => chamar('POST', '/alugueis', { pecaId, clienteId, dataRetirada, dataDevolucao });

  test('cadastra uma peça e ela entra no acervo como Disponível', async () => {
    const { status, corpo } = await chamar('POST', '/pecas', {
      nome: 'Vestido longo Serena', categoria: 'Vestido', tamanho: 'M', valorDiaria: '180,00', caucao: '300,00', caracteristicas: ['Com forro']
    });
    assert.equal(status, 201);
    assert.equal(corpo.peca.valorDiaria, 'R$ 180,00');
    pecaId = corpo.peca.id;

    const acervo = await chamar('GET', '/pecas');
    assert.equal(acervo.corpo.resumo.disponiveis, 1);
    assert.equal(acervo.corpo.pecas[0].situacao.texto, 'Disponível');
  });

  test('recusa peça sem nome e diz qual campo corrigir', async () => {
    const { status, corpo } = await chamar('POST', '/pecas', { categoria: 'Vestido', tamanho: 'M', valorDiaria: '100' });
    assert.equal(status, 422);
    assert.ok(corpo.erro.campos.nome);
  });

  test('cadastra peça com foto: a primeira vira a capa e a API serve a imagem', async () => {
    const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from('foto de teste')]);
    const { status, corpo } = await chamar('POST', '/pecas', {
      nome: 'Vestido midi Aurora', categoria: 'Vestido', tamanho: 'P', valorDiaria: '150', fotos: [{ conteudo: jpeg.toString('base64') }]
    });
    assert.equal(status, 201);
    assert.match(corpo.peca.capa, /^\/api\/pecas\/\d+\/fotos\/\d+$/);

    const imagem = await fetch(new URL(corpo.peca.capa, base), { headers: { cookie: sessao.cookie } });
    assert.equal(imagem.headers.get('content-type'), 'image/jpeg');
    assert.deepEqual(Buffer.from(await imagem.arrayBuffer()), jpeg);
  });

  test('recusa foto que não é imagem junto com os outros erros e não grava nada', async () => {
    const antes = (await chamar('GET', '/pecas')).corpo.resumo.total;
    const { status, corpo } = await chamar('POST', '/pecas', {
      nome: '', categoria: 'Vestido', tamanho: 'M', valorDiaria: '100', fotos: [{ conteudo: Buffer.from('só texto').toString('base64') }]
    });
    assert.equal(status, 422);
    assert.deepEqual(Object.keys(corpo.erro.campos).sort(), ['fotos', 'nome']);
    assert.equal((await chamar('GET', '/pecas')).corpo.resumo.total, antes);
  });

  test('cadastra cliente com o CPF escondido e não aceita CPF repetido', async () => {
    const dados = { nome: 'Marina Albuquerque', telefone: '(11) 98765-4321', cpf: '111.444.777-35', bustoCm: '88' };
    const { status, corpo } = await chamar('POST', '/clientes', dados);
    assert.equal(status, 201);
    assert.equal(corpo.cliente.cpf, '•••.444.777-••');
    assert.equal(corpo.cliente.telefone, '(11) 98765-4321');
    clienteId = corpo.cliente.id;

    const repetido = await chamar('POST', '/clientes', { ...dados, nome: 'Outra pessoa' });
    assert.equal(repetido.status, 409);
    assert.equal(repetido.corpo.erro.codigo, 'cpf_ja_cadastrado');

    // ID maior que o limite do banco: "não encontrado", não erro interno.
    const grandeDemais = await chamar('GET', '/clientes/99999999999');
    assert.deepEqual([grandeDemais.status, grandeDemais.corpo.erro.codigo], [404, 'nao_encontrado']);
    assert.equal((await chamar('GET', '/alugueis/novo?peca=99999999999')).status, 422);

    // Um trecho do CPF não encontra ninguém (revelaria os dígitos escondidos); o CPF completo encontra.
    assert.equal((await chamar('GET', '/clientes?busca=4447')).corpo.clientes.length, 0);
    assert.equal((await chamar('GET', '/clientes?busca=111.444.777-35')).corpo.clientes.length, 1);
  });

  test('aluga calculando o valor no backend', async () => {
    const { status, corpo } = await alugar('2026-12-12', '2026-12-15');
    assert.equal(status, 201);
    assert.equal(corpo.aluguel.valorTotal, 'R$ 720,00');
    assert.equal(corpo.aluguel.situacao.codigo, 'agendado');
    assert.deepEqual(corpo.aluguel.acoes, { registrarDevolucao: false, cancelar: true });
    assert.match(corpo.mensagem, /Marina Albuquerque, de 12\/12 a 15\/12/);
  });

  test('não deixa alugar a mesma peça em dias já alugados', async () => {
    for (const [inicio, fim] of [['2026-12-14', '2026-12-16'], ['2026-12-15', '2026-12-17'], ['2026-12-10', '2026-12-20']]) {
      const { status, corpo } = await alugar(inicio, fim);
      assert.equal(status, 409, `${inicio} a ${fim}`);
      assert.equal(corpo.erro.codigo, 'periodo_indisponivel');
      assert.match(corpo.erro.mensagem, /12\/12 a 15\/12/);
    }
    assert.equal((await alugar('2026-12-16', '2026-12-18')).status, 201);
  });

  test('dois pedidos ao mesmo tempo para os mesmos dias: só um passa', async () => {
    const respostas = await Promise.all([alugar('2026-12-24', '2026-12-25'), alugar('2026-12-24', '2026-12-25')]);
    assert.deepEqual(respostas.map((r) => r.status).sort(), [201, 409]);
  });

  test('simulação mostra conflito ou valor antes de confirmar', async () => {
    const ocupado = await chamar('POST', '/alugueis/simulacao', { pecaId, dataRetirada: '2026-12-13', dataDevolucao: '2026-12-13' });
    assert.equal(ocupado.status, 200);
    assert.equal(ocupado.corpo.disponivel, false);
    assert.equal(ocupado.corpo.conflitos.length, 1);

    const livre = await chamar('POST', '/alugueis/simulacao', { pecaId, dataRetirada: '2026-12-20', dataDevolucao: '2026-12-21' });
    assert.equal(livre.corpo.disponivel, true);
    assert.equal(livre.corpo.valorTotal, 'R$ 360,00');
  });

  test('tela de novo aluguel: calendário, valor, conflito e liberação do botão vêm prontos', async () => {
    const ocupado = await chamar('GET', `/alugueis/novo?peca=${pecaId}&cliente=${clienteId}&retirada=2026-12-14&devolucao=2026-12-16`);
    assert.equal(ocupado.status, 200);
    assert.equal(ocupado.corpo.calendario.titulo, 'Dezembro de 2026');
    assert.equal(ocupado.corpo.calendario.dias[11].estado, 'reservado');
    assert.equal(ocupado.corpo.calendario.dias[13].estado, 'conflito');
    assert.equal(ocupado.corpo.podeConfirmar, false);
    assert.match(ocupado.corpo.conflito.mensagem, /12\/12 a 15\/12/);

    const livre = await chamar('GET', `/alugueis/novo?peca=${pecaId}&cliente=${clienteId}&retirada=2026-12-20&devolucao=2026-12-21`);
    assert.equal(livre.corpo.podeConfirmar, true);
    assert.equal(livre.corpo.resumo.valor, 'R$ 360,00');
    assert.equal(livre.corpo.cliente.nome, 'Marina Albuquerque');
    assert.equal(livre.corpo.peca.ficha.detalhes, 'Tamanho M');

    const semPeca = await chamar('GET', '/alugueis/novo');
    assert.deepEqual([semPeca.corpo.peca, semPeca.corpo.calendario, semPeca.corpo.dica], [null, null, 'Escolha a peça.']);
  });

  test('recusa retirada num dia que já passou', async () => {
    const { status, corpo } = await alugar('2026-11-30', '2026-12-02');
    assert.equal(status, 422);
    assert.ok(corpo.erro.campos.dataRetirada);
  });

  test('filtro desconhecido ou escondido no endereço mostra todos, com Todos marcado', async () => {
    const { corpo: todos } = await chamar('GET', '/alugueis');
    assert.equal(todos.resumo.cancelado, 0, 'ainda não há cancelados, então o filtro Cancelados fica escondido');
    for (const situacao of ['qualquer', 'cancelado']) {
      const { corpo } = await chamar('GET', `/alugueis?situacao=${situacao}`);
      assert.equal(corpo.alugueis.length, todos.resumo.total, `?situacao=${situacao}`);
      assert.equal(corpo.filtros.find((f) => f.ativo).id, 'todos', `?situacao=${situacao}`);
    }
  });

  test('listas vazias trazem o texto pronto, e listas com itens não trazem', async () => {
    const nada = 'nada-com-esse-nome';
    assert.equal((await chamar('GET', `/pecas?busca=${nada}`)).corpo.vazio, 'Nenhuma peça encontrada com esse nome. Confira a grafia ou limpe a busca.');
    assert.equal((await chamar('GET', '/pecas')).corpo.vazio, null);
    assert.equal((await chamar('GET', `/alugueis?busca=${nada}`)).corpo.vazio, 'Nenhum aluguel encontrado. Confira a busca ou escolha outro filtro.');
    assert.equal((await chamar('GET', '/alugueis')).corpo.vazio, null);
    assert.equal((await chamar('GET', `/clientes?busca=${nada}`)).corpo.vazio, 'Nenhum cliente encontrado. Confira a grafia ou cadastre um cliente novo.');
    assert.equal((await chamar('GET', '/clientes')).corpo.vazio, null);
  });

  test('cancelar libera os dias e devolver só depois da retirada', async () => {
    const { corpo: lista } = await chamar('GET', '/alugueis?situacao=agendado');
    const doDia16 = lista.alugueis.find((a) => a.dataRetirada === '2026-12-16');

    const devolucao = await chamar('POST', `/alugueis/${doDia16.id}/devolucao`);
    assert.equal(devolucao.status, 409);
    assert.equal(devolucao.corpo.erro.codigo, 'aluguel_nao_iniciado');

    assert.equal((await chamar('POST', `/alugueis/${doDia16.id}/cancelamento`)).status, 200);
    assert.equal((await alugar('2026-12-16', '2026-12-18')).status, 201);
  });

  test('mostra a devolução atrasada no acervo, na lista e no cliente, e registra a devolução', async () => {
    const { rows: [atrasado] } = await comLoja(pool, sessao.loja.id, (db) => db.query(
      `INSERT INTO alugueis (peca_id, cliente_id, data_retirada, data_devolucao, valor_diaria_centavos, valor_total_centavos)
       VALUES ($1, $2, '2026-11-25', '2026-11-28', 18000, 72000) RETURNING id`,
      [pecaId, clienteId]
    ));

    const acervo = await chamar('GET', '/pecas');
    assert.equal(acervo.corpo.pecas[0].situacao.texto, 'Devolução atrasada desde 28/11');
    assert.equal(acervo.corpo.pecas[0].acoes.alugar, false, 'peça atrasada não oferece Alugar');

    // Enquanto não volta, a peça não pode ser alugada em nenhuma data: nem hoje, nem semanas depois.
    const enquantoNaoVolta = await alugar(HOJE, '2026-12-02');
    assert.equal(enquantoNaoVolta.status, 409);
    assert.match(enquantoNaoVolta.corpo.erro.mensagem, /ainda não voltou do aluguel que terminava em 28\/11/);
    const maisAdiante = await alugar('2026-12-20', '2026-12-21');
    assert.equal(maisAdiante.status, 409);
    assert.match(maisAdiante.corpo.erro.mensagem, /Registre a devolução para liberar novos aluguéis/);

    const telaDoNovoAluguel = await chamar('GET', `/alugueis/novo?peca=${pecaId}&cliente=${clienteId}`);
    assert.equal(telaDoNovoAluguel.corpo.podeConfirmar, false);
    assert.match(telaDoNovoAluguel.corpo.conflito.mensagem, /Registre a devolução/);

    const { corpo } = await chamar('GET', '/alugueis');
    assert.equal(corpo.alugueis[0].id, atrasado.id);
    assert.equal(corpo.resumo.atrasado, 1);
    assert.equal(corpo.atrasados[0].texto, 'Vestido longo Serena, com Marina Albuquerque, devia ter voltado em 28/11 (há 3 dias).');

    const cliente = await chamar('GET', `/clientes/${clienteId}`);
    assert.equal(cliente.corpo.cliente.situacao.texto, 'Devolução atrasada');

    const devolvido = await chamar('POST', `/alugueis/${atrasado.id}/devolucao`);
    assert.equal(devolvido.status, 200);
    assert.equal(devolvido.corpo.aluguel.situacao.detalhe, 'Devolvido em 01/12');
    const depoisDaDevolucao = (await chamar('GET', '/pecas')).corpo.pecas[0];
    assert.deepEqual([depoisDaDevolucao.situacao.codigo, depoisDaDevolucao.acoes.alugar], ['disponivel', true]);

    // Com a devolução registrada, a peça volta a aceitar aluguel nos dias livres.
    assert.equal((await alugar('2026-12-20', '2026-12-21')).status, 201);
  });

  test('detalhe da peça: ficha, valores, aluguéis, datas, ações e os campos para a edição', async () => {
    const { status, corpo } = await chamar('GET', `/pecas/${pecaId}`);
    assert.equal(status, 200);
    assert.equal(corpo.peca.nome, 'Vestido longo Serena');
    assert.deepEqual(corpo.detalhes, [{ rotulo: 'Categoria', valor: 'Vestido' }, { rotulo: 'Tamanho', valor: 'M' }]);
    assert.deepEqual(corpo.peca.caracteristicas, ['Com forro']);
    assert.deepEqual([corpo.peca.valorDiaria, corpo.peca.caucao], ['R$ 180,00', 'R$ 300,00']);
    assert.deepEqual([corpo.peca.acoes.alugar, corpo.peca.acoes.editar], [true, true]);
    assert.match(corpo.datas, /^Cadastrada em \d{2}\/\d{2}\/\d{4}$/);
    assert.equal(corpo.alugueisVazio, null);

    // Os aluguéis da peça, do mais novo para o mais antigo, sem os cancelados.
    assert.ok(corpo.alugueis.length > 0);
    assert.ok(corpo.alugueis.every((aluguel) => aluguel.cliente === 'Marina Albuquerque' && aluguel.situacao.codigo !== 'cancelado'));
    const retiradas = corpo.alugueis.map((aluguel) => aluguel.dataRetirada);
    assert.deepEqual(retiradas, [...retiradas].sort().reverse());

    assert.deepEqual(corpo.formulario, {
      nome: 'Vestido longo Serena', categoria: 'Vestido', ocasiao: '', tamanho: 'M', cor: '', tecido: '',
      caracteristicas: ['Com forro'], cuidados: '', valorDiaria: '180,00', caucao: '300,00'
    });
  });

  test('edita campos e fotos: muda o acervo e o detalhe, e a foto que saiu deixa de existir', async () => {
    const emBase64 = (texto, assinatura) => Buffer.concat([Buffer.from(assinatura), Buffer.from(texto)]);
    const primeira = emBase64('primeira', [0xff, 0xd8, 0xff, 0xe0]);
    const segunda = emBase64('segunda', [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const terceira = emBase64('terceira', [0xff, 0xd8, 0xff, 0xe0]);
    const { corpo: { peca } } = await chamar('POST', '/pecas', {
      nome: 'Macacão Lírio', categoria: 'Macacão', tamanho: 'M', valorDiaria: '140',
      fotos: [{ conteudo: primeira.toString('base64') }, { conteudo: segunda.toString('base64') }]
    });
    const { corpo: antes } = await chamar('GET', `/pecas/${peca.id}`);
    const [fotoUm, fotoDois] = antes.peca.fotos;

    const editada = await chamar('PUT', `/pecas/${peca.id}`, {
      ...antes.formulario, cor: 'Verde-oliva', valorDiaria: '160,00',
      fotos: [{ id: fotoDois.id }, { conteudo: terceira.toString('base64') }]
    });
    assert.deepEqual([editada.status, editada.corpo.mensagem], [200, 'Alterações salvas.']);

    const { corpo: depois } = await chamar('GET', `/pecas/${peca.id}`);
    assert.deepEqual(depois.peca.fotos.map((foto) => foto.id).slice(0, 1), [fotoDois.id], 'a segunda foto virou a capa');
    assert.equal(depois.peca.fotos.length, 2);
    assert.equal(depois.peca.capa, fotoDois.url);
    assert.ok(depois.detalhes.some((item) => item.rotulo === 'Cor' && item.valor === 'Verde-oliva'));
    assert.equal(depois.peca.valorDiaria, 'R$ 160,00');
    assert.match(depois.datas, /última alteração em \d{2}\/\d{2}\/\d{4}$/);

    const comCookie = { headers: { cookie: sessao.cookie } };
    assert.equal((await fetch(new URL(fotoUm.url, base), comCookie)).status, 404, 'a foto que saiu deixa de existir');
    const nova = await fetch(new URL(depois.peca.fotos[1].url, base), comCookie);
    assert.deepEqual(Buffer.from(await nova.arrayBuffer()), terceira);

    const noAcervo = (await chamar('GET', '/pecas?busca=lirio')).corpo.pecas[0];
    assert.deepEqual([noAcervo.ficha.resumo, noAcervo.capa], ['Tamanho M · R$ 160,00 por dia', fotoDois.url]);
  });

  test('mudar a diária vale para aluguéis novos: os já registrados mantêm o valor combinado', async () => {
    const { corpo: antes } = await chamar('GET', `/pecas/${pecaId}`);
    assert.equal((await chamar('PUT', `/pecas/${pecaId}`, { ...antes.formulario, valorDiaria: '250,00' })).status, 200);
    const daPeca = (await chamar('GET', '/alugueis')).corpo.alugueis.filter((aluguel) => aluguel.peca.id === pecaId);
    assert.ok(daPeca.length > 0);
    assert.ok(daPeca.every((aluguel) => aluguel.valorDiaria === 'R$ 180,00'));
    assert.equal((await chamar('GET', `/pecas/${pecaId}`)).corpo.peca.valorDiaria, 'R$ 250,00');
  });

  test('edição com erro volta 422 com os campos e não muda nada; id que não existe dá 404', async () => {
    const { corpo: antes } = await chamar('GET', `/pecas/${pecaId}`);
    const invalida = await chamar('PUT', `/pecas/${pecaId}`, { ...antes.formulario, nome: '', fotos: [{ id: 999999 }] });
    assert.equal(invalida.status, 422);
    assert.deepEqual(Object.keys(invalida.corpo.erro.campos).sort(), ['fotos', 'nome']);
    assert.equal(invalida.corpo.erro.campos.fotos, 'A foto 1 não é desta peça.');
    assert.equal((await chamar('GET', `/pecas/${pecaId}`)).corpo.peca.nome, 'Vestido longo Serena');
    assert.equal((await chamar('PUT', '/pecas/999999', antes.formulario)).status, 404);
  });

  test('exclui uma peça sem pendências: some do acervo, da busca e do novo aluguel, e o histórico continua com ela', async () => {
    const { corpo: { peca } } = await chamar('POST', '/pecas', { nome: 'Saia plissada Rosé', categoria: 'Saia', tamanho: 'PP', valorDiaria: '80' });
    await comLoja(pool, sessao.loja.id, (db) => db.query(
      `INSERT INTO alugueis (peca_id, cliente_id, data_retirada, data_devolucao, valor_diaria_centavos, valor_total_centavos, status, devolvido_em)
       VALUES ($1, $2, '2026-11-10', '2026-11-12', 8000, 24000, 'devolvido', '2026-11-12')`,
      [peca.id, clienteId]
    ));

    const { corpo: detalhe } = await chamar('GET', `/pecas/${peca.id}`);
    assert.deepEqual(detalhe.peca.acoes.excluir, {
      pode: true,
      titulo: 'Excluir Saia plissada Rosé?',
      texto: 'A peça sai do acervo e não pode mais ser alugada. O aluguel já devolvido continua no histórico do cliente.',
      bloqueios: []
    });

    const exclusao = await chamar('DELETE', `/pecas/${peca.id}`);
    assert.deepEqual([exclusao.status, exclusao.corpo.mensagem], [200, 'Saia plissada Rosé não aparece mais no acervo.']);

    assert.equal((await chamar('GET', '/pecas?busca=rose')).corpo.pecas.length, 0);
    assert.equal((await chamar('GET', `/pecas/${peca.id}`)).status, 404);
    assert.equal((await chamar('PUT', `/pecas/${peca.id}`, detalhe.formulario)).status, 404);
    assert.equal((await chamar('DELETE', `/pecas/${peca.id}`)).status, 404);
    assert.equal((await chamar('GET', `/alugueis/novo?peca=${peca.id}`)).status, 422);
    const simulacao = await chamar('POST', '/alugueis/simulacao', { pecaId: peca.id, dataRetirada: '2026-12-20', dataDevolucao: '2026-12-21' });
    assert.deepEqual([simulacao.status, simulacao.corpo.erro.campos], [422, { pecaId: 'Essa peça não existe.' }]);

    // O histórico do cliente e a lista de aluguéis continuam mostrando a peça.
    const cliente = await chamar('GET', `/clientes/${clienteId}`);
    assert.ok(cliente.corpo.alugueis.some((aluguel) => aluguel.peca.nome === 'Saia plissada Rosé'));
    assert.ok((await chamar('GET', '/alugueis?busca=rose')).corpo.alugueis.length > 0);
  });

  test('peça com aluguel agendado não pode ser excluída: 409 com os aluguéis que impedem', async () => {
    const { corpo: detalhe } = await chamar('GET', `/pecas/${pecaId}`);
    assert.deepEqual([detalhe.peca.acoes.excluir.pode, detalhe.peca.acoes.excluir.titulo], [false, 'Essa peça ainda não pode ser excluída']);

    const { status, corpo } = await chamar('DELETE', `/pecas/${pecaId}`);
    assert.deepEqual([status, corpo.erro.codigo], [409, 'peca_com_alugueis']);
    assert.equal(corpo.erro.mensagem, detalhe.peca.acoes.excluir.texto);
    assert.equal(corpo.erro.titulo, detalhe.peca.acoes.excluir.titulo, 'o diálogo troca o título sem buscar o detalhe de novo');
    assert.ok(corpo.erro.alugueis.length > 0);
    assert.ok(corpo.erro.alugueis.every((aluguel) => aluguel.situacao.codigo !== 'devolvido'));
    assert.equal((await chamar('GET', `/pecas/${pecaId}`)).status, 200, 'a peça continua no acervo');
  });

  test('trocar só a ordem de fotos que já existem muda a capa (a chave da ordem é conferida no fim do comando)', async () => {
    const lirio = (await chamar('GET', '/pecas?busca=lirio')).corpo.pecas[0];
    const { corpo: antes } = await chamar('GET', `/pecas/${lirio.id}`);
    const [primeira, segunda] = antes.peca.fotos;
    const trocada = await chamar('PUT', `/pecas/${lirio.id}`, { ...antes.formulario, fotos: [{ id: segunda.id }, { id: primeira.id }] });
    assert.equal(trocada.status, 200);
    const { corpo: depois } = await chamar('GET', `/pecas/${lirio.id}`);
    assert.deepEqual(depois.peca.fotos.map((foto) => foto.id), [segunda.id, primeira.id]);
    assert.equal(depois.peca.capa, segunda.url);
  });
});