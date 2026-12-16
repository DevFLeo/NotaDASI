import AsyncStorage from '@react-native-async-storage/async-storage';
import type { ContatoIntegrado } from './contatosIntegrados';
import { obterColunaKanban } from './kanban';
import type { Registro } from './registros';

export type CategoriaInforme = 'contato' | 'atualizacao_sig';
export type GravidadeInforme = 'critica' | 'atencao';
export type MotivoInforme =
  | 'contato_critico'
  | 'contato_atencao'
  | 'contato_sem_data'
  | 'contato_ausente'
  | 'contato_sinalizado'
  | 'registro_desatualizado'
  | 'registro_urgencia_pendente';

export type StatusRespostaInforme = 'ciencia' | 'possivel_desatualizado';

export type ConfigTemporizadorInformes = {
  ativo: boolean;
  intervaloMinutos: number;
  prazoContatoAtencaoMeses: number;
  prazoContatoCriticoMeses: number;
  prazoRegistroMeses: number;
  notificarAoDisparar: boolean;
  dataReferenciaBase?: string;
};

export type RespostaInforme = {
  idInforme: string;
  entidadeId: string;
  categoria: CategoriaInforme;
  status: StatusRespostaInforme;
  dataHora: string;
  usuario: string;
  nome: string;
  observacao?: string;
};

export type MapaRespostasInformes = Record<string, RespostaInforme>;

export type InformeAtualizacao = {
  id: string;
  entidadeId: string;
  categoria: CategoriaInforme;
  gravidade: GravidadeInforme;
  motivo: MotivoInforme;
  titulo: string;
  subtitulo: string;
  mensagem: string;
  tempoSemAtualizacaoRotulo: string;
  diasSemAtualizacao: number | null;
  mesesSemAtualizacao: number | null;
  ultimaAtualizacaoIso?: string;
  contato?: ContatoIntegrado;
  registro?: Registro;
  resposta?: RespostaInforme;
  pendente: boolean;
};

export type ResumoInformesAtualizacao = {
  itens: InformeAtualizacao[];
  pendentes: InformeAtualizacao[];
  comCiencia: InformeAtualizacao[];
  sinalizadosDesatualizados: InformeAtualizacao[];
  totalPendentes: number;
  totalCriticos: number;
  totalContatosPendentes: number;
  totalSigPendentes: number;
  totalComCiencia: number;
  totalSinalizados: number;
};

export const CHAVE_CONFIG_TEMPORIZADOR = '@notadasi:config-temporizador-informes';
export const CHAVE_RESPOSTAS_INFORMES = '@notadasi:respostas-informes';

export const DIAS_POR_MES = 30;
const MS_POR_DIA = 1000 * 60 * 60 * 24;

export const CONFIG_TEMPORIZADOR_PADRAO: ConfigTemporizadorInformes = {
  ativo: true,
  intervaloMinutos: 60,
  prazoContatoAtencaoMeses: 6,
  prazoContatoCriticoMeses: 8,
  prazoRegistroMeses: 6,
  notificarAoDisparar: true,
  dataReferenciaBase: undefined,
};

export const INTERVALOS_TEMPORIZADOR_SUGERIDOS = [15, 30, 60, 240, 720, 1440] as const;
export const PRAZOS_MESES_SUGERIDOS = [3, 6, 8, 12] as const;

export const gerarIdInformeContato = (contatoId: string): string => `contato:${contatoId}`;
export const gerarIdInformeRegistro = (registroId: string): string => `registro:${registroId}`;

const clampInteiro = (
  valor: unknown,
  min: number,
  max: number,
  fallback: number,
): number => {
  if (typeof valor !== 'number' || !Number.isFinite(valor)) return fallback;
  const inteiro = Math.round(valor);
  return Math.min(max, Math.max(min, inteiro));
};

const validarDataReferenciaBase = (valor: unknown): string | undefined => {
  if (typeof valor !== 'string') return undefined;
  const limpo = valor.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(limpo);
  if (!match) return undefined;

  const ano = Number(match[1]);
  const mes = Number(match[2]);
  const dia = Number(match[3]);
  if (mes < 1 || mes > 12 || dia < 1 || dia > 31) return undefined;

  const dt = new Date(Date.UTC(ano, mes - 1, dia));
  if (
    dt.getUTCFullYear() !== ano ||
    dt.getUTCMonth() !== mes - 1 ||
    dt.getUTCDate() !== dia
  ) {
    return undefined;
  }

  return limpo;
};

