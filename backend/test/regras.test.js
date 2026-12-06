// Testes das regras de negócio. Não precisam de banco de dados.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import {
  ErroDeNegocio,
  ErroDeValidacao,
  dataComSemana,
  diaDaSemana,
  diasEntre,
  ehDataValida,
  formatarReais,
  idDaRota,
  idPositivo,
  NaoEncontrado,
  nomeDoMes,
  paraCentavos,
  somarDias,
  somarMeses
} from '../src/util.js';
import {
  acervoVazio,
  acoesDaPeca,
  alugueisDaPecaVazio,
  contagemDoAcervo,
  datasDaPeca,
  detalhesDaPeca,
  fichaDaPeca,
  filtrosDoAcervo,
  pecaPassaNoFiltro,
  podeExcluirPeca,
  resumoDoAcervo,
  textoDaPecaExcluida,
  situacaoDaPeca,
  validarPeca,
  valorParaCampo
} from '../src/regras/pecas.js';
import { FOTOS_POR_PECA, TAMANHO_MAXIMO_DA_FOTO, planejarFotos, validarFotos } from '../src/regras/fotos.js';
import {
  combinaComBusca,
  contagemDosClientes,
  cpfValido,
  formatarTelefone,
  iniciais,
  listaDeClientesVazia,
  mascararCpf,
  medidasParaExibir,
  primeiroNome,
  resumoDosClientes,
  situacaoDoCliente,
  textoDaQuantidadeDeAlugueis,
  validarCliente
} from '../src/regras/clientes.js';
import {
  acoesPermitidas,
  avisoDeAtraso,
  calcularValorTotal,
  compararAlugueis,
  contagemDosAlugueis,
  encontrarConflitos,
  filtroDosAlugueis,
  filtrosDosAlugueis,
  garantirQuePodeCancelar,
  garantirQuePodeDevolver,
  garantirSemConflito,
  listaDeAlugueisVazia,
  mensagemDeConflito,
  periodosEmConflito,
  periodosSeSobrepoem,
  planejarAluguel,
  resumoDosAlugueis,
  situacaoDoAluguel,
  tituloDosAtrasados,
  validarPeriodo
} from '../src/regras/alugueis.js';
import { mesDoCalendario, montarCalendario, proximaSelecao } from '../src/regras/calendario.js';
import { assumeLojaInicial, cnpjValido, destinoDepoisDoLogin, formularioDaLoja, textoDesde, validarLoja } from '../src/regras/lojas.js';
import { DIAS_SEM_USO_PARA_EXPIRAR, novaExpiracao, sessaoExpirada } from '../src/regras/sessao.js';
import { MESES_DO_PAINEL, montarPainel } from '../src/regras/painel.js';

function camposDoErro(fn) {
  try {
    fn();
  } catch (erro) {
    assert.ok(erro instanceof ErroDeValidacao, `esperava ErroDeValidacao, veio ${erro}`);
    return erro.detalhes.campos;
  }
  return assert.fail('esperava um erro de validação');
}

const HOJE = '2026-11-28';
const ativo = (dataRetirada, dataDevolucao) => ({ dataRetirada, dataDevolucao, status: 'ativo' });

describe('datas e dinheiro', () => {
  test('aceita só datas reais no formato AAAA-MM-DD', () => {
    assert.equal(ehDataValida('2026-12-31'), true);
    assert.equal(ehDataValida('2026-02-30'), false);
    assert.equal(ehDataValida('31/12/2026'), false);
    assert.equal(ehDataValida(undefined), false);
  });

  test('conta dias entre datas e atravessa a virada do mês', () => {
    assert.equal(diasEntre('2026-11-28', '2026-12-01'), 3);
    assert.equal(somarDias('2026-11-30', 1), '2026-12-01');
  });

  test('aceita só IDs que cabem na coluna integer do banco (1 a 2147483647)', () => {
    assert.equal(idPositivo(7), 7);
    assert.equal(idPositivo('42'), 42);
    assert.equal(idPositivo(' 1001 '), 1001);
    assert.equal(idPositivo('2147483647'), 2147483647);
    for (const invalido of ['2147483648', '99999999999', 0, '0', -3, '1.5', 1.5, 'abc', '', null, undefined, true, '1e3']) {
      assert.equal(idPositivo(invalido), null, `aceitou ${JSON.stringify(invalido)}`);
    }
    assert.equal(idDaRota('15', 'Cliente não encontrado.'), 15);
    assert.throws(() => idDaRota('99999999999', 'Cliente não encontrado.'), (erro) => erro instanceof NaoEncontrado && erro.status === 404);
  });

  test('formata centavos em reais', () => {
    assert.equal(formatarReais(18000), 'R$ 180,00');
    assert.equal(formatarReais(418005), 'R$ 4.180,05');
  });

  test('lê valores em reais digitados de jeitos diferentes', () => {
    assert.equal(paraCentavos('180,00'), 18000);
    assert.equal(paraCentavos('R$ 1.234,56'), 123456);
    assert.equal(paraCentavos('99.9'), 9990);
    assert.equal(paraCentavos(180), 18000);
    assert.equal(paraCentavos('abc'), null);
    assert.equal(paraCentavos('-5'), null);
  });
});

describe('peças', () => {
  const valida = {
    nome: '  Vestido longo Serena ',
    categoria: 'Vestido',
    ocasiao: 'Casamento',
    tamanho: 'm',
    cor: 'Azul serenata',
    tecido: 'Crepe de seda',
    caracteristicas: ['Com forro', 'com forro', ' ', 'Bordado à mão'],
    valorDiaria: '180,00',
    caucao: '300,00'
  };

  test('normaliza uma peça válida', () => {
    const peca = validarPeca(valida);
    assert.equal(peca.nome, 'Vestido longo Serena');
    assert.equal(peca.tamanho, 'M');
    assert.deepEqual(peca.caracteristicas, ['Com forro', 'Bordado à mão']);
    assert.equal(peca.valorDiariaCentavos, 18000);
    assert.equal(peca.caucaoCentavos, 30000);
  });

  test('caução em branco vira zero', () => {
    assert.equal(validarPeca({ ...valida, caucao: '' }).caucaoCentavos, 0);
  });

  test('aponta cada campo errado', () => {
    const campos = camposDoErro(() => validarPeca({ nome: '', categoria: 'Pijama', tamanho: 'XG', valorDiaria: '0' }));
    assert.deepEqual(Object.keys(campos).sort(), ['categoria', 'nome', 'tamanho', 'valorDiaria']);
  });

  test('situação: disponível, alugada ou com devolução atrasada', () => {
    assert.equal(situacaoDaPeca([], HOJE).codigo, 'disponivel');
    assert.equal(situacaoDaPeca([ativo('2026-12-12', '2026-12-15')], HOJE).codigo, 'disponivel', 'aluguel agendado não tira a peça da loja');

    const alugada = situacaoDaPeca([ativo('2026-11-26', '2026-11-29')], HOJE);
    assert.deepEqual([alugada.codigo, alugada.texto], ['alugada', 'Alugada até 29/11']);

    const atrasada = situacaoDaPeca([ativo('2026-11-23', '2026-11-26')], HOJE);
    assert.deepEqual([atrasada.codigo, atrasada.texto], ['atrasada', 'Devolução atrasada desde 26/11']);

    assert.equal(situacaoDaPeca([{ ...ativo('2026-11-23', '2026-11-26'), status: 'devolvido' }], HOJE).codigo, 'disponivel');
  });
});

describe('clientes', () => {
  test('valida CPF pelos dígitos verificadores', () => {
    assert.equal(cpfValido('111.444.777-35'), true);
    assert.equal(cpfValido('111.444.777-34'), false);
    assert.equal(cpfValido('000.000.000-00'), false);
    assert.equal(cpfValido('123'), false);
  });

  test('esconde parte do CPF e formata o telefone', () => {
    assert.equal(mascararCpf('11144477735'), '•••.444.777-••');
    assert.equal(mascararCpf(null), null);
    assert.equal(formatarTelefone('11987654321'), '(11) 98765-4321');
    assert.equal(formatarTelefone('1134567890'), '(11) 3456-7890');
  });

  test('normaliza um cliente válido', () => {
    const cliente = validarCliente({
      nome: ' Marina Albuquerque ',
      telefone: '(11) 98765-4321',
      cpf: '111.444.777-35',
      email: 'Marina@Exemplo.com',
      bustoCm: '88,5',
      alturaM: '1,65'
    });
    assert.deepEqual(cliente, {
      nome: 'Marina Albuquerque',
      telefone: '11987654321',
      cpf: '11144477735',
      email: 'marina@exemplo.com',
      bustoCm: 88.5,
      cinturaCm: null,
      quadrilCm: null,
      alturaM: 1.65
    });
  });

  test('exige nome e telefone e recusa CPF, e-mail e medidas inválidos', () => {
    const campos = camposDoErro(() => validarCliente({ nome: ' ', telefone: '123', cpf: '111.444.777-34', email: 'sem-arroba', alturaM: '3' }));
    assert.deepEqual(Object.keys(campos).sort(), ['alturaM', 'cpf', 'email', 'nome', 'telefone']);
  });

  test('mostra as medidas com unidade', () => {
    const medidas = medidasParaExibir({ bustoCm: 88.5, cinturaCm: null, quadrilCm: 96, alturaM: 1.65 });
    assert.deepEqual(medidas.map((m) => m.texto), ['88,5 cm', '—', '96 cm', '1,65 m']);
  });

  test('a situação do cliente segue o aluguel mais urgente', () => {
    assert.equal(situacaoDoCliente(['agendado', 'atrasado', 'devolvido']).texto, 'Devolução atrasada');
    assert.equal(situacaoDoCliente(['agendado', 'em_andamento']).texto, 'Com peça em mãos');
    assert.equal(situacaoDoCliente(['devolvido']).texto, 'Sem aluguel ativo');
  });
});

