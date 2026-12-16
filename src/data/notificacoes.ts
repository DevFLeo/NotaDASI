import AsyncStorage from '@react-native-async-storage/async-storage';

export type TipoNotificacao = 'alerta_completo' | 'som' | 'vibracao' | 'silenciosa';

export type ModoEntregaNotificacao = 'horario_agendado' | 'imediata_e_resumo';

export type CategoriaEventoNotificacao = 'ciencia' | 'observacao';

export type ConfigNotificacoes = {
  ativas: boolean;
  horarioRecebimento: string;
  notificarCiencia: boolean;
  notificarObservacao: boolean;
  tipo: TipoNotificacao;
  modoEntrega: ModoEntregaNotificacao;
};

export const CHAVE_CONFIG_NOTIFICACOES = '@notadasi:config-notificacoes';

export const CONFIG_NOTIFICACOES_PADRAO: ConfigNotificacoes = {
  ativas: true,
  horarioRecebimento: '08:00',
  notificarCiencia: true,
  notificarObservacao: true,
  tipo: 'alerta_completo',
  modoEntrega: 'horario_agendado',
};

export const HORARIOS_NOTIFICACAO_SUGERIDOS = [
  '07:30',
  '08:00',
  '09:00',
  '13:30',
  '14:00',
  '17:00',
] as const;

export const OPCOES_TIPO_NOTIFICACAO: {
  valor: TipoNotificacao;
  rotulo: string;
  descricao: string;
}[] = [
  {
    valor: 'alerta_completo',
    rotulo: 'Som e vibração',
    descricao: 'Prioridade alta na central',
  },
  {
    valor: 'som',
    rotulo: 'Apenas som',
    descricao: 'Aviso sonoro institucional',
  },
  {
    valor: 'vibracao',
    rotulo: 'Apenas vibração',
    descricao: 'Discreto para reuniões',
  },
  {
    valor: 'silenciosa',
    rotulo: 'Silenciosa',
    descricao: 'Somente registro na bandeja',
  },
];

export const OPCOES_MODO_ENTREGA: {
  valor: ModoEntregaNotificacao;
  rotulo: string;
  descricao: string;
}[] = [
  {
    valor: 'horario_agendado',
    rotulo: 'No horário agendado',
    descricao: 'Envia resumo diário no horário escolhido',
  },
  {
    valor: 'imediata_e_resumo',
    rotulo: 'Imediata e no horário',
    descricao: 'Avisa no ato do evento e no resumo diário',
  },
];

const REGEX_HORARIO_HHMM = /^([01]\d|2[0-3]):([0-5]\d)$/;

/** Valida se o texto está exatamente no formato 24h HH:MM (00:00 a 23:59). */
export const validarHorarioHHMM = (valor: string): boolean =>
  REGEX_HORARIO_HHMM.test(valor.trim());

/**
 * Normaliza variações comuns de horário (ex.: "8:00", "0830", "8:5") para "HH:MM".
 * Retorna `fallback` caso o valor seja inválido (ex.: hora >= 24 ou minuto >= 60).
 */
