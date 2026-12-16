import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  CONFIG_TEMPORIZADOR_PADRAO,
  avaliarInformesAtualizacao,
  calcularTempoSemAtualizacao,
  formatarIntervaloTemporizador,
  gerarIdInformeContato,
  gerarIdInformeRegistro,
  lerConfigTemporizador,
  lerRespostasInformes,
  normalizarConfigTemporizador,
  resumirConfigTemporizador,
  salvarConfigTemporizador,
  salvarRespostasInformes,
  type MapaRespostasInformes,
} from '../src/data/alertasAtualizacao';
import { gerarPacoteBackup, lerERestaurarBackupJson } from '../src/data/backupPortatil';
import { extrairContatosDoSig, type ContatoIntegrado } from '../src/data/contatosIntegrados';
import type { Registro } from '../src/data/registros';

const diasAtrasIso = (agora: Date, dias: number): string =>
  new Date(agora.getTime() - dias * 24 * 60 * 60 * 1000).toISOString();

const criarContato = (parcial: Partial<ContatoIntegrado>): ContatoIntegrado => ({
  id: 'contato-1',
  origem: 'sig',
  nome: 'Responsável Exemplo',
  cargo: 'Gerente',
  secretaria: 'SEMUR',
  departamento: 'Departamento de Regularização',
  setorSigla: 'DICI',
  setor: 'Divisão de Controle',
  email: 'contato@portovelho.ro.gov.br',
  telefone: '(69) 3901-1234',
  competenciasVinculadas: [],
  semContato: false,
  ...parcial,
});

const criarRegistro = (parcial: Partial<Registro>): Registro => ({
  id: 'reg-1',
  departamento: 'Secretaria Municipal de Regularização Fundiária',
  departamentoSigla: 'SEMUR',
  departamentoResponsavel: 'Diretoria Exemplo',
  departamentoCargo: 'Diretora',
  setor: 'Divisão de Controle',
  setorSigla: 'DICI',
  responsavel: 'Gerência Exemplo',
  cargo: 'Gerente',
  competencia: 'Manter cadastro atualizado no SIG',
  sistemaAtende: true,
  comoAtende: 'Módulo padrão',
  estruturadoNoSistema: true,
  houveTreinamento: true,
  informacoesAcessadas: 'Lotes',
  nivelAcessoCamada: 'Edição',
  acessoCamadaConcedido: true,
  iniciouAtividade: true,
  moduloSig: 'Cadastro',
  nivelAcessoModulo: 'Leitor',
  acessoModuloConcedido: true,
  temProblema: false,
  temChamado: false,
  detalheProblema: '',
  observacao: '',
  ...parcial,
});