describe('aluguéis', () => {
  test('aceita um período válido e conta os dias com retirada e devolução', () => {
    assert.deepEqual(
      validarPeriodo({ dataRetirada: '2026-12-17', dataDevolucao: '2026-12-19' }, HOJE),
      { dataRetirada: '2026-12-17', dataDevolucao: '2026-12-19', dias: 3 }
    );
    assert.equal(validarPeriodo({ dataRetirada: HOJE, dataDevolucao: HOJE }, HOJE).dias, 1);
  });

  test('recusa devolução antes da retirada, retirada no passado e aluguel longo demais', () => {
    assert.ok(camposDoErro(() => validarPeriodo({ dataRetirada: '2026-12-19', dataDevolucao: '2026-12-17' }, HOJE)).dataDevolucao);
    assert.ok(camposDoErro(() => validarPeriodo({ dataRetirada: '2026-11-27', dataDevolucao: '2026-11-30' }, HOJE)).dataRetirada);
    assert.ok(camposDoErro(() => validarPeriodo({ dataRetirada: '2026-12-01', dataDevolucao: '2026-12-31' }, HOJE)).dataDevolucao);
    assert.ok(camposDoErro(() => validarPeriodo({ dataRetirada: '17/12/2026', dataDevolucao: '' }, HOJE)).dataRetirada);
  });

  test('dias de retirada e devolução contam como ocupados', () => {
    const reservado = ativo('2026-12-12', '2026-12-15');
    assert.equal(periodosSeSobrepoem({ dataRetirada: '2026-12-15', dataDevolucao: '2026-12-17' }, reservado), true);
    assert.equal(periodosSeSobrepoem({ dataRetirada: '2026-12-10', dataDevolucao: '2026-12-12' }, reservado), true);
    assert.equal(periodosSeSobrepoem({ dataRetirada: '2026-12-16', dataDevolucao: '2026-12-18' }, reservado), false);
  });

  test('só aluguéis ativos bloqueiam a peça', () => {
    const lista = [
      ativo('2026-12-12', '2026-12-15'),
      { ...ativo('2026-12-16', '2026-12-18'), status: 'cancelado' },
      ativo('2026-12-24', '2026-12-27')
    ];
    const conflitos = encontrarConflitos({ dataRetirada: '2026-12-14', dataDevolucao: '2026-12-25' }, lista, HOJE);
    assert.deepEqual(conflitos.map((c) => c.dataRetirada), ['2026-12-12', '2026-12-24']);
    assert.equal(
      mensagemDeConflito(conflitos),
      'Essa peça já está alugada de 12/12 a 15/12 e de 24/12 a 27/12. Escolha um período que não passe por esses dias.'
    );
  });

  test('impede alugar uma peça num período ocupado', () => {
    const ocupado = [ativo('2026-12-12', '2026-12-15')];
    assert.throws(
      () => garantirSemConflito({ dataRetirada: '2026-12-14', dataDevolucao: '2026-12-16' }, ocupado, HOJE),
      (erro) => erro instanceof ErroDeNegocio && erro.status === 409 && erro.codigo === 'periodo_indisponivel'
    );
    assert.doesNotThrow(() => garantirSemConflito({ dataRetirada: '2026-12-16', dataDevolucao: '2026-12-18' }, ocupado, HOJE));
  });

  test('peça atrasada não pode ser alugada em nenhum período até a devolução ser registrada', () => {
    const atrasado = ativo('2026-11-23', '2026-11-26'); // devia ter voltado em 26/11; hoje é 28/11
    const bloqueio = 'Essa peça ainda não voltou do aluguel que terminava em 26/11. Registre a devolução para liberar novos aluguéis.';
    const periodos = [
      { dataRetirada: '2026-11-28', dataDevolucao: '2026-11-30' }, // hoje
      { dataRetirada: '2026-11-29', dataDevolucao: '2026-11-30' }, // amanhã
      { dataRetirada: '2027-01-20', dataDevolucao: '2027-01-22' } // meses depois
    ];
    for (const periodo of periodos) {
      const conflitos = encontrarConflitos(periodo, [atrasado], HOJE);
      assert.equal(conflitos.length, 1, `retirada em ${periodo.dataRetirada}`);
      assert.equal(mensagemDeConflito(conflitos), bloqueio);
      assert.throws(() => garantirSemConflito(periodo, [atrasado], HOJE), { codigo: 'periodo_indisponivel', message: bloqueio });
    }

    // Para a tela, o período em conflito mostra a devolução prevista, não a ocupação sem fim.
    assert.deepEqual(periodosEmConflito(encontrarConflitos(periodos[2], [atrasado], HOJE)), [{ dataRetirada: '2026-11-23', dataDevolucao: '2026-11-26' }]);

    // Outros aluguéis da peça no período não mudam o recado: o que falta é a devolução.
    const comOutroAluguel = encontrarConflitos({ dataRetirada: '2026-11-28', dataDevolucao: '2026-12-01' }, [atrasado, ativo('2026-11-30', '2026-12-02')], HOJE);
    assert.equal(mensagemDeConflito(comOutroAluguel), bloqueio);

    assert.deepEqual(encontrarConflitos(periodos[1], [{ ...atrasado, status: 'devolvido' }], HOJE), [], 'depois da devolução a peça fica livre');
    assert.deepEqual(encontrarConflitos(periodos[1], [ativo('2026-11-23', '2026-11-28')], HOJE), [], 'devolução prevista para hoje ainda não é atraso');
  });

  test('valor é a diária vezes os dias', () => {
    assert.equal(calcularValorTotal(18000, 3), 54000);
  });

  test('situação do aluguel conforme o dia de hoje', () => {
    const casos = [
      [ativo('2026-12-12', '2026-12-15'), 'agendado', 'Retirada em 12/12'],
      [ativo('2026-11-26', '2026-11-29'), 'em_andamento', 'Devolve amanhã'],
      [ativo('2026-11-28', '2026-11-28'), 'em_andamento', 'Devolve hoje'],
      [ativo('2026-11-28', '2026-12-01'), 'em_andamento', 'Devolve em 01/12'],
      [ativo('2026-11-23', '2026-11-26'), 'atrasado', 'Há 2 dias'],
      [{ ...ativo('2026-11-14', '2026-11-16'), status: 'devolvido', devolvidoEm: '2026-11-16' }, 'devolvido', 'Devolvido em 16/11'],
      [{ ...ativo('2026-12-01', '2026-12-03'), status: 'cancelado' }, 'cancelado', '']
    ];
    for (const [aluguel, codigo, detalhe] of casos) {
      const situacao = situacaoDoAluguel(aluguel, HOJE);
      assert.deepEqual([situacao.codigo, situacao.detalhe], [codigo, detalhe]);
    }
  });

  test('devolução só depois da retirada e cancelamento só antes', () => {
    const agendado = ativo('2026-12-12', '2026-12-15');
    const emAndamento = ativo('2026-11-26', '2026-11-29');
    assert.deepEqual(acoesPermitidas(agendado, HOJE), { registrarDevolucao: false, cancelar: true });
    assert.deepEqual(acoesPermitidas(emAndamento, HOJE), { registrarDevolucao: true, cancelar: false });
    assert.throws(() => garantirQuePodeDevolver(agendado, HOJE), { codigo: 'aluguel_nao_iniciado' });
    assert.throws(() => garantirQuePodeCancelar(emAndamento, HOJE), { codigo: 'aluguel_iniciado' });
    assert.throws(() => garantirQuePodeDevolver({ ...emAndamento, status: 'devolvido' }, HOJE), { codigo: 'aluguel_encerrado' });
  });

  test('lista com atrasados primeiro e devolvidos por último', () => {
    const itens = [
      ['devolvido', '2026-11-14'],
      ['agendado', '2026-12-17'],
      ['atrasado', '2026-11-23'],
      ['agendado', '2026-12-12'],
      ['em_andamento', '2026-11-26']
    ].map(([codigo, dataRetirada]) => ({ situacao: { codigo }, dataRetirada }));
    assert.deepEqual(
      itens.sort(compararAlugueis).map((i) => `${i.situacao.codigo} ${i.dataRetirada}`),
      ['atrasado 2026-11-23', 'em_andamento 2026-11-26', 'agendado 2026-12-12', 'agendado 2026-12-17', 'devolvido 2026-11-14']
    );
  });

  test('resumo, aviso de atraso e filtros da lista', () => {
    const contagem = { total: 10, atrasado: 1, em_andamento: 2, agendado: 3, devolvido: 4, cancelado: 0 };
    assert.equal(resumoDosAlugueis(contagem), '10 aluguéis · 3 peças fora da loja · 3 agendados');
    assert.equal(
      resumoDosAlugueis({ total: 1, atrasado: 0, em_andamento: 1, agendado: 0, devolvido: 0, cancelado: 0 }),
      '1 aluguel · 1 peça fora da loja · nenhum agendado'
    );
    assert.equal(resumoDosAlugueis({ total: 0, atrasado: 0, em_andamento: 0, agendado: 0, devolvido: 0, cancelado: 0 }), 'Nenhum aluguel ainda');
    assert.equal(tituloDosAtrasados(1), '1 devolução atrasada');
    assert.equal(tituloDosAtrasados(2), '2 devoluções atrasadas');

    const filtros = filtrosDosAlugueis(contagem, 'atrasado');
    assert.deepEqual(
      filtros.map((f) => `${f.id} ${f.rotulo} ${f.quantidade}${f.ativo ? ' *' : ''}`),
      ['todos Todos 10', 'atrasado Atrasados 1 *', 'em_andamento Em andamento 2', 'agendado Agendados 3', 'devolvido Devolvidos 4']
    );
    assert.equal(filtrosDosAlugueis(contagem).find((f) => f.ativo).id, 'todos', 'sem filtro, Todos fica marcado');
    assert.ok(filtrosDosAlugueis({ ...contagem, cancelado: 2 }).some((f) => f.id === 'cancelado'), 'Cancelados só aparece quando existe algum');
  });

  test('o filtro do endereço só vale se for um dos que aparecem na tela; senão vale Todos', () => {
    const contagem = { total: 10, atrasado: 1, em_andamento: 2, agendado: 3, devolvido: 4, cancelado: 0 };
    assert.equal(filtroDosAlugueis(contagem, 'atrasado'), 'atrasado');
    assert.equal(filtroDosAlugueis(contagem, undefined), 'todos', 'sem filtro');
    assert.equal(filtroDosAlugueis(contagem, 'todos'), 'todos');
    assert.equal(filtroDosAlugueis(contagem, 'qualquer'), 'todos', 'filtro desconhecido');
    assert.equal(filtroDosAlugueis(contagem, 'cancelado'), 'todos', 'Cancelados escondido porque não há nenhum');
    assert.equal(filtroDosAlugueis({ ...contagem, cancelado: 2 }, 'cancelado'), 'cancelado');
    assert.equal(filtroDosAlugueis(contagem, ['atrasado', 'agendado']), 'todos', 'situacao repetida no endereço');
  });

  test('contagem por situação e o aviso de cada atraso', () => {
    assert.deepEqual(
      contagemDosAlugueis(['atrasado', 'em_andamento', 'em_andamento', 'agendado', 'devolvido', 'cancelado']),
      { total: 6, atrasado: 1, em_andamento: 2, agendado: 1, devolvido: 1, cancelado: 1 }
    );
    assert.deepEqual(contagemDosAlugueis([]), { total: 0, atrasado: 0, em_andamento: 0, agendado: 0, devolvido: 0, cancelado: 0 });
    assert.equal(
      avisoDeAtraso({ peca: 'Macacão Lírio', cliente: 'Beatriz Lopes', dataDevolucao: '2026-11-26', detalhe: 'Há 4 dias' }),
      'Macacão Lírio, com Beatriz Lopes, devia ter voltado em 26/11 (há 4 dias).'
    );
  });

  test('texto da lista de aluguéis vazia', () => {
    assert.equal(listaDeAlugueisVazia({ encontrados: 1, total: 10 }), null, 'com aluguéis na lista não há texto');
    assert.equal(listaDeAlugueisVazia({ encontrados: 0, total: 0 }), 'Nenhum aluguel ainda. Use Novo aluguel para registrar o primeiro.');
    assert.equal(listaDeAlugueisVazia({ encontrados: 0, total: 10 }), 'Nenhum aluguel encontrado. Confira a busca ou escolha outro filtro.');
  });
});

