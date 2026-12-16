import * as RN from 'react-native';
import {
  extrairHoraMinuto,
  type ConfigNotificacoes,
} from '../data/notificacoes';

type NotaNotificacoesNativo = {
  agendarResumoDiario(
    ativas: boolean,
    hora: number,
    minuto: number,
    tipo: string,
    notificarCiencia: boolean,
    notificarObservacao: boolean,
  ): Promise<boolean>;
  dispararNotificacao(titulo: string, corpo: string, tipo: string): Promise<boolean>;
};

const obterModuloNativo = (): Partial<NotaNotificacoesNativo> | undefined => {
  if (RN.Platform.OS !== 'android') return undefined;
  return RN.NativeModules?.NotaNotificacoes as Partial<NotaNotificacoesNativo> | undefined;
};

/**
 * Solicita permissão de notificações quando exigido pelo sistema operacional
 * (Android 13+ POST_NOTIFICATIONS ou Web Notification API).
 */
export const solicitarPermissaoNotificacoes = async (): Promise<
  'concedida' | 'negada' | 'nao_aplicavel'
> => {
  if (RN.Platform.OS === 'android') {
    const apiLevel = typeof RN.Platform.Version === 'number' ? RN.Platform.Version : 0;
    if (apiLevel < 33) {
      return 'concedida';
    }
    try {
      const permissionsAndroid = (RN as any).PermissionsAndroid;
      const permissao =
        permissionsAndroid?.PERMISSIONS?.POST_NOTIFICATIONS ??
        'android.permission.POST_NOTIFICATIONS';
      if (!permissionsAndroid?.request) {
        return 'nao_aplicavel';
      }
      const resultado = await permissionsAndroid.request(permissao, {
        title: 'Notificações do NotaDASI',
        message:
          'Permita notificações para receber avisos de ciência, observações e lembretes no horário configurado.',
        buttonPositive: 'Permitir',
        buttonNegative: 'Agora não',
      });
      return resultado === permissionsAndroid.RESULTS?.GRANTED ? 'concedida' : 'negada';
    } catch {
      return 'nao_aplicavel';
    }
  }

  if (RN.Platform.OS === 'web' && typeof window !== 'undefined' && 'Notification' in window) {
    try {
      if (window.Notification.permission === 'granted') return 'concedida';
      if (window.Notification.permission === 'denied') return 'negada';
      const perm = await window.Notification.requestPermission();
      return perm === 'granted' ? 'concedida' : 'negada';
    } catch {
      return 'nao_aplicavel';
    }
  }

  return 'nao_aplicavel';
};

/**
 * Sincroniza o agendamento diário no módulo nativo Android (no-op seguro na Web/Jest).
 */
export const sincronizarAgendamentoNotificacoes = async (
  cfg: ConfigNotificacoes,
): Promise<void> => {
  const modulo = obterModuloNativo();
  if (!modulo?.agendarResumoDiario) return;

  try {
    const { hora, minuto } = extrairHoraMinuto(cfg.horarioRecebimento);
    await modulo.agendarResumoDiario(
      cfg.ativas,
      hora,
      minuto,
      cfg.tipo,
      cfg.notificarCiencia,
      cfg.notificarObservacao,
    );
  } catch {
    // Falha nativa silenciosa para não interromper o fluxo do usuário.
  }
};

/**
 * Dispara uma notificação local imediatamente (Android via NotificationManager,
 * Web via Notification API quando permitida, ou retorno de fallback 'alerta').
 */
export const dispararNotificacaoLocal = async (
  cfg: ConfigNotificacoes,
  titulo: string,
  corpo: string,
): Promise<'nativa' | 'web' | 'alerta'> => {
  const modulo = obterModuloNativo();
  if (modulo?.dispararNotificacao) {
    try {
      await modulo.dispararNotificacao(titulo, corpo, cfg.tipo);
      return 'nativa';
    } catch {
      // Cai no fallback abaixo.
    }
  }

  if (
    RN.Platform.OS === 'web' &&
    typeof window !== 'undefined' &&
    'Notification' in window &&
    window.Notification.permission === 'granted'
  ) {
    try {
      // eslint-disable-next-line no-new
      new window.Notification(titulo, {
        body: corpo,
        silent: cfg.tipo === 'silenciosa' || cfg.tipo === 'vibracao',
      });
      return 'web';
    } catch {
      // Cai no fallback abaixo.
    }
  }

  return 'alerta';
};