describe('Motor de alertas e temporizador de informes', () => {
  let memoriaStorage = new Map<string, string>();
  const agora = new Date('2026-06-15T12:00:00.000Z');

  beforeEach(() => {
    memoriaStorage = new Map<string, string>();
    jest
      .spyOn(AsyncStorage, 'getItem')
      .mockImplementation(async (chave: string) => memoriaStorage.get(chave) ?? null);
    jest
      .spyOn(AsyncStorage, 'setItem')
      .mockImplementation(async (chave: string, valor: string) => {
        memoriaStorage.set(chave, valor);
      });
    jest
      .spyOn(AsyncStorage, 'removeItem')
      .mockImplementation(async (chave: string) => {
        memoriaStorage.delete(chave);
      });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('formatarIntervaloTemporizador e calcularTempoSemAtualizacao formatam sem travessão', () => {
    expect(formatarIntervaloTemporizador(15)).toBe('15 min');
    expect(formatarIntervaloTemporizador(60)).toBe('1 hora');
    expect(formatarIntervaloTemporizador(240)).toBe('4 horas');
    expect(formatarIntervaloTemporizador(1440)).toBe('24 horas');

    expect(calcularTempoSemAtualizacao(diasAtrasIso(agora, 0), agora)).toEqual({
      dias: 0,
      meses: 0,
      rotulo: 'Atualizado hoje',
    });
    expect(calcularTempoSemAtualizacao(diasAtrasIso(agora, 12), agora)).toEqual({
      dias: 12,
      meses: 0,
      rotulo: 'Há 12 dias',
    });
    expect(calcularTempoSemAtualizacao(diasAtrasIso(agora, 30), agora)).toEqual({
      dias: 30,
      meses: 1,
      rotulo: 'Há 1 mês',
    });
    expect(calcularTempoSemAtualizacao(diasAtrasIso(agora, 210), agora)).toEqual({
      dias: 210,
      meses: 7,
      rotulo: 'Há 7 meses',
    });
    expect(calcularTempoSemAtualizacao(undefined, agora)).toEqual({
      dias: null,
      meses: null,
      rotulo: 'Sem data registrada',
    });
  });

  test('normalizarConfigTemporizador aplica limites, valida dataReferenciaBase e resume sem travessão', () => {
    const norm = normalizarConfigTemporizador({
      ativo: false,
      intervaloMinutos: 0,
      prazoContatoAtencaoMeses: 10,
      prazoContatoCriticoMeses: 4,
      prazoRegistroMeses: 99,
      notificarAoDisparar: false,
      dataReferenciaBase: '2026-02-30',
    });

    expect(norm.ativo).toBe(false);
    expect(norm.intervaloMinutos).toBe(1);
    expect(norm.prazoContatoAtencaoMeses).toBe(10);
    expect(norm.prazoContatoCriticoMeses).toBe(10);
    expect(norm.prazoRegistroMeses).toBe(36);
    expect(norm.notificarAoDisparar).toBe(false);
    expect(norm.dataReferenciaBase).toBeUndefined();

    const comDataValida = normalizarConfigTemporizador({
      intervaloMinutos: 99999,
      dataReferenciaBase: '2025-10-01',
    });
    expect(comDataValida.intervaloMinutos).toBe(10080);
    expect(comDataValida.dataReferenciaBase).toBe('2025-10-01');

    const resumoAtivo = resumirConfigTemporizador(CONFIG_TEMPORIZADOR_PADRAO);
    expect(resumoAtivo).not.toContain('—');
    expect(resumoAtivo).toContain('1 hora');

    const resumoPausado = resumirConfigTemporizador(norm);
    expect(resumoPausado).toBe('Temporizador de informes pausado.');
  });

  test('avalia contatos: recente sem alerta, 6 a 8 meses atenção, >8 meses crítico, sem data e sem canais', () => {
    const recente = criarContato({
      id: 'c-recente',
      nome: 'Contato Recente',
      atualizadoEm: diasAtrasIso(agora, 90),
    });
    const atencao = criarContato({
      id: 'c-atencao',
      nome: 'Contato 6 Meses',
      atualizadoEm: diasAtrasIso(agora, 180),
    });
    const critico = criarContato({
      id: 'c-critico',
      nome: 'Contato 9 Meses',
      atualizadoEm: diasAtrasIso(agora, 270),
    });
    const semData = criarContato({
      id: 'c-sem-data',
      nome: 'Contato Sem Data',
      atualizadoEm: undefined,
      criadoEm: undefined,
    });
    const semCanais = criarContato({
      id: 'c-sem-canais',
      nome: 'Contato Sem Canais',
      email: undefined,
      telefone: undefined,
      ramal: undefined,
      semContato: true,
      atualizadoEm: diasAtrasIso(agora, 10),
    });

    const resumo = avaliarInformesAtualizacao({
      contatos: [recente, atencao, critico, semData, semCanais],
      registros: [],
      config: CONFIG_TEMPORIZADOR_PADRAO,
      agora,
    });

    expect(resumo.itens.find((i) => i.entidadeId === 'c-recente')).toBeUndefined();

    const itemAtencao = resumo.itens.find((i) => i.entidadeId === 'c-atencao');
    expect(itemAtencao?.motivo).toBe('contato_atencao');
    expect(itemAtencao?.gravidade).toBe('atencao');
    expect(itemAtencao?.mesesSemAtualizacao).toBe(6);

    const itemCritico = resumo.itens.find((i) => i.entidadeId === 'c-critico');
    expect(itemCritico?.motivo).toBe('contato_critico');
    expect(itemCritico?.gravidade).toBe('critica');
    expect(itemCritico?.mesesSemAtualizacao).toBe(9);

    const itemSemData = resumo.itens.find((i) => i.entidadeId === 'c-sem-data');
    expect(itemSemData?.motivo).toBe('contato_sem_data');
    expect(itemSemData?.gravidade).toBe('atencao');
    expect(itemSemData?.tempoSemAtualizacaoRotulo).toBe('Sem data registrada');

    const itemSemCanais = resumo.itens.find((i) => i.entidadeId === 'c-sem-canais');
    expect(itemSemCanais?.motivo).toBe('contato_ausente');
    expect(itemSemCanais?.gravidade).toBe('critica');

    expect(resumo.totalPendentes).toBe(4);
    expect(resumo.totalCriticos).toBe(2);
    expect(resumo.totalContatosPendentes).toBe(4);

    // Ordenação: críticos antes de atenção, datados antes de sem data
    expect(resumo.pendentes.map((i) => i.entidadeId)).toEqual([
      'c-critico',
      'c-sem-canais',
      'c-atencao',
      'c-sem-data',
    ]);
  });

  test('avalia registros SIG: desatualizado, urgência sem data e omite normais sem data', () => {
    const normalSemData = criarRegistro({
      id: 'reg-normal-sem-data',
      competencia: 'Normal sem data',
    });
    const urgenciaSemData = criarRegistro({
      id: 'reg-urgencia-sem-data',
      competencia: 'Urgência sem data',
      temProblema: true,
    });
    const sigDesatualizado = criarRegistro({
      id: 'reg-sig-antigo',
      competencia: 'Competência parada há 8 meses',
      atualizadoEm: diasAtrasIso(agora, 250),
    });
    const sigRecentePorKanban = criarRegistro({
      id: 'reg-sig-recente',
      competencia: 'Competência movimentada no Kanban',
      criadoEm: diasAtrasIso(agora, 250),
      kanban: { atualizadoEm: diasAtrasIso(agora, 15) },
    });

    const resumo = avaliarInformesAtualizacao({
      contatos: [],
      registros: [normalSemData, urgenciaSemData, sigDesatualizado, sigRecentePorKanban],
      config: CONFIG_TEMPORIZADOR_PADRAO,
      agora,
    });

    expect(resumo.itens.find((i) => i.entidadeId === 'reg-normal-sem-data')).toBeUndefined();
    expect(resumo.itens.find((i) => i.entidadeId === 'reg-sig-recente')).toBeUndefined();

    const itemAntigo = resumo.itens.find((i) => i.entidadeId === 'reg-sig-antigo');
    expect(itemAntigo?.motivo).toBe('registro_desatualizado');
    expect(itemAntigo?.gravidade).toBe('critica');

    const itemUrgencia = resumo.itens.find((i) => i.entidadeId === 'reg-urgencia-sem-data');
    expect(itemUrgencia?.motivo).toBe('registro_urgencia_pendente');
    expect(itemUrgencia?.gravidade).toBe('critica');
    expect(itemUrgencia?.tempoSemAtualizacaoRotulo).toBe('Sem data registrada');
    expect(resumo.totalSigPendentes).toBe(2);
  });

  test('Dar ciência zera pendência durante o ciclo e Possível desatualizado persiste até nova edição', () => {
    const contato = criarContato({
      id: 'c-1',
      nome: 'Contato Antigo',
      atualizadoEm: diasAtrasIso(agora, 220),
    });
    const idInforme = gerarIdInformeContato(contato.id);

    const respostasCiencia: MapaRespostasInformes = {
      [idInforme]: {
        idInforme,
        entidadeId: contato.id,
        categoria: 'contato',
        status: 'ciencia',
        dataHora: diasAtrasIso(agora, 10),
        usuario: 'dasi',
        nome: 'Equipe DASI',
      },
    };

    const comCiencia = avaliarInformesAtualizacao({
      contatos: [contato],
      registros: [],
      config: CONFIG_TEMPORIZADOR_PADRAO,
      respostas: respostasCiencia,
      agora,
    });

    expect(comCiencia.totalPendentes).toBe(0);
    expect(comCiencia.totalComCiencia).toBe(1);
    expect(comCiencia.comCiencia[0].pendente).toBe(false);

    // Após novo ciclo (>= prazoContatoAtencaoMeses), a ciência expira e volta a ficar pendente
    const cienciaExpirada = avaliarInformesAtualizacao({
      contatos: [contato],
      registros: [],
      config: CONFIG_TEMPORIZADOR_PADRAO,
      respostas: {
        [idInforme]: {
          ...respostasCiencia[idInforme],
          dataHora: diasAtrasIso(agora, 185),
        },
      },
      agora,
    });
    expect(cienciaExpirada.totalPendentes).toBe(1);
    expect(cienciaExpirada.totalComCiencia).toBe(0);

    // Sinalizado como possível desatualizado mantém pendência mesmo em contato recente
    const contatoRecente = criarContato({
      id: 'c-2',
      nome: 'Contato Sinalizado',
      atualizadoEm: diasAtrasIso(agora, 20),
    });
    const idSinalizado = gerarIdInformeContato(contatoRecente.id);
    const respostasSinalizado: MapaRespostasInformes = {
      [idSinalizado]: {
        idInforme: idSinalizado,
        entidadeId: contatoRecente.id,
        categoria: 'contato',
        status: 'possivel_desatualizado',
        dataHora: diasAtrasIso(agora, 5),
        usuario: 'dasi',
        nome: 'Equipe DASI',
        observacao: 'Telefone não atende',
      },
    };

    const sinalizado = avaliarInformesAtualizacao({
      contatos: [contatoRecente],
      registros: [],
      config: CONFIG_TEMPORIZADOR_PADRAO,
      respostas: respostasSinalizado,
      agora,
    });
    expect(sinalizado.totalPendentes).toBe(1);
    expect(sinalizado.totalSinalizados).toBe(1);
    expect(sinalizado.itens[0].motivo).toBe('contato_sinalizado');

    // Após nova edição do contato (atualizadoEm mais recente que resposta.dataHora), sinalização é limpa
    const contatoEditado = {
      ...contatoRecente,
      atualizadoEm: diasAtrasIso(agora, 1),
    };
    const aposEdicao = avaliarInformesAtualizacao({
      contatos: [contatoEditado],
      registros: [],
      config: CONFIG_TEMPORIZADOR_PADRAO,
      respostas: respostasSinalizado,
      agora,
    });
    expect(aposEdicao.totalPendentes).toBe(0);
    expect(aposEdicao.totalSinalizados).toBe(0);
  });

  test('extrairContatosDoSig propaga atualizadoEm mais recente e criadoEm mais antigo', () => {
    const r1 = criarRegistro({
      id: 'r1',
      competencia: 'Comp 1',
      criadoEm: '2025-02-01T10:00:00.000Z',
      atualizadoEm: '2025-04-01T10:00:00.000Z',
    });
    const r2 = criarRegistro({
      id: 'r2',
      competencia: 'Comp 2',
      criadoEm: '2025-01-10T10:00:00.000Z',
      kanban: { atualizadoEm: '2025-09-15T10:00:00.000Z' },
    });

    const contatos = extrairContatosDoSig([r1, r2]);
    expect(contatos).toHaveLength(1);
    expect(contatos[0].criadoEm).toBe('2025-01-10T10:00:00.000Z');
    expect(contatos[0].atualizadoEm).toBe('2025-09-15T10:00:00.000Z');
  });

  test('persiste config e respostas no AsyncStorage e integra ao backupPortatil com retrocompatibilidade', async () => {
    const inicial = await lerConfigTemporizador();
    expect(inicial).toEqual(CONFIG_TEMPORIZADOR_PADRAO);

    await salvarConfigTemporizador({
      ativo: true,
      intervaloMinutos: 120,
      prazoContatoAtencaoMeses: 4,
      prazoContatoCriticoMeses: 7,
      prazoRegistroMeses: 5,
      notificarAoDisparar: false,
      dataReferenciaBase: '2025-11-01',
    });

    const idReg = gerarIdInformeRegistro('reg-1');
    const respostas: MapaRespostasInformes = {
      [idReg]: {
        idInforme: idReg,
        entidadeId: 'reg-1',
        categoria: 'atualizacao_sig',
        status: 'ciencia',
        dataHora: agora.toISOString(),
        usuario: 'dasi',
        nome: 'Equipe DASI',
      },
    };
    await salvarRespostasInformes(respostas);

    const pacote = await gerarPacoteBackup({
      registros: [criarRegistro({ id: 'reg-1' })],
      nomePlanilhaAtiva: 'planilha.xlsx',
    });

    expect(pacote.configTemporizadorInformes?.intervaloMinutos).toBe(120);
    expect(pacote.respostasInformes?.[idReg]?.status).toBe('ciencia');

    // Limpa e restaura o backup novo
    memoriaStorage.clear();
    await lerERestaurarBackupJson(JSON.stringify(pacote));

    const cfgRestaurada = await lerConfigTemporizador();
    const respRestauradas = await lerRespostasInformes();
    expect(cfgRestaurada.intervaloMinutos).toBe(120);
    expect(cfgRestaurada.prazoContatoAtencaoMeses).toBe(4);
    expect(cfgRestaurada.dataReferenciaBase).toBe('2025-11-01');
    expect(respRestauradas[idReg]?.status).toBe('ciencia');

    // Retrocompatibilidade: backup antigo sem campos de informes não falha
    memoriaStorage.clear();
    const backupAntigo = {
      formato: 'notadasi-backup',
      versao: 1,
      exportadoEm: agora.toISOString(),
      origem: 'app',
      totalRegistros: 1,
      registros: [criarRegistro({ id: 'reg-antigo' })],
    };
    const restauradoAntigo = await lerERestaurarBackupJson(JSON.stringify(backupAntigo));
    expect(restauradoAntigo.registros).toHaveLength(1);
    expect(await lerConfigTemporizador()).toEqual(CONFIG_TEMPORIZADOR_PADRAO);
    expect(await lerRespostasInformes()).toEqual({});
  });
});
