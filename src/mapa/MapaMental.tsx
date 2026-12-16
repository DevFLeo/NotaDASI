import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type LayoutChangeEvent,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import Svg, { Line } from 'react-native-svg';
import {
  textoPesquisavelDaAnotacao,
  type Anotacao,
  type Campo,
} from '../data/campos';
import {
  textoPesquisavelContato,
  type ContatoIntegrado,
} from '../data/contatosIntegrados';
import {
  obterColunaKanban,
  obterCoresColunaKanban,
  rotuloColunaKanban,
} from '../data/kanban';
import { textoPesquisavel, type Registro } from '../data/registros';
import { useTema } from '../tema/ThemeContext';
import type { Tema } from '../tema/cores';
import BuscaLupa from './BuscaLupa';
import {
  ligacoesPorCamada,
  montarMapa,
  montarMapaDeAnotacoes,
  montarMapaDeContatos,
  type NoMapa,
} from './layout';
import { lerPosicoes, salvarPosicoes, type PosicoesSalvas } from './posicoes';

type Props = {
  /** Cofre ativo: decide se o mapa é o do levantamento, contatos ou campo livre. */
  campo: Campo;
  registros: Registro[];
  anotacoes: Anotacao[];
  contatos?: ContatoIntegrado[];
  idSelecionado?: string;
  idContatoSelecionado?: string;
  aoSelecionar?: (registro: Registro) => void;
  aoSelecionarContato?: (contato: ContatoIntegrado) => void;
  /**
   * Abre o formulario de criacao. Se um setor estiver expandido no momento,
   * MapaMental sugere os dados de lotacao dele (nova competencia no MESMO
   * setor); senao, o formulario abre em branco (nasce uma secretaria nova).
   */
  aoCriar: (sugestao?: Partial<Registro>) => void;
  aoAbrirAnotacao: (anotacao: Anotacao) => void;
  aoCriarAnotacao: () => void;
};

const ESCALA_MINIMA = 0.25;
const ESCALA_MAXIMA = 2.5;
const ESCALA_INICIAL = 0.75;
const FATOR_ZOOM_BOTAO = 1.35;
const MARGEM_AJUSTE_TELA = 60;

// 'worklet' é necessário porque esta função é chamada de dentro do
// .onUpdate() da pinça, que roda na UI thread — sem a diretiva, o Reanimated
// trata a referência como uma função remota e quebra ao tentar chamá-la ali.
const limitarEscala = (valor: number): number => {
  'worklet';
  return Math.min(ESCALA_MAXIMA, Math.max(ESCALA_MINIMA, valor));
};

/**
 * Mapa mental interativo (estilo bloco de notas da Xiaomi):
 *
 * - Arrastar o fundo move o mapa inteiro (pan).
 * - Pinca com dois dedos aplica zoom.
 * - Cada no pode ser arrastado individualmente; a posicao fica salva.
 * - Tocar numa secretaria expande/recolhe os projetos dela.
 * - O menu de campos (os cofres) abre segurando a aba na barra de baixo.
 * - Linhas tracejadas ligam projetos de secretarias diferentes que tem o mesmo cargo.
 *
 * Num campo livre o mapa e mais simples: a raiz e o nome do cofre e cada item
 * cadastrado vira um no ao redor (ver montarMapaDeAnotacoes).
 */
