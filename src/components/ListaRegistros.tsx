import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
  type ListRenderItemInfo,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { FadeInUp, LinearTransition, runOnJS, useSharedValue } from 'react-native-reanimated';
import BarraBusca from './BarraBusca';
import ContatoProtegido from './ContatoProtegido';
import type { DadosParecerUrgencia } from './ModalParecerUrgencia';
import QuadroKanban from './QuadroKanban';
import NotaBuscaRapida from '../native/NotaBuscaRapida';
import {
  obterColunaKanban,
  obterCoresColunaKanban,
  rotuloColunaKanban,
} from '../data/kanban';
import {
  textoPesquisavel,
  type ColunaKanban,
  type Registro,
} from '../data/registros';
import { criarEstilosEscalaveis } from '../tema/estilos';
import { limitarEscalaTexto } from '../tema/responsivo';
import { useEscalaTexto, useEstilos, useMetricas, useTema } from '../tema/ThemeContext';

const resumir = (texto: string, limite: number): string =>
  texto.length <= limite ? texto : `${texto.slice(0, limite).trimEnd()}...`;

/** Selo Sim/Não/— para as respostas booleanas do levantamento. */
const Indicador: React.FC<{ rotulo: string; valor?: boolean }> = ({ rotulo, valor }) => {
  const tema = useTema();
  const metricas = useMetricas();
  const estilos = useEstilos(criarEstilosLista);
  const cor = valor === true ? tema.sucesso : valor === false ? tema.erro : tema.textoTerciario;
  const texto = valor === true ? 'Sim' : valor === false ? 'Não' : '—';

  return (
    <View style={estilos.indicador}>
      <Text
        style={estilos.rotuloIndicador}
        numberOfLines={1}
        maxFontSizeMultiplier={metricas.fonteMaxDensa}>
        {rotulo}
      </Text>
      <Text
        style={[estilos.valorIndicador, { color: cor }]}
        maxFontSizeMultiplier={metricas.fonteMaxDensa}>
        {texto}
      </Text>
    </View>
  );
};

type PropsCartao = {
  registro: Registro;
  indice: number;
  aoSelecionar: (registro: Registro) => void;
  aoAlternarFavorito: (registro: Registro) => void;
};

const CartaoRegistroBase: React.FC<PropsCartao> = ({
  registro,
  indice,
  aoSelecionar,
  aoAlternarFavorito,
}) => {
  const tema = useTema();
  const metricas = useMetricas();
  const estilos = useEstilos(criarEstilosLista);
  const colunaKanban = obterColunaKanban(registro);
  const coresKanban = obterCoresColunaKanban(colunaKanban, tema);
  const rotuloKanban = rotuloColunaKanban[colunaKanban];

  const limiteCompetencia = metricas.colunas > 1 ? 90 : 130;

  return (
    <Animated.View
      entering={FadeInUp.delay(Math.min(indice, 8) * 60).springify()}
      layout={LinearTransition.springify()}
      style={[
        estilos.itemGrade,
        estilos.cartao,
        {
          borderColor: coresKanban.borda,
          backgroundColor: coresKanban.fundoCartao,
        },
      ]}>
      <Pressable
        android_ripple={{ color: tema.superficieAtiva }}
        onPress={() => aoSelecionar(registro)}
        {...(Platform.OS === 'web' ? { onDoubleClick: () => aoSelecionar(registro) } : {})}
        accessibilityLabel={`${rotuloKanban}. ${registro.competencia}`}
        style={estilos.areaCartao}>
        <View style={estilos.cabecalhoCartao}>
          <View style={[estilos.selo, { backgroundColor: coresKanban.fundo }]}>
            <Text
              style={[estilos.textoSelo, { color: coresKanban.principal }]}
              numberOfLines={1}
              maxFontSizeMultiplier={metricas.fonteMaxDensa}>
              {rotuloKanban}
            </Text>
          </View>

          <View style={estilos.grupoDireitaCabecalho}>
            <View style={estilos.seloSetor}>
              <Text
                style={estilos.textoSeloSetor}
                numberOfLines={1}
                maxFontSizeMultiplier={metricas.fonteMaxDensa}>
                {registro.setorSigla || registro.setor}
              </Text>
            </View>

            <Pressable
              onPress={() => aoAlternarFavorito(registro)}
              hitSlop={12}
              accessibilityRole="button"
              accessibilityLabel={registro.favorito ? 'Remover dos favoritos' : 'Adicionar aos favoritos'}>
              <Text style={estilos.estrela}>{registro.favorito ? '★' : '☆'}</Text>
            </Pressable>
          </View>
        </View>

        <Text style={estilos.competencia}>{resumir(registro.competencia, limiteCompetencia)}</Text>

        {registro.comoAtende ? (
          <Text style={estilos.comoAtende} numberOfLines={metricas.colunas > 1 ? 3 : undefined}>
            {resumir(registro.comoAtende, 110)}
          </Text>
        ) : null}

        <View style={estilos.blocoResponsavel}>
          <Text style={estilos.nomeResponsavel}>{registro.responsavel || '—'}</Text>
          <Text style={estilos.cargoResponsavel}>
            {[registro.cargo, registro.setor].filter(Boolean).join(' · ')}
          </Text>
        </View>

        <View style={estilos.faixaIndicadores}>
          <Indicador rotulo="Atende" valor={registro.sistemaAtende} />
          <Indicador rotulo="Treinado" valor={registro.houveTreinamento} />
          <Indicador rotulo="Acesso" valor={registro.acessoCamadaConcedido} />
          <Indicador rotulo="Iniciou" valor={registro.iniciouAtividade} />
        </View>

        {(registro.informacoesAcessadas || registro.nivelAcessoCamada) && (
          <Text style={estilos.linhaCamada}>
            Camada: {registro.informacoesAcessadas || '—'}
            {registro.nivelAcessoCamada ? ` (${registro.nivelAcessoCamada})` : ''}
          </Text>
        )}

        {registro.numeroSei ? (
          <View style={estilos.badgeSeiCartao}>
            <Text style={estilos.textoBadgeSeiCartao} numberOfLines={1}>
              SEI: {registro.numeroSei}
            </Text>
          </View>
        ) : null}

        {registro.temProblema === true && (
          <View style={estilos.avisoProblema}>
            <Text style={estilos.textoAvisoProblema}>
              Problema: {registro.detalheProblema || 'Problema relatado no SIG'}
              {registro.temChamado === false ? ' · sem chamado aberto' : ''}
            </Text>
          </View>
        )}

        <ContatoProtegido contato={registro.contatoPessoal} />
      </Pressable>
    </Animated.View>
  );
};

