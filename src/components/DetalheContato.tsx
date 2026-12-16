import React, { useEffect, useMemo, useState } from 'react';
import {
  Clipboard,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  calcularTempoSemAtualizacao,
  type InformeAtualizacao,
} from '../data/alertasAtualizacao';
import type { ContatoIntegrado, NovoContatoManual } from '../data/contatosIntegrados';
import type { Registro } from '../data/registros';
import { useMetricas, useTema } from '../tema/ThemeContext';
import type { Tema } from '../tema/cores';
import { useSafeAreaSegura } from '../tema/responsivo';
import ContatoProtegido from './ContatoProtegido';

type Props = {
  contato: ContatoIntegrado | null;
  aoFechar: () => void;
  aoAbrirRegistroSig?: (registro: Registro) => void;
  statusInforme?: InformeAtualizacao | null;
  prazoAtencaoMeses?: number;
  aoConfirmarAtualizado?: (contato: ContatoIntegrado) => void;
  aoAtualizarContatoSig?: (
    registroIds: string[],
    dados: {
      nome?: string;
      cargo?: string;
      email?: string;
      telefone?: string;
      ramal?: string;
    },
  ) => void;
  aoAtualizarContatoManual?: (id: string, dados: NovoContatoManual) => void;
  aoRegistrarCiencia?: (informe: InformeAtualizacao) => void;
  aoSinalizarDesatualizado?: (informe: InformeAtualizacao) => void;
};

const extrairDigitosTelefone = (telefone: string): string => telefone.replace(/[^\d+]/g, '');

const copiarTextoSilencioso = (texto: string) => {
  if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) {
    navigator.clipboard.writeText(texto).catch(() => {});
  } else {
    Clipboard.setString(texto);
  }
};