const MapaMental: React.FC<Props> = ({
  campo,
  registros,
  anotacoes,
  contatos = [],
  idSelecionado,
  idContatoSelecionado,
  aoSelecionar,
  aoSelecionarContato,
  aoCriar,
  aoAbrirAnotacao,
  aoCriarAnotacao,
}) => {
  const tema = useTema();
  const estilos = criarEstilos(tema);
  const janela = useWindowDimensions();

  /**
   * A câmera trabalha sobre a área REAL do mapa, não sobre a janela.
   *
   * No celular as duas coisas são a mesma e isto não muda nada. No PC o mapa
   * divide a tela com o painel de 35% (ver pc/CascaPC.tsx): medindo a janela,
   * a raiz do mapa seria centralizada num ponto que fica atrás do painel, e o
   * "ajustar à tela" calcularia um zoom para uma largura que o mapa não tem.
   *
   * A janela serve de valor inicial só porque o primeiro render acontece antes
   * do onLayout — sem isso o mapa apareceria no canto por um quadro.
   */
  const [area, setArea] = useState({ largura: janela.width, altura: janela.height });
  const areaRef = useRef(area);
  const larguraTela = area.largura;
  const alturaTela = area.altura;

  const [expandidos, setExpandidos] = useState<Set<string>>(() => new Set());
  const [idFocado, setIdFocado] = useState<string | null>(null);
  const [posicoesSalvas, setPosicoesSalvas] = useState<PosicoesSalvas>({});
  const [carregado, setCarregado] = useState(false);
  const [termoBusca, setTermoBusca] = useState('');
  const [buscaAberta, setBuscaAberta] = useState(false);

  const eCampoLivre = campo.tipo === 'livre';
  const eCampoContatos = campo.tipo === 'contatos';

  // Ao trocar de campo (ex.: SIG -> Contatos), inicia com os nós recolhidos de forma limpa
  useEffect(() => {
    setExpandidos(new Set());
    setIdFocado(null);
  }, [campo.id]);

  useEffect(() => {
    let ativo = true;

    lerPosicoes().then((posicoes) => {
      if (ativo) {
        setPosicoesSalvas(posicoes);
        setCarregado(true);
      }
    });

    return () => {
      ativo = false;
    };
  }, []);

  const { nos, ligacoes } = useMemo(
    () =>
      eCampoContatos
        ? montarMapaDeContatos(contatos, expandidos)
        : eCampoLivre
          ? montarMapaDeAnotacoes(campo, anotacoes)
          : montarMapa(registros, expandidos),
    [eCampoContatos, eCampoLivre, campo, anotacoes, contatos, registros, expandidos],
  );

  // As ligacoes por camada so existem no levantamento do SIG — um campo livre
  // ou contatos nao tem "informacoes acessadas" para cruzar.
  const ligacoesExtras = useMemo(
    () => (eCampoLivre || eCampoContatos ? [] : ligacoesPorCamada(nos)),
    [eCampoLivre, eCampoContatos, nos],
  );

  // Busca da lupa: em vez de esconder nós (o que desmontaria o mapa a cada
  // tecla), os que não batem ficam apagados — o desenho continua inteiro e a
  // vizinhança do resultado segue visível.
  const idsEncontrados = useMemo(() => {
    const termo = termoBusca.trim().toLowerCase();
    if (!termo) {
      return null;
    }

    const combina = (no: NoMapa): boolean => {
      const alvo = [
        no.rotulo,
        no.subtitulo ?? '',
        no.registro ? textoPesquisavel(no.registro) : '',
        no.anotacao ? textoPesquisavelDaAnotacao(campo, no.anotacao) : '',
        no.contato ? textoPesquisavelContato(no.contato) : '',
      ]
        .join(' ')
        .toLowerCase();
      return alvo.includes(termo);
    };

    return new Set(nos.filter(combina).map((no) => no.id));
  }, [campo, nos, termoBusca]);

  // Posicao efetiva de cada no: a arrastada pelo usuario vence o layout automatico.
  const posicaoDe = useCallback(
    (no: NoMapa) => posicoesSalvas[no.id] ?? { x: no.x, y: no.y },
    [posicoesSalvas],
  );

  const registrarPosicao = useCallback((id: string, x: number, y: number) => {
    setPosicoesSalvas((atual) => {
      const proximo = { ...atual, [id]: { x, y } };
      salvarPosicoes(proximo);
      return proximo;
    });
  }, []);

  // Se algum setor estiver expandido, "+" cria mais uma competencia nele;
  // senao, abre em branco (o usuario nomeia uma secretaria/setor nova).
  const criarNoContexto = useCallback(() => {
    const [siglaExpandida] = expandidos;
    const registroDoSetor = siglaExpandida
      ? registros.find((r) => (r.setorSigla || r.setor) === siglaExpandida)
      : undefined;

    if (!registroDoSetor) {
      aoCriar();
      return;
    }

    aoCriar({
      departamento: registroDoSetor.departamento,
      departamentoSigla: registroDoSetor.departamentoSigla,
      departamentoResponsavel: registroDoSetor.departamentoResponsavel,
      departamentoCargo: registroDoSetor.departamentoCargo,
      setor: registroDoSetor.setor,
      setorSigla: registroDoSetor.setorSigla,
      responsavel: registroDoSetor.responsavel,
      cargo: registroDoSetor.cargo,
    });
  }, [aoCriar, expandidos, registros]);

  const ultimoTempoSetor = useRef<{ [sigla: string]: number }>({});
  const alternarSetor = useCallback((sigla: string) => {
    const agora = Date.now();
    const anterior = ultimoTempoSetor.current[sigla] || 0;
    ultimoTempoSetor.current[sigla] = agora;

    setExpandidos((atual) => {
      const proximo = new Set(atual);
      if (proximo.has(sigla)) {
        // Se foi aberto há menos de 650ms, foi um clique duplo/rápido (2x) para abrir!
        // Mantém aberto em vez de fechar imediatamente.
        if (agora - anterior < 650) {
          return proximo;
        }
        proximo.delete(sigla);
      } else {
        proximo.add(sigla);
      }
      return proximo;
    });
  }, []);

  // ---- Camera (pan + zoom) -------------------------------------------------
  // Formula da câmera: posição na tela = posição no mundo * escala + deslocamento.
  // (ver estiloCamera abaixo — a ordem [translate, scale] do transform implica nisso)
  const deslocX = useSharedValue(larguraTela / 2);
  const deslocY = useSharedValue(alturaTela / 2);
  const escala = useSharedValue(ESCALA_INICIAL);

  const escalaInicial = useSharedValue(ESCALA_INICIAL);

  /**
   * Redimensionar a área (abrir/fechar o painel no PC, girar o celular) desloca
   * a câmera por METADE da diferença: o que estava no centro continua no
   * centro. Sem isso, abrir o painel empurraria o mapa para fora da vista.
   */
  const aoMedirArea = useCallback(
    (evento: LayoutChangeEvent) => {
      const { width, height } = evento.nativeEvent.layout;

      if (width <= 0 || height <= 0) {
        return;
      }

      const anterior = areaRef.current;
      if (Math.abs(anterior.largura - width) < 1 && Math.abs(anterior.altura - height) < 1) {
        return;
      }

      deslocX.value += (width - anterior.largura) / 2;
      deslocY.value += (height - anterior.altura) / 2;

      areaRef.current = { largura: width, altura: height };
      setArea(areaRef.current);
    },
    [deslocX, deslocY],
  );

  // Incremental (soma o delta desde o ultimo frame, em vez de recalcular a
  // partir do inicio do gesto) — assim compõe corretamente com o pinça
  // rodando ao mesmo tempo (Gesture.Simultaneous), sem os dois gestos
  // sobrescreverem o valor um do outro.
  // minDistance(6) garante que um clique do mouse ou toque estático sobre um nó
  // NUNCA seja capturado como pan da câmera.
  const gestoPan = Gesture.Pan()
    .minDistance(6)
    .averageTouches(true)
    .onChange((evento) => {
      deslocX.value += evento.changeX;
      deslocY.value += evento.changeY;
    });

  // Pinça: zoom centrado no ponto ENTRE OS DEDOS (focalX/focalY), nao num
  // pivo fixo — e por isso que dá pra "beliscar" um nó específico e ele fica
  // sob os dedos em vez de escorregar para o canto da tela. O ajuste do
  // deslocamento usa a razao de escala DESDE O ULTIMO FRAME (nao desde o
  // inicio do gesto), o que permite compor com o pan simultâneo sem os dois
  // gestos brigarem pelo mesmo valor.
  const gestoPinca = Gesture.Pinch()
    .onBegin(() => {
      escalaInicial.value = escala.value;
    })
    .onUpdate((evento) => {
      const novaEscala = limitarEscala(escalaInicial.value * evento.scale);
      const fatorDesdeUltimoFrame = novaEscala / escala.value;
      deslocX.value = evento.focalX - (evento.focalX - deslocX.value) * fatorDesdeUltimoFrame;
      deslocY.value = evento.focalY - (evento.focalY - deslocY.value) * fatorDesdeUltimoFrame;
      escala.value = novaEscala;
    });

  const gestoCamera = Gesture.Simultaneous(gestoPan, gestoPinca);

  const estiloCamera = useAnimatedStyle(() => ({
    transform: [
      { translateX: deslocX.value },
      { translateY: deslocY.value },
      { scale: escala.value },
    ],
  }));

  // Aproxima/afasta mantendo o centro da tela fixo no mesmo ponto do mundo.
  const aplicarZoom = useCallback(
    (fator: number) => {
      const escalaAtual = escala.value;
      const novaEscala = limitarEscala(escalaAtual * fator);

      const centroTelaX = larguraTela / 2;
      const centroTelaY = alturaTela / 2;
      const mundoX = (centroTelaX - deslocX.value) / escalaAtual;
      const mundoY = (centroTelaY - deslocY.value) / escalaAtual;

      escala.value = withSpring(novaEscala, { damping: 20 });
      deslocX.value = withSpring(centroTelaX - mundoX * novaEscala, { damping: 20 });
      deslocY.value = withSpring(centroTelaY - mundoY * novaEscala, { damping: 20 });
    },
    [alturaTela, deslocX, deslocY, escala, larguraTela],
  );

  // Volta ao enquadramento inicial (raiz centralizada, escala padrão).
  const centralizarMapa = useCallback(() => {
    escala.value = withSpring(ESCALA_INICIAL, { damping: 20 });
    deslocX.value = withSpring(larguraTela / 2, { damping: 20 });
    deslocY.value = withSpring(alturaTela / 2, { damping: 20 });
  }, [alturaTela, deslocX, deslocY, escala, larguraTela]);

  // Calcula a caixa que envolve todos os nós visíveis e ajusta escala/deslocamento
  // para que caibam inteiros na tela (com margem), centralizados.
  const ajustarATela = useCallback(() => {
    if (nos.length === 0) {
      return;
    }

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    nos.forEach((no) => {
      const posicao = posicaoDe(no);
      minX = Math.min(minX, posicao.x - no.largura / 2);
      maxX = Math.max(maxX, posicao.x + no.largura / 2);
      minY = Math.min(minY, posicao.y - no.altura / 2);
      maxY = Math.max(maxY, posicao.y + no.altura / 2);
    });

    const larguraConteudo = Math.max(maxX - minX, 1);
    const alturaConteudo = Math.max(maxY - minY, 1);

    const novaEscala = limitarEscala(
      Math.min(
        (larguraTela - MARGEM_AJUSTE_TELA * 2) / larguraConteudo,
        (alturaTela - MARGEM_AJUSTE_TELA * 2) / alturaConteudo,
      ),
    );

    const centroX = (minX + maxX) / 2;
    const centroY = (minY + maxY) / 2;

    escala.value = withSpring(novaEscala, { damping: 20 });
    deslocX.value = withSpring(larguraTela / 2 - centroX * novaEscala, { damping: 20 });
    deslocY.value = withSpring(alturaTela / 2 - centroY * novaEscala, { damping: 20 });
  }, [alturaTela, deslocX, deslocY, escala, larguraTela, nos, posicaoDe]);

  // Suporte a zoom suave pela roda do mouse no PC (Web)
  const containerRef = useRef<any>(null);
  useEffect(() => {
    if (Platform.OS !== 'web' || !containerRef.current) return;
    const el = containerRef.current;
    const node = el.getScrollableNode?.() || el;
    if (!node || !node.addEventListener) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      const delta = e.deltaY;
      // Rolagem para cima aproxima; para baixo afasta
      const fator = delta < 0 ? 1.13 : 0.88;
      const rect = node.getBoundingClientRect();
      const mouseX = e.clientX - rect.left;
      const mouseY = e.clientY - rect.top;

      const escalaAtual = escala.value;
      const novaEscala = limitarEscala(escalaAtual * fator);
      const fatorReal = novaEscala / escalaAtual;

      deslocX.value = mouseX - (mouseX - deslocX.value) * fatorReal;
      deslocY.value = mouseY - (mouseY - deslocY.value) * fatorReal;
      escala.value = novaEscala;
    };

    node.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      node.removeEventListener('wheel', handleWheel);
    };
  }, [deslocX, deslocY, escala]);

  // Atalhos de teclado no PC (+/-, 0 para centralizar, F para ajustar)
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        return;
      }
      if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        aplicarZoom(FATOR_ZOOM_BOTAO);
      } else if (e.key === '-' || e.key === '_') {
        e.preventDefault();
        aplicarZoom(1 / FATOR_ZOOM_BOTAO);
      } else if (e.key === '0') {
        e.preventDefault();
        centralizarMapa();
      } else if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        ajustarATela();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [aplicarZoom, centralizarMapa, ajustarATela]);

  if (!carregado) {
    return (
      <View style={estilos.carregando}>
        <Text style={estilos.textoCarregando}>Montando o mapa...</Text>
      </View>
    );
  }

  return (
    <View ref={containerRef} style={estilos.container} onLayout={aoMedirArea}>
      <GestureDetector gesture={gestoCamera}>
        <View style={estilos.areaGesto} collapsable={false}>
          <Animated.View style={[estilos.camera, estiloCamera]}>
            <LinhasDoMapa
              tema={tema}
              nos={nos}
              ligacoes={ligacoes}
              ligacoesExtras={ligacoesExtras}
              posicaoDe={posicaoDe}
            />

            {nos.map((no) => (
              <NoArrastavel
                key={no.id}
                tema={tema}
                no={no}
                posicaoInicial={posicaoDe(no)}
                apagado={idsEncontrados !== null && !idsEncontrados.has(no.id)}
                selecionado={
                  no.registro
                    ? no.registro.id === idSelecionado || no.registro.id === idFocado
                    : no.contato
                      ? no.contato.id === idContatoSelecionado || no.contato.id === idFocado
                      : no.anotacao
                        ? no.anotacao.id === idFocado
                        : false
                }
                aoSoltar={registrarPosicao}
                aoTocar={() => {
                  if (no.tipo === 'setor' || no.id.startsWith('sec-')) {
                    alternarSetor(no.rotulo);
                  } else if (no.tipo === 'competencia' && no.registro) {
                    // 1 clique apenas destaca o card no mapa (nao abre o modal)
                    setIdFocado(no.registro.id);
                  } else if (no.tipo === 'contato' && no.contato) {
                    setIdFocado(no.contato.id);
                  } else if (no.tipo === 'anotacao' && no.anotacao) {
                    setIdFocado(no.anotacao.id);
                  }
                }}
                aoDuploClique={() => {
                  if (no.tipo === 'competencia' && no.registro) {
                    // 2 cliques ativa o evento de abertura do mesmo painel de detalhes da Lista
                    setIdFocado(no.registro.id);
                    aoSelecionar?.(no.registro);
                  } else if (no.tipo === 'contato' && no.contato) {
                    setIdFocado(no.contato.id);
                    aoSelecionarContato?.(no.contato);
                  } else if (no.tipo === 'anotacao' && no.anotacao) {
                    setIdFocado(no.anotacao.id);
                    aoAbrirAnotacao(no.anotacao);
                  }
                }}
              />
            ))}
          </Animated.View>
        </View>
      </GestureDetector>

      <View style={estilos.dica} pointerEvents="none">
        <Text style={estilos.textoDica}>
          {Platform.OS === 'web'
            ? 'PC: Duplo clique no card p/ abrir detalhes · Roda do mouse p/ zoom · Arraste p/ mover · [ + / − ] zoom · [ 0 ] centralizar · [ F ] ajustar'
            : eCampoLivre
              ? 'Toque duplo num item para editar · arraste os nós · pinça para zoom'
              : 'Toque na secretaria para expandir · toque duplo no card para detalhes'}
        </Text>
      </View>

      {/* Enquanto a lupa está aberta ela fica com a linha só para si: no celular
          estreito os três controles juntos não cabem lado a lado. */}
      <View style={estilos.barraSuperior} pointerEvents="box-none">
        {buscaAberta ? null : (
          <>
            <ControleTexto tema={tema} rotulo="Ajustar à tela" aoTocar={ajustarATela} />
            <ControleTexto tema={tema} rotulo="Centralizar" aoTocar={centralizarMapa} />
          </>
        )}
        <BuscaLupa
          valor={termoBusca}
          aoAlterar={setTermoBusca}
          aoMudarAbertura={setBuscaAberta}
          larguraMaxima={larguraTela - 64}
          placeholder={eCampoLivre ? `Buscar em ${campo.nome}...` : 'Buscar no mapa...'}
        />
      </View>

      <View style={estilos.pilhaZoom} pointerEvents="box-none">
        <ControleIcone
          tema={tema}
          rotulo="+"
          descricao="Aumentar zoom"
          aoTocar={() => aplicarZoom(FATOR_ZOOM_BOTAO)}
        />
        <View style={estilos.separadorZoom} />
        <ControleIcone
          tema={tema}
          rotulo="–"
          descricao="Diminuir zoom"
          aoTocar={() => aplicarZoom(1 / FATOR_ZOOM_BOTAO)}
        />
      </View>

      <Pressable
        onPress={eCampoLivre ? aoCriarAnotacao : criarNoContexto}
        style={estilos.fab}
        accessibilityRole="button"
        accessibilityLabel={
          eCampoLivre
            ? `Adicionar item em ${campo.nome}`
            : expandidos.size > 0
              ? 'Adicionar competência a este setor'
              : 'Adicionar nova secretaria ou setor'
        }>
        <Text style={estilos.textoFab}>+</Text>
      </Pressable>
    </View>
  );
};