describe('datas para as telas', () => {
  test('dia da semana, nome do mês e data com a semana', () => {
    assert.equal(diaDaSemana('2026-12-01'), 2, 'terça-feira');
    assert.equal(diaDaSemana('2026-12-12'), 6, 'sábado');
    assert.equal(nomeDoMes('2026-12'), 'Dezembro de 2026');
    assert.equal(dataComSemana('2026-12-12'), 'sáb, 12/12/2026');
  });

  test('soma meses atravessando o ano', () => {
    assert.equal(somarMeses('2026-12', 1), '2027-01');
    assert.equal(somarMeses('2026-01', -1), '2025-12');
  });
});

describe('textos e ações do acervo', () => {
  test('resumo e filtros com as quantidades', () => {
    assert.equal(resumoDoAcervo({ total: 8, disponiveis: 5 }), '8 peças cadastradas · 5 disponíveis hoje');
    assert.equal(resumoDoAcervo({ total: 1, disponiveis: 1 }), '1 peça cadastrada · 1 disponível hoje');
    assert.equal(resumoDoAcervo({ total: 0, disponiveis: 0 }), 'Nenhuma peça cadastrada ainda');
    assert.deepEqual(filtrosDoAcervo({ total: 8, disponiveis: 5, alugadas: 3 }, 'alugada'), [
      { id: 'todas', rotulo: 'Todas', quantidade: 8, ativo: false },
      { id: 'disponivel', rotulo: 'Disponíveis', quantidade: 5, ativo: false },
      { id: 'alugada', rotulo: 'Alugadas', quantidade: 3, ativo: true }
    ]);
    assert.equal(filtrosDoAcervo({ total: 8, disponiveis: 5, alugadas: 3 }).find((f) => f.ativo).id, 'todas');
  });

  test('ficha da peça para o cartão e para o aluguel', () => {
    assert.deepEqual(
      fichaDaPeca({ tamanho: 'M', tecido: 'Crepe de seda', cor: 'Azul serenata', valorDiariaCentavos: 18000, caucaoCentavos: 30000 }),
      { resumo: 'Tamanho M · R$ 180,00 por dia', detalhes: 'Tamanho M · Crepe de seda · Azul serenata', precos: 'R$ 180,00 por dia · caução R$ 300,00' }
    );
    assert.deepEqual(
      fichaDaPeca({ tamanho: 'P', tecido: null, cor: null, valorDiariaCentavos: 9000, caucaoCentavos: 0 }),
      { resumo: 'Tamanho P · R$ 90,00 por dia', detalhes: 'Tamanho P', precos: 'R$ 90,00 por dia · sem caução' }
    );
  });

  test('peça disponível ou alugada no prazo pode ser alugada em dias livres; atrasada não', () => {
    for (const codigo of ['disponivel', 'alugada']) {
      assert.equal(acoesDaPeca({ codigo }).alugar, true, codigo);
    }
    assert.equal(acoesDaPeca({ codigo: 'atrasada' }).alugar, false, 'só volta a alugar depois da devolução');
  });

  test('a peça pode ser editada em qualquer situação', () => {
    for (const codigo of ['disponivel', 'alugada', 'atrasada']) {
      assert.equal(acoesDaPeca({ codigo }).editar, true, codigo);
    }
  });

  test('contagem do acervo: Alugadas inclui as atrasadas', () => {
    assert.deepEqual(contagemDoAcervo(['disponivel', 'alugada', 'atrasada', 'disponivel']), { total: 4, disponiveis: 2, alugadas: 2 });
    assert.deepEqual(contagemDoAcervo([]), { total: 0, disponiveis: 0, alugadas: 0 });
  });

  test('filtro do acervo: Alugadas mostra também as atrasadas, e filtro desconhecido mostra todas', () => {
    assert.equal(pecaPassaNoFiltro('disponivel', 'disponivel'), true);
    assert.equal(pecaPassaNoFiltro('alugada', 'disponivel'), false);
    assert.equal(pecaPassaNoFiltro('alugada', 'alugada'), true);
    assert.equal(pecaPassaNoFiltro('atrasada', 'alugada'), true);
    assert.equal(pecaPassaNoFiltro('disponivel', 'alugada'), false);
    for (const filtro of [undefined, '', 'todas', 'qualquer']) {
      assert.equal(pecaPassaNoFiltro('atrasada', filtro), true, String(filtro));
    }
  });

  test('texto do acervo vazio: nada cadastrado, busca sem resultado ou situação sem peças', () => {
    assert.equal(acervoVazio({ encontradas: 3, total: 8, busca: '' }), null, 'com peças na lista não há texto');
    assert.equal(acervoVazio({ encontradas: 0, total: 0, busca: 'serena' }), 'Nenhuma peça cadastrada ainda. Use Cadastrar roupa para começar o acervo.');
    assert.equal(acervoVazio({ encontradas: 0, total: 8, busca: 'xyz' }), 'Nenhuma peça encontrada com esse nome. Confira a grafia ou limpe a busca.');
    assert.equal(acervoVazio({ encontradas: 0, total: 8, busca: '' }), 'Nenhuma peça nessa situação agora.');
  });
});

