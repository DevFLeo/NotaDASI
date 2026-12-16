import AsyncStorage from '@react-native-async-storage/async-storage';
import React from 'react';
import { Text, TextInput } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import { SessaoProvider } from '../src/auth/useSessao';
import AjustesTela from '../src/components/AjustesTela';
import { CAMPO_SIG } from '../src/data/campos';
import {
  CONFIG_NOTIFICACOES_PADRAO,
  deveNotificarEvento,
  lerConfigNotificacoes,
  normalizarHorarioHHMM,
  resumirConfigNotificacoes,
  salvarConfigNotificacoes,
  validarHorarioHHMM,
  type ConfigNotificacoes,
} from '../src/data/notificacoes';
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

describe('Configuração de Notificações (regras, validação e persistência)', () => {
  let memoriaStorage = new Map<string, string>();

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

  test('validarHorarioHHMM e normalizarHorarioHHMM tratam horários 24h corretamente', () => {
    expect(validarHorarioHHMM('08:00')).toBe(true);
    expect(validarHorarioHHMM('23:59')).toBe(true);
    expect(validarHorarioHHMM('00:00')).toBe(true);
    expect(validarHorarioHHMM('8:00')).toBe(false);
    expect(validarHorarioHHMM('24:00')).toBe(false);
    expect(validarHorarioHHMM('12:60')).toBe(false);

    expect(normalizarHorarioHHMM('8:00')).toBe('08:00');
    expect(normalizarHorarioHHMM('9:5')).toBe('09:05');
    expect(normalizarHorarioHHMM('1430')).toBe('14:30');
    expect(normalizarHorarioHHMM('25:99')).toBe('08:00');
    expect(normalizarHorarioHHMM('25:99', '')).toBe('');
  });

  test('deveNotificarEvento respeita chave geral, ciência e observação', () => {
    const base: ConfigNotificacoes = {
      ...CONFIG_NOTIFICACOES_PADRAO,
      ativas: true,
      notificarCiencia: true,
      notificarObservacao: false,
    };

    expect(deveNotificarEvento(base, 'ciencia')).toBe(true);
    expect(deveNotificarEvento(base, 'observacao')).toBe(false);
    expect(deveNotificarEvento({ ...base, ativas: false }, 'ciencia')).toBe(false);
  });

  test('resumirConfigNotificacoes gera resumo sem travessão nem emojis', () => {
    const resumo = resumirConfigNotificacoes(CONFIG_NOTIFICACOES_PADRAO);
    expect(resumo).toContain('08:00');
    expect(resumo).toContain('Ciência e Observação');
    expect(resumo).toContain('Som e vibração');
    expect(resumo).not.toContain('—');

    const desativadas = resumirConfigNotificacoes({
      ...CONFIG_NOTIFICACOES_PADRAO,
      ativas: false,
    });
    expect(desativadas).toBe('Notificações desativadas neste aparelho.');
  });

  test('lerConfigNotificacoes e salvarConfigNotificacoes persistem preferências', async () => {
    const inicial = await lerConfigNotificacoes();
    expect(inicial).toEqual(CONFIG_NOTIFICACOES_PADRAO);

    await salvarConfigNotificacoes({
      ativas: true,
      horarioRecebimento: '9:30',
      notificarCiencia: false,
      notificarObservacao: true,
      tipo: 'vibracao',
      modoEntrega: 'imediata_e_resumo',
    });

    const salvo = await lerConfigNotificacoes();
    expect(salvo.horarioRecebimento).toBe('09:30');
    expect(salvo.notificarCiencia).toBe(false);
    expect(salvo.notificarObservacao).toBe(true);
    expect(salvo.tipo).toBe('vibracao');
    expect(salvo.modoEntrega).toBe('imediata_e_resumo');
  });

  test('AjustesTela renderiza seção de Notificações e salva horário, ciência, observação e tipo', async () => {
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
            />
          </SessaoProvider>
        </ThemeProvider>,
      );
    });

    const texto = extrairTextos(tree.root);
    expect(texto).toContain('Notificações');
    expect(texto).toContain('Horário de recebimento (24h)');
    expect(texto).toContain('Receber notificação de ciência');
    expect(texto).toContain('Receber notificação de observação');
    expect(texto).toContain('Tipo de notificação');
    expect(texto).toContain('Som e vibração');
    expect(texto).toContain('Apenas som');
    expect(texto).toContain('Apenas vibração');
    expect(texto).toContain('Silenciosa');

    // Altera horário via campo de entrada
    const inputHorario = tree.root
      .findAllByType(TextInput)
      .find((i) => i.props.accessibilityLabel === 'Horário de recebimento da notificação');
    expect(inputHorario).toBeDefined();

    await act(async () => {
      inputHorario!.props.onChangeText('14:45');
    });

    // Alterna notificação de ciência para desligado e escolhe tipo 'Apenas vibração'
    const botaoCiencia = tree.root
      .findAll((n) => n.props?.accessibilityLabel === 'Receber notificação de ciência' && typeof n.props?.onPress === 'function')[0];
    const botaoVibracao = acharBotao(tree.root, (t) => t.startsWith('Apenas vibração'));
    const botaoSalvar = acharBotao(tree.root, (t) => t.toLowerCase() === 'salvar configuração');

    expect(botaoCiencia).toBeDefined();
    expect(botaoVibracao).toBeDefined();
    expect(botaoSalvar).toBeDefined();

    await act(async () => {
      botaoCiencia.props.onPress();
      botaoVibracao!.props.onPress();
    });

    await act(async () => {
      await botaoSalvar!.props.onPress();
    });

    const persistido = await lerConfigNotificacoes();
    expect(persistido.horarioRecebimento).toBe('14:45');
    expect(persistido.notificarCiencia).toBe(false);
    expect(persistido.notificarObservacao).toBe(true);
    expect(persistido.tipo).toBe('vibracao');
  });
});