export const normalizarHorarioHHMM = (valor: string, fallback = '08:00'): string => {
  const limpo = valor.trim();
  if (!limpo) return fallback;

  if (REGEX_HORARIO_HHMM.test(limpo)) {
    return limpo;
  }

  // Formato H:MM ou HH:M (ex.: "8:00", "9:5")
  const matchDoisPontos = limpo.match(/^(\d{1,2}):(\d{1,2})$/);
  if (matchDoisPontos) {
    const hora = Number(matchDoisPontos[1]);
    const min = Number(matchDoisPontos[2]);
    if (hora >= 0 && hora <= 23 && min >= 0 && min <= 59) {
      return `${String(hora).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
    }
    return fallback;
  }

  // Formato compacto HHMM (ex.: "0830", "1415")
  const digitos = limpo.replace(/\D/g, '');
  if (digitos.length === 4) {
    const hora = Number(digitos.slice(0, 2));
    const min = Number(digitos.slice(2, 4));
    if (hora >= 0 && hora <= 23 && min >= 0 && min <= 59) {
      return `${digitos.slice(0, 2)}:${digitos.slice(2, 4)}`;
    }
  }

  return fallback;
};

/** Extrai hora e minuto numéricos de uma string HH:MM já normalizada. */
export const extrairHoraMinuto = (horario: string): { hora: number; minuto: number } => {
  const normalizado = normalizarHorarioHHMM(horario);
  const [h, m] = normalizado.split(':').map(Number);
  return { hora: h, minuto: m };
};

/** Indica se a configuração atual autoriza disparar notificações para a categoria informada. */
export const deveNotificarEvento = (
  cfg: ConfigNotificacoes,
  categoria: CategoriaEventoNotificacao,
): boolean => {
  if (!cfg.ativas) return false;
  return categoria === 'ciencia' ? cfg.notificarCiencia : cfg.notificarObservacao;
};

/** Gera resumo textual institucional da configuração ativa de notificações. */
export const resumirConfigNotificacoes = (cfg: ConfigNotificacoes): string => {
  if (!cfg.ativas) {
    return 'Notificações desativadas neste aparelho.';
  }

  const categorias: string[] = [];
  if (cfg.notificarCiencia) categorias.push('Ciência');
  if (cfg.notificarObservacao) categorias.push('Observação');

  const textoCategorias =
    categorias.length > 0 ? categorias.join(' e ') : 'Nenhuma categoria selecionada';

  const opcaoTipo =
    OPCOES_TIPO_NOTIFICACAO.find((o) => o.valor === cfg.tipo)?.rotulo ?? 'Som e vibração';

  const horario = normalizarHorarioHHMM(cfg.horarioRecebimento);
  return `Ativas às ${horario} · ${textoCategorias} · ${opcaoTipo}`;
};

const TIPOS_VALIDOS = new Set<TipoNotificacao>([
  'alerta_completo',
  'som',
  'vibracao',
  'silenciosa',
]);

const MODOS_VALIDOS = new Set<ModoEntregaNotificacao>([
  'horario_agendado',
  'imediata_e_resumo',
]);

/** Lê a configuração persistida de notificações mesclada aos padrões seguros. */
export const lerConfigNotificacoes = async (): Promise<ConfigNotificacoes> => {
  try {
    const bruto = await AsyncStorage.getItem(CHAVE_CONFIG_NOTIFICACOES);
    if (!bruto) return { ...CONFIG_NOTIFICACOES_PADRAO };
    const parsed = JSON.parse(bruto);
    if (!parsed || typeof parsed !== 'object') {
      return { ...CONFIG_NOTIFICACOES_PADRAO };
    }
    return {
      ativas:
        typeof parsed.ativas === 'boolean'
          ? parsed.ativas
          : CONFIG_NOTIFICACOES_PADRAO.ativas,
      horarioRecebimento: normalizarHorarioHHMM(
        typeof parsed.horarioRecebimento === 'string'
          ? parsed.horarioRecebimento
          : CONFIG_NOTIFICACOES_PADRAO.horarioRecebimento,
      ),
      notificarCiencia:
        typeof parsed.notificarCiencia === 'boolean'
          ? parsed.notificarCiencia
          : CONFIG_NOTIFICACOES_PADRAO.notificarCiencia,
      notificarObservacao:
        typeof parsed.notificarObservacao === 'boolean'
          ? parsed.notificarObservacao
          : CONFIG_NOTIFICACOES_PADRAO.notificarObservacao,
      tipo: TIPOS_VALIDOS.has(parsed.tipo)
        ? parsed.tipo
        : CONFIG_NOTIFICACOES_PADRAO.tipo,
      modoEntrega: MODOS_VALIDOS.has(parsed.modoEntrega)
        ? parsed.modoEntrega
        : CONFIG_NOTIFICACOES_PADRAO.modoEntrega,
    };
  } catch {
    return { ...CONFIG_NOTIFICACOES_PADRAO };
  }
};

/** Salva a configuração de notificações no armazenamento local do dispositivo. */
export const salvarConfigNotificacoes = async (
  cfg: ConfigNotificacoes,
): Promise<void> => {
  try {
    const sanitizada: ConfigNotificacoes = {
      ...cfg,
      horarioRecebimento: normalizarHorarioHHMM(cfg.horarioRecebimento),
    };
    await AsyncStorage.setItem(CHAVE_CONFIG_NOTIFICACOES, JSON.stringify(sanitizada));
  } catch {
    // Falha de armazenamento não deve interromper o uso da tela de ajustes.
  }
};