describe('fotos das peças', () => {
  const jpeg = (bytesExtras = 10) => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(bytesExtras)]).toString('base64');
  const png = () => Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(10)]).toString('base64');

  test('aceita JPG e PNG pelo conteúdo do arquivo, na ordem enviada', () => {
    const fotos = validarFotos([{ conteudo: png() }, { tipo: 'image/png', conteudo: jpeg() }]);
    assert.deepEqual(fotos.map((f) => f.tipo), ['image/png', 'image/jpeg'], 'o tipo vem dos bytes, não do que o navegador diz');
    assert.ok(Buffer.isBuffer(fotos[0].conteudo));
    assert.equal(fotos[1].tamanhoBytes, 14);
    assert.deepEqual(validarFotos(undefined), []);
  });

  test('recusa fotos demais, arquivo que não é imagem, foto grande demais e conteúdo ilegível', () => {
    const demais = Array.from({ length: FOTOS_POR_PECA + 1 }, () => ({ conteudo: jpeg() }));
    assert.equal(camposDoErro(() => validarFotos(demais)).fotos, 'Envie no máximo 5 fotos.');
    const pdf = Buffer.from('%PDF-1.7 qualquer coisa').toString('base64');
    assert.equal(camposDoErro(() => validarFotos([{ conteudo: jpeg() }, { conteudo: pdf }])).fotos, 'A foto 2 não é JPG nem PNG.');
    assert.equal(camposDoErro(() => validarFotos([{ conteudo: jpeg(TAMANHO_MAXIMO_DA_FOTO) }])).fotos, 'A foto 1 passa de 5 MB. Escolha uma foto menor.');
    assert.equal(camposDoErro(() => validarFotos([{ conteudo: 'não é base64!' }])).fotos, 'A foto 1 não pôde ser lida. Escolha o arquivo de novo.');
  });
});

describe('textos dos clientes', () => {
  test('iniciais, primeiro nome e resumo da lista', () => {
    assert.equal(iniciais('Marina Albuquerque'), 'MA');
    assert.equal(iniciais(' ana  maria  ribeiro '), 'AR');
    assert.equal(iniciais('Joana'), 'J');
    assert.equal(primeiroNome(' Marina Albuquerque'), 'Marina');
    assert.equal(resumoDosClientes({ total: 6, comPecaEmMaos: 3 }), '6 clientes · 3 com peças em mãos');
    assert.equal(resumoDosClientes({ total: 1, comPecaEmMaos: 1 }), '1 cliente · 1 com peça em mãos');
    assert.equal(resumoDosClientes({ total: 2, comPecaEmMaos: 0 }), '2 clientes · nenhum com peça em mãos');
    assert.equal(resumoDosClientes({ total: 0, comPecaEmMaos: 0 }), 'Nenhum cliente cadastrado ainda');
  });

  test('busca de clientes: CPF só com os 11 dígitos, para não revelar os dígitos escondidos', () => {
    const cliente = { nome: 'Marina Albuquerque', telefone: '11987654321', cpf: '11144477735' };
    assert.equal(combinaComBusca(cliente, ''), true);
    assert.equal(combinaComBusca(cliente, 'marina'), true);
    assert.equal(combinaComBusca(cliente, 'Albuquérque'), true, 'sem diferença de acento');
    assert.equal(combinaComBusca(cliente, '98765'), true, 'telefone por trecho');
    assert.equal(combinaComBusca(cliente, '111.444.777-35'), true, 'CPF completo');
    assert.equal(combinaComBusca(cliente, '1444777'), false, 'trecho do CPF não serve');
    assert.equal(combinaComBusca(cliente, '444'), false);
    assert.equal(combinaComBusca({ ...cliente, cpf: null }, '11144477735'), false);
  });

  test('com peça em mãos conta quem tem aluguel em andamento ou atrasado; quantidade de aluguéis em texto', () => {
    assert.deepEqual(contagemDosClientes(['atrasado', 'em_andamento', 'agendado', 'nenhum']), { total: 4, comPecaEmMaos: 2 });
    assert.deepEqual(contagemDosClientes([]), { total: 0, comPecaEmMaos: 0 });
    assert.equal(textoDaQuantidadeDeAlugueis(0), 'nenhum aluguel');
    assert.equal(textoDaQuantidadeDeAlugueis(1), '1 aluguel');
    assert.equal(textoDaQuantidadeDeAlugueis(3), '3 aluguéis');
  });

  test('texto da lista de clientes vazia', () => {
    assert.equal(listaDeClientesVazia({ encontrados: 2, total: 6 }), null, 'com clientes na lista não há texto');
    assert.equal(listaDeClientesVazia({ encontrados: 0, total: 0 }), 'Nenhum cliente cadastrado ainda. Use Cadastrar cliente para começar.');
    assert.equal(listaDeClientesVazia({ encontrados: 0, total: 6 }), 'Nenhum cliente encontrado. Confira a grafia ou cadastre um cliente novo.');
  });
});

describe('calendário do novo aluguel', () => {
  const reservas = [
    { ...ativo('2026-12-12', '2026-12-15'), cliente: 'Joana Prado' },
    { ...ativo('2026-12-24', '2026-12-27'), cliente: 'Clara Menezes' }
  ];
  // A mesma peça, mas com um aluguel que devia ter voltado em 22/11 e ainda não voltou.
  const comAtraso = [...reservas, { ...ativo('2026-11-20', '2026-11-22'), cliente: 'Beatriz Lopes' }];

  test('o primeiro toque escolhe a retirada, o segundo a devolução, e um dia anterior recomeça', () => {
    assert.deepEqual(proximaSelecao({}, '2026-12-17'), { retirada: '2026-12-17', devolucao: null });
    assert.deepEqual(proximaSelecao({ retirada: '2026-12-17' }, '2026-12-19'), { retirada: '2026-12-17', devolucao: '2026-12-19' });
    assert.deepEqual(proximaSelecao({ retirada: '2026-12-17' }, '2026-12-17'), { retirada: '2026-12-17', devolucao: '2026-12-17' });
    assert.deepEqual(proximaSelecao({ retirada: '2026-12-17' }, '2026-12-10'), { retirada: '2026-12-10', devolucao: null });
    assert.deepEqual(proximaSelecao({ retirada: '2026-12-17', devolucao: '2026-12-19' }, '2026-12-22'), { retirada: '2026-12-22', devolucao: null });
  });

  test('monta o mês com dias livres, alugados, escolhidos e em conflito', () => {
    const calendario = montarCalendario({ mes: '2026-12', hoje: HOJE, reservas, selecao: { retirada: '2026-12-14', devolucao: '2026-12-17' } });
    assert.equal(calendario.titulo, 'Dezembro de 2026');
    assert.equal(calendario.diasVazios, 2);
    assert.equal(calendario.dias.length, 31);
    const estado = (dia) => calendario.dias[dia - 1].estado;
    assert.deepEqual([estado(11), estado(12), estado(14), estado(16), estado(24)], ['livre', 'reservado', 'conflito', 'escolhido', 'reservado']);
    assert.equal(calendario.dias[11].rotulo, '12 de dezembro, sábado, já alugado');
    assert.deepEqual(calendario.dias[19].aoTocar, { retirada: '2026-12-20', devolucao: null });
    assert.deepEqual(calendario.reservas.map((r) => r.texto), ['12/12 a 15/12 · Joana Prado', '24/12 a 27/12 · Clara Menezes']);
    assert.equal(calendario.tituloDasReservas, 'Aluguéis desta peça em dezembro');
    assert.deepEqual([calendario.anterior, calendario.proximo], ['2026-11', '2027-01']);
  });

  test('a peça atrasada aparece ocupada em todos os dias a partir de hoje, com o aviso de que ainda não voltou', () => {
    const novembro = montarCalendario({ mes: '2026-11', hoje: HOJE, reservas: comAtraso, selecao: {} });
    assert.deepEqual([novembro.dias[27].estado, novembro.dias[28].estado, novembro.dias[29].estado], ['reservado', 'reservado', 'reservado']);
    assert.deepEqual(novembro.reservas.map((r) => r.texto), ['20/11 a 22/11 · Beatriz Lopes · ainda não voltou']);

    const dezembro = montarCalendario({ mes: '2026-12', hoje: HOJE, reservas: comAtraso, selecao: { retirada: '2026-12-18', devolucao: '2026-12-20' } });
    assert.ok(dezembro.dias.every((dia) => dia.estado === 'reservado' || dia.estado === 'conflito'), 'nenhum dia livre enquanto não volta');
    assert.equal(dezembro.dias[17].estado, 'conflito');
    assert.deepEqual(dezembro.reservas.map((r) => r.texto), [
      '20/11 a 22/11 · Beatriz Lopes · ainda não voltou',
      '12/12 a 15/12 · Joana Prado',
      '24/12 a 27/12 · Clara Menezes'
    ]);
  });

  test('dias que já passaram não podem ser escolhidos e não dá para voltar antes do mês de hoje', () => {
    const calendario = montarCalendario({ mes: '2026-11', hoje: HOJE, reservas, selecao: {} });
    const dia27 = calendario.dias[26];
    assert.deepEqual([dia27.estado, dia27.selecionavel, dia27.aoTocar], ['passado', false, null]);
    assert.deepEqual([calendario.dias[27].hoje, calendario.dias[27].selecionavel], [true, true]);
    assert.equal(calendario.anterior, null);
  });

  test('mês mostrado: o pedido, ou o da retirada, ou o de hoje, e nunca um mês que já passou', () => {
    assert.equal(mesDoCalendario({ pedido: '2027-02', retirada: '2026-12-20', hoje: HOJE }), '2027-02');
    assert.equal(mesDoCalendario({ pedido: '', retirada: '2026-12-20', hoje: HOJE }), '2026-12');
    assert.equal(mesDoCalendario({ pedido: 'fevereiro', retirada: null, hoje: HOJE }), '2026-11', 'mês ilegível vira o de hoje');
    assert.equal(mesDoCalendario({ pedido: '2026-10', retirada: null, hoje: HOJE }), '2026-11', 'mês passado vira o de hoje');
    assert.equal(mesDoCalendario({ pedido: '', retirada: '2026-02-30', hoje: HOJE }), '2026-11', 'retirada inválida não conta');
  });

  test('planeja o aluguel: resumo, valor, conflito e o que falta para confirmar', () => {
    const peca = { valorDiariaCentavos: 18000, caucaoCentavos: 30000 };
    const cliente = { id: 1, nome: 'Marina Albuquerque' };
    const plano = (selecao, extra = {}) => planejarAluguel({ hoje: HOJE, peca, cliente, reservas, selecao, ...extra });

    assert.equal(plano({}, { peca: null }).dica, 'Escolha a peça.');
    assert.equal(plano({}).dica, 'Escolha o dia da retirada.');
    const soRetirada = plano({ retirada: '2026-12-17' });
    assert.deepEqual(
      [soRetirada.resumo.retirada, soRetirada.resumo.devolucao, soRetirada.resumo.valor, soRetirada.dica],
      ['qui, 17/12/2026', 'Escolha no calendário', '—', 'Agora escolha o dia da devolução.']
    );
    assert.equal(plano({ retirada: '2026-12-17', devolucao: '2026-12-19' }, { cliente: null }).dica, 'Escolha o cliente para confirmar.');

    const pronto = plano({ retirada: '2026-12-17', devolucao: '2026-12-19' });
    assert.deepEqual(pronto.resumo, {
      retirada: 'qui, 17/12/2026',
      devolucao: 'sáb, 19/12/2026',
      valorRotulo: '3 dias × R$ 180,00',
      valor: 'R$ 540,00',
      caucao: 'R$ 300,00'
    });
    assert.deepEqual([pronto.podeConfirmar, pronto.conflito, pronto.erro], [true, null, null]);
    assert.equal(pronto.dica, 'Os dias escolhidos ficam bloqueados para outros clientes.');

    const emConflito = plano({ retirada: '2026-12-14', devolucao: '2026-12-17' });
    assert.equal(emConflito.podeConfirmar, false);
    assert.match(emConflito.conflito.mensagem, /12\/12 a 15\/12/);
    assert.equal(emConflito.dica, 'Mude as datas para liberar a confirmação.');

    const longo = plano({ retirada: '2026-12-01', devolucao: '2026-12-31' });
    assert.equal(longo.erro.mensagem, 'Um aluguel pode durar no máximo 30 dias.');
    assert.equal(longo.podeConfirmar, false);
  });

  test('peça atrasada: o plano já avisa e bloqueia, antes mesmo de escolher as datas', () => {
    const peca = { valorDiariaCentavos: 18000, caucaoCentavos: 30000 };
    const cliente = { id: 1, nome: 'Marina Albuquerque' };
    const bloqueio = 'Essa peça ainda não voltou do aluguel que terminava em 22/11. Registre a devolução para liberar novos aluguéis.';

    const semDatas = planejarAluguel({ hoje: HOJE, peca, cliente, reservas: comAtraso, selecao: {} });
    assert.deepEqual(
      [semDatas.conflito?.mensagem, semDatas.dica, semDatas.podeConfirmar],
      [bloqueio, 'Registre a devolução da peça para liberar novos aluguéis.', false]
    );

    const comDatasLivres = planejarAluguel({ hoje: HOJE, peca, cliente, reservas: comAtraso, selecao: { retirada: '2026-12-18', devolucao: '2026-12-20' } });
    assert.deepEqual([comDatasLivres.conflito?.mensagem, comDatasLivres.podeConfirmar], [bloqueio, false]);
  });
});