// ---------------------------------------------------------------------------

/** Botão de texto usado na barra superior ("Ajustar à tela", "Centralizar"). */
const ControleTexto: React.FC<{ tema: Tema; rotulo: string; aoTocar: () => void }> = ({
  tema,
  rotulo,
  aoTocar,
}) => {
  const estilos = criarEstilos(tema);
  return (
    <Pressable
      onPress={aoTocar}
      accessibilityRole="button"
      accessibilityLabel={rotulo}
      hitSlop={6}
      style={({ pressed }) => [estilos.botaoTexto, pressed && estilos.botaoPressionado]}>
      <Text style={estilos.textoBotaoTexto}>{rotulo}</Text>
    </Pressable>
  );
};

/** Botão circular usado na pilha de zoom (+/-). */
const ControleIcone: React.FC<{ tema: Tema; rotulo: string; descricao: string; aoTocar: () => void }> = ({
  tema,
  rotulo,
  descricao,
  aoTocar,
}) => {
  const estilos = criarEstilos(tema);
  return (
    <Pressable
      onPress={aoTocar}
      accessibilityRole="button"
      accessibilityLabel={descricao}
      hitSlop={8}
      style={({ pressed }) => [estilos.botaoIcone, pressed && estilos.botaoPressionado]}>
      <Text style={estilos.textoBotaoIcone}>{rotulo}</Text>
    </Pressable>
  );
};

