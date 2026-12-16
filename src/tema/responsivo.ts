import { createContext, useContext, useMemo } from 'react';
import { useWindowDimensions } from 'react-native';
import { SafeAreaInsetsContext, type EdgeInsets } from 'react-native-safe-area-context';

/**
 * Perfis de referência para calibração no Android (One UI / edge-to-edge):
 * - Samsung Galaxy A54 5G: 1080x2340 px (~403 ppi), ~360x780 dp ou 384x832 dp
 * - Samsung Galaxy S25 Edge: 1440x3120 px (~513 ppi), ~384x832 dp ou 412x892 dp
 */
export const PERFIS_CELULAR_REFERENCIA = {
  galaxyA54: {
    nome: 'Samsung Galaxy A54 5G',
    pixelsFisicos: '1080x2340',
    viewportsLogicosDp: [
      { largura: 360, altura: 780 },
      { largura: 384, altura: 832 },
    ],
  },
  galaxyS25Edge: {
    nome: 'Samsung Galaxy S25 Edge',
    pixelsFisicos: '1440x3120',
    viewportsLogicosDp: [
      { largura: 384, altura: 832 },
      { largura: 412, altura: 892 },
    ],
  },
} as const;

const INSETS_ZERO: EdgeInsets = { top: 0, right: 0, bottom: 0, left: 0 };
const CONTEXTO_INSETS_FALLBACK = createContext<EdgeInsets | null>(null);

/**
 * Retorna os insets de área segura do aparelho com fallback seguro para zero
 * quando renderizado fora de um `<SafeAreaProvider>` (ex.: testes unitários).
 */
export const useSafeAreaSegura = (): EdgeInsets =>
  useContext(SafeAreaInsetsContext ?? CONTEXTO_INSETS_FALLBACK) ?? INSETS_ZERO;

/**
 * Métricas de layout derivadas do tamanho da janela.
 *
 * A ideia é a mesma dos "window size classes" do Material 3: existe UM lugar
 * que classifica a janela e todo componente pergunta a ele. Assim o app
 * responde de forma consistente em celulares compactos e altos (Galaxy A54
 * 360-384 dp, Galaxy S25 Edge 384-412 dp), paisagem e tablet/PC.
 *
 * Use sempre via `useMetricas()` (ThemeContext).
 */

/** Até aqui é celular em retrato (cobre A54 360-384 dp e S25 Edge 384-412 dp). */
export const LIMITE_COMPACTA = 420;
/** Celular compacto estreito (<= 390 dp, ex.: Galaxy A54 padrão 360/384 dp). */
export const LIMITE_CELULAR_ESTREITO = 390;
/** A partir daqui cabe mais de uma coluna (tablet, ou celular deitado). */
export const LIMITE_EXPANDIDA = 600;
/** A partir daqui cabem três colunas (tablet grande deitado). */
export const LIMITE_GRANDE = 960;

/** Escala de texto escolhida pelo usuário (pinça na lista ou chips em Ajustes). */
export const ESCALA_TEXTO_PADRAO = 1;
export const ESCALA_TEXTO_MINIMA = 0.85;
export const ESCALA_TEXTO_MAXIMA = 1.6;
/**
 * A pinça é contínua, mas a escala é arredondada nestes degraus antes de virar
 * estado do React: sem isso cada frame do gesto invalidaria o cache de estilos
 * e re-renderizaria a lista inteira.
 */
export const PASSO_ESCALA_TEXTO = 0.05;

/**
 * 'worklet' porque a pinça chama isto de dentro do `.onChange()`, na UI thread
 * — sem a diretiva o Reanimated trata a referência como função remota.
 */
export const limitarEscalaTexto = (valor: number): number => {
  'worklet';
  const limitado = Math.min(ESCALA_TEXTO_MAXIMA, Math.max(ESCALA_TEXTO_MINIMA, valor));
  const emDegraus = Math.round(limitado / PASSO_ESCALA_TEXTO) * PASSO_ESCALA_TEXTO;
  // Duas casas: o degrau é 0,05 e o arredondamento acima devolve coisas como
  // 1.0500000000000003, que quebrariam a comparação com os presets de Ajustes.
  return Math.round(emDegraus * 100) / 100;
};

export type ClasseLargura = 'compacta' | 'media' | 'expandida' | 'grande';