describe('sessão', () => {
  const agora = new Date('2026-12-01T15:00:00Z');

  test('a sessão vale por 7 dias a partir do último uso', () => {
    assert.equal(DIAS_SEM_USO_PARA_EXPIRAR, 7);
    assert.equal(novaExpiracao(agora).toISOString(), '2026-12-08T15:00:00.000Z');
  });

  test('expira no instante marcado, não antes', () => {
    const sessao = { expiraEm: new Date('2026-12-08T15:00:00Z') };
    assert.equal(sessaoExpirada(sessao, new Date('2026-12-08T14:59:59Z')), false);
    assert.equal(sessaoExpirada(sessao, new Date('2026-12-08T15:00:00Z')), true);
    assert.equal(sessaoExpirada(sessao, new Date('2026-12-20T00:00:00Z')), true);
  });

  test('sessão sem data de expiração conta como expirada', () => {
    assert.equal(sessaoExpirada({}, agora), true);
    assert.equal(sessaoExpirada(null, agora), true);
  });
});

describe('destino depois do login', () => {
  test('conta sem loja vai cadastrar a loja; com loja, vai para o acervo', () => {
    const conta = { id: 1, nome: 'Ana Prado' };
    assert.equal(destinoDepoisDoLogin({ conta, loja: null }), '/nova-loja');
    assert.equal(destinoDepoisDoLogin({ conta, loja: { id: 3 } }), '/');
  });

  test('sem conta (o login falhou) volta para Entrar com o aviso de erro', () => {
    assert.equal(destinoDepoisDoLogin({ conta: null, loja: null }), '/entrar?erro=1');
  });
});

describe('cadastro da loja', () => {
  const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(10)]).toString('base64');
  const valida = {
    nome: '  Ateliê Malva ',
    razaoSocial: 'Ateliê Malva Aluguel de Roupas Ltda.',
    documento: '11.222.333/0001-81',
    whatsapp: '(11) 98765-4321',
    email: ' Contato@AtelieMalva.com.br ',
    instagram: '@ateliemalva',
    cep: '01310-100',
    rua: 'Avenida Paulista',
    numero: '1000',
    complemento: 'Sala 3',
    bairro: 'Bela Vista',
    cidade: 'São Paulo',
    uf: 'sp'
  };

  test('guarda só os dígitos do documento, do WhatsApp e do CEP, a UF maiúscula e o Instagram sem @', () => {
    assert.deepEqual(validarLoja(valida), {
      nome: 'Ateliê Malva',
      razaoSocial: 'Ateliê Malva Aluguel de Roupas Ltda.',
      documento: '11222333000181',
      whatsapp: '11987654321',
      email: 'contato@ateliemalva.com.br',
      instagram: 'ateliemalva',
      cep: '01310100',
      rua: 'Avenida Paulista',
      numero: '1000',
      complemento: 'Sala 3',
      bairro: 'Bela Vista',
      cidade: 'São Paulo',
      uf: 'SP',
      logo: null
    });
  });

  test('aponta cada campo obrigatório que falta', () => {
    const campos = camposDoErro(() => validarLoja({}));
    assert.deepEqual(Object.keys(campos).sort(), ['bairro', 'cep', 'cidade', 'email', 'nome', 'numero', 'rua', 'uf', 'whatsapp']);
    assert.equal(campos.nome, 'Informe o nome da loja.');
    assert.equal(campos.whatsapp, 'Informe o WhatsApp com DDD, por exemplo (11) 98765-4321.');
  });

  test('razão social, documento, Instagram e complemento são opcionais', () => {
    const loja = validarLoja({ ...valida, razaoSocial: ' ', documento: '', instagram: '', complemento: undefined });
    assert.deepEqual([loja.razaoSocial, loja.documento, loja.instagram, loja.complemento], [null, null, null, null]);
  });

  test('o documento pode ser CNPJ ou CPF, mas precisa passar nos dígitos verificadores', () => {
    assert.equal(cnpjValido('11.222.333/0001-81'), true);
    assert.equal(cnpjValido('11.222.333/0001-82'), false);
    assert.equal(validarLoja({ ...valida, documento: '111.444.777-35' }).documento, '11144477735');
    for (const documento of ['11.222.333/0001-82', '111.444.777-36', '00.000.000/0000-00', '123']) {
      assert.equal(camposDoErro(() => validarLoja({ ...valida, documento })).documento, 'Esse CNPJ ou CPF não é válido. Confira os números.', documento);
    }
  });

  test('confere UF, CEP, WhatsApp, e-mail, Instagram e tamanho do nome', () => {
    assert.equal(validarLoja({ ...valida, uf: ' df ' }).uf, 'DF');
    const campos = camposDoErro(() => validarLoja({
      ...valida, uf: 'XX', cep: '0131', whatsapp: '98765-4321', email: 'contato@', instagram: 'atelie malva!', nome: 'a'.repeat(121)
    }));
    assert.deepEqual(campos, {
      nome: 'Use no máximo 120 caracteres no nome.',
      whatsapp: 'Informe o WhatsApp com DDD, por exemplo (11) 98765-4321.',
      email: 'Informe um e-mail válido, por exemplo contato@sualoja.com.br.',
      instagram: 'Use só letras, números, ponto e sublinhado no Instagram, por exemplo @sualoja.',
      cep: 'Informe o CEP com 8 números, por exemplo 01310-100.',
      uf: 'Informe a UF com 2 letras, por exemplo SP.'
    });
  });

  test('a logo é opcional e segue as regras das fotos: JPG ou PNG, conferida pelos bytes', () => {
    assert.equal(validarLoja({ ...valida, logo: { conteudo: PNG } }).logo.tipo, 'image/png');
    const pdf = Buffer.from('%PDF-1.7 qualquer coisa').toString('base64');
    const campos = camposDoErro(() => validarLoja({ ...valida, nome: '', logo: { conteudo: pdf } }));
    assert.deepEqual(campos, { nome: 'Informe o nome da loja.', logo: 'A logo não é JPG nem PNG.' });
  });
});