/** Normaliza e aplica limites seguros na configuração do temporizador de informes. */
export const normalizarConfigTemporizador = (
  raw?: Partial<ConfigTemporizadorInformes> | null,
): ConfigTemporizadorInformes => {
  const prazoContatoAtencaoMeses = clampInteiro(
    raw?.prazoContatoAtencaoMeses,
    1,
    36,
    CONFIG_TEMPORIZADOR_PADRAO.prazoContatoAtencaoMeses,
  );
  const prazoContatoCriticoMeses = clampInteiro(
    raw?.prazoContatoCriticoMeses,
    prazoContatoAtencaoMeses,
    48,
    Math.max(prazoContatoAtencaoMeses, CONFIG_TEMPORIZADOR_PADRAO.prazoContatoCriticoMeses),
  );

  return {
    ativo:
      typeof raw?.ativo === 'boolean'
        ? raw.ativo
        : CONFIG_TEMPORIZADOR_PADRAO.ativo,
    intervaloMinutos: clampInteiro(
      raw?.intervaloMinutos,
      1,
      10080,
      CONFIG_TEMPORIZADOR_PADRAO.intervaloMinutos,
    ),
    prazoContatoAtencaoMeses,
    prazoContatoCriticoMeses,
    prazoRegistroMeses: clampInteiro(
      raw?.prazoRegistroMeses,
      1,
      36,
      CONFIG_TEMPORIZADOR_PADRAO.prazoRegistroMeses,
    ),
    notificarAoDisparar:
      typeof raw?.notificarAoDisparar === 'boolean'
        ? raw.notificarAoDisparar
        : CONFIG_TEMPORIZADOR_PADRAO.notificarAoDisparar,
    dataReferenciaBase: validarDataReferenciaBase(raw?.dataReferenciaBase),
  };
};

/** Formata o intervalo em minutos para exibição institucional legível. */
export const formatarIntervaloTemporizador = (minutos: number): string => {
  const valor = clampInteiro(minutos, 1, 10080, CONFIG_TEMPORIZADOR_PADRAO.intervaloMinutos);
  if (valor < 60) {
    return `${valor} min`;
  }
  if (valor % 60 === 0) {
    const horas = valor / 60;
    return horas === 1 ? '1 hora' : `${horas} horas`;
  }
  const horas = Math.floor(valor / 60);
  const resto = valor % 60;
  return `${horas}h ${resto}min`;
};

/** Calcula dias, meses (base 30 dias) e rótulo legível desde a última atualização. */
export const calcularTempoSemAtualizacao = (
  dataIso?: string | null,
  agora?: Date,
): { dias: number | null; meses: number | null; rotulo: string } => {
  if (!dataIso) {
    return { dias: null, meses: null, rotulo: 'Sem data registrada' };
  }

  const dataMs = Date.parse(dataIso);
  if (Number.isNaN(dataMs)) {
    return { dias: null, meses: null, rotulo: 'Sem data registrada' };
  }

  const agoraMs = (agora ?? new Date()).getTime();
  const diffMs = Math.max(0, agoraMs - dataMs);
  const dias = Math.floor(diffMs / MS_POR_DIA);
  const meses = Math.floor(dias / DIAS_POR_MES);

  if (dias === 0) {
    return { dias, meses, rotulo: 'Atualizado hoje' };
  }
  if (dias === 1) {
    return { dias, meses, rotulo: 'Há 1 dia' };
  }
  if (meses === 0) {
    return { dias, meses, rotulo: `Há ${dias} dias` };
  }
  if (meses === 1) {
    return { dias, meses, rotulo: 'Há 1 mês' };
  }
  return { dias, meses, rotulo: `Há ${meses} meses` };
};

