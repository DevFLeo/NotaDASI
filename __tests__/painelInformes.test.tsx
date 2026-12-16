import AsyncStorage from '@react-native-async-storage/async-storage';
import React from 'react';
import { Text, TextInput } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import { SessaoProvider } from '../src/auth/useSessao';
import AjustesTela from '../src/components/AjustesTela';
import PainelInformes, { AbaInformesTopo } from '../src/components/PainelInformes';
import {
  CONFIG_TEMPORIZADOR_PADRAO,
  avaliarInformesAtualizacao,
  gerarIdInformeContato,
  gerarIdInformeRegistro,
  lerConfigTemporizador,
  type MapaRespostasInformes,
} from '../src/data/alertasAtualizacao';
import { CAMPO_SIG } from '../src/data/campos';
import type { ContatoIntegrado } from '../src/data/contatosIntegrados';
import type { Registro } from '../src/data/registros';
import { ThemeProvider } from '../src/tema/ThemeContext';

const extrairTextos = (instancia: renderer.ReactTestInstance): string =>
  instancia
    .findAllByType(Text)
    .map((n) =>
      Array.isArray(n.props.children)
        ? n.props.children.join('')
        : String(n.props.children ?? ''),
    )
    .join(' ');

const acharBotao = (
  raiz: renderer.ReactTestInstance,
  predicado: (texto: string) => boolean,
): renderer.ReactTestInstance | undefined => {
  const candidatos = raiz.findAll(
    (n) => typeof n.props?.onPress === 'function' && predicado(extrairTextos(n).trim()),
  );
  return candidatos[candidatos.length - 1];
};

const diasAtrasIso = (agora: Date, dias: number): string =>
  new Date(agora.getTime() - dias * 24 * 60 * 60 * 1000).toISOString();

