import React, { useEffect, useMemo, useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  resumirConfigTemporizador,
  type ConfigTemporizadorInformes,
  type InformeAtualizacao,
  type MotivoInforme,
  type ResumoInformesAtualizacao,
} from '../data/alertasAtualizacao';
import type { ContatoIntegrado } from '../data/contatosIntegrados';
import type { Registro } from '../data/registros';
import { useMetricas, useTema } from '../tema/ThemeContext';
import type { Tema } from '../tema/cores';
import { useSafeAreaSegura } from '../tema/responsivo';
import { IconeSino, IconeX } from '../tema/Icones';

export type FiltroPainelInformes =
  | 'pendentes'
  | 'contatos'
  | 'desatualizados'
  | 'atualizacoes_sig'
  | 'com_ciencia';

export type PropsAbaInformesTopo = {
  totalPendentes: number;
  totalCriticos?: number;
  ativoTemporizador?: boolean;
  compacto?: boolean;
  aoAbrir: () => void;
};

export type PropsPainelInformes = {
  visivel: boolean;
  resumo: ResumoInformesAtualizacao;
  configTemporizador: ConfigTemporizadorInformes;
  ultimaVerificacaoIso?: string | null;
  proximaVerificacaoIso?: string | null;
  aoFechar: () => void;
  aoVerificarAgora?: () => void;
  aoRegistrarCiencia: (informe: InformeAtualizacao, observacao?: string) => void;
  aoSinalizarDesatualizado: (informe: InformeAtualizacao, observacao?: string) => void;
  aoReabrirInforme: (informe: InformeAtualizacao) => void;
  aoAbrirContato?: (contato: ContatoIntegrado) => void;
  aoAbrirRegistro?: (registro: Registro) => void;
  aoAbrirAjustes?: () => void;
};

const ROTULO_MOTIVO: Record<MotivoInforme, string> = {
  contato_critico: 'Prazo crítico de contato',
  contato_atencao: 'Prazo de atenção de contato',
  contato_sem_data: 'Contato sem data registrada',
  contato_ausente: 'Contato sem canais cadastrados',
  contato_sinalizado: 'Possível desatualizado',
  registro_desatualizado: 'Competência SIG sem movimentação',
  registro_urgencia_pendente: 'Urgência SIG sem data',
};

const formatarHorarioCurto = (iso?: string | null): string => {
  if (!iso) return 'Não agendada';
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return 'Não agendada';
  try {
    const dt = new Date(ms);
    return dt.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return iso;
  }
};

const formatarDataHoraResposta = (iso?: string): string => {
  if (!iso) return '';
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return iso;
  try {
    const dt = new Date(ms);
    return `${dt.toLocaleDateString('pt-BR')} às ${dt.toLocaleTimeString('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
    })}`;
  } catch {
    return iso;
  }
};