export type Metricas = {
  /**
   * Identidade do layout atual. Só muda quando algo que afeta os estilos muda
   * — é a chave do cache de StyleSheet em `estilos.ts`, por isso NÃO pode
   * conter a largura exata (senão cada pixel de rotação criaria um estilo).
   */
  chave: string;

  largura: number;
  altura: number;
  paisagem: boolean;

  classe: ClasseLargura;
  /** Celular em retrato (<420dp: cobre Galaxy A54 e Galaxy S25 Edge). */
  compacta: boolean;
  /** Qualquer largura de celular (<600dp). */
  eCelular: boolean;
  /** Celular mais estreito (<=390dp: Galaxy A54 360/384dp ou S25 Edge em zoom 384dp). */
  celularEstreito: boolean;
  /** Proporção alongada (>= 2.0 em retrato, típica de 19.5:9 no A54 e S25 Edge). */
  telaAlta: boolean;
  /** Cabe layout de duas ou mais colunas (>=600dp). */
  expandida: boolean;

  /** Colunas da lista de competências. */
  colunas: number;
  /** Margem lateral do conteúdo. */
  margem: number;
  /** Espaçamento base entre blocos. */
  espaco: number;
  /** Largura máxima de uma coluna de leitura — evita linhas gigantes no tablet. */
  larguraMaxConteudo: number;
  /** Largura máxima de um painel modal; em telas largas ele deixa de ocupar tudo. */
  larguraMaxModal: number;
  /** Altura máxima (fração) de um painel modal — em paisagem sobra pouca altura. */
  alturaMaxModal: `${number}%`;

  /**
   * Multiplicador de texto escolhido pelo usuário. Só as folhas criadas com
   * `criarEstilosEscalaveis` (hoje a lista) o aplicam — o resto do app mantém
   * tamanho fixo.
   */
  escalaTexto: number;

  /**
   * Teto para o multiplicador de fonte do sistema, aplicado nos textos densos
   * (abas, selos, indicadores). Sem isto, acessibilidade em "fonte enorme"
   * estoura os chips e a barra de abas.
   */
  fonteMaxDensa: number;
};

const classificar = (largura: number): ClasseLargura => {
  if (largura < LIMITE_COMPACTA) return 'compacta';
  if (largura < LIMITE_EXPANDIDA) return 'media';
  if (largura < LIMITE_GRANDE) return 'expandida';
  return 'grande';
};

const colunasPara = (classe: ClasseLargura): number => {
  if (classe === 'grande') return 3;
  if (classe === 'expandida') return 2;
  return 1;
};

export const calcularMetricas = (
  largura: number,
  altura: number,
  escalaTexto: number = ESCALA_TEXTO_PADRAO,
): Metricas => {
  const classe = classificar(largura);
  const paisagem = largura > altura;
  const compacta = classe === 'compacta';
  const eCelular = largura < LIMITE_EXPANDIDA;
  const celularEstreito = largura <= LIMITE_CELULAR_ESTREITO;
  const telaAlta = !paisagem && largura > 0 && altura / largura >= 2.0;
  const expandida = classe === 'expandida' || classe === 'grande';
  const escala = limitarEscalaTexto(escalaTexto);

  return {
    // A escala entra na chave do cache de estilos: em degraus fixos, então o
    // número de folhas memorizadas continua pequeno.
    chave: `${classe}:${celularEstreito ? 'e' : 'n'}:${telaAlta ? 'a' : 'c'}:${paisagem ? 'p' : 'r'}:${escala.toFixed(2)}`,
    largura,
    altura,
    paisagem,
    classe,
    compacta,
    eCelular,
    celularEstreito,
    telaAlta,
    expandida,
    colunas: colunasPara(classe),
    margem: celularEstreito ? 14 : compacta ? 16 : expandida ? 24 : 18,
    espaco: celularEstreito ? 10 : compacta ? 12 : 14,
    larguraMaxConteudo: 760,
    larguraMaxModal: expandida ? 640 : largura,
    // Em paisagem a janela é baixa; em telas 19.5:9 mantemos folga segura para o punch-hole.
    alturaMaxModal: paisagem ? '96%' : telaAlta ? '86%' : '88%',
    escalaTexto: escala,
    fonteMaxDensa: celularEstreito ? 1.15 : compacta ? 1.2 : 1.3,
  };
};

/**
 * Assina as dimensões da janela e devolve as métricas. Chame isto UMA VEZ, no
 * provedor — os componentes consomem via `useMetricas()`.
 */
export const useMetricasDaJanela = (escalaTexto: number = ESCALA_TEXTO_PADRAO): Metricas => {
  const { width, height } = useWindowDimensions();
  return useMemo(() => calcularMetricas(width, height, escalaTexto), [width, height, escalaTexto]);
};