type PropsLinhas = {
  tema: Tema;
  nos: NoMapa[];
  ligacoes: { id: string; origemId: string; destinoId: string }[];
  ligacoesExtras: { id: string; origemId: string; destinoId: string }[];
  posicaoDe: (no: NoMapa) => { x: number; y: number };
};

const PADDING_SVG_LINHAS = 40;

/**
 * Desenha as conexoes entre os nos. O SVG e dimensionado dinamicamente pela
 * caixa que envolve os nos atuais (nao um tamanho fixo): um canvas fixo
 * grande o bastante para mapas grandes gera um bitmap gigante em telas de
 * alta densidade e o Android recusa desenhar ("Canvas: trying to draw too
 * large bitmap"), enquanto um canvas pequeno demais corta linhas fora dele.
 */
const LinhasDoMapa: React.FC<PropsLinhas> = ({ tema, nos, ligacoes, ligacoesExtras, posicaoDe }) => {
  const estilos = criarEstilos(tema);
  const corLinha = tema.modo === 'escuro' ? 'rgba(148, 163, 184, 0.45)' : 'rgba(100, 116, 139, 0.4)';
  const corLinhaCamada = tema.modo === 'escuro' ? 'rgba(252, 211, 77, 0.5)' : 'rgba(180, 83, 9, 0.55)';

  const porId = useMemo(() => new Map(nos.map((no) => [no.id, no])), [nos]);

  const limites = useMemo(() => {
    if (nos.length === 0) {
      return { minX: 0, minY: 0, largura: 0, altura: 0 };
    }

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    nos.forEach((no) => {
      const posicao = posicaoDe(no);
      minX = Math.min(minX, posicao.x - no.largura / 2);
      maxX = Math.max(maxX, posicao.x + no.largura / 2);
      minY = Math.min(minY, posicao.y - no.altura / 2);
      maxY = Math.max(maxY, posicao.y + no.altura / 2);
    });

    return {
      minX: minX - PADDING_SVG_LINHAS,
      minY: minY - PADDING_SVG_LINHAS,
      largura: maxX - minX + PADDING_SVG_LINHAS * 2,
      altura: maxY - minY + PADDING_SVG_LINHAS * 2,
    };
  }, [nos, posicaoDe]);

  const coordenada = (id: string) => {
    const no = porId.get(id);
    if (!no) {
      return null;
    }
    const posicao = posicaoDe(no);
    return { x: posicao.x - limites.minX, y: posicao.y - limites.minY };
  };

  if (nos.length === 0) {
    return null;
  }

  return (
    <Svg
      width={limites.largura}
      height={limites.altura}
      style={[estilos.svg, { left: limites.minX, top: limites.minY }]}
      pointerEvents="none">
      {ligacoes.map((ligacao) => {
        const origem = coordenada(ligacao.origemId);
        const destino = coordenada(ligacao.destinoId);
        if (!origem || !destino) {
          return null;
        }

        return (
          <Line
            key={ligacao.id}
            x1={origem.x}
            y1={origem.y}
            x2={destino.x}
            y2={destino.y}
            stroke={corLinha}
            strokeWidth={2}
          />
        );
      })}

      {ligacoesExtras.map((ligacao) => {
        const origem = coordenada(ligacao.origemId);
        const destino = coordenada(ligacao.destinoId);
        if (!origem || !destino) {
          return null;
        }

        return (
          <Line
            key={ligacao.id}
            x1={origem.x}
            y1={origem.y}
            x2={destino.x}
            y2={destino.y}
            stroke={corLinhaCamada}
            strokeWidth={1.5}
            strokeDasharray="6 6"
          />
        );
      })}
    </Svg>
  );
};