const criarContato = (parcial: Partial<ContatoIntegrado>): ContatoIntegrado => ({
  id: 'contato-1',
  origem: 'sig',
  nome: 'Maria Oliveira',
  cargo: 'Gerente de Setor',
  secretaria: 'SEMUR',
  departamento: 'Departamento de Regularização',
  setorSigla: 'DICI',
  setor: 'Divisão de Controle',
  email: 'maria.oliveira@portovelho.ro.gov.br',
  telefone: '(69) 3901-4455',
  ramal: '4455',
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
  responsavel: 'Carlos Souza',
  cargo: 'Gerente',
  competencia: 'Atualizar camada cadastral no SIG',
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

describe('Painel de Informes, AbaInformesTopo e Temporizador em AjustesTela', () => {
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

  test('AbaInformesTopo exibe badge numérico real, oculta quando 0 e mantém acessibilidade', async () => {
    const aoAbrir = jest.fn();
    let tree!: renderer.ReactTestRenderer;

    await act(async () => {
      tree = renderer.create(
        <ThemeProvider>
          <AbaInformesTopo
            totalPendentes={5}
            totalCriticos={2}
            ativoTemporizador
            aoAbrir={aoAbrir}
          />
        </ThemeProvider>,
      );
    });

    const textoComPendencias = extrairTextos(tree.root);
    expect(textoComPendencias).toContain('Informes');
    expect(textoComPendencias).toContain('5');
    expect(textoComPendencias).not.toContain('—');

    const botao = tree.root.find((n) => n.props?.accessibilityRole === 'button');
    expect(botao.props.accessibilityLabel).toContain('5 pendentes');
    expect(botao.props.accessibilityLabel).toContain('2 críticos');

    await act(async () => {
      botao.props.onPress();
    });
    expect(aoAbrir).toHaveBeenCalledTimes(1);

    await act(async () => {
      tree.update(
        <ThemeProvider>
          <AbaInformesTopo
            totalPendentes={0}
            totalCriticos={0}
            ativoTemporizador
            compacto
            aoAbrir={aoAbrir}
          />
        </ThemeProvider>,
      );
    });

    const textoSemPendencias = extrairTextos(tree.root).trim();
    expect(textoSemPendencias).toBe('');
    const botaoSem = tree.root.find((n) => n.props?.accessibilityRole === 'button');
    expect(botaoSem.props.accessibilityLabel).toContain('sem pendências');
  });

  test('PainelInformes lista contato 6-8 meses, dispara Dar ciência / Possível desatualizado e filtra', async () => {
    const contato7Meses = criarContato({
      id: 'c-7m',
      nome: 'Ana Beatriz',
      atualizadoEm: diasAtrasIso(agora, 210),
    });
    const contatoSinalizado = criarContato({
      id: 'c-sin',
      nome: 'João Desatualizado',
      atualizadoEm: diasAtrasIso(agora, 250),
    });
    const contatoCiencia = criarContato({
      id: 'c-cie',
      nome: 'Pedro Ciente',
      atualizadoEm: diasAtrasIso(agora, 190),
    });
    const registroSig = criarRegistro({
      id: 'r-sig',
      competencia: 'Revisar cadastro imobiliário',
      atualizadoEm: diasAtrasIso(agora, 220),
    });

    const respostas: MapaRespostasInformes = {
      [gerarIdInformeContato('c-sin')]: {
        idInforme: gerarIdInformeContato('c-sin'),
        entidadeId: 'c-sin',
        categoria: 'contato',
        status: 'possivel_desatualizado',
        dataHora: diasAtrasIso(agora, 1),
        usuario: 'dasi',
        nome: 'Operador DASI',
      },
      [gerarIdInformeContato('c-cie')]: {
        idInforme: gerarIdInformeContato('c-cie'),
        entidadeId: 'c-cie',
        categoria: 'contato',
        status: 'ciencia',
        dataHora: diasAtrasIso(agora, 2),
        usuario: 'dasi',
        nome: 'Operador DASI',
      },
    };

    const resumo = avaliarInformesAtualizacao({
      contatos: [contato7Meses, contatoSinalizado, contatoCiencia],
      registros: [registroSig],
      config: CONFIG_TEMPORIZADOR_PADRAO,
      respostas,
      agora,
    });

    const aoRegistrarCiencia = jest.fn();
    const aoSinalizarDesatualizado = jest.fn();
    const aoReabrirInforme = jest.fn();
    const aoFechar = jest.fn();

    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(
        <ThemeProvider>
          <PainelInformes
            visivel
            resumo={resumo}
            configTemporizador={CONFIG_TEMPORIZADOR_PADRAO}
            ultimaVerificacaoIso={agora.toISOString()}
            proximaVerificacaoIso={new Date(agora.getTime() + 60 * 60 * 1000).toISOString()}
            aoFechar={aoFechar}
            aoRegistrarCiencia={aoRegistrarCiencia}
            aoSinalizarDesatualizado={aoSinalizarDesatualizado}
            aoReabrirInforme={aoReabrirInforme}
          />
        </ThemeProvider>,
      );
    });

    const textoInicial = extrairTextos(tree.root);
    expect(textoInicial).toContain('Informes e Atualizações');
    expect(textoInicial).toContain('Ana Beatriz');
    expect(textoInicial).toContain('Há 7 meses');
    expect(textoInicial).toContain('(69) 3901-4455');
    expect(textoInicial).not.toContain('—');

    const botoesCiencia = tree.root.findAll(
      (n) =>
        typeof n.props?.onPress === 'function' &&
        extrairTextos(n).trim() === 'Dar ciência',
    );
    expect(botoesCiencia.length).toBeGreaterThan(0);

    const botoesDesatualizado = tree.root.findAll(
      (n) =>
        typeof n.props?.onPress === 'function' &&
        extrairTextos(n).trim() === 'Possível desatualizado',
    );
    expect(botoesDesatualizado.length).toBeGreaterThan(0);

    // O primeiro contato pendente listado em gravidade atenção/critica: vamos filtrar por Contatos
    const filtroContatos = acharBotao(tree.root, (t) => t.startsWith('Contatos ('));
    expect(filtroContatos).toBeDefined();
    await act(async () => {
      filtroContatos!.props.onPress();
    });
    expect(extrairTextos(tree.root)).toContain('Ana Beatriz');
    expect(extrairTextos(tree.root)).not.toContain('Revisar cadastro imobiliário');

    // Ação Dar ciência e Possível desatualizado
    const btnCiencia = tree.root.findAll(
      (n) =>
        typeof n.props?.onPress === 'function' &&
        extrairTextos(n).trim() === 'Dar ciência',
    )[0];
    const btnDesat = tree.root.findAll(
      (n) =>
        typeof n.props?.onPress === 'function' &&
        extrairTextos(n).trim() === 'Possível desatualizado',
    )[0];

    await act(async () => {
      btnCiencia.props.onPress();
      btnDesat.props.onPress();
    });
    expect(aoRegistrarCiencia).toHaveBeenCalledTimes(1);
    expect(aoSinalizarDesatualizado).toHaveBeenCalledTimes(1);

    // Filtro Atualizações SIG
    const filtroSig = acharBotao(tree.root, (t) => t.startsWith('Atualizações SIG ('));
    expect(filtroSig).toBeDefined();
    await act(async () => {
      filtroSig!.props.onPress();
    });
    const textoSig = extrairTextos(tree.root);
    expect(textoSig).toContain('Revisar cadastro imobiliário');
    expect(textoSig).not.toContain('Ana Beatriz');
    expect(resumo.itens.some((i) => i.id === gerarIdInformeRegistro('r-sig'))).toBe(true);

    // Filtro Desatualizados
    const filtroDesat = acharBotao(tree.root, (t) => t.startsWith('Desatualizados ('));
    expect(filtroDesat).toBeDefined();
    await act(async () => {
      filtroDesat!.props.onPress();
    });
    expect(extrairTextos(tree.root)).toContain('João Desatualizado');

    // Filtro Com ciência
    const filtroCiencia = acharBotao(tree.root, (t) => t.startsWith('Com ciência ('));
    expect(filtroCiencia).toBeDefined();
    await act(async () => {
      filtroCiencia!.props.onPress();
    });
    expect(extrairTextos(tree.root)).toContain('Pedro Ciente');
  });

  test('AjustesTela renderiza seção do Temporizador de Informes, salva configuração e atualiza rodapé v0.4', async () => {
    const aoAbrirPainel = jest.fn();

    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(
        <ThemeProvider>
          <SessaoProvider>
            <AjustesTela
              origem="exemplo"
              totalRegistros={0}
              registros={[]}
              aoLimparDados={jest.fn()}
              campoAtivo={CAMPO_SIG}
              totalCampos={2}
              aoAbrirCampos={jest.fn()}
              totalInformesPendentes={3}
              aoAbrirPainelInformes={aoAbrirPainel}
            />
          </SessaoProvider>
        </ThemeProvider>,
      );
    });

    const texto = extrairTextos(tree.root);
    expect(texto).toContain('Temporizador de Informes (Aba Superior)');
    expect(texto).toContain('15 min');
    expect(texto).toContain('30 min');
    expect(texto).toContain('1 hora');
    expect(texto).toContain('4 horas');
    expect(texto).toContain('12 horas');
    expect(texto).toContain('24 horas');
    expect(texto).toContain('Abrir informes (3)');
    expect(texto).toContain('NotaDASI · v0.5 · Prefeitura de Porto Velho');

    const chip30 = acharBotao(tree.root, (t) => t === '30 min');
    const inputAtencao = tree.root
      .findAllByType(TextInput)
      .find((i) => i.props.accessibilityLabel === 'Prazo de atenção de contatos em meses');
    const botaoSalvarTemp = acharBotao(tree.root, (t) => t.toLowerCase() === 'salvar temporizador');
    const botaoAbrirInformes = acharBotao(tree.root, (t) => t.toLowerCase() === 'abrir informes (3)');

    expect(chip30).toBeDefined();
    expect(inputAtencao).toBeDefined();
    expect(botaoSalvarTemp).toBeDefined();
    expect(botaoAbrirInformes).toBeDefined();

    await act(async () => {
      chip30!.props.onPress();
      inputAtencao!.props.onChangeText('5');
    });

    await act(async () => {
      await botaoSalvarTemp!.props.onPress();
    });

    const salvo = await lerConfigTemporizador();
    expect(salvo.intervaloMinutos).toBe(30);
    expect(salvo.prazoContatoAtencaoMeses).toBe(5);

    await act(async () => {
      botaoAbrirInformes!.props.onPress();
    });
    expect(aoAbrirPainel).toHaveBeenCalledTimes(1);
  });
});