const DetalheContato: React.FC<Props> = ({
  contato,
  aoFechar,
  aoAbrirRegistroSig,
  statusInforme,
  prazoAtencaoMeses,
  aoConfirmarAtualizado,
  aoAtualizarContatoSig,
  aoAtualizarContatoManual,
  aoRegistrarCiencia,
  aoSinalizarDesatualizado,
}) => {
  const tema = useTema();
  const metricas = useMetricas();
  const insets = useSafeAreaSegura();
  const estilos = useMemo(
    () => criarEstilos(tema, metricas.expandida, insets.top, insets.bottom),
    [tema, metricas.expandida, insets.top, insets.bottom],
  );
  const [copiadoCampo, setCopiadoCampo] = useState<string | null>(null);
  const [editandoCanais, setEditandoCanais] = useState(false);
  const [telefoneInput, setTelefoneInput] = useState('');
  const [ramalInput, setRamalInput] = useState('');
  const [emailInput, setEmailInput] = useState('');
  const [feedbackStatus, setFeedbackStatus] = useState('');

  useEffect(() => {
    setCopiadoCampo(null);
    setEditandoCanais(false);
    setFeedbackStatus('');
    setTelefoneInput(contato?.telefone ?? '');
    setRamalInput(contato?.ramal ?? '');
    setEmailInput(contato?.email ?? '');
  }, [contato?.id, contato?.telefone, contato?.ramal, contato?.email]);

  const tempoCalculado = useMemo(
    () => calcularTempoSemAtualizacao(contato?.atualizadoEm || contato?.criadoEm),
    [contato?.atualizadoEm, contato?.criadoEm],
  );

  if (!contato) return null;

  const rotuloIdadeContato = statusInforme?.tempoSemAtualizacaoRotulo ?? tempoCalculado.rotulo;
  const sinalizadoDesatualizado =
    statusInforme?.motivo === 'contato_sinalizado' ||
    statusInforme?.resposta?.status === 'possivel_desatualizado';
  const podeEditarCanais = Boolean(
    (contato.origem === 'sig' && aoAtualizarContatoSig && contato.competenciasVinculadas.length > 0) ||
      (contato.origem === 'manual' && aoAtualizarContatoManual),
  );

  const salvarCanaisRapidos = () => {
    const telefone = telefoneInput.trim() || undefined;
    const ramal = ramalInput.trim() || undefined;
    const email = emailInput.trim() || undefined;

    if (contato.origem === 'sig' && aoAtualizarContatoSig) {
      const ids = contato.competenciasVinculadas.map((c) => c.id);
      if (ids.length > 0) {
        aoAtualizarContatoSig(ids, {
          nome: contato.nome,
          cargo: contato.cargo,
          telefone,
          ramal,
          email,
        });
      }
    } else if (contato.origem === 'manual' && aoAtualizarContatoManual) {
      aoAtualizarContatoManual(contato.id, {
        nome: contato.nome,
        cargo: contato.cargo,
        secretaria: contato.secretaria,
        departamento: contato.departamento,
        setorSigla: contato.setorSigla,
        setor: contato.setor,
        observacao: contato.observacao,
        telefone,
        ramal,
        email,
      });
    }

    setEditandoCanais(false);
    setFeedbackStatus('Canais e data de atualização salvos agora.');
  };

  const confirmarAgora = () => {
    aoConfirmarAtualizado?.(contato);
    setFeedbackStatus('Contato confirmado como atualizado agora.');
  };

  const copiarComFeedback = (valor: string, chave: string) => {
    copiarTextoSilencioso(valor);
    setCopiadoCampo(chave);
    setTimeout(() => {
      setCopiadoCampo((atual) => (atual === chave ? null : atual));
    }, 1800);
  };

  const abrirDiscador = (telefone: string) => {
    const numeroLimpo = extrairDigitosTelefone(telefone);
    if (!numeroLimpo) return;
    Linking.openURL(`tel:${numeroLimpo}`).catch(() => {});
  };

  const abrirEmail = (email: string) => {
    Linking.openURL(`mailto:${email}`).catch(() => {});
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
          accessibilityLabel="Fechar detalhes do contato"
        />

        <View style={estilos.painel}>
          {/* Cabeçalho */}
          <View style={estilos.cabecalho}>
            <View style={estilos.linhaBadges}>
              <View
                style={[
                  estilos.badgeOrigem,
                  contato.origem === 'sig' ? estilos.badgeSig : estilos.badgeManual,
                ]}>
                <Text
                  style={[
                    estilos.textoBadgeOrigem,
                    contato.origem === 'sig' ? estilos.textoBadgeSig : estilos.textoBadgeManual,
                  ]}>
                  {contato.origem === 'sig' ? 'INTEGRADO SIG' : 'CONTATO MANUAL'}
                </Text>
              </View>
              <Text style={estilos.subtituloTopo} numberOfLines={1}>
                {contato.secretaria}
                {contato.setorSigla ? ` · ${contato.setorSigla}` : ''}
              </Text>
            </View>

            <Pressable
              onPress={aoFechar}
              accessibilityRole="button"
              accessibilityLabel="Fechar"
              style={estilos.botaoFecharTopo}>
              <Text style={estilos.textoFecharTopo}>✕</Text>
            </Pressable>
          </View>

          <ScrollView style={estilos.scroll} contentContainerStyle={estilos.conteudo}>
            {/* Identificação */}
            <View style={estilos.blocoIdentificacao}>
              <Text style={estilos.nome}>{contato.nome}</Text>
              {contato.cargo ? <Text style={estilos.cargo}>{contato.cargo}</Text> : null}
            </View>

            {/* Lotação */}
            <View style={estilos.cardSecao}>
              <Text style={estilos.tituloSecao}>LOTAÇÃO</Text>
              <Text style={estilos.rotuloCampo}>Secretaria / Departamento</Text>
              <Text style={estilos.valorCampo}>
                {contato.secretaria}
                {contato.departamento && contato.departamento !== contato.secretaria
                  ? ` — ${contato.departamento}`
                  : ''}
              </Text>

              <Text style={[estilos.rotuloCampo, { marginTop: 10 }]}>Setor / Divisão</Text>
              <Text style={estilos.valorCampo}>
                {contato.setorSigla ? `${contato.setorSigla} — ` : ''}
                {contato.setor}
              </Text>
            </View>

            {/* Canais de Contato com Cópia em 1 Clique e Redirecionamento ao Telefone */}
            <View style={estilos.cardSecao}>
              <Text style={estilos.tituloSecao}>CANAIS DE CONTATO</Text>

              {contato.telefone ? (
                <View style={estilos.linhaCanal}>
                  <Pressable
                    onPress={() => copiarComFeedback(contato.telefone!, 'telefone')}
                    accessibilityRole="button"
                    accessibilityLabel={`Copiar telefone ${contato.telefone}`}
                    style={estilos.areaCopiarCanal}>
                    <Text style={estilos.rotuloCampo}>TELEFONE (CLIQUE PARA COPIAR)</Text>
                    <Text style={estilos.valorDestaque}>{contato.telefone}</Text>
                    {copiadoCampo === 'telefone' ? (
                      <Text style={estilos.feedbackCopiado}>Copiado para a área de transferência</Text>
                    ) : null}
                  </Pressable>
                  <Pressable
                    onPress={() => abrirDiscador(contato.telefone!)}
                    accessibilityRole="button"
                    accessibilityLabel={`Ligar para ${contato.telefone}`}
                    style={estilos.botaoLigar}>
                    <Text style={estilos.textoBotaoLigar}>Ligar</Text>
                  </Pressable>
                </View>
              ) : null}

              {contato.ramal ? (
                <Pressable
                  onPress={() => copiarComFeedback(contato.ramal!, 'ramal')}
                  accessibilityRole="button"
                  style={estilos.linhaCanal}>
                  <View style={estilos.areaCopiarCanal}>
                    <Text style={estilos.rotuloCampo}>RAMAL (CLIQUE PARA COPIAR)</Text>
                    <Text style={estilos.valorDestaque}>{contato.ramal}</Text>
                    {copiadoCampo === 'ramal' ? (
                      <Text style={estilos.feedbackCopiado}>Ramal copiado</Text>
                    ) : null}
                  </View>
                </Pressable>
              ) : null}

              {contato.email ? (
                <View style={estilos.linhaCanal}>
                  <Pressable
                    onPress={() => copiarComFeedback(contato.email!, 'email')}
                    accessibilityRole="button"
                    accessibilityLabel={`Copiar e-mail ${contato.email}`}
                    style={estilos.areaCopiarCanal}>
                    <Text style={estilos.rotuloCampo}>E-MAIL (CLIQUE PARA COPIAR)</Text>
                    <Text style={estilos.valorCampo}>{contato.email}</Text>
                    {copiadoCampo === 'email' ? (
                      <Text style={estilos.feedbackCopiado}>E-mail copiado</Text>
                    ) : null}
                  </Pressable>
                  <Pressable
                    onPress={() => abrirEmail(contato.email!)}
                    accessibilityRole="button"
                    accessibilityLabel={`Enviar e-mail para ${contato.email}`}
                    style={estilos.botaoSecundarioCanal}>
                    <Text style={estilos.textoBotaoSecundarioCanal}>E-mail</Text>
                  </Pressable>
                </View>
              ) : null}

              {contato.semContato ? (
                <Text style={estilos.semCanal}>
                  Nenhum telefone, ramal ou e-mail institucional cadastrado para este contato.
                </Text>
              ) : null}

              {contato.contatoPessoal ? <ContatoProtegido contato={contato.contatoPessoal} /> : null}
            </View>

            {/* Status de atualização do contato e edição rápida */}
            <View style={estilos.cardSecao}>
              <Text style={estilos.tituloSecao}>STATUS DE ATUALIZAÇÃO DO CONTATO</Text>
              <Text style={estilos.valorCampo}>
                Última verificação: {rotuloIdadeContato}
                {prazoAtencaoMeses ? ` · Prazo de atenção: ${prazoAtencaoMeses} meses` : ''}
              </Text>

              {sinalizadoDesatualizado ? (
                <View style={estilos.avisoDesatualizado}>
                  <Text style={estilos.textoAvisoDesatualizado}>
                    Marcado como possível desatualizado. Revise os canais abaixo ou confirme se os dados permanecem vigentes.
                  </Text>
                </View>
              ) : null}

              {statusInforme?.mensagem && !sinalizadoDesatualizado ? (
                <Text style={estilos.mensagemStatusInforme}>{statusInforme.mensagem}</Text>
              ) : null}

              {feedbackStatus ? (
                <Text style={estilos.feedbackCopiado}>{feedbackStatus}</Text>
              ) : null}

              <View style={estilos.faixaAcoesStatus}>
                {aoConfirmarAtualizado ? (
                  <Pressable
                    onPress={confirmarAgora}
                    accessibilityRole="button"
                    style={estilos.botaoConfirmarAtualizado}>
                    <Text style={estilos.textoBotaoConfirmarAtualizado}>
                      Confirmar atualizado agora
                    </Text>
                  </Pressable>
                ) : null}

                {podeEditarCanais ? (
                  <Pressable
                    onPress={() => {
                      setFeedbackStatus('');
                      setEditandoCanais((atual) => !atual);
                    }}
                    accessibilityRole="button"
                    style={estilos.botaoSecundarioStatus}>
                    <Text style={estilos.textoBotaoSecundarioStatus}>
                      {editandoCanais ? 'Cancelar edição' : 'Editar canais'}
                    </Text>
                  </Pressable>
                ) : null}

                {statusInforme?.pendente && aoRegistrarCiencia ? (
                  <Pressable
                    onPress={() => {
                      aoRegistrarCiencia(statusInforme);
                      setFeedbackStatus('Ciência registrada para este contato.');
                    }}
                    accessibilityRole="button"
                    style={estilos.botaoSecundarioStatus}>
                    <Text style={estilos.textoBotaoSecundarioStatus}>Dar ciência</Text>
                  </Pressable>
                ) : null}

                {statusInforme &&
                statusInforme.motivo !== 'contato_sinalizado' &&
                aoSinalizarDesatualizado ? (
                  <Pressable
                    onPress={() => {
                      aoSinalizarDesatualizado(statusInforme);
                      setFeedbackStatus('Contato sinalizado como possível desatualizado.');
                    }}
                    accessibilityRole="button"
                    style={estilos.botaoAlertaStatus}>
                    <Text style={estilos.textoBotaoAlertaStatus}>Possível desatualizado</Text>
                  </Pressable>
                ) : null}
              </View>

              {editandoCanais ? (
                <View style={estilos.formEdicaoRapida}>
                  <Text style={estilos.rotuloCampo}>Telefone</Text>
                  <TextInput
                    value={telefoneInput}
                    onChangeText={setTelefoneInput}
                    placeholder="(69) 0000-0000"
                    placeholderTextColor={tema.textoTerciario}
                    accessibilityLabel="Editar telefone do contato"
                    style={estilos.inputCanal}
                  />

                  <Text style={estilos.rotuloCampo}>Ramal</Text>
                  <TextInput
                    value={ramalInput}
                    onChangeText={setRamalInput}
                    placeholder="Ex.: 1234"
                    placeholderTextColor={tema.textoTerciario}
                    accessibilityLabel="Editar ramal do contato"
                    style={estilos.inputCanal}
                  />

                  <Text style={estilos.rotuloCampo}>E-mail</Text>
                  <TextInput
                    value={emailInput}
                    onChangeText={setEmailInput}
                    placeholder="setor@portovelho.ro.gov.br"
                    placeholderTextColor={tema.textoTerciario}
                    autoCapitalize="none"
                    keyboardType="email-address"
                    accessibilityLabel="Editar e-mail do contato"
                    style={estilos.inputCanal}
                  />

                  <Pressable
                    onPress={salvarCanaisRapidos}
                    accessibilityRole="button"
                    style={estilos.botaoSalvarCanais}>
                    <Text style={estilos.textoBotaoSalvarCanais}>Salvar canais</Text>
                  </Pressable>
                </View>
              ) : null}
            </View>

            {contato.observacao ? (
              <View style={estilos.cardSecao}>
                <Text style={estilos.tituloSecao}>OBSERVAÇÃO</Text>
                <Text style={estilos.valorCampo}>{contato.observacao}</Text>
              </View>
            ) : null}

            {/* Competências vinculadas no SIG */}
            {contato.competenciasVinculadas.length > 0 ? (
              <View style={estilos.cardSecao}>
                <Text style={estilos.tituloSecao}>
                  COMPETÊNCIAS VINCULADAS NO SIG ({contato.competenciasVinculadas.length})
                </Text>
                <View style={estilos.listaComp}>
                  {contato.competenciasVinculadas.map((item) => (
                    <Pressable
                      key={item.id}
                      onPress={() => {
                        aoFechar();
                        aoAbrirRegistroSig?.(item.registro);
                      }}
                      style={estilos.itemComp}
                      accessibilityRole="button">
                      <Text style={estilos.textoItemComp} numberOfLines={2}>
                        {item.competencia}
                      </Text>
                      <Text style={estilos.linkAbrir}>Abrir ›</Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            ) : null}
          </ScrollView>

          {/* Rodapé */}
          <View style={estilos.rodape}>
            <Pressable onPress={aoFechar} style={estilos.botaoFecharRodape} accessibilityRole="button">
              <Text style={estilos.textoFecharRodape}>
                {metricas.expandida ? 'FECHAR [Esc]' : 'FECHAR'}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const criarEstilos = (tema: Tema, ePC: boolean, topoInset: number, baixoInset: number) =>
  StyleSheet.create({
    fundo: {
      flex: 1,
      backgroundColor: tema.overlay,
      justifyContent: ePC ? 'center' : 'flex-end',
      alignItems: 'center',
      padding: ePC ? 24 : 0,
      paddingTop: ePC ? 24 : topoInset + 8,
    },
    painel: {
      width: '100%',
      maxWidth: ePC ? 560 : undefined,
      maxHeight: ePC ? '86%' : '92%',
      backgroundColor: tema.fundo,
      borderRadius: ePC ? 20 : 22,
      borderBottomLeftRadius: ePC ? 20 : 0,
      borderBottomRightRadius: ePC ? 20 : 0,
      borderWidth: 1,
      borderColor: tema.borda,
      overflow: 'hidden',
    },
    cabecalho: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 18,
      paddingVertical: 14,
      backgroundColor: tema.fundoElevado,
      borderBottomWidth: 1,
      borderBottomColor: tema.borda,
      gap: 10,
    },
    linhaBadges: { flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 },
    badgeOrigem: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
    badgeSig: { backgroundColor: tema.primariaFundo },
    badgeManual: { backgroundColor: tema.sucessoFundo },
    textoBadgeOrigem: { fontSize: 10, fontWeight: '800', letterSpacing: 0.4 },
    textoBadgeSig: { color: tema.primariaTexto },
    textoBadgeManual: { color: tema.sucesso },
    subtituloTopo: { fontSize: 12, fontWeight: '700', color: tema.textoTerciario, flexShrink: 1 },
    botaoFecharTopo: {
      width: 44,
      height: 44,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: tema.superficie,
      borderWidth: 1,
      borderColor: tema.borda,
    },
    textoFecharTopo: { fontSize: 13, fontWeight: '700', color: tema.texto },
    scroll: { flexGrow: 0 },
    conteudo: { padding: 18, gap: 12 },
    blocoIdentificacao: { marginBottom: 4 },
    nome: { fontSize: 20, fontWeight: '800', color: tema.texto },
    cargo: { fontSize: 13, fontWeight: '600', color: tema.textoSecundario, marginTop: 2 },
    cardSecao: {
      padding: 14,
      borderRadius: 14,
      backgroundColor: tema.fundoElevado,
      borderWidth: 1,
      borderColor: tema.borda,
    },
    tituloSecao: {
      fontSize: 11,
      fontWeight: '800',
      color: tema.primaria,
      letterSpacing: 0.6,
      marginBottom: 8,
    },
    rotuloCampo: {
      fontSize: 10,
      fontWeight: '700',
      color: tema.textoTerciario,
      textTransform: 'uppercase',
      letterSpacing: 0.4,
    },
    valorCampo: { fontSize: 13, fontWeight: '600', color: tema.texto, marginTop: 2 },
    valorDestaque: { fontSize: 16, fontWeight: '800', color: tema.texto, marginTop: 2 },
    linhaCanal: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
      padding: 10,
      borderRadius: 10,
      backgroundColor: tema.superficie,
      borderWidth: 1,
      borderColor: tema.borda,
      marginTop: 8,
    },
    areaCopiarCanal: { flex: 1 },
    feedbackCopiado: {
      fontSize: 11,
      fontWeight: '700',
      color: tema.sucesso,
      marginTop: 3,
    },
    botaoLigar: {
      minHeight: 40,
      paddingHorizontal: 16,
      justifyContent: 'center',
      alignItems: 'center',
      borderRadius: 9,
      backgroundColor: tema.primaria,
    },
    textoBotaoLigar: { fontSize: 12, fontWeight: '800', color: tema.textoInvertido },
    botaoSecundarioCanal: {
      minHeight: 40,
      paddingHorizontal: 14,
      justifyContent: 'center',
      alignItems: 'center',
      borderRadius: 9,
      backgroundColor: tema.fundoElevado,
      borderWidth: 1,
      borderColor: tema.borda,
    },
    textoBotaoSecundarioCanal: { fontSize: 12, fontWeight: '700', color: tema.texto },
    semCanal: { fontSize: 12, color: tema.textoSecundario, fontStyle: 'italic' },
    avisoDesatualizado: {
      marginTop: 8,
      padding: 10,
      borderRadius: 10,
      backgroundColor: tema.alertaFundo,
      borderWidth: 1,
      borderColor: tema.alerta,
    },
    textoAvisoDesatualizado: {
      fontSize: 12,
      fontWeight: '700',
      color: tema.alerta,
      lineHeight: 17,
    },
    mensagemStatusInforme: {
      fontSize: 12,
      color: tema.textoSecundario,
      marginTop: 6,
      lineHeight: 17,
    },
    faixaAcoesStatus: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      marginTop: 10,
    },
    botaoConfirmarAtualizado: {
      minHeight: 44,
      paddingHorizontal: 14,
      borderRadius: 10,
      backgroundColor: tema.primaria,
      alignItems: 'center',
      justifyContent: 'center',
    },
    textoBotaoConfirmarAtualizado: {
      fontSize: 12,
      fontWeight: '700',
      color: '#ffffff',
    },
    botaoSecundarioStatus: {
      minHeight: 44,
      paddingHorizontal: 14,
      borderRadius: 10,
      backgroundColor: tema.superficie,
      borderWidth: 1,
      borderColor: tema.borda,
      alignItems: 'center',
      justifyContent: 'center',
    },
    textoBotaoSecundarioStatus: {
      fontSize: 12,
      fontWeight: '700',
      color: tema.texto,
    },
    botaoAlertaStatus: {
      minHeight: 44,
      paddingHorizontal: 14,
      borderRadius: 10,
      backgroundColor: tema.alertaFundo,
      borderWidth: 1,
      borderColor: tema.alerta,
      alignItems: 'center',
      justifyContent: 'center',
    },
    textoBotaoAlertaStatus: {
      fontSize: 12,
      fontWeight: '700',
      color: tema.alerta,
    },
    formEdicaoRapida: {
      marginTop: 12,
      padding: 12,
      borderRadius: 10,
      backgroundColor: tema.superficie,
      borderWidth: 1,
      borderColor: tema.borda,
      gap: 6,
    },
    inputCanal: {
      minHeight: 44,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 8,
      backgroundColor: tema.fundoElevado,
      borderWidth: 1,
      borderColor: tema.borda,
      color: tema.texto,
      fontSize: 13,
      marginBottom: 4,
    },
    botaoSalvarCanais: {
      minHeight: 44,
      marginTop: 4,
      borderRadius: 10,
      backgroundColor: tema.primaria,
      alignItems: 'center',
      justifyContent: 'center',
    },
    textoBotaoSalvarCanais: {
      fontSize: 12,
      fontWeight: '800',
      color: '#ffffff',
    },
    listaComp: { gap: 6 },
    itemComp: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
      padding: 10,
      borderRadius: 8,
      backgroundColor: tema.superficie,
      borderWidth: 1,
      borderColor: tema.borda,
    },
    textoItemComp: { flex: 1, fontSize: 12, color: tema.textoSecundario, lineHeight: 16 },
    linkAbrir: { fontSize: 11, fontWeight: '700', color: tema.primaria },
    rodape: {
      paddingHorizontal: 14,
      paddingTop: 14,
      paddingBottom: ePC ? 14 : Math.max(14, baixoInset + 10),
      borderTopWidth: 1,
      borderTopColor: tema.borda,
      backgroundColor: tema.fundoElevado,
    },
    botaoFecharRodape: {
      minHeight: 44,
      justifyContent: 'center',
      alignItems: 'center',
      borderRadius: 10,
      backgroundColor: tema.superficie,
      borderWidth: 1,
      borderColor: tema.borda,
    },
    textoFecharRodape: { fontSize: 12, fontWeight: '800', color: tema.texto },
  });

export default DetalheContato;