// ---------------------------------------------------------------------------

type PropsNo = {
  tema: Tema;
  no: NoMapa;
  posicaoInicial: { x: number; y: number };
  /** Fora do resultado da busca: continua no lugar, mas em segundo plano. */
  apagado: boolean;
  selecionado?: boolean;
  aoSoltar: (id: string, x: number, y: number) => void;
  aoTocar: () => void;
  aoDuploClique?: () => void;
};

const NoArrastavel: React.FC<PropsNo> = ({
  tema,
  no,
  posicaoInicial,
  apagado,
  selecionado,
  aoSoltar,
  aoTocar,
  aoDuploClique,
}) => {
  const estilos = criarEstilos(tema);
  const x = useSharedValue(posicaoInicial.x);
  const y = useSharedValue(posicaoInicial.y);
  const inicioX = useSharedValue(0);
  const inicioY = useSharedValue(0);
  const arrastando = useSharedValue(0);
  const arrastoMovimentou = useSharedValue(false);

  const ultimoDisparoToque = useRef(0);
  const ultimaOrigemToque = useRef<'gesto' | 'dom' | null>(null);
  const ultimoDisparoDuplo = useRef(0);

  const dispararDuploClique = useCallback(() => {
    const agora = Date.now();
    if (agora - ultimoDisparoDuplo.current < 300) {
      return;
    }
    ultimoDisparoDuplo.current = agora;
    ultimoDisparoToque.current = 0;
    ultimaOrigemToque.current = null;
    aoDuploClique?.();
  }, [aoDuploClique]);

  const dispararToque = useCallback(
    (origem: 'gesto' | 'dom' = 'gesto', contagemNativa = 1) => {
      // Contagem nativa do navegador (MouseEvent.detail >= 2): duplo clique imediato, qualquer velocidade
      if (aoDuploClique && contagemNativa >= 2) {
        dispararDuploClique();
        return;
      }

      const agora = Date.now();
      const delta = agora - ultimoDisparoToque.current;

      // Ignora evento espelhado de outra fonte (RNGH + DOM) referente ao MESMO clique fisico
      if (ultimaOrigemToque.current && ultimaOrigemToque.current !== origem && delta < 80) {
        return;
      }

      // Dois cliques consecutivos em ate 500ms no mesmo card = duplo clique garantido
      if (aoDuploClique && ultimoDisparoToque.current > 0 && delta <= 500) {
        dispararDuploClique();
        return;
      }

      ultimoDisparoToque.current = agora;
      ultimaOrigemToque.current = origem;
      aoTocar();
    },
    [aoTocar, aoDuploClique, dispararDuploClique],
  );

  // Se o layout automatico recalcular (ex.: expandiu uma secretaria), acompanha.
  const referencia = useRef(posicaoInicial);
  useEffect(() => {
    if (referencia.current.x !== posicaoInicial.x || referencia.current.y !== posicaoInicial.y) {
      referencia.current = posicaoInicial;
      x.value = withSpring(posicaoInicial.x, { damping: 18 });
      y.value = withSpring(posicaoInicial.y, { damping: 18 });
    }
  }, [posicaoInicial, x, y]);

  const gestoArrastar = Gesture.Pan()
    .minDistance(8) // Só ativa arrasto se o ponteiro mover pelo menos 8px
    .onBegin(() => {
      inicioX.value = x.value;
      inicioY.value = y.value;
      arrastando.value = 1;
      arrastoMovimentou.value = false;
    })
    .onUpdate((evento) => {
      if (Math.hypot(evento.translationX, evento.translationY) >= 8) {
        arrastoMovimentou.value = true;
      }
      x.value = inicioX.value + evento.translationX;
      y.value = inicioY.value + evento.translationY;
    })
    .onEnd((evento) => {
      arrastando.value = 0;
      const moveu = Math.hypot(evento.translationX, evento.translationY);
      if (!arrastoMovimentou.value || moveu < 8) {
        runOnJS(dispararToque)('gesto', 1);
      } else {
        runOnJS(aoSoltar)(no.id, x.value, y.value);
      }
    });

  const gestoToque = Gesture.Tap()
    .maxDuration(500)
    .onEnd(() => {
      runOnJS(dispararToque)('gesto', 1);
    });

  const gesto = Gesture.Exclusive(gestoArrastar, gestoToque);

  const estilo = useAnimatedStyle(() => ({
    transform: [
      { translateX: x.value - no.largura / 2 },
      { translateY: y.value - no.altura / 2 },
      { scale: withSpring(arrastando.value ? 1.06 : selecionado ? 1.03 : 1, { damping: 20 }) },
    ],
  }));

  const estiloPorTipoDeBusca = apagado ? estilos.noApagado : null;

  const estiloPorTipo =
    no.tipo === 'raiz'
      ? estilos.noRaiz
      : no.tipo === 'setor'
        ? estilos.noSetor
        : estilos.noCompetencia;

  const coresKanban =
    no.tipo === 'competencia' && no.registro
      ? obterCoresColunaKanban(obterColunaKanban(no.registro), tema)
      : null;

  const textoDicaTooltip = no.registro
    ? `${no.registro.competencia}\n\nSetor: ${no.registro.setor} (${no.registro.setorSigla})\nResponsável: ${no.registro.responsavel} (${no.registro.cargo})\nEtapa Kanban: ${rotuloColunaKanban[obterColunaKanban(no.registro)]}\n\n(Duplo clique para abrir os detalhes completos)`
    : no.contato
      ? `${no.contato.nome}${no.contato.cargo ? ` (${no.contato.cargo})` : ''}\n${no.contato.secretaria}${no.contato.setorSigla ? ` · ${no.contato.setorSigla}` : ''}\n${no.contato.telefone ? `Tel: ${no.contato.telefone}\n` : ''}${no.contato.email ? `E-mail: ${no.contato.email}\n` : ''}\n(Duplo clique para abrir o card do contato)`
      : no.subtitulo
        ? `${no.rotulo} — ${no.subtitulo}\n(Clique para expandir/recolher)`
        : no.rotulo;

  const estiloCorNo = coresKanban
    ? {
        borderColor: selecionado ? '#2563eb' : coresKanban.borda,
        backgroundColor: coresKanban.fundoCartao,
      }
    : {
        borderColor: selecionado ? '#2563eb' : `${no.cor}88`,
      };

  return (
    <GestureDetector gesture={gesto}>
      <Animated.View
        {...(Platform.OS === 'web'
          ? {
              onClick: (e: any) => {
                e?.stopPropagation?.();
                dispararToque('dom', e?.detail ?? 1);
              },
              onDoubleClick: (e: any) => {
                e?.stopPropagation?.();
                if (
                  aoDuploClique &&
                  (no.tipo === 'competencia' || no.tipo === 'anotacao' || no.tipo === 'contato')
                ) {
                  dispararDuploClique();
                } else {
                  dispararToque('dom', 1);
                }
              },
              title: textoDicaTooltip,
              style: [
                estilos.no,
                estiloPorTipo,
                estiloPorTipoDeBusca,
                selecionado && estilos.noSelecionado,
                {
                  width: no.largura,
                  minHeight: no.altura,
                  cursor: 'pointer',
                },
                estiloCorNo,
                estilo,
              ],
            }
          : {
              style: [
                estilos.no,
                estiloPorTipo,
                estiloPorTipoDeBusca,
                selecionado && estilos.noSelecionado,
                {
                  width: no.largura,
                  minHeight: no.altura,
                },
                estiloCorNo,
                estilo,
              ],
            })}>
        {selecionado ? <View style={estilos.pontoSelecionado} /> : null}
        {no.registro?.favorito ? <Text style={estilos.estrelaNo}>★</Text> : null}
        <Text
          style={[estilos.rotuloNo, no.tipo === 'raiz' && estilos.rotuloRaiz]}
          numberOfLines={2}>
          {no.rotulo}
        </Text>
        {no.subtitulo ? (
          <Text style={estilos.subtituloNo} numberOfLines={2}>
            {no.subtitulo}
          </Text>
        ) : null}
      </Animated.View>
    </GestureDetector>
  );
};