/** Gera resumo textual conciso da configuração do temporizador de informes. */
export const resumirConfigTemporizador = (cfg: ConfigTemporizadorInformes): string => {
  const normalizada = normalizarConfigTemporizador(cfg);
  if (!normalizada.ativo) {
    return 'Temporizador de informes pausado.';
  }
  const intervalo = formatarIntervaloTemporizador(normalizada.intervaloMinutos);
  return `A cada ${intervalo} · Contatos ${normalizada.prazoContatoAtencaoMeses}/${normalizada.prazoContatoCriticoMeses}m · SIG ${normalizada.prazoRegistroMeses}m`;
};

const dataMaisRecente = (...datas: (string | undefined)[]): string | undefined => {
  let melhorIso: string | undefined;
  let melhorMs = -Infinity;
  for (const iso of datas) {
    if (!iso) continue;
    const ms = Date.parse(iso);
    if (!Number.isNaN(ms) && ms > melhorMs) {
      melhorMs = ms;
      melhorIso = iso;
    }
  }
  return melhorIso;
};

const ehMaisRecente = (dataA?: string, dataB?: string): boolean => {
  if (!dataA || !dataB) return false;
  const msA = Date.parse(dataA);
  const msB = Date.parse(dataB);
  if (Number.isNaN(msA) || Number.isNaN(msB)) return false;
  return msA > msB;
};

const verificarCienciaValida = (
  resposta: RespostaInforme | undefined,
  prazoMeses: number,
  agora: Date,
): boolean => {
  if (!resposta || resposta.status !== 'ciencia') return false;
  const tempoCiencia = calcularTempoSemAtualizacao(resposta.dataHora, agora);
  return tempoCiencia.meses !== null && tempoCiencia.meses < prazoMeses;
};

const avaliarContato = (
  contato: ContatoIntegrado,
  cfg: ConfigTemporizadorInformes,
  respostas: MapaRespostasInformes,
  agora: Date,
): InformeAtualizacao | null => {
  const idInforme = gerarIdInformeContato(contato.id);
  const respostaBruta = respostas[idInforme];
  const respostaAtual =
    respostaBruta && ehMaisRecente(contato.atualizadoEm, respostaBruta.dataHora)
      ? undefined
      : respostaBruta;

  const dataEfetiva =
    contato.atualizadoEm || contato.criadoEm || cfg.dataReferenciaBase;
  const tempo = calcularTempoSemAtualizacao(dataEfetiva, agora);

  const subtitulo = [contato.secretaria, contato.setorSigla || contato.setor]
    .filter(Boolean)
    .join(' · ');

  let motivo: MotivoInforme | null = null;
  let gravidade: GravidadeInforme = 'atencao';
  let mensagem = '';

  if (respostaAtual?.status === 'possivel_desatualizado') {
    motivo = 'contato_sinalizado';
    gravidade = 'critica';
    mensagem = respostaAtual.observacao
      ? `Contato sinalizado como possivelmente desatualizado: ${respostaAtual.observacao}`
      : 'Contato sinalizado como possivelmente desatualizado. Recomenda-se revisar telefone, ramal e e-mail.';
  } else if (contato.semContato) {
    motivo = 'contato_ausente';
    gravidade = 'critica';
    mensagem = 'Contato sem telefone, ramal ou e-mail institucional cadastrado.';
  } else if (tempo.meses !== null) {
    if (tempo.meses >= cfg.prazoContatoCriticoMeses) {
      motivo = 'contato_critico';
      gravidade = 'critica';
      mensagem = `Contato sem atualização ${tempo.rotulo.toLowerCase()} (prazo crítico de ${cfg.prazoContatoCriticoMeses} meses atingido).`;
    } else if (tempo.meses >= cfg.prazoContatoAtencaoMeses) {
      motivo = 'contato_atencao';
      gravidade = 'atencao';
      mensagem = `Contato sem atualização ${tempo.rotulo.toLowerCase()} (prazo de atenção de ${cfg.prazoContatoAtencaoMeses} meses atingido).`;
    }
  } else {
    motivo = 'contato_sem_data';
    gravidade = 'atencao';
    mensagem =
      'Contato sem data de atualização registrada. Confirme os dados para iniciar o acompanhamento.';
  }

  if (!motivo) return null;

  const cienciaValida =
    motivo !== 'contato_sinalizado' &&
    verificarCienciaValida(respostaAtual, cfg.prazoContatoAtencaoMeses, agora);

  const pendente = motivo === 'contato_sinalizado' ? true : !cienciaValida;
  const respostaEfetiva =
    motivo === 'contato_sinalizado' || cienciaValida ? respostaAtual : undefined;

  return {
    id: idInforme,
    entidadeId: contato.id,
    categoria: 'contato',
    gravidade,
    motivo,
    titulo: contato.nome,
    subtitulo,
    mensagem,
    tempoSemAtualizacaoRotulo: tempo.rotulo,
    diasSemAtualizacao: tempo.dias,
    mesesSemAtualizacao: tempo.meses,
    ultimaAtualizacaoIso: dataEfetiva,
    contato,
    resposta: respostaEfetiva,
    pendente,
  };
};