export const AbaInformesTopo: React.FC<PropsAbaInformesTopo> = ({
  totalPendentes,
  totalCriticos = 0,
  ativoTemporizador = true,
  compacto = false,
  aoAbrir,
}) => {
  const tema = useTema();
  const estilos = useMemo(() => criarEstilosAba(tema), [tema]);

  const temPendentes = totalPendentes > 0;
  const temCriticos = totalCriticos > 0;

  const estiloBotaoEstado = temCriticos
    ? estilos.abaCritica
    : temPendentes
      ? estilos.abaAlerta
      : estilos.abaNormal;

  const corConteudo = temCriticos
    ? tema.erro
    : temPendentes
      ? tema.alerta
      : tema.texto;

  const corFundoBadge = temCriticos
    ? tema.erro
    : temPendentes
      ? tema.alerta
      : tema.superficie;

  const corTextoBadge = temPendentes ? tema.textoInvertido : tema.texto;

  const rotuloAcessivel = temPendentes
    ? `Informes e atualizações: ${totalPendentes} pendente${totalPendentes === 1 ? '' : 's'}${
        temCriticos ? `, ${totalCriticos} crítico${totalCriticos === 1 ? '' : 's'}` : ''
      }`
    : ativoTemporizador
      ? 'Informes e atualizações: sem pendências'
      : 'Informes e atualizações: temporizador pausado, sem pendências';

  return (
    <Pressable
      onPress={aoAbrir}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel={rotuloAcessivel}
      style={({ pressed }) => [
        estilos.aba,
        compacto && estilos.abaCompacta,
        estiloBotaoEstado,
        pressed && estilos.pressionado,
      ]}>
      <IconeSino tamanho={16} cor={corConteudo} />
      {!compacto ? (
        <Text style={[estilos.textoAba, { color: corConteudo }]} numberOfLines={1}>
          Informes
        </Text>
      ) : null}
      {temPendentes ? (
        <View
          accessibilityLabel={`${totalPendentes} pendentes`}
          style={[estilos.badge, { backgroundColor: corFundoBadge }]}>
          <Text style={[estilos.textoBadge, { color: corTextoBadge }]}>
            {String(totalPendentes)}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
};

export const PainelInformes: React.FC<PropsPainelInformes> = ({
  visivel,
  resumo,
  configTemporizador,
  ultimaVerificacaoIso,
  proximaVerificacaoIso,
  aoFechar,
  aoVerificarAgora,
  aoRegistrarCiencia,
  aoSinalizarDesatualizado,
  aoReabrirInforme,
  aoAbrirContato,
  aoAbrirRegistro,
  aoAbrirAjustes,
}) => {
  const tema = useTema();
  const metricas = useMetricas();
  const insets = useSafeAreaSegura();
  const estilos = useMemo(
    () =>
      criarEstilosPainel(
        tema,
        metricas.expandida,
        metricas.celularEstreito,
        insets.top,
        insets.bottom,
      ),
    [tema, metricas.expandida, metricas.celularEstreito, insets.top, insets.bottom],
  );

  const [filtro, setFiltro] = useState<FiltroPainelInformes>('pendentes');
  const [avisoChecagem, setAvisoChecagem] = useState<string>('');

  useEffect(() => {
    if (!visivel) {
      setAvisoChecagem('');
    }
  }, [visivel]);

  useEffect(() => {
    if (Platform.OS !== 'web' || !visivel || typeof window === 'undefined') return;
    const aoTecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        aoFechar();
      }
    };
    window.addEventListener('keydown', aoTecla);
    return () => window.removeEventListener('keydown', aoTecla);
  }, [visivel, aoFechar]);

  const itensFiltrados = useMemo(() => {
    switch (filtro) {
      case 'pendentes':
        return resumo.pendentes;
      case 'contatos':
        return resumo.pendentes.filter((i) => i.categoria === 'contato');
      case 'desatualizados':
        return resumo.sinalizadosDesatualizados;
      case 'atualizacoes_sig':
        return resumo.pendentes.filter((i) => i.categoria === 'atualizacao_sig');
      case 'com_ciencia':
        return resumo.comCiencia;
    }
  }, [filtro, resumo]);

  const filtrosDisponiveis: { id: FiltroPainelInformes; rotulo: string; total: number }[] =
    useMemo(
      () => [
        { id: 'pendentes', rotulo: 'Pendentes', total: resumo.totalPendentes },
        { id: 'contatos', rotulo: 'Contatos', total: resumo.totalContatosPendentes },
        { id: 'desatualizados', rotulo: 'Desatualizados', total: resumo.totalSinalizados },
        { id: 'atualizacoes_sig', rotulo: 'Atualizações SIG', total: resumo.totalSigPendentes },
        { id: 'com_ciencia', rotulo: 'Com ciência', total: resumo.totalComCiencia },
      ],
      [resumo],
    );

  if (!visivel) return null;

  const textoProxima = configTemporizador.ativo
    ? `Próxima checagem: ${formatarHorarioCurto(proximaVerificacaoIso)}`
    : 'Checagem automática pausada';
  const textoUltima = ultimaVerificacaoIso
    ? `Última: ${formatarHorarioCurto(ultimaVerificacaoIso)}`
    : null;
  const subtituloTemporizador = [
    resumirConfigTemporizador(configTemporizador),
    textoProxima,
    textoUltima,
  ]
    .filter(Boolean)
    .join(' · ');

  const lidarVerificarAgora = () => {
    aoVerificarAgora?.();
    setAvisoChecagem('Verificação concluída agora.');
  };

  return (
    <Modal
      visible
      transparent
      statusBarTranslucent
      animationType={Platform.OS === 'web' ? 'none' : 'slide'}
      onRequestClose={aoFechar}>
      <View style={estilos.fundo}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={aoFechar}
          accessibilityRole="button"
          accessibilityLabel="Fechar painel de informes"
        />

        <View style={estilos.painel}>
          {/* Cabeçalho */}
          <View style={estilos.cabecalho}>
            <View style={estilos.cabecalhoTextos}>
              <Text style={estilos.titulo}>Informes e Atualizações</Text>
              <Text style={estilos.subtitulo}>{subtituloTemporizador}</Text>
            </View>

            <View style={estilos.cabecalhoAcoes}>
              {aoVerificarAgora ? (
                <Pressable
                  onPress={lidarVerificarAgora}
                  accessibilityRole="button"
                  accessibilityLabel="Verificar informes agora"
                  style={estilos.botaoVerificarAgora}>
                  <Text style={estilos.textoBotaoVerificarAgora}>Verificar agora</Text>
                </Pressable>
              ) : null}

              <Pressable
                onPress={aoFechar}
                accessibilityRole="button"
                accessibilityLabel="Fechar"
                style={estilos.botaoFecharTopo}>
                <IconeX tamanho={18} cor={tema.texto} />
              </Pressable>
            </View>
          </View>

          {avisoChecagem ? (
            <View style={estilos.faixaFeedback}>
              <Text style={estilos.textoFaixaFeedback}>{avisoChecagem}</Text>
            </View>
          ) : null}

          {/* Faixa com 4 contadores */}
          <View style={estilos.gradeContadores}>
            <Pressable
              onPress={() => setFiltro('pendentes')}
              accessibilityRole="button"
              style={[
                estilos.cardContador,
                filtro === 'pendentes' && estilos.cardContadorAtivo,
              ]}>
              <Text style={[estilos.valorContador, { color: tema.primariaTexto }]}>
                {resumo.totalPendentes}
              </Text>
              <Text style={estilos.rotuloContador}>Pendentes</Text>
            </Pressable>

            <Pressable
              onPress={() => setFiltro('contatos')}
              accessibilityRole="button"
              style={[
                estilos.cardContador,
                filtro === 'contatos' && estilos.cardContadorAtivo,
              ]}>
              <Text style={[estilos.valorContador, { color: tema.alerta }]}>
                {resumo.totalContatosPendentes}
              </Text>
              <Text style={estilos.rotuloContador}>Contatos</Text>
            </Pressable>

            <Pressable
              onPress={() => setFiltro('desatualizados')}
              accessibilityRole="button"
              style={[
                estilos.cardContador,
                filtro === 'desatualizados' && estilos.cardContadorAtivo,
              ]}>
              <Text style={[estilos.valorContador, { color: tema.erro }]}>
                {resumo.totalSinalizados}
              </Text>
              <Text style={estilos.rotuloContador}>Desatualizados</Text>
            </Pressable>

            <Pressable
              onPress={() => setFiltro('com_ciencia')}
              accessibilityRole="button"
              style={[
                estilos.cardContador,
                filtro === 'com_ciencia' && estilos.cardContadorAtivo,
              ]}>
              <Text style={[estilos.valorContador, { color: tema.sucesso }]}>
                {resumo.totalComCiencia}
              </Text>
              <Text style={estilos.rotuloContador}>Com ciência</Text>
            </Pressable>
          </View>

          {/* Filtros em pills */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={estilos.scrollFiltros}
            contentContainerStyle={estilos.faixaFiltros}>
            {filtrosDisponiveis.map((f) => {
              const ativo = filtro === f.id;
              return (
                <Pressable
                  key={f.id}
                  onPress={() => setFiltro(f.id)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: ativo }}
                  style={[estilos.pillFiltro, ativo && estilos.pillFiltroAtiva]}>
                  <Text style={[estilos.textoPillFiltro, ativo && estilos.textoPillFiltroAtivo]}>
                    {f.rotulo} ({f.total})
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {/* Lista de informes */}
          <ScrollView style={estilos.listaScroll} contentContainerStyle={estilos.listaConteudo}>
            {itensFiltrados.length === 0 ? (
              <View style={estilos.estadoVazio}>
                <Text style={estilos.tituloVazio}>Nenhum informe nesta visualização</Text>
                <Text style={estilos.descVazio}>
                  Todos os itens deste filtro estão em dia ou sem pendências registradas.
                </Text>
              </View>
            ) : (
              itensFiltrados.map((item) => {
                const critico = item.gravidade === 'critica';
                const corStatus = critico ? tema.erro : tema.alerta;
                const fundoStatus = critico ? tema.erroFundo : tema.alertaFundo;
                const contato = item.contato;
                const registro = item.registro;

                return (
                  <View key={item.id} style={estilos.cardInforme}>
                    <View style={estilos.topoCardInforme}>
                      <View style={[estilos.seloIdade, { backgroundColor: tema.superficie }]}>
                        <Text style={estilos.textoSeloIdade}>
                          {item.tempoSemAtualizacaoRotulo}
                        </Text>
                      </View>
                      <View style={[estilos.seloGravidade, { backgroundColor: fundoStatus }]}>
                        <Text style={[estilos.textoSeloGravidade, { color: corStatus }]}>
                          {critico ? 'Crítico' : 'Atenção'} · {ROTULO_MOTIVO[item.motivo]}
                        </Text>
                      </View>
                    </View>

                    <Text style={estilos.tituloInforme}>{item.titulo}</Text>
                    {item.subtitulo ? (
                      <Text style={estilos.subtituloInforme}>{item.subtitulo}</Text>
                    ) : null}
                    <Text style={estilos.mensagemInforme}>{item.mensagem}</Text>

                    {item.categoria === 'contato' && contato ? (
                      <View style={estilos.blocoCanais}>
                        {contato.telefone ? (
                          <Text style={estilos.textoCanal}>Telefone: {contato.telefone}</Text>
                        ) : null}
                        {contato.ramal ? (
                          <Text style={estilos.textoCanal}>Ramal: {contato.ramal}</Text>
                        ) : null}
                        {contato.email ? (
                          <Text style={estilos.textoCanal}>E-mail: {contato.email}</Text>
                        ) : null}
                        {!contato.telefone && !contato.ramal && !contato.email ? (
                          <Text style={estilos.textoCanalVazio}>
                            Nenhum telefone, ramal ou e-mail cadastrado.
                          </Text>
                        ) : null}
                      </View>
                    ) : null}

                    {item.resposta ? (
                      <View style={estilos.blocoResposta}>
                        <Text style={estilos.textoResposta}>
                          {item.resposta.status === 'ciencia'
                            ? 'Ciência registrada por '
                            : 'Sinalizado por '}
                          {item.resposta.nome} em {formatarDataHoraResposta(item.resposta.dataHora)}
                        </Text>
                      </View>
                    ) : null}

                    <View style={estilos.acoesCard}>
                      {item.pendente ? (
                        <Pressable
                          onPress={() => aoRegistrarCiencia(item)}
                          accessibilityRole="button"
                          style={estilos.botaoAcaoPrimaria}>
                          <Text style={estilos.textoBotaoAcaoPrimaria}>Dar ciência</Text>
                        </Pressable>
                      ) : null}

                      {item.pendente &&
                      item.categoria === 'contato' &&
                      item.motivo !== 'contato_sinalizado' ? (
                        <Pressable
                          onPress={() => aoSinalizarDesatualizado(item)}
                          accessibilityRole="button"
                          style={estilos.botaoAcaoAlerta}>
                          <Text style={estilos.textoBotaoAcaoAlerta}>Possível desatualizado</Text>
                        </Pressable>
                      ) : null}

                      {item.categoria === 'contato' && contato && aoAbrirContato ? (
                        <Pressable
                          onPress={() => {
                            aoFechar();
                            aoAbrirContato(contato);
                          }}
                          accessibilityRole="button"
                          style={estilos.botaoAcaoSecundaria}>
                          <Text style={estilos.textoBotaoAcaoSecundaria}>
                            Ver / Atualizar contato
                          </Text>
                        </Pressable>
                      ) : null}

                      {item.categoria === 'atualizacao_sig' && registro && aoAbrirRegistro ? (
                        <Pressable
                          onPress={() => {
                            aoFechar();
                            aoAbrirRegistro(registro);
                          }}
                          accessibilityRole="button"
                          style={estilos.botaoAcaoSecundaria}>
                          <Text style={estilos.textoBotaoAcaoSecundaria}>Abrir competência</Text>
                        </Pressable>
                      ) : null}

                      {item.resposta ? (
                        <Pressable
                          onPress={() => aoReabrirInforme(item)}
                          accessibilityRole="button"
                          style={estilos.botaoAcaoSecundaria}>
                          <Text style={estilos.textoBotaoAcaoSecundaria}>Reabrir</Text>
                        </Pressable>
                      ) : null}
                    </View>
                  </View>
                );
              })
            )}
          </ScrollView>

          {/* Rodapé */}
          <View style={estilos.rodape}>
            {aoAbrirAjustes ? (
              <Pressable
                onPress={() => {
                  aoFechar();
                  aoAbrirAjustes();
                }}
                accessibilityRole="button"
                style={estilos.botaoRodapeSecundario}>
                <Text style={estilos.textoBotaoRodapeSecundario}>Configurar temporizador</Text>
              </Pressable>
            ) : null}
            <Pressable
              onPress={aoFechar}
              accessibilityRole="button"
              style={estilos.botaoRodapeFechar}>
              <Text style={estilos.textoBotaoRodapeFechar}>Fechar</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const criarEstilosAba = (tema: Tema) =>
  StyleSheet.create({
    aba: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      minHeight: 40,
      paddingHorizontal: 10,
      borderRadius: 10,
      borderWidth: 1,
    },
    abaCompacta: {
      minWidth: 40,
      paddingHorizontal: 8,
    },
    abaNormal: {
      backgroundColor: tema.superficie,
      borderColor: tema.borda,
    },
    abaAlerta: {
      backgroundColor: tema.alertaFundo,
      borderColor: tema.alerta,
    },
    abaCritica: {
      backgroundColor: tema.erroFundo,
      borderColor: tema.erro,
    },
    pressionado: {
      opacity: 0.8,
    },
    textoAba: {
      fontSize: 12,
      fontWeight: '700',
    },
    badge: {
      minWidth: 20,
      height: 20,
      paddingHorizontal: 6,
      borderRadius: 999,
      alignItems: 'center',
      justifyContent: 'center',
    },
    textoBadge: {
      fontSize: 11,
      fontWeight: '800',
    },
  });

const criarEstilosPainel = (
  tema: Tema,
  expandida: boolean,
  celularEstreito: boolean,
  topoInset: number,
  baixoInset: number,
) =>
  StyleSheet.create({
    fundo: {
      flex: 1,
      backgroundColor: tema.overlay,
      justifyContent: expandida ? 'center' : 'flex-end',
      alignItems: 'center',
      padding: expandida ? 20 : 0,
      paddingTop: expandida ? 20 : topoInset + 8,
    },
    painel: {
      width: '100%',
      maxWidth: expandida ? 640 : undefined,
      maxHeight: expandida ? '88%' : '94%',
      backgroundColor: tema.fundo,
      borderRadius: expandida ? 20 : 22,
      borderBottomLeftRadius: expandida ? 20 : 0,
      borderBottomRightRadius: expandida ? 20 : 0,
      borderWidth: 1,
      borderColor: tema.borda,
      overflow: 'hidden',
    },
    cabecalho: {
      flexDirection: celularEstreito ? 'column' : 'row',
      alignItems: celularEstreito ? 'stretch' : 'center',
      justifyContent: 'space-between',
      gap: 10,
      paddingHorizontal: 16,
      paddingVertical: 14,
      backgroundColor: tema.fundoElevado,
      borderBottomWidth: 1,
      borderBottomColor: tema.borda,
    },
    cabecalhoTextos: {
      flex: celularEstreito ? undefined : 1,
      minWidth: 0,
    },
    titulo: {
      fontSize: 18,
      fontWeight: '800',
      color: tema.texto,
    },
    subtitulo: {
      fontSize: 12,
      color: tema.textoSecundario,
      marginTop: 2,
      lineHeight: 16,
    },
    cabecalhoAcoes: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: celularEstreito ? 'space-between' : 'flex-end',
      gap: 8,
    },
    botaoVerificarAgora: {
      minHeight: 44,
      paddingHorizontal: 14,
      borderRadius: 10,
      backgroundColor: tema.primariaFundo,
      borderWidth: 1,
      borderColor: tema.primaria,
      alignItems: 'center',
      justifyContent: 'center',
    },
    textoBotaoVerificarAgora: {
      fontSize: 12,
      fontWeight: '700',
      color: tema.primariaTexto,
    },
    botaoFecharTopo: {
      minWidth: 44,
      minHeight: 44,
      borderRadius: 10,
      backgroundColor: tema.superficie,
      borderWidth: 1,
      borderColor: tema.borda,
      alignItems: 'center',
      justifyContent: 'center',
    },
    faixaFeedback: {
      paddingHorizontal: 16,
      paddingVertical: 8,
      backgroundColor: tema.sucessoFundo,
      borderBottomWidth: 1,
      borderBottomColor: tema.borda,
    },
    textoFaixaFeedback: {
      fontSize: 12,
      fontWeight: '700',
      color: tema.sucesso,
    },
    gradeContadores: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      paddingHorizontal: 16,
      paddingTop: 12,
      paddingBottom: 8,
    },
    cardContador: {
      flexGrow: 1,
      flexBasis: expandida ? '22%' : '46%',
      minWidth: expandida ? 68 : 120,
      minHeight: 54,
      paddingHorizontal: 8,
      paddingVertical: 8,
      borderRadius: 12,
      backgroundColor: tema.fundoElevado,
      borderWidth: 1,
      borderColor: tema.borda,
      alignItems: 'center',
      justifyContent: 'center',
    },
    cardContadorAtivo: {
      borderColor: tema.primaria,
      backgroundColor: tema.primariaFundo,
    },
    valorContador: {
      fontSize: 18,
      fontWeight: '800',
    },
    rotuloContador: {
      fontSize: 10,
      fontWeight: '700',
      color: tema.textoSecundario,
      marginTop: 2,
      textAlign: 'center',
    },
    scrollFiltros: {
      flexGrow: 0,
      maxHeight: 58,
    },
    faixaFiltros: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingHorizontal: 16,
      paddingVertical: 6,
    },
    pillFiltro: {
      minHeight: 44,
      paddingHorizontal: 14,
      paddingVertical: 10,
      borderRadius: 999,
      backgroundColor: tema.superficie,
      borderWidth: 1,
      borderColor: tema.borda,
      alignItems: 'center',
      justifyContent: 'center',
    },
    pillFiltroAtiva: {
      backgroundColor: tema.primariaFundo,
      borderColor: tema.primaria,
    },
    textoPillFiltro: {
      fontSize: 12,
      fontWeight: '700',
      color: tema.textoSecundario,
    },
    textoPillFiltroAtivo: {
      color: tema.primariaTexto,
    },
    listaScroll: {
      flexGrow: 1,
      flexShrink: 1,
    },
    listaConteudo: {
      padding: 16,
      gap: 10,
    },
    estadoVazio: {
      padding: 24,
      borderRadius: 14,
      backgroundColor: tema.fundoElevado,
      borderWidth: 1,
      borderColor: tema.borda,
      alignItems: 'center',
    },
    tituloVazio: {
      fontSize: 14,
      fontWeight: '700',
      color: tema.texto,
      textAlign: 'center',
    },
    descVazio: {
      fontSize: 12,
      color: tema.textoSecundario,
      textAlign: 'center',
      marginTop: 4,
      lineHeight: 17,
    },
    cardInforme: {
      padding: 14,
      borderRadius: 14,
      backgroundColor: tema.fundoElevado,
      borderWidth: 1,
      borderColor: tema.borda,
      gap: 6,
    },
    topoCardInforme: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: 8,
    },
    seloIdade: {
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 6,
      borderWidth: 1,
      borderColor: tema.borda,
    },
    textoSeloIdade: {
      fontSize: 11,
      fontWeight: '700',
      color: tema.texto,
    },
    seloGravidade: {
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 6,
    },
    textoSeloGravidade: {
      fontSize: 11,
      fontWeight: '700',
    },
    tituloInforme: {
      fontSize: 15,
      fontWeight: '800',
      color: tema.texto,
    },
    subtituloInforme: {
      fontSize: 12,
      fontWeight: '600',
      color: tema.primariaTexto,
    },
    mensagemInforme: {
      fontSize: 12,
      color: tema.textoSecundario,
      lineHeight: 17,
    },
    blocoCanais: {
      marginTop: 2,
      padding: 10,
      borderRadius: 10,
      backgroundColor: tema.superficie,
      borderWidth: 1,
      borderColor: tema.borda,
      gap: 2,
    },
    textoCanal: {
      fontSize: 12,
      fontWeight: '600',
      color: tema.texto,
    },
    textoCanalVazio: {
      fontSize: 12,
      color: tema.textoSecundario,
    },
    blocoResposta: {
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 8,
      backgroundColor: tema.sucessoFundo,
    },
    textoResposta: {
      fontSize: 11,
      fontWeight: '700',
      color: tema.sucesso,
    },
    acoesCard: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      marginTop: 4,
    },
    botaoAcaoPrimaria: {
      minHeight: 44,
      paddingHorizontal: 14,
      borderRadius: 10,
      backgroundColor: tema.primaria,
      alignItems: 'center',
      justifyContent: 'center',
    },
    textoBotaoAcaoPrimaria: {
      fontSize: 12,
      fontWeight: '700',
      color: '#ffffff',
    },
    botaoAcaoAlerta: {
      minHeight: 44,
      paddingHorizontal: 14,
      borderRadius: 10,
      backgroundColor: tema.alertaFundo,
      borderWidth: 1,
      borderColor: tema.alerta,
      alignItems: 'center',
      justifyContent: 'center',
    },
    textoBotaoAcaoAlerta: {
      fontSize: 12,
      fontWeight: '700',
      color: tema.alerta,
    },
    botaoAcaoSecundaria: {
      minHeight: 44,
      paddingHorizontal: 14,
      borderRadius: 10,
      backgroundColor: tema.superficie,
      borderWidth: 1,
      borderColor: tema.borda,
      alignItems: 'center',
      justifyContent: 'center',
    },
    textoBotaoAcaoSecundaria: {
      fontSize: 12,
      fontWeight: '700',
      color: tema.texto,
    },
    rodape: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'flex-end',
      gap: 8,
      paddingHorizontal: 14,
      paddingTop: 14,
      paddingBottom: expandida ? 14 : Math.max(14, baixoInset + 10),
      backgroundColor: tema.fundoElevado,
      borderTopWidth: 1,
      borderTopColor: tema.borda,
    },
    botaoRodapeSecundario: {
      flexGrow: 1,
      minHeight: 44,
      paddingHorizontal: 14,
      borderRadius: 10,
      backgroundColor: tema.primariaFundo,
      borderWidth: 1,
      borderColor: tema.primaria,
      alignItems: 'center',
      justifyContent: 'center',
    },
    textoBotaoRodapeSecundario: {
      fontSize: 12,
      fontWeight: '700',
      color: tema.primariaTexto,
    },
    botaoRodapeFechar: {
      minWidth: 100,
      minHeight: 44,
      paddingHorizontal: 16,
      borderRadius: 10,
      backgroundColor: tema.superficie,
      borderWidth: 1,
      borderColor: tema.borda,
      alignItems: 'center',
      justifyContent: 'center',
    },
    textoBotaoRodapeFechar: {
      fontSize: 12,
      fontWeight: '800',
      color: tema.texto,
    },
  });

export default PainelInformes;