describe('loja inicial', () => {
  test('quem entra com o e-mail da primeira loja assume a loja inicial, sem diferença de maiúsculas', () => {
    assert.equal(assumeLojaInicial({ email: 'Dona@Exemplo.com', emailDaPrimeiraLoja: ' dona@exemplo.com ' }), true);
    assert.equal(assumeLojaInicial({ email: 'outra@exemplo.com', emailDaPrimeiraLoja: 'dona@exemplo.com' }), false);
  });

  test('sem o e-mail da primeira loja configurado, ninguém assume a loja inicial', () => {
    for (const emailDaPrimeiraLoja of ['', '  ', undefined, null]) {
      assert.equal(assumeLojaInicial({ email: 'dona@exemplo.com', emailDaPrimeiraLoja }), false);
    }
    assert.equal(assumeLojaInicial({ email: '', emailDaPrimeiraLoja: '' }), false);
  });
});

describe('detalhe e edição da peça', () => {
  const peca = {
    categoria: 'Vestido', ocasiao: 'Casamento', tamanho: 'M', cor: 'Azul serenata', tecido: null,
    cuidados: 'Lavagem a seco.', caracteristicas: ['Com forro']
  };

  test('a ficha completa traz só os campos preenchidos, na ordem da tela', () => {
    assert.deepEqual(detalhesDaPeca(peca), [
      { rotulo: 'Categoria', valor: 'Vestido' },
      { rotulo: 'Ocasião', valor: 'Casamento' },
      { rotulo: 'Tamanho', valor: 'M' },
      { rotulo: 'Cor', valor: 'Azul serenata' },
      { rotulo: 'Cuidados', valor: 'Lavagem a seco.' }
    ]);
  });

  test('as datas da peça dizem quando foi cadastrada e, se foi, quando mudou', () => {
    assert.equal(datasDaPeca({ criadaEm: '2026-11-10', alteradaEm: '2026-11-28' }), 'Cadastrada em 10/11/2026 · última alteração em 28/11/2026');
    assert.equal(datasDaPeca({ criadaEm: '2026-11-10', alteradaEm: null }), 'Cadastrada em 10/11/2026');
  });

  test('os valores vão para o formulário de edição no formato que o cadastro aceita', () => {
    assert.equal(valorParaCampo(18000), '180,00');
    assert.equal(valorParaCampo(123456), '1.234,56');
    assert.equal(valorParaCampo(0), '', 'caução zero fica em branco');
  });

  test('a lista de aluguéis da peça vazia vem com o texto pronto', () => {
    assert.equal(alugueisDaPecaVazio(0), 'Esta peça ainda não foi alugada.');
    assert.equal(alugueisDaPecaVazio(2), null);
  });
});

describe('edição das fotos', () => {
  const jpeg = () => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(10)]).toString('base64');

  test('a lista final diz o que manter, em que ordem, o que apagar e o que inserir', () => {
    const plano = planejarFotos([11, 12, 13], [{ id: 13 }, { conteudo: jpeg() }, { id: '11' }]);
    assert.deepEqual(plano.manter, [{ id: 13, ordem: 1 }, { id: 11, ordem: 3 }]);
    assert.deepEqual(plano.apagar, [12]);
    assert.deepEqual(plano.inserir.map((foto) => [foto.ordem, foto.tipo]), [[2, 'image/jpeg']]);
  });

  test('sem a lista de fotos, as fotos não mudam; com a lista vazia, todas saem', () => {
    assert.equal(planejarFotos([11, 12], undefined), null);
    assert.deepEqual(planejarFotos([11, 12], []), { manter: [], apagar: [11, 12], inserir: [] });
  });

  test('recusa foto de outra peça, foto repetida, arquivo que não é imagem e mais de 5 fotos', () => {
    const pdf = Buffer.from('%PDF-1.7 qualquer coisa').toString('base64');
    assert.equal(camposDoErro(() => planejarFotos([11], [{ id: 99 }])).fotos, 'A foto 1 não é desta peça.');
    assert.equal(camposDoErro(() => planejarFotos([11], [{ id: 11 }, { id: 11 }])).fotos, 'A foto 2 repete uma foto da lista.');
    assert.equal(camposDoErro(() => planejarFotos([11], [{ id: 11 }, { conteudo: pdf }])).fotos, 'A foto 2 não é JPG nem PNG.');
    assert.equal(camposDoErro(() => planejarFotos([], Array.from({ length: 6 }, () => ({ conteudo: jpeg() })))).fotos, `Envie no máximo ${FOTOS_POR_PECA} fotos.`);
    assert.equal(camposDoErro(() => planejarFotos([11], 'não é lista')).fotos, 'Envie as fotos como uma lista.');
  });
});

describe('exclusão da peça', () => {
  const DIA = '2026-12-01';
  const aluguel = (dataRetirada, dataDevolucao, status, cliente = 'Joana Prado') => ({
    id: Number(dataRetirada.replaceAll('-', '')), dataRetirada, dataDevolucao, status, devolvidoEm: status === 'devolvido' ? dataDevolucao : null, cliente
  });
  const devolvido = (inicio, fim) => aluguel(inicio, fim, 'devolvido');

  test('sem aluguel ativo nem agendado, pode excluir; os devolvidos continuam no histórico', () => {
    const resposta = podeExcluirPeca({
      nome: 'Vestido longo Serena',
      alugueis: [devolvido('2026-11-10', '2026-11-12'), devolvido('2026-10-02', '2026-10-04'), aluguel('2026-12-20', '2026-12-22', 'cancelado')]
    }, DIA);
    assert.deepEqual(resposta, {
      pode: true,
      titulo: 'Excluir Vestido longo Serena?',
      texto: 'A peça sai do acervo e não pode mais ser alugada. Os 2 aluguéis já devolvidos continuam no histórico dos clientes.',
      bloqueios: []
    });
    assert.equal(
      podeExcluirPeca({ nome: 'Saia Rosé', alugueis: [devolvido('2026-11-10', '2026-11-12')] }, DIA).texto,
      'A peça sai do acervo e não pode mais ser alugada. O aluguel já devolvido continua no histórico do cliente.'
    );
    assert.equal(podeExcluirPeca({ nome: 'Saia Rosé', alugueis: [] }, DIA).texto, 'A peça sai do acervo e não pode mais ser alugada.');
  });

  test('aluguel agendado, em andamento ou atrasado impede a exclusão e aparece no motivo', () => {
    const agendado = podeExcluirPeca({ nome: 'Vestido longo Serena', alugueis: [aluguel('2026-12-13', '2026-12-16', 'ativo'), devolvido('2026-11-10', '2026-11-12')] }, DIA);
    assert.equal(agendado.pode, false);
    assert.equal(agendado.titulo, 'Essa peça ainda não pode ser excluída');
    assert.equal(agendado.texto, 'Ela tem 1 aluguel agendado: 13/12 a 16/12 · Joana Prado. Cancele ou conclua os aluguéis ativos e agendados antes de excluir.');
    assert.deepEqual(agendado.bloqueios.map((b) => [b.periodo, b.cliente, b.situacao.codigo]), [['13/12 a 16/12', 'Joana Prado', 'agendado']]);

    assert.match(podeExcluirPeca({ nome: 'X', alugueis: [aluguel('2026-11-28', '2026-12-03', 'ativo')] }, DIA).texto, /^Ela tem 1 aluguel em andamento: 28\/11 a 03\/12/);
    assert.match(podeExcluirPeca({ nome: 'X', alugueis: [aluguel('2026-11-20', '2026-11-25', 'ativo')] }, DIA).texto, /^Ela tem 1 aluguel atrasado: 20\/11 a 25\/11/);

    const varios = podeExcluirPeca({
      nome: 'X',
      alugueis: [aluguel('2026-12-13', '2026-12-16', 'ativo', 'Clara Menezes'), aluguel('2026-11-28', '2026-12-03', 'ativo')]
    }, DIA);
    assert.equal(varios.texto, 'Ela tem 2 aluguéis ativos ou agendados: 28/11 a 03/12 · Joana Prado; 13/12 a 16/12 · Clara Menezes. Cancele ou conclua os aluguéis ativos e agendados antes de excluir.');
  });

  test('depois de excluída, a mensagem diz que a peça saiu do acervo', () => {
    assert.equal(textoDaPecaExcluida('Vestido longo Serena'), 'Vestido longo Serena não aparece mais no acervo.');
  });
});