const avaliarRegistroSig = (
  registro: Registro,
  cfg: ConfigTemporizadorInformes,
  respostas: MapaRespostasInformes,
  agora: Date,
): InformeAtualizacao | null => {
  const idInforme = gerarIdInformeRegistro(registro.id);
  const ultimoComentarioDataHora = dataMaisRecente(
    ...(registro.comentarios ?? []).map((c) => c.dataHora),
  );
  const ultimaMovimentacao = dataMaisRecente(
    registro.atualizadoEm,
    registro.kanban?.atualizadoEm,
    ultimoComentarioDataHora,
  );
  const dataEfetiva = dataMaisRecente(
    ultimaMovimentacao,
    registro.criadoEm,
    cfg.dataReferenciaBase,
  );

  const respostaBruta = respostas[idInforme];
  const respostaAtual =
    respostaBruta && ehMaisRecente(ultimaMovimentacao, respostaBruta.dataHora)
      ? undefined
      : respostaBruta;

  const tempo = calcularTempoSemAtualizacao(dataEfetiva, agora);

  let motivo: MotivoInforme | null = null;
  let gravidade: GravidadeInforme = 'atencao';
  let mensagem = '';

  if (dataEfetiva && tempo.meses !== null) {
    if (tempo.meses >= cfg.prazoRegistroMeses) {
      motivo = 'registro_desatualizado';
      gravidade = tempo.meses >= cfg.prazoRegistroMeses + 2 ? 'critica' : 'atencao';
      mensagem = `Competência sem movimentação ${tempo.rotulo.toLowerCase()} (prazo de ${cfg.prazoRegistroMeses} meses atingido).`;
    }
  } else if (obterColunaKanban(registro) === 'urgencia' || registro.temProblema === true) {
    motivo = 'registro_urgencia_pendente';
    gravidade = 'critica';
    mensagem =
      'Competência em urgência ou com problema no SIG aguardando atualização e registro de data.';
  }

  if (!motivo) return null;

  const cienciaValida = verificarCienciaValida(
    respostaAtual,
    cfg.prazoRegistroMeses,
    agora,
  );

  const subtitulo = [
    registro.departamentoSigla || registro.departamento,
    registro.setorSigla || registro.setor,
    registro.responsavel,
  ]
    .filter(Boolean)
    .join(' · ');

  return {
    id: idInforme,
    entidadeId: registro.id,
    categoria: 'atualizacao_sig',
    gravidade,
    motivo,
    titulo: registro.competencia || registro.setor || 'Competência SIG',
    subtitulo,
    mensagem,
    tempoSemAtualizacaoRotulo: tempo.rotulo,
    diasSemAtualizacao: tempo.dias,
    mesesSemAtualizacao: tempo.meses,
    ultimaAtualizacaoIso: dataEfetiva,
    registro,
    resposta: cienciaValida ? respostaAtual : undefined,
    pendente: !cienciaValida,
  };
};