const criarEstilos = (tema: Tema) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: tema.fundo,
      overflow: 'hidden',
    },
    areaGesto: {
      flex: 1,
      cursor: (Platform.OS === 'web' ? 'grab' : undefined) as any,
    },
    camera: {
      position: 'absolute',
      left: 0,
      top: 0,
    },
    svg: {
      position: 'absolute',
    },
    no: {
      position: 'absolute',
      left: 0,
      top: 0,
      borderRadius: 16,
      borderWidth: 1.5,
      paddingHorizontal: 12,
      paddingVertical: 10,
      justifyContent: 'center',
    },
    noRaiz: {
      backgroundColor: tema.primariaFundo,
    },
    noSetor: {
      backgroundColor: tema.fundoElevado,
    },
    noCompetencia: {
      backgroundColor: tema.superficie,
    },
    noSelecionado: {
      borderWidth: 2.5,
      borderColor: '#2563eb',
      shadowColor: '#2563eb',
      shadowOffset: { width: 0, height: 0 },
      shadowOpacity: 0.5,
      shadowRadius: 10,
      elevation: 6,
      zIndex: 50,
    },
    pontoSelecionado: {
      position: 'absolute',
      top: 6,
      left: 6,
      width: 7,
      height: 7,
      borderRadius: 999,
      backgroundColor: '#2563eb',
    },
    noApagado: {
      opacity: 0.22,
    },
    rotuloNo: {
      color: tema.texto,
      fontSize: 13,
      fontWeight: '700',
    },
    rotuloRaiz: {
      fontSize: 18,
    },
    subtituloNo: {
      color: tema.textoSecundario,
      fontSize: 11,
      marginTop: 4,
    },
    estrelaNo: {
      position: 'absolute',
      top: 6,
      right: 8,
      color: tema.favorito,
      fontSize: 12,
    },
    carregando: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: tema.fundo,
    },
    textoCarregando: {
      color: tema.textoSecundario,
      fontSize: 14,
    },
    dica: {
      position: 'absolute',
      bottom: 16,
      left: 72,
      right: 72,
      alignItems: 'center',
    },
    textoDica: {
      color: tema.textoSecundario,
      fontSize: 11,
      textAlign: 'center',
      backgroundColor: tema.fundoElevado,
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 999,
      overflow: 'hidden',
      borderWidth: 1,
      borderColor: tema.borda,
    },
    barraSuperior: {
      position: 'absolute',
      top: 12,
      left: 16,
      right: 16,
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'flex-end',
      gap: 8,
    },
    botaoTexto: {
      backgroundColor: tema.fundoElevado,
      borderWidth: 1,
      borderColor: tema.borda,
      borderRadius: 999,
      paddingHorizontal: 14,
      paddingVertical: 9,
    },
    textoBotaoTexto: {
      color: tema.primariaTexto,
      fontSize: 11,
      fontWeight: '700',
    },
    pilhaZoom: {
      position: 'absolute',
      right: 16,
      bottom: 64,
      backgroundColor: tema.fundoElevado,
      borderWidth: 1,
      borderColor: tema.borda,
      borderRadius: 22,
      overflow: 'hidden',
    },
    botaoIcone: {
      width: 44,
      height: 44,
      alignItems: 'center',
      justifyContent: 'center',
    },
    textoBotaoIcone: {
      color: tema.primariaTexto,
      fontSize: 20,
      fontWeight: '700',
      lineHeight: 22,
    },
    separadorZoom: {
      height: 1,
      backgroundColor: tema.borda,
    },
    botaoPressionado: {
      backgroundColor: tema.primariaFundo,
    },
    fab: {
      position: 'absolute',
      left: 20,
      bottom: 64,
      width: 52,
      height: 52,
      borderRadius: 26,
      backgroundColor: tema.primaria,
      alignItems: 'center',
      justifyContent: 'center',
      elevation: 6,
      shadowColor: tema.sombra,
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.3,
      shadowRadius: 10,
    },
    textoFab: { color: tema.textoInvertido, fontSize: 26, fontWeight: '600', lineHeight: 28 },
  });

export default MapaMental;