describe('Minha loja', () => {
  const guardada = {
    nome: 'Ateliê Malva', razaoSocial: null, documento: null, whatsapp: '11987654321', email: 'contato@ateliemalva.com.br',
    instagram: 'ateliemalva', cep: '01310100', rua: 'Avenida Paulista', numero: '1000', complemento: null,
    bairro: 'Bela Vista', cidade: 'São Paulo', uf: 'SP'
  };

  test('os dados guardados vão para o formulário no formato de digitar', () => {
    assert.deepEqual(formularioDaLoja(guardada), {
      formulario: {
        nome: 'Ateliê Malva', razaoSocial: '', documento: '', whatsapp: '(11) 98765-4321', email: 'contato@ateliemalva.com.br',
        instagram: '@ateliemalva', cep: '01310-100', rua: 'Avenida Paulista', numero: '1000', complemento: '',
        bairro: 'Bela Vista', cidade: 'São Paulo', uf: 'SP'
      },
      documento: null
    });
  });

  test('o CNPJ aparece inteiro; o CPF só mascarado, e o campo fica em branco', () => {
    const comCnpj = formularioDaLoja({ ...guardada, documento: '11222333000181' });
    assert.equal(comCnpj.formulario.documento, '11.222.333/0001-81');
    assert.deepEqual(comCnpj.documento, { texto: 'CNPJ 11.222.333/0001-81', mascarado: false });

    const comCpf = formularioDaLoja({ ...guardada, documento: '11144477735' });
    assert.equal(comCpf.formulario.documento, '');
    assert.deepEqual(comCpf.documento, { texto: 'CPF •••.444.777-••', mascarado: true });
    assert.ok(!JSON.stringify(comCpf).includes('11144477735'));
  });

  test('diz desde quando a loja está na A.lug', () => {
    assert.equal(textoDesde('2026-11-10'), 'Na A.lug desde novembro de 2026');
  });
});