/** Avalia contatos e registros do SIG gerando os informes de atualização ordenados por prioridade. */
export const avaliarInformesAtualizacao = (params: {
  contatos: ContatoIntegrado[];
  registros: Registro[];
  config: ConfigTemporizadorInformes;
  respostas?: MapaRespostasInformes;
  agora?: Date;
}): ResumoInformesAtualizacao => {
  const cfg = normalizarConfigTemporizador(params.config);
  const agora = params.agora ?? new Date();
  const respostas = params.respostas ?? {};

  const itens: InformeAtualizacao[] = [];

  for (const contato of params.contatos) {
    const informe = avaliarContato(contato, cfg, respostas, agora);
    if (informe) itens.push(informe);
  }

  for (const registro of params.registros) {
    const informe = avaliarRegistroSig(registro, cfg, respostas, agora);
    if (informe) itens.push(informe);
  }

  itens.sort((a, b) => {
    if (a.pendente !== b.pendente) {
      return a.pendente ? -1 : 1;
    }
    if (a.gravidade !== b.gravidade) {
      return a.gravidade === 'critica' ? -1 : 1;
    }
    const diasA = a.diasSemAtualizacao ?? -1;
    const diasB = b.diasSemAtualizacao ?? -1;
    if (diasA !== diasB) {
      return diasB - diasA;
    }
    if (a.categoria !== b.categoria) {
      return a.categoria === 'contato' ? -1 : 1;
    }
    return a.titulo.localeCompare(b.titulo, 'pt-BR');
  });

  const pendentes = itens.filter((i) => i.pendente);
  const comCiencia = itens.filter((i) => !i.pendente && i.resposta?.status === 'ciencia');
  const sinalizadosDesatualizados = itens.filter(
    (i) => i.resposta?.status === 'possivel_desatualizado',
  );

  return {
    itens,
    pendentes,
    comCiencia,
    sinalizadosDesatualizados,
    totalPendentes: pendentes.length,
    totalCriticos: pendentes.filter((i) => i.gravidade === 'critica').length,
    totalContatosPendentes: pendentes.filter((i) => i.categoria === 'contato').length,
    totalSigPendentes: pendentes.filter((i) => i.categoria === 'atualizacao_sig').length,
    totalComCiencia: comCiencia.length,
    totalSinalizados: sinalizadosDesatualizados.length,
  };
};

/** Lê a configuração persistida do temporizador de informes mesclada aos padrões seguros. */
export const lerConfigTemporizador = async (): Promise<ConfigTemporizadorInformes> => {
  try {
    const bruto = await AsyncStorage.getItem(CHAVE_CONFIG_TEMPORIZADOR);
    if (!bruto) return { ...CONFIG_TEMPORIZADOR_PADRAO };
    const parsed = JSON.parse(bruto);
    if (!parsed || typeof parsed !== 'object') {
      return { ...CONFIG_TEMPORIZADOR_PADRAO };
    }
    return normalizarConfigTemporizador(parsed);
  } catch {
    return { ...CONFIG_TEMPORIZADOR_PADRAO };
  }
};

/** Salva a configuração normalizada do temporizador de informes no AsyncStorage. */
export const salvarConfigTemporizador = async (
  cfg: Partial<ConfigTemporizadorInformes>,
): Promise<ConfigTemporizadorInformes> => {
  const normalizada = normalizarConfigTemporizador(cfg);
  try {
    await AsyncStorage.setItem(CHAVE_CONFIG_TEMPORIZADOR, JSON.stringify(normalizada));
  } catch {
    // Falha de armazenamento não deve interromper o uso do aplicativo.
  }
  return normalizada;
};

/** Lê o mapa persistido de respostas aos informes (ciência / possível desatualizado). */
export const lerRespostasInformes = async (): Promise<MapaRespostasInformes> => {
  try {
    const bruto = await AsyncStorage.getItem(CHAVE_RESPOSTAS_INFORMES);
    if (!bruto) return {};
    const parsed = JSON.parse(bruto);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {};
    }
    return parsed as MapaRespostasInformes;
  } catch {
    return {};
  }
};

/** Salva o mapa de respostas aos informes no AsyncStorage. */
export const salvarRespostasInformes = async (
  mapa: MapaRespostasInformes,
): Promise<void> => {
  try {
    await AsyncStorage.setItem(CHAVE_RESPOSTAS_INFORMES, JSON.stringify(mapa));
  } catch {
    // Falha de armazenamento não deve interromper o uso do aplicativo.
  }
};