const CartaoRegistro = React.memo(CartaoRegistroBase);

type Props = {
  registros: Registro[];
  origem: 'planilha' | 'exemplo';
  aoSelecionar?: (registro: Registro) => void;
  aoAlternarFavorito: (registro: Registro) => void;
  aoCriar: () => void;
  aoMoverColunaKanban?: (
    id: string,
    coluna: ColunaKanban | undefined,
    responsavelContinuidade?: string,
  ) => void;
  aoRegistrarParecerUrgencia?: (id: string, dados: DadosParecerUrgencia) => void;
  /** Informa à casca mobile quando a visão ativa usa rolagem horizontal (Kanban/Tabela). */
  aoMudarModoHorizontal?: (ativo: boolean) => void;
};

const ListaRegistros: React.FC<Props> = ({
  registros,
  origem,
  aoSelecionar,
  aoAlternarFavorito,
  aoCriar,
  aoMoverColunaKanban,
  aoRegistrarParecerUrgencia,
  aoMudarModoHorizontal,
}) => {
  const metricas = useMetricas();
  const tema = useTema();
  const estilos = useEstilos(criarEstilosLista);
  const [escalaTexto, definirEscalaTexto] = useEscalaTexto();

  const [modoVisualizacao, setModoVisualizacao] = useState<'cartoes' | 'tabela' | 'kanban'>('cartoes');
  const [filtrosAvancadosAbertos, setFiltrosAvancadosAbertos] = useState(false);
  const [termoBusca, setTermoBusca] = useState('');
  const [secretariaFiltro, setSecretariaFiltro] = useState<string | null>(null);
  const [setorFiltro, setSetorFiltro] = useState<string | null>(null);
  const [statusFiltro, setStatusFiltro] = useState<'todos' | 'atendido' | 'pendente' | 'problema' | 'favoritos'>('todos');
  const [idsCorrespondentes, setIdsCorrespondentes] = useState<string[] | null>(null);

  useEffect(() => {
    aoMudarModoHorizontal?.(modoVisualizacao !== 'cartoes');
  }, [modoVisualizacao, aoMudarModoHorizontal]);

  const totalFiltrosOrgao = (secretariaFiltro ? 1 : 0) + (setorFiltro ? 1 : 0);
  const exibirFiltrosOrgao = !metricas.compacta || filtrosAvancadosAbertos;

  // Ordenação na visão de tabela
  const [ordemColuna, setOrdemColuna] = useState<'secretaria' | 'setor' | 'situacao' | 'competencia'>('secretaria');
  const [ordemAscendente, setOrdemAscendente] = useState(true);

  // Lista única de Secretarias do município
  const secretarias = useMemo(() => {
    const s = new Set<string>();
    registros.forEach((r) => {
      const sec = r.departamentoSigla || r.departamento;
      if (sec) s.add(sec.trim().toUpperCase());
    });
    return Array.from(s).sort();
  }, [registros]);

  // Lista única de Setores (filtrados pela secretaria se houver)
  const setores = useMemo(() => {
    const filtrados = secretariaFiltro
      ? registros.filter((r) => (r.departamentoSigla || r.departamento)?.trim().toUpperCase() === secretariaFiltro)
      : registros;
    return [...new Set(filtrados.map((r) => r.setorSigla || r.setor))].filter(Boolean).sort();
  }, [registros, secretariaFiltro]);

  const buscaAtual = useRef(0);

  const executarBusca = useCallback(
    async (termo: string) => {
      const identificador = buscaAtual.current + 1;
      buscaAtual.current = identificador;

      const termoNormalizado = termo.trim();

      if (!termoNormalizado) {
        setIdsCorrespondentes(null);
        return;
      }

      try {
        const resultados = await Promise.all(
          registros.map(async (r) => {
            const matches = await NotaBuscaRapida.buscarOcorrencias(textoPesquisavel(r), termoNormalizado);
            return matches.length > 0 ? r.id : null;
          }),
        );

        if (buscaAtual.current !== identificador) {
          return;
        }

        setIdsCorrespondentes(resultados.filter((id): id is string => id !== null));
      } catch {
        if (buscaAtual.current === identificador) {
          setIdsCorrespondentes(null);
        }
      }
    },
    [registros],
  );

  useEffect(() => {
    const temporizador = setTimeout(() => {
      executarBusca(termoBusca);
    }, 250);

    return () => clearTimeout(temporizador);
  }, [termoBusca, executarBusca]);

  const visiveis = useMemo(() => {
    const conjunto = idsCorrespondentes === null ? null : new Set(idsCorrespondentes);

    let lista = registros.filter((registro) => {
      const passouBusca = conjunto === null || conjunto.has(registro.id);
      const sec = (registro.departamentoSigla || registro.departamento)?.trim().toUpperCase();
      const passouSecretaria = secretariaFiltro === null || sec === secretariaFiltro;
      const passouSetor = setorFiltro === null || (registro.setorSigla || registro.setor) === setorFiltro;

      let passouStatus = true;
      if (statusFiltro === 'atendido') passouStatus = registro.sistemaAtende === true;
      else if (statusFiltro === 'pendente') passouStatus = registro.sistemaAtende === false;
      else if (statusFiltro === 'problema') passouStatus = registro.temProblema === true;
      else if (statusFiltro === 'favoritos') passouStatus = registro.favorito === true;

      return passouBusca && passouSecretaria && passouSetor && passouStatus;
    });

    if (modoVisualizacao === 'tabela') {
      lista = [...lista].sort((a, b) => {
        let valA = '';
        let valB = '';
        if (ordemColuna === 'secretaria') {
          valA = a.departamentoSigla || a.departamento || '';
          valB = b.departamentoSigla || b.departamento || '';
        } else if (ordemColuna === 'setor') {
          valA = a.setorSigla || a.setor || '';
          valB = b.setorSigla || b.setor || '';
        } else if (ordemColuna === 'situacao') {
          valA = rotuloColunaKanban[obterColunaKanban(a)];
          valB = rotuloColunaKanban[obterColunaKanban(b)];
        } else if (ordemColuna === 'competencia') {
          valA = a.competencia || '';
          valB = b.competencia || '';
        }
        const cmp = valA.localeCompare(valB, 'pt-BR');
        return ordemAscendente ? cmp : -cmp;
      });
    }

    return lista;
  }, [registros, idsCorrespondentes, secretariaFiltro, setorFiltro, statusFiltro, modoVisualizacao, ordemColuna, ordemAscendente]);

  const alternarOrdem = (coluna: typeof ordemColuna) => {
    if (ordemColuna === coluna) {
      setOrdemAscendente((prev) => !prev);
    } else {
      setOrdemColuna(coluna);
      setOrdemAscendente(true);
    }
  };

  const abrir = useCallback(
    (registro: Registro) => {
      aoSelecionar?.(registro);
    },
    [aoSelecionar],
  );

  const renderizar = useCallback(
    ({ item, index }: ListRenderItemInfo<Registro>) => (
      <CartaoRegistro
        registro={item}
        indice={index}
        aoSelecionar={abrir}
        aoAlternarFavorito={aoAlternarFavorito}
      />
    ),
    [abrir, aoAlternarFavorito],
  );

  const escalaAoIniciar = useSharedValue(escalaTexto);
  const escalaAplicada = useSharedValue(escalaTexto);

  const gestoPinca = Gesture.Pinch()
    .onBegin(() => {
      escalaAoIniciar.value = escalaAplicada.value;
    })
    .onChange((evento) => {
      const proxima = limitarEscalaTexto(escalaAoIniciar.value * evento.scale);
      if (proxima !== escalaAplicada.value) {
        escalaAplicada.value = proxima;
        runOnJS(definirEscalaTexto)(proxima);
      }
    });

  useEffect(() => {
    escalaAplicada.value = escalaTexto;
  }, [escalaTexto, escalaAplicada]);

  const cabecalho = (
    <Animated.View entering={FadeInUp.duration(400)} style={estilos.cabecalho}>
      <View style={estilos.linhaTituloTopo}>
        <View>
          <Text style={estilos.titulo}>Levantamento SIG</Text>
          <Text style={estilos.subtitulo}>
            {visiveis.length} de {registros.length} competências
            {secretariaFiltro ? ` em ${secretariaFiltro}` : ''}
            {origem === 'exemplo' ? ' · dados de exemplo' : ''}
          </Text>
        </View>

        {/* Alternador de Visão (Cartões, Tabela e Kanban) */}
        <View style={estilos.alternadorModoVisao}>
          <Pressable
            onPress={() => setModoVisualizacao('cartoes')}
            style={[
              estilos.botaoModoVisao,
              modoVisualizacao === 'cartoes' && estilos.botaoModoVisaoAtivo,
            ]}>
            <Text
              style={[
                estilos.textoModoVisao,
                modoVisualizacao === 'cartoes' && estilos.textoModoVisaoAtivo,
              ]}>
              Cartões
            </Text>
          </Pressable>

          <Pressable
            onPress={() => setModoVisualizacao('tabela')}
            style={[
              estilos.botaoModoVisao,
              modoVisualizacao === 'tabela' && estilos.botaoModoVisaoAtivo,
            ]}>
            <Text
              style={[
                estilos.textoModoVisao,
                modoVisualizacao === 'tabela' && estilos.textoModoVisaoAtivo,
              ]}>
              Tabela
            </Text>
          </Pressable>

          <Pressable
            onPress={() => setModoVisualizacao('kanban')}
            style={[
              estilos.botaoModoVisao,
              modoVisualizacao === 'kanban' && estilos.botaoModoVisaoAtivo,
            ]}>
            <Text
              style={[
                estilos.textoModoVisao,
                modoVisualizacao === 'kanban' && estilos.textoModoVisaoAtivo,
              ]}>
              Kanban
            </Text>
          </Pressable>
        </View>
      </View>

      <BarraBusca
        valor={termoBusca}
        aoAlterar={setTermoBusca}
        aoPesquisar={() => executarBusca(termoBusca)}
      />

      {/* Faixa 1: Filtros de Situação */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        style={estilos.rolagemFiltros}
        contentContainerStyle={estilos.faixaFiltros}>
        {[
          { id: 'todos', label: 'Todos' },
          { id: 'atendido', label: 'Atendido' },
          { id: 'pendente', label: 'Pendente' },
          { id: 'problema', label: 'Problemas' },
          { id: 'favoritos', label: 'Favoritos' },
        ].map((f) => {
          const ativo = statusFiltro === f.id;
          return (
            <Pressable
              key={f.id}
              onPress={() => setStatusFiltro(f.id as any)}
              style={[estilos.chip, ativo && estilos.chipAtivo]}>
              <Text style={[estilos.textoChip, ativo && estilos.textoChipAtivo]}>
                {f.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* No celular (tela compacta), agrupa filtros de Secretaria/Setor sob um botão para liberar espaço vertical */}
      {metricas.compacta && (secretarias.length > 0 || setores.length > 0) && (
        <View style={estilos.linhaToggleFiltrosMobile}>
          <Pressable
            onPress={() => setFiltrosAvancadosAbertos((prev) => !prev)}
            accessibilityRole="button"
            style={[
              estilos.botaoToggleFiltrosMobile,
              (filtrosAvancadosAbertos || totalFiltrosOrgao > 0) && estilos.botaoToggleFiltrosMobileAtivo,
            ]}>
            <Text
              style={[
                estilos.textoToggleFiltrosMobile,
                (filtrosAvancadosAbertos || totalFiltrosOrgao > 0) && estilos.textoToggleFiltrosMobileAtivo,
              ]}>
              {filtrosAvancadosAbertos
                ? 'Ocultar filtros de secretaria e setor ▲'
                : totalFiltrosOrgao > 0
                  ? `Secretaria / Setor (${totalFiltrosOrgao} ativo${totalFiltrosOrgao > 1 ? 's' : ''}) ▼`
                  : 'Filtrar por secretaria e setor ▼'}
            </Text>
          </Pressable>
          {totalFiltrosOrgao > 0 && (
            <Pressable
              onPress={() => {
                setSecretariaFiltro(null);
                setSetorFiltro(null);
              }}
              accessibilityRole="button"
              style={estilos.botaoLimparFiltrosMobile}>
              <Text style={estilos.textoLimparFiltrosMobile}>Limpar</Text>
            </Pressable>
          )}
        </View>
      )}

      {/* Faixa 2: Filtros de Secretaria Municipal */}
      {exibirFiltrosOrgao && secretarias.length > 0 && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          style={[estilos.rolagemFiltros, { marginTop: 4 }]}
          contentContainerStyle={estilos.faixaFiltros}>
          <Pressable
            onPress={() => {
              setSecretariaFiltro(null);
              setSetorFiltro(null);
            }}
            style={[estilos.chip, secretariaFiltro === null && estilos.chipAtivo]}>
            <Text style={[estilos.textoChip, secretariaFiltro === null && estilos.textoChipAtivo]}>
              Todas as Secretarias
            </Text>
          </Pressable>

          {secretarias.map((sec) => {
            const ativo = secretariaFiltro === sec;
            return (
              <Pressable
                key={sec}
                onPress={() => {
                  setSecretariaFiltro(ativo ? null : sec);
                  setSetorFiltro(null);
                }}
                style={[estilos.chip, ativo && estilos.chipAtivo]}>
                <Text style={[estilos.textoChip, ativo && estilos.textoChipAtivo]}>
                  {sec}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      )}

      {/* Faixa 3: Filtro de Setores (se secretaria selecionada ou geral) */}
      {exibirFiltrosOrgao && setores.length > 0 && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          style={[estilos.rolagemFiltros, { marginTop: 4 }]}
          contentContainerStyle={estilos.faixaFiltros}>
          <Pressable
            onPress={() => setSetorFiltro(null)}
            style={[estilos.chipPequeno, setorFiltro === null && estilos.chipPequenoAtivo]}>
            <Text style={[estilos.textoChipPequeno, setorFiltro === null && estilos.textoChipPequenoAtivo]}>
              Todos os Setores
            </Text>
          </Pressable>

          {setores.map((sigla) => {
            const ativo = setorFiltro === sigla;
            return (
              <Pressable
                key={sigla}
                onPress={() => setSetorFiltro(ativo ? null : sigla)}
                style={[estilos.chipPequeno, ativo && estilos.chipPequenoAtivo]}>
                <Text style={[estilos.textoChipPequeno, ativo && estilos.textoChipPequenoAtivo]}>
                  {sigla}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      )}
    </Animated.View>
  );

  const vazio = (
    <View style={estilos.estadoVazio}>
      <Text style={estilos.textoEstadoVazio}>
        Nenhuma competência encontrada
        {termoBusca ? ` para "${termoBusca}"` : ''}
        {secretariaFiltro ? ` na ${secretariaFiltro}` : ''}
        {setorFiltro ? ` em ${setorFiltro}` : ''}
        {statusFiltro !== 'todos' ? ` com filtro de status` : ''}.
      </Text>
    </View>
  );

  return (
    <View style={estilos.container}>
      {modoVisualizacao === 'cartoes' ? (
        <GestureDetector gesture={gestoPinca}>
          <FlatList
            key={`colunas-${metricas.colunas}`}
            data={visiveis}
            keyExtractor={(registro) => registro.id}
            renderItem={renderizar}
            numColumns={metricas.colunas}
            columnWrapperStyle={metricas.colunas > 1 ? estilos.linhaGrade : undefined}
            ListHeaderComponent={cabecalho}
            ListEmptyComponent={vazio}
            contentContainerStyle={estilos.conteudoLista}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            initialNumToRender={8}
            maxToRenderPerBatch={10}
            windowSize={9}
            removeClippedSubviews={Platform.OS === 'android'}
          />
        </GestureDetector>
      ) : modoVisualizacao === 'kanban' ? (
        /* VISÃO KANBAN (Não iniciado, Em processo, Urgência, Revisão, Concluído) */
        <ScrollView
          style={estilos.containerTabela}
          contentContainerStyle={estilos.conteudoTabela}
          showsVerticalScrollIndicator>
          {cabecalho}
          <QuadroKanban
            registros={visiveis}
            aoSelecionar={abrir}
            aoMoverColuna={aoMoverColunaKanban}
            aoRegistrarParecerUrgencia={aoRegistrarParecerUrgencia}
          />
        </ScrollView>
      ) : (
        /* VISÃO DE TABELA DE ALTA DENSIDADE NO PC */
        <ScrollView
          style={estilos.containerTabela}
          contentContainerStyle={estilos.conteudoTabela}
          showsVerticalScrollIndicator>
          {cabecalho}

          <View style={estilos.tabelaWrapper}>
            {/* Linha de Cabeçalho da Tabela */}
            <View style={estilos.tabelaLinhaHeader}>
              <Pressable
                onPress={() => alternarOrdem('situacao')}
                style={[estilos.colunaHeader, { width: 100 }]}>
                <Text style={estilos.textoHeaderCol}>
                  ETAPA {ordemColuna === 'situacao' ? (ordemAscendente ? '▲' : '▼') : ''}
                </Text>
              </Pressable>

              <Pressable
                onPress={() => alternarOrdem('secretaria')}
                style={[estilos.colunaHeader, { width: 85 }]}>
                <Text style={estilos.textoHeaderCol}>
                  SEC {ordemColuna === 'secretaria' ? (ordemAscendente ? '▲' : '▼') : ''}
                </Text>
              </Pressable>

              <Pressable
                onPress={() => alternarOrdem('setor')}
                style={[estilos.colunaHeader, { width: 80 }]}>
                <Text style={estilos.textoHeaderCol}>
                  SETOR {ordemColuna === 'setor' ? (ordemAscendente ? '▲' : '▼') : ''}
                </Text>
              </Pressable>

              <Pressable
                onPress={() => alternarOrdem('competencia')}
                style={[estilos.colunaHeader, { flex: 1, minWidth: 160 }]}>
                <Text style={estilos.textoHeaderCol}>
                  COMPETÊNCIA {ordemColuna === 'competencia' ? (ordemAscendente ? '▲' : '▼') : ''}
                </Text>
              </Pressable>

              <View style={[estilos.colunaHeader, { width: 75, alignItems: 'center' }]}>
                <Text style={estilos.textoHeaderCol}>ATENDE</Text>
              </View>

              <View style={[estilos.colunaHeader, { width: 80, alignItems: 'center' }]}>
                <Text style={estilos.textoHeaderCol}>TREINADO</Text>
              </View>

              <View style={[estilos.colunaHeader, { width: 110 }]}>
                <Text style={estilos.textoHeaderCol}>RESPONSÁVEL</Text>
              </View>

              <View style={[estilos.colunaHeader, { width: 50, alignItems: 'center' }]}>
                <Text style={estilos.textoHeaderCol}>★</Text>
              </View>
            </View>

            {/* Linhas de Dados da Tabela */}
            {visiveis.length > 0 ? (
              visiveis.map((item, idx) => {
                const colunaKanban = obterColunaKanban(item);
                const coresKanban = obterCoresColunaKanban(colunaKanban, tema);
                const rotuloKanban = rotuloColunaKanban[colunaKanban];
                const zebra = idx % 2 === 0;

                return (
                  <Pressable
                    key={item.id}
                    onPress={() => abrir(item)}
                    style={({ pressed }) => [
                      estilos.tabelaLinha,
                      zebra ? estilos.tabelaLinhaPar : estilos.tabelaLinhaImpar,
                      pressed && estilos.tabelaLinhaPressionada,
                    ]}
                    {...(Platform.OS === 'web'
                      ? {
                          onDoubleClick: () => abrir(item),
                          title: `Clique ou duplo clique para visualizar detalhes:\n${item.competencia}`,
                        }
                      : {})}>
                    {/* Status Badge (cores do Kanban) */}
                    <View style={[estilos.colunaCelula, { width: 100 }]}>
                      <View style={[estilos.badgeTabelaStatus, { backgroundColor: coresKanban.fundo }]}>
                        <Text
                          style={[estilos.textoBadgeTabelaStatus, { color: coresKanban.principal }]}
                          numberOfLines={1}>
                          {rotuloKanban}
                        </Text>
                      </View>
                    </View>

                    {/* Secretaria */}
                    <View style={[estilos.colunaCelula, { width: 85 }]}>
                      <Text style={estilos.textoSecTabela} numberOfLines={1}>
                        {item.departamentoSigla || item.departamento || '—'}
                      </Text>
                    </View>

                    {/* Setor */}
                    <View style={[estilos.colunaCelula, { width: 80 }]}>
                      <Text style={estilos.textoSetorTabela} numberOfLines={1}>
                        {item.setorSigla || item.setor || '—'}
                      </Text>
                    </View>

                    {/* Competência */}
                    <View style={[estilos.colunaCelula, { flex: 1, minWidth: 160 }]}>
                      <Text style={estilos.textoCompTabela} numberOfLines={2}>
                        {item.competencia}
                      </Text>
                      {item.numeroSei ? (
                        <Text style={estilos.textoSeiTabela} numberOfLines={1}>
                          SEI: {item.numeroSei}
                        </Text>
                      ) : null}
                    </View>

                    {/* Atende SIG */}
                    <View style={[estilos.colunaCelula, { width: 75, alignItems: 'center' }]}>
                      <Text
                        style={[
                          estilos.textoBooleanoTabela,
                          { color: item.sistemaAtende ? '#059669' : '#64748b' },
                        ]}>
                        {item.sistemaAtende ? 'Sim' : 'Não'}
                      </Text>
                    </View>

                    {/* Treinado */}
                    <View style={[estilos.colunaCelula, { width: 80, alignItems: 'center' }]}>
                      <Text
                        style={[
                          estilos.textoBooleanoTabela,
                          { color: item.houveTreinamento ? '#059669' : '#d97706' },
                        ]}>
                        {item.houveTreinamento ? 'Sim' : 'Pend.'}
                      </Text>
                    </View>

                    {/* Responsável */}
                    <View style={[estilos.colunaCelula, { width: 110 }]}>
                      <Text style={estilos.textoRespTabela} numberOfLines={1}>
                        {item.responsavel || '—'}
                      </Text>
                      <Text style={estilos.textoCargoTabela} numberOfLines={1}>
                        {item.cargo || ''}
                      </Text>
                    </View>

                    {/* Favorito */}
                    <Pressable
                      onPress={(e) => {
                        e.stopPropagation();
                        aoAlternarFavorito(item);
                      }}
                      hitSlop={8}
                      style={[estilos.colunaCelula, { width: 50, alignItems: 'center' }]}>
                      <Text style={estilos.estrelaTabela}>{item.favorito ? '★' : '☆'}</Text>
                    </Pressable>
                  </Pressable>
                );
              })
            ) : (
              vazio
            )}
          </View>
        </ScrollView>
      )}

      {/* FAB de Criação */}
      <Pressable
        onPress={aoCriar}
        style={estilos.fab}
        accessibilityRole="button"
        accessibilityLabel="Adicionar nova competência (Ctrl+N)">
        <Text style={estilos.textoFab}>+</Text>
      </Pressable>
    </View>
  );
};

const criarEstilosLista = criarEstilosEscalaveis((tema, m) => ({
  container: { flex: 1, backgroundColor: tema.fundo },
  containerTabela: { flex: 1, backgroundColor: tema.fundo },
  conteudoTabela: { paddingHorizontal: 16, paddingBottom: 80 },
  cabecalho: { paddingTop: 12 },
  linhaTituloTopo: {
    flexDirection: m.compacta ? 'column' : 'row',
    justifyContent: 'space-between',
    alignItems: m.compacta ? 'stretch' : 'center',
    gap: m.compacta ? 10 : 8,
    marginBottom: 8,
  },
  titulo: {
    color: tema.texto,
    fontSize: m.compacta ? 22 : 26,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  subtitulo: { marginTop: 2, color: tema.textoSecundario, fontSize: 12 },

  // Alternador de Visão (Cartões | Tabela | Kanban)
  alternadorModoVisao: {
    flexDirection: 'row',
    backgroundColor: tema.superficie,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: tema.borda,
    padding: 3,
  },
  botaoModoVisao: {
    flex: m.compacta ? 1 : undefined,
    minHeight: m.compacta ? 38 : undefined,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: m.compacta ? 10 : 8,
    paddingVertical: m.compacta ? 8 : 5,
    borderRadius: 7,
  },
  botaoModoVisaoAtivo: {
    backgroundColor: tema.primariaFundo,
  },
  textoModoVisao: {
    fontSize: m.compacta ? 12 : 11,
    fontWeight: '700',
    color: tema.textoSecundario,
  },
  textoModoVisaoAtivo: {
    color: tema.primariaTexto,
  },
  linhaToggleFiltrosMobile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
    marginBottom: 4,
  },
  botaoToggleFiltrosMobile: {
    flex: 1,
    minHeight: 38,
    justifyContent: 'center',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: tema.superficie,
    borderWidth: 1,
    borderColor: tema.borda,
  },
  botaoToggleFiltrosMobileAtivo: {
    backgroundColor: tema.primariaFundo,
    borderColor: tema.primaria,
  },
  textoToggleFiltrosMobile: {
    fontSize: 12,
    fontWeight: '700',
    color: tema.textoSecundario,
  },
  textoToggleFiltrosMobileAtivo: {
    color: tema.primariaTexto,
  },
  botaoLimparFiltrosMobile: {
    minHeight: 38,
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: tema.erroFundo,
  },
  textoLimparFiltrosMobile: {
    fontSize: 12,
    fontWeight: '700',
    color: tema.erro,
  },

  rolagemFiltros: { marginHorizontal: -16 },
  faixaFiltros: { gap: 6, paddingBottom: 6, paddingHorizontal: 16 },
  chip: {
    justifyContent: 'center',
    minHeight: 32,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: tema.superficie,
    borderWidth: 1,
    borderColor: tema.borda,
  },
  chipAtivo: { backgroundColor: tema.primariaFundo, borderColor: tema.primaria },
  textoChip: { color: tema.textoSecundario, fontSize: 11, fontWeight: '700' },
  textoChipAtivo: { color: tema.primariaTexto },

  chipPequeno: {
    justifyContent: 'center',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    backgroundColor: tema.fundoElevado,
    borderWidth: 1,
    borderColor: tema.borda,
  },
  chipPequenoAtivo: { backgroundColor: tema.primariaFundo, borderColor: tema.primaria },
  textoChipPequeno: { color: tema.textoTerciario, fontSize: 10, fontWeight: '600' },
  textoChipPequenoAtivo: { color: tema.primariaTexto, fontWeight: '700' },

  conteudoLista: {
    width: '100%',
    paddingHorizontal: 16,
    paddingBottom: 96,
  },
  linhaGrade: { gap: m.espaco },
  itemGrade: m.colunas > 1 ? { flex: 1, maxWidth: `${100 / m.colunas}%` } : {},
  cartao: {
    borderRadius: 18,
    marginBottom: 12,
    borderWidth: 1,
    overflow: 'hidden',
    backgroundColor: tema.fundoElevado,
  },
  areaCartao: { padding: 14 },
  cabecalhoCartao: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
  },
  selo: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 999 },
  textoSelo: { fontSize: 9, fontWeight: '800', letterSpacing: 0.5 },
  grupoDireitaCabecalho: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  estrela: { fontSize: 18, color: tema.favorito },
  seloSetor: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 999, backgroundColor: tema.superficie },
  textoSeloSetor: { color: tema.textoSecundario, fontSize: 10, fontWeight: '700' },
  competencia: { color: tema.texto, fontSize: 13, fontWeight: '600', lineHeight: 18 },
  comoAtende: { color: tema.textoSecundario, fontSize: 11, lineHeight: 16, marginTop: 6 },
  blocoResponsavel: { marginTop: 10, paddingTop: 8, borderTopWidth: 1, borderTopColor: tema.borda },
  nomeResponsavel: { color: tema.texto, fontSize: 12, fontWeight: '700' },
  cargoResponsavel: { color: tema.textoSecundario, fontSize: 11, marginTop: 1 },
  faixaIndicadores: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 10, gap: 4 },
  indicador: { flex: 1, alignItems: 'center' },
  rotuloIndicador: { color: tema.textoTerciario, fontSize: 8, fontWeight: '700', textTransform: 'uppercase' },
  valorIndicador: { fontSize: 11, fontWeight: '700', marginTop: 2 },
  linhaCamada: { color: tema.textoSecundario, fontSize: 10, marginTop: 8 },
  avisoProblema: { marginTop: 8, backgroundColor: tema.problemaFundo, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 6 },
  textoAvisoProblema: { color: tema.problema, fontSize: 10, lineHeight: 14 },
  estadoVazio: { alignItems: 'center', paddingHorizontal: 20, paddingTop: 30 },
  textoEstadoVazio: { color: tema.textoSecundario, fontSize: 13, textAlign: 'center' },

  // Estilos da Tabela no PC
  tabelaWrapper: {
    marginTop: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: tema.borda,
    backgroundColor: tema.fundoElevado,
    overflow: 'hidden',
  },
  tabelaLinhaHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: tema.superficie,
    borderBottomWidth: 1,
    borderBottomColor: tema.borda,
    paddingVertical: 8,
    paddingHorizontal: 8,
  },
  colunaHeader: {
    paddingHorizontal: 4,
  },
  textoHeaderCol: {
    fontSize: 9,
    fontWeight: '800',
    color: tema.textoTerciario,
    letterSpacing: 0.5,
  },
  tabelaLinha: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 9,
    paddingHorizontal: 8,
    borderBottomWidth: 1,
    borderBottomColor: tema.borda,
    cursor: (Platform.OS === 'web' ? 'pointer' : undefined) as any,
  },
  tabelaLinhaPar: { backgroundColor: tema.fundoElevado },
  tabelaLinhaImpar: { backgroundColor: tema.superficie },
  tabelaLinhaPressionada: { backgroundColor: tema.primariaFundo },
  colunaCelula: {
    paddingHorizontal: 4,
    justifyContent: 'center',
  },
  badgeTabelaStatus: {
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 6,
    alignItems: 'center',
  },
  textoBadgeTabelaStatus: { fontSize: 9, fontWeight: '800' },
  textoSecTabela: { fontSize: 11, fontWeight: '800', color: tema.primaria },
  textoSetorTabela: { fontSize: 11, fontWeight: '700', color: tema.texto },
  textoCompTabela: { fontSize: 11, color: tema.texto, lineHeight: 15 },
  textoSeiTabela: { fontSize: 10, fontWeight: '700', color: tema.primariaTexto, marginTop: 2 },
  badgeSeiCartao: {
    alignSelf: 'flex-start',
    marginTop: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    backgroundColor: tema.primariaFundo,
    borderWidth: 1,
    borderColor: tema.primaria,
  },
  textoBadgeSeiCartao: {
    fontSize: 10,
    fontWeight: '700',
    color: tema.primariaTexto,
  },
  textoBooleanoTabela: { fontSize: 11, fontWeight: '700' },
  textoRespTabela: { fontSize: 11, fontWeight: '600', color: tema.texto },
  textoCargoTabela: { fontSize: 9, color: tema.textoTerciario },
  estrelaTabela: { fontSize: 16, color: tema.favorito },

  fab: {
    position: 'absolute',
    right: 16,
    bottom: 16,
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: tema.primaria,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
    shadowColor: tema.sombra,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
  },
  textoFab: { color: tema.textoInvertido, fontSize: 24, fontWeight: '600', lineHeight: 26 },
}));

export default ListaRegistros;