describe('painel da loja', () => {
  const HOJE_DO_PAINEL = '2026-12-05';
  const aluguel = (dataRetirada, dataDevolucao, status, valorTotalCentavos) => ({ dataRetirada, dataDevolucao, status, valorTotalCentavos });
  const alugueis = [
    aluguel('2026-12-02', '2026-12-08', 'ativo', 70000), // em andamento
    aluguel('2026-12-20', '2026-12-22', 'ativo', 30000), // agendado: conta no mês da retirada
    aluguel('2026-12-15', '2026-12-16', 'cancelado', 10000), // cancelado não conta
    aluguel('2026-11-20', '2026-11-25', 'ativo', 90000), // atrasado
    aluguel('2026-11-03', '2026-11-05', 'devolvido', 45000),
    aluguel('2026-07-10', '2026-07-11', 'devolvido', 20000), // primeiro mês do painel
    aluguel('2026-06-30', '2026-07-02', 'devolvido', 99900), // retirada antes do painel
    aluguel('2027-01-05', '2027-01-06', 'ativo', 15000) // retirada no mês que vem
  ];

  test('mostra os últimos meses, do mais antigo ao atual', () => {
    const painel = montarPainel({ hoje: HOJE_DO_PAINEL, alugueis });
    assert.equal(MESES_DO_PAINEL, 6);
    assert.equal(painel.periodo, 'Julho a dezembro de 2026');
    assert.deepEqual(painel.meses.map((m) => [m.mes, m.nome, m.escolhido]), [
      ['2026-07', 'Julho de 2026', false],
      ['2026-08', 'Agosto de 2026', false],
      ['2026-09', 'Setembro de 2026', false],
      ['2026-10', 'Outubro de 2026', false],
      ['2026-11', 'Novembro de 2026', false],
      ['2026-12', 'Dezembro de 2026', true]
    ]);
  });

  test('cada aluguel conta no mês da retirada, com o valor total; cancelados não contam', () => {
    const { meses, total, nota } = montarPainel({ hoje: HOJE_DO_PAINEL, alugueis });
    assert.deepEqual(meses.map((m) => [m.mes, m.pecas, m.pecasTexto, m.valor]), [
      ['2026-07', 1, '1 peça', 'R$ 200,00'],
      ['2026-08', 0, '0 peças', 'R$ 0,00'],
      ['2026-09', 0, '0 peças', 'R$ 0,00'],
      ['2026-10', 0, '0 peças', 'R$ 0,00'],
      ['2026-11', 2, '2 peças', 'R$ 1.350,00'],
      ['2026-12', 2, '2 peças', 'R$ 1.000,00']
    ]);
    assert.deepEqual(total, { pecasTexto: '5 peças', valor: 'R$ 2.550,00' });
    assert.equal(nota, 'Cada aluguel conta no mês da retirada, inclusive os agendados. Cancelados não contam.');
  });

  test('o gráfico de linha mostra as peças alugadas de cada mês, com o eixo em números inteiros', () => {
    const { grafico } = montarPainel({ hoje: HOJE_DO_PAINEL, alugueis });
    assert.equal(grafico.titulo, 'Peças alugadas por mês');
    assert.equal(grafico.serie, 'Peças alugadas');
    assert.deepEqual(grafico.opcoes, [
      { id: 'pecas', rotulo: 'Peças alugadas', ativo: true },
      { id: 'valor', rotulo: 'Valor (R$)', ativo: false }
    ]);
    assert.deepEqual(grafico.pontos, [
      { rotulo: 'jul/26', valor: 1, dica: 'Julho de 2026: 1 peça' },
      { rotulo: 'ago/26', valor: 0, dica: 'Agosto de 2026: 0 peças' },
      { rotulo: 'set/26', valor: 0, dica: 'Setembro de 2026: 0 peças' },
      { rotulo: 'out/26', valor: 0, dica: 'Outubro de 2026: 0 peças' },
      { rotulo: 'nov/26', valor: 2, dica: 'Novembro de 2026: 2 peças' },
      { rotulo: 'dez/26', valor: 2, dica: 'Dezembro de 2026: 2 peças' }
    ]);
    // O maior valor (2) cai numa marca: o eixo vai até a marca seguinte, para o ponto não encostar no topo.
    assert.deepEqual(grafico.marcas, [{ valor: 0, texto: '0' }, { valor: 1, texto: '1' }, { valor: 2, texto: '2' }, { valor: 3, texto: '3' }]);
  });

  test('no gráfico em R$, cada mês mostra o valor dos aluguéis em centavos, e o eixo vai em reais redondos', () => {
    const { grafico } = montarPainel({ hoje: HOJE_DO_PAINEL, alugueis, grafico: 'valor' });
    assert.equal(grafico.titulo, 'Valor dos aluguéis por mês');
    assert.equal(grafico.serie, 'Valor (R$)');
    assert.deepEqual(grafico.opcoes.map((o) => [o.id, o.ativo]), [['pecas', false], ['valor', true]]);
    assert.deepEqual(grafico.pontos.map((p) => [p.rotulo, p.valor, p.dica]), [
      ['jul/26', 20000, 'Julho de 2026: R$ 200,00'],
      ['ago/26', 0, 'Agosto de 2026: R$ 0,00'],
      ['set/26', 0, 'Setembro de 2026: R$ 0,00'],
      ['out/26', 0, 'Outubro de 2026: R$ 0,00'],
      ['nov/26', 135000, 'Novembro de 2026: R$ 1.350,00'],
      ['dez/26', 100000, 'Dezembro de 2026: R$ 1.000,00']
    ]);
    // As marcas também em centavos, com o texto em reais inteiros.
    assert.deepEqual(grafico.marcas, [
      { valor: 0, texto: 'R$ 0' }, { valor: 50000, texto: 'R$ 500' }, { valor: 100000, texto: 'R$ 1.000' }, { valor: 150000, texto: 'R$ 1.500' }
    ]);

    // Qualquer outro pedido mostra as peças.
    assert.equal(montarPainel({ hoje: HOJE_DO_PAINEL, alugueis, grafico: 'lucro' }).grafico.titulo, 'Peças alugadas por mês');
  });

  test('o eixo do gráfico começa no zero, passa um pouco do maior valor e tem passos redondos', () => {
    const cincoEmDezembro = Array.from({ length: 5 }, () => aluguel('2026-12-01', '2026-12-02', 'devolvido', 63600));
    const pecas = montarPainel({ hoje: HOJE_DO_PAINEL, alugueis: cincoEmDezembro }).grafico.marcas;
    assert.deepEqual(pecas.map((m) => m.valor), [0, 2, 4, 6]);
    const reais = montarPainel({ hoje: HOJE_DO_PAINEL, alugueis: cincoEmDezembro, grafico: 'valor' }).grafico.marcas;
    assert.deepEqual(reais.map((m) => [m.valor, m.texto]), [
      [0, 'R$ 0'], [100000, 'R$ 1.000'], [200000, 'R$ 2.000'], [300000, 'R$ 3.000'], [400000, 'R$ 4.000']
    ]);

    // Quando o maior valor cai bem numa marca, o eixo ainda vai até a marca seguinte.
    const milEmDezembro = [aluguel('2026-12-01', '2026-12-02', 'devolvido', 50000), aluguel('2026-12-03', '2026-12-04', 'devolvido', 50000)];
    const ateMil = montarPainel({ hoje: HOJE_DO_PAINEL, alugueis: milEmDezembro, grafico: 'valor' }).grafico.marcas;
    assert.deepEqual(ateMil.map((m) => m.texto), ['R$ 0', 'R$ 500', 'R$ 1.000', 'R$ 1.500']);

    // Valores pequenos: o passo nunca fica abaixo de R$ 1, então o eixo não mostra centavos.
    const centavos = montarPainel({ hoje: HOJE_DO_PAINEL, alugueis: [aluguel('2026-12-01', '2026-12-01', 'devolvido', 50)], grafico: 'valor' });
    assert.deepEqual(centavos.grafico.marcas, [{ valor: 0, texto: 'R$ 0' }, { valor: 100, texto: 'R$ 1' }]);

    // Sem aluguéis, a linha fica no zero e o eixo mostra uma marca acima dele.
    assert.deepEqual(montarPainel({ hoje: HOJE_DO_PAINEL, alugueis: [] }).grafico.marcas, [{ valor: 0, texto: '0' }, { valor: 1, texto: '1' }]);
  });

  test('os números do mês atual vêm comparados com o mês anterior', () => {
    const [pecas, valor] = montarPainel({ hoje: HOJE_DO_PAINEL, alugueis }).indicadores;
    assert.deepEqual(pecas, { id: 'pecas', rotulo: 'Peças alugadas em dezembro', valor: '2', detalhe: 'Em novembro: 2', alerta: false });
    assert.deepEqual(valor, { id: 'valor', rotulo: 'Valor dos aluguéis em dezembro', valor: 'R$ 1.000,00', detalhe: 'Em novembro: R$ 1.350,00', alerta: false });
  });

  test('falta devolver: peças fora da loja (em andamento ou atrasadas), com o alerta dos atrasos', () => {
    const devolver = montarPainel({ hoje: HOJE_DO_PAINEL, alugueis }).indicadores[2];
    assert.deepEqual(devolver, { id: 'devolver', rotulo: 'Falta devolver', valor: '2', detalhe: '1 atrasada', alerta: true });

    const semAtraso = montarPainel({ hoje: HOJE_DO_PAINEL, alugueis: [aluguel('2026-12-02', '2026-12-08', 'ativo', 70000)] });
    assert.deepEqual([semAtraso.indicadores[2].valor, semAtraso.indicadores[2].detalhe, semAtraso.indicadores[2].alerta], ['1', 'Nenhuma atrasada', false]);

    const nadaFora = montarPainel({ hoje: HOJE_DO_PAINEL, alugueis: [aluguel('2026-12-20', '2026-12-22', 'ativo', 30000)] });
    assert.deepEqual([nadaFora.indicadores[2].valor, nadaFora.indicadores[2].detalhe], ['0', 'Nenhuma peça fora da loja']);

    const doisAtrasos = montarPainel({
      hoje: HOJE_DO_PAINEL,
      alugueis: [aluguel('2026-11-20', '2026-11-25', 'ativo', 1000), aluguel('2026-12-01', '2026-12-04', 'ativo', 1000)]
    });
    assert.equal(doisAtrasos.indicadores[2].detalhe, '2 atrasadas');
  });

  test('na virada do ano, o período e o mês anterior atravessam o ano', () => {
    const painel = montarPainel({ hoje: '2027-01-10', alugueis });
    assert.equal(painel.periodo, 'Agosto de 2026 a janeiro de 2027');
    assert.deepEqual([painel.meses[0].mes, painel.meses.at(-1).mes], ['2026-08', '2027-01']);
    assert.deepEqual(painel.indicadores.slice(0, 2).map((i) => [i.rotulo, i.valor, i.detalhe]), [
      ['Peças alugadas em janeiro', '1', 'Em dezembro: 2'],
      ['Valor dos aluguéis em janeiro', 'R$ 150,00', 'Em dezembro: R$ 1.000,00']
    ]);
  });

  // A lista do campo Mês: Todos os meses e, depois, do atual (parâmetro vazio, some do endereço)
  // até o mês do primeiro aluguel.
  const OPCOES_DO_MES = [
    { valor: 'todos', nome: 'Todos os meses' },
    { valor: '', nome: 'Dezembro de 2026' },
    { valor: '2026-11', nome: 'Novembro de 2026' },
    { valor: '2026-10', nome: 'Outubro de 2026' },
    { valor: '2026-09', nome: 'Setembro de 2026' },
    { valor: '2026-08', nome: 'Agosto de 2026' },
    { valor: '2026-07', nome: 'Julho de 2026' },
    { valor: '2026-06', nome: 'Junho de 2026' }
  ];

  test('o campo Mês lista Todos os meses e, depois, do mês atual até o mês do primeiro aluguel', () => {
    const { navegacao } = montarPainel({ hoje: HOJE_DO_PAINEL, alugueis });
    assert.deepEqual(navegacao, { valor: '', opcoes: OPCOES_DO_MES });
  });

  test('um mês anterior escolhido muda os números e os meses; o que falta devolver continua sendo o de hoje', () => {
    const painel = montarPainel({ hoje: HOJE_DO_PAINEL, alugueis, pedido: '2026-11' });
    assert.equal(painel.periodo, 'Junho a novembro de 2026');
    assert.deepEqual(painel.meses.map((m) => [m.mes, m.pecas, m.escolhido]), [
      ['2026-06', 1, false], ['2026-07', 1, false], ['2026-08', 0, false], ['2026-09', 0, false], ['2026-10', 0, false], ['2026-11', 2, true]
    ]);
    assert.deepEqual(painel.indicadores.map((i) => [i.rotulo, i.valor, i.detalhe]), [
      ['Peças alugadas em novembro', '2', 'Em outubro: 0'],
      ['Valor dos aluguéis em novembro', 'R$ 1.350,00', 'Em outubro: R$ 0,00'],
      ['Falta devolver hoje', '2', '1 atrasada']
    ]);
    assert.deepEqual(painel.navegacao, { valor: '2026-11', opcoes: OPCOES_DO_MES });
  });

  test('o mês escolhido vai do mês do primeiro aluguel até o atual; fora disso, ou inválido, vale o mais próximo', () => {
    const valor = (pedido) => montarPainel({ hoje: HOJE_DO_PAINEL, alugueis, pedido }).navegacao.valor;
    assert.equal(valor('2026-08'), '2026-08');
    assert.equal(valor('2027-03'), '', 'mês que ainda não chegou');
    assert.equal(valor('2026-13'), '', 'mês inválido');
    assert.equal(valor('2026-12'), '', 'o mês atual não vai para o endereço');

    // O primeiro aluguel (não cancelado) foi retirado em junho de 2026: antes disso não há o que ver.
    assert.equal(valor('2025-01'), '2026-06');

    const semAlugueis = montarPainel({ hoje: HOJE_DO_PAINEL, alugueis: [], pedido: '2026-10' }).navegacao;
    assert.deepEqual(semAlugueis, { valor: '', opcoes: [{ valor: 'todos', nome: 'Todos os meses' }, { valor: '', nome: 'Dezembro de 2026' }] });
  });

  test('Todos os meses: o gráfico e os números vão do mês do primeiro aluguel até o atual', () => {
    const painel = montarPainel({ hoje: HOJE_DO_PAINEL, alugueis, pedido: 'todos' });
    assert.equal(painel.periodo, 'Junho a dezembro de 2026');
    assert.deepEqual(painel.meses.map((m) => [m.mes, m.pecas, m.escolhido]), [
      ['2026-06', 1, false], ['2026-07', 1, false], ['2026-08', 0, false], ['2026-09', 0, false],
      ['2026-10', 0, false], ['2026-11', 2, false], ['2026-12', 2, false]
    ]);
    assert.deepEqual(painel.grafico.pontos.map((p) => p.rotulo), ['jun/26', 'jul/26', 'ago/26', 'set/26', 'out/26', 'nov/26', 'dez/26']);
    assert.deepEqual(painel.total, { pecasTexto: '6 peças', valor: 'R$ 3.549,00' });
    assert.deepEqual(painel.indicadores.map((i) => [i.rotulo, i.valor, i.detalhe]), [
      ['Peças alugadas no total', '6', 'Desde junho de 2026'],
      ['Valor dos aluguéis no total', 'R$ 3.549,00', 'Desde junho de 2026'],
      ['Falta devolver hoje', '2', '1 atrasada']
    ]);
    assert.deepEqual(painel.navegacao, { valor: 'todos', opcoes: OPCOES_DO_MES });
  });

  test('Todos os meses numa loja sem aluguéis mostra só o mês atual', () => {
    const painel = montarPainel({ hoje: HOJE_DO_PAINEL, alugueis: [], pedido: 'todos' });
    assert.equal(painel.periodo, 'Dezembro de 2026');
    assert.deepEqual(painel.grafico.pontos, [{ rotulo: 'dez/26', valor: 0, dica: 'Dezembro de 2026: 0 peças' }]);
    assert.deepEqual(painel.indicadores.slice(0, 2).map((i) => [i.valor, i.detalhe]), [['0', 'Desde dezembro de 2026'], ['R$ 0,00', 'Desde dezembro de 2026']]);
  });
});