import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert } from 'react-native';
import {
  CONFIG_TEMPORIZADOR_PADRAO,
  avaliarInformesAtualizacao,
  gerarIdInformeContato,
  lerConfigTemporizador,
  lerRespostasInformes,
  salvarConfigTemporizador as persistirConfigTemporizador,
  salvarRespostasInformes,
  type ConfigTemporizadorInformes,
  type InformeAtualizacao,
  type MapaRespostasInformes,
  type RespostaInforme,
} from '../data/alertasAtualizacao';
import type { Anotacao, Campo } from '../data/campos';
import type { ContatoIntegrado } from '../data/contatosIntegrados';
import {
  deveNotificarEvento,
  lerConfigNotificacoes,
  type CategoriaEventoNotificacao,
} from '../data/notificacoes';
import { registroEmBranco, type NovoRegistro, type Registro } from '../data/registros';
import { useCampos } from '../data/useCampos';
import { useContatos } from '../data/useContatos';
import { useRegistros } from '../data/useRegistros';
import {
  dispararNotificacaoLocal,
  sincronizarAgendamentoNotificacoes,
} from '../native/NotaNotificacoes';

/**
 * Todo o estado do NotaDASI num lugar só: dados, seleção e o que está aberto.
 *
 * Existe porque agora há DUAS cascas para a mesma aplicação — a do celular
 * (App.tsx, abas embaixo) e a do PC (pc/CascaPC.tsx, barra lateral com o mapa
 * em foco). Elas desenham diferente, mas mandam exatamente nos mesmos dados e
 * abrem exatamente os mesmos formulários. Sem esta função, a segunda casca
 * teria que reescrever ~120 linhas de `useState`/`useCallback` idênticas, e
 * qualquer regra nova (uma confirmação de exclusão, por exemplo) precisaria
 * ser lembrada nos dois lugares.
 *
 * Chame UMA VEZ, na raiz da casca, e passe o resultado para `<Modais />`.
 */

export type EstadoFormulario =
  | { modo: 'criar'; sugestao?: Partial<Registro> }
  | { modo: 'editar'; registro: Registro }
  | null;

/** Item de campo livre sendo criado ou editado (ver MenuCampos/FormularioAnotacao). */
export type EstadoAnotacao = { modo: 'criar' } | { modo: 'editar'; anotacao: Anotacao } | null;

export type Aplicacao = ReturnType<typeof useAplicacao>;

export function useAplicacao() {
  const [selecionado, setSelecionadoState] = useState<Registro | null>(null);
  const [contatoSelecionado, setContatoSelecionado] = useState<ContatoIntegrado | null>(null);
  const [formulario, setFormulario] = useState<EstadoFormulario>(null);
  const [menuCampos, setMenuCampos] = useState(false);
  const [anotacaoEmEdicao, setAnotacaoEmEdicao] = useState<EstadoAnotacao>(null);
  const [configTemporizador, setConfigTemporizador] = useState<ConfigTemporizadorInformes>(
    CONFIG_TEMPORIZADOR_PADRAO,
  );
  const [respostasInformes, setRespostasInformes] = useState<MapaRespostasInformes>({});
  const [ultimaVerificacaoInformes, setUltimaVerificacaoInformes] = useState<string>(() =>
    new Date().toISOString(),
  );
  const [painelInformesAberto, setPainelInformesAberto] = useState(false);
  const [faixaAvisoTemporizador, setFaixaAvisoTemporizador] = useState<string | null>(null);

  useEffect(() => {
    let ativo = true;
    lerConfigNotificacoes().then((cfg) => {
      if (ativo) {
        sincronizarAgendamentoNotificacoes(cfg);
      }
    });
    lerConfigTemporizador().then((cfg) => {
      if (ativo) {
        setConfigTemporizador(cfg);
      }
    });
    lerRespostasInformes().then((respostas) => {
      if (ativo) {
        setRespostasInformes(respostas);
      }
    });
    return () => {
      ativo = false;
    };
  }, []);

  const notificarSeConfigurado = useCallback(
    (categoria: CategoriaEventoNotificacao, titulo: string, corpo: string) => {
      lerConfigNotificacoes().then((cfg) => {
        if (
          cfg.modoEntrega === 'imediata_e_resumo' &&
          deveNotificarEvento(cfg, categoria)
        ) {
          dispararNotificacaoLocal(cfg, titulo, corpo);
        }
      });
    },
    [],
  );

  const selecionarRegistro = useCallback((registro: Registro | null) => {
    if (!registro) {
      setSelecionadoState(null);
    } else {
      // Sempre gera uma nova referência com timestamp único para forçar o React
      // a remontar/reabrir os modais sem risco de bailout por igualdade referencial.
      setSelecionadoState({ ...registro, _stamp: Date.now() });
    }
  }, []);

  const {
    registros,
    origem,
    aceiteExcel,
    nomePlanilhaAtiva,
    criarRegistro,
    atualizarRegistro,
    atualizarContatoNoSig,
    excluirRegistro,
    alternarFavorito,
    adicionarComentario,
    moverColunaKanban,
    registrarParecerUrgencia,
    salvarNotaPessoal,
    limparDadosLocais,
    salvarAceiteExcel,
    reverterAceiteExcel,
    carregarBasePlanilha,
    restaurarBasePadrao,
  } = useRegistros();

  const {
    campos,
    campoAtivo,
    anotacoes,
    definirCampoAtivo,
    criarCampo,
    atualizarCampo,
    excluirCampo,
    criarAnotacao,
    atualizarAnotacao,
    excluirAnotacao,
    totalDeItens,
  } = useCampos();

  const {
    contatos,
    totalContatos,
    totalDoSig: totalContatosDoSig,
    totalManuais: totalContatosManuais,
    totalSemContato: totalContatosSemCanal,
    criarContatoManual,
    atualizarContatoManual,
    excluirContatoManual,
  } = useContatos(registros);

  const eCampoLivre = campoAtivo.tipo === 'livre';
  const eCampoContatos = campoAtivo.tipo === 'contatos';

  const contarItens = useCallback(
    (campo: Campo) => totalDeItens(campo, registros.length, totalContatos),
    [totalDeItens, registros.length, totalContatos],
  );

  const abrirMenuCampos = useCallback(() => setMenuCampos(true), []);
  const fecharMenuCampos = useCallback(() => setMenuCampos(false), []);

  const salvarAnotacao = useCallback(
    (valores: Anotacao['valores']) => {
      if (anotacaoEmEdicao?.modo === 'editar') {
        atualizarAnotacao(campoAtivo.id, anotacaoEmEdicao.anotacao.id, valores);
      } else {
        criarAnotacao(campoAtivo.id, valores);
      }
      setAnotacaoEmEdicao(null);
    },
    [anotacaoEmEdicao, atualizarAnotacao, criarAnotacao, campoAtivo.id],
  );

  const pedirExclusaoAnotacao = useCallback(
    (anotacao: Anotacao) => {
      Alert.alert('Excluir item', 'Essa ação não pode ser desfeita. Deseja continuar?', [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Excluir',
          style: 'destructive',
          onPress: () => {
            excluirAnotacao(campoAtivo.id, anotacao.id);
            setAnotacaoEmEdicao(null);
          },
        },
      ]);
    },
    [excluirAnotacao, campoAtivo.id],
  );

  const abrirCriacao = useCallback((sugestao?: Partial<Registro>) => {
    setFormulario({ modo: 'criar', sugestao });
  }, []);

  const abrirEdicao = useCallback((registro: Registro) => {
    selecionarRegistro(null);
    setFormulario({ modo: 'editar', registro });
  }, [selecionarRegistro]);

  const fecharFormulario = useCallback(() => setFormulario(null), []);

  const alternarFavoritoDoRegistro = useCallback(
    (registro: Registro) => alternarFavorito(registro.id),
    [alternarFavorito],
  );

  const salvarFormulario = useCallback(
    (dados: NovoRegistro) => {
      if (formulario?.modo === 'editar') {
        atualizarRegistro(formulario.registro.id, dados);
      } else {
        criarRegistro(dados);
      }
      if (dados.observacao?.trim()) {
        notificarSeConfigurado(
          'observacao',
          'NotaDASI: Nova observação registrada',
          `${dados.setorSigla || dados.departamentoSigla || 'SIG'}: ${dados.observacao.trim()}`,
        );
      }
      setFormulario(null);
    },
    [formulario, atualizarRegistro, criarRegistro, notificarSeConfigurado],
  );

  const adicionarComentarioComNotif = useCallback(
    (
      id: string,
      dados: {
        usuario: string;
        nome: string;
        papel: string;
        texto: string;
        numeroSei?: string;
        destinatario?: 'dasi' | 'gerente' | 'secretario' | 'todos';
      },
    ) => {
      adicionarComentario(id, dados);
      notificarSeConfigurado(
        'observacao',
        'NotaDASI: Novo comentário / observação',
        `${dados.nome}: ${dados.texto.trim()}`,
      );
    },
    [adicionarComentario, notificarSeConfigurado],
  );

  const registrarParecerUrgenciaComNotif = useCallback(
    (
      id: string,
      dados: {
        usuario: string;
        nome: string;
        papel: string;
        parecer: string;
        decisao: 'concluido' | 'revisao' | 'em_processo';
        responsavelContinuidade?: string;
        numeroSei?: string;
      },
    ) => {
      registrarParecerUrgencia(id, dados);
      notificarSeConfigurado(
        'ciencia',
        'NotaDASI: Novo parecer / ciência registrado',
        `${dados.nome}: ${dados.parecer.trim()}`,
      );
    },
    [registrarParecerUrgencia, notificarSeConfigurado],
  );

  const salvarAceiteExcelComNotif = useCallback(
    (dados: {
      usuario: string;
      nome: string;
      papel: string;
      justificativa: string;
      totalRegistros: number;
      totalQuebras: number;
      quebrasToleradas: string[];
      nomeArquivo?: string;
    }) => {
      salvarAceiteExcel(dados);
      notificarSeConfigurado(
        'ciencia',
        'NotaDASI: Ciência e homologação do Excel',
        `Registrado por ${dados.nome}: ${dados.justificativa}`,
      );
    },
    [salvarAceiteExcel, notificarSeConfigurado],
  );

  const pedirExclusao = useCallback(
    (registro: Registro) => {
      Alert.alert('Excluir competência', 'Essa ação não pode ser desfeita. Deseja continuar?', [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Excluir',
          style: 'destructive',
          onPress: () => {
            excluirRegistro(registro.id);
            selecionarRegistro(null);
            setFormulario(null);
          },
        },
      ]);
    },
    [excluirRegistro, selecionarRegistro],
  );

  /**
   * Mantém o registro selecionado sincronizado com a lista viva (`registros`),
   * preservando `_stamp` para que novos comentários, números SEI e pareceres
   * apareçam imediatamente no modal aberto sem precisar fechá-lo.
   */
  const selecionadoSincronizado = useMemo(() => {
    if (!selecionado) return null;
    const atualizado = registros.find((r) => r.id === selecionado.id);
    return atualizado ? { ...atualizado, _stamp: selecionado._stamp } : selecionado;
  }, [selecionado, registros]);

  /**
   * Posição da competência selecionada dentro do seu próprio setor,
   * permitindo navegação instantânea no PC através de botões [← Anterior] [Próximo →] e setas do teclado.
   */
  const posicaoSelecionado = useMemo(() => {
    if (!selecionadoSincronizado) {
      return { indice: 0, total: 0, lista: [] as Registro[] };
    }
    const setorAlvo = (selecionadoSincronizado.setorSigla || selecionadoSincronizado.setor || '').trim().toUpperCase();
    const lista = registros.filter(
      (r) => (r.setorSigla || r.setor || '').trim().toUpperCase() === setorAlvo,
    );
    const indice = lista.findIndex((r) => r.id === selecionadoSincronizado.id);
    return {
      indice: indice >= 0 ? indice : 0,
      total: lista.length,
      lista,
    };
  }, [selecionadoSincronizado, registros]);

  const navegarRegistroAnterior = useCallback(() => {
    if (!selecionado || posicaoSelecionado.total <= 1) return;
    const { lista, indice } = posicaoSelecionado;
    const anteriorIdx = (indice - 1 + lista.length) % lista.length;
    const anterior = lista[anteriorIdx];
    if (anterior) {
      selecionarRegistro(anterior);
    }
  }, [selecionado, posicaoSelecionado, selecionarRegistro]);

  const navegarProximoRegistro = useCallback(() => {
    if (!selecionado || posicaoSelecionado.total <= 1) return;
    const { lista, indice } = posicaoSelecionado;
    const proximoIdx = (indice + 1) % lista.length;
    const proximo = lista[proximoIdx];
    if (proximo) {
      selecionarRegistro(proximo);
    }
  }, [selecionado, posicaoSelecionado, selecionarRegistro]);

  const valorInicialFormulario = useMemo(
    () =>
      formulario?.modo === 'editar' ? formulario.registro : registroEmBranco(formulario?.sugestao),
    [formulario],
  );

  const abrirAnotacao = useCallback(
    (anotacao: Anotacao) => setAnotacaoEmEdicao({ modo: 'editar', anotacao }),
    [],
  );

  const criarNovaAnotacao = useCallback(() => setAnotacaoEmEdicao({ modo: 'criar' }), []);

  const fecharAnotacao = useCallback(() => setAnotacaoEmEdicao(null), []);

  const contatoSelecionadoSincronizado = useMemo(() => {
    if (!contatoSelecionado) return null;
    return contatos.find((c) => c.id === contatoSelecionado.id) ?? contatoSelecionado;
  }, [contatoSelecionado, contatos]);

  const resumoInformes = useMemo(() => {
    const referencia = ultimaVerificacaoInformes ? new Date(ultimaVerificacaoInformes) : new Date();
    const agora = Number.isNaN(referencia.getTime()) ? new Date() : referencia;
    return avaliarInformesAtualizacao({
      contatos,
      registros,
      config: configTemporizador,
      respostas: respostasInformes,
      agora,
    });
  }, [contatos, registros, configTemporizador, respostasInformes, ultimaVerificacaoInformes]);

  const proximaVerificacaoEm = useMemo(() => {
    if (!configTemporizador.ativo || !ultimaVerificacaoInformes) return null;
    const baseMs = Date.parse(ultimaVerificacaoInformes);
    if (Number.isNaN(baseMs)) return null;
    return new Date(baseMs + configTemporizador.intervaloMinutos * 60_000).toISOString();
  }, [configTemporizador.ativo, configTemporizador.intervaloMinutos, ultimaVerificacaoInformes]);

  const contextoChecagemRef = useRef({
    contatos,
    registros,
    configTemporizador,
    respostasInformes,
  });

  useEffect(() => {
    contextoChecagemRef.current = {
      contatos,
      registros,
      configTemporizador,
      respostasInformes,
    };
  }, [contatos, registros, configTemporizador, respostasInformes]);

  const executarChecagemInformes = useCallback((notificarBandeja: boolean) => {
    const agora = new Date();
    const isoAgora = agora.toISOString();
    setUltimaVerificacaoInformes(isoAgora);

    const {
      contatos: listaContatos,
      registros: listaRegistros,
      configTemporizador: cfgAtual,
      respostasInformes: mapaRespostas,
    } = contextoChecagemRef.current;

    const resumoAtual = avaliarInformesAtualizacao({
      contatos: listaContatos,
      registros: listaRegistros,
      config: cfgAtual,
      respostas: mapaRespostas,
      agora,
    });

    if (resumoAtual.totalPendentes > 0) {
      const textoAviso = `Informes: ${resumoAtual.totalPendentes} pendência(s) de atualização (${resumoAtual.totalCriticos} crítica(s)).`;
      setFaixaAvisoTemporizador(textoAviso);
      if (notificarBandeja && cfgAtual.notificarAoDisparar) {
        lerConfigNotificacoes().then((cfgNotif) => {
          if (cfgNotif.ativas) {
            dispararNotificacaoLocal(
              cfgNotif,
              'NotaDASI: Informes de Atualização',
              textoAviso,
            );
          }
        });
      }
    } else {
      setFaixaAvisoTemporizador(null);
    }

    return resumoAtual;
  }, []);

  useEffect(() => {
    if (!configTemporizador.ativo) return;
    const intervaloMs = Math.max(1, configTemporizador.intervaloMinutos) * 60_000;
    const idIntervalo = setInterval(() => {
      executarChecagemInformes(true);
    }, intervaloMs);
    return () => {
      clearInterval(idIntervalo);
    };
  }, [configTemporizador.ativo, configTemporizador.intervaloMinutos, executarChecagemInformes]);

  const salvarConfigTemporizador = useCallback(
    async (novaConfig: Partial<ConfigTemporizadorInformes>) => {
      const normalizada = await persistirConfigTemporizador(novaConfig);
      setConfigTemporizador(normalizada);
      setUltimaVerificacaoInformes(new Date().toISOString());
      return normalizada;
    },
    [],
  );

  const verificarInformesAgora = useCallback(() => {
    return executarChecagemInformes(false);
  }, [executarChecagemInformes]);

  const abrirPainelInformes = useCallback(() => setPainelInformesAberto(true), []);
  const fecharPainelInformes = useCallback(() => setPainelInformesAberto(false), []);
  const dispensarFaixaAvisoTemporizador = useCallback(() => setFaixaAvisoTemporizador(null), []);

  const registrarCienciaInforme = useCallback(
    (
      informe: InformeAtualizacao,
      observacao?: string,
      operador?: { usuario: string; nome: string },
    ) => {
      const novaResposta: RespostaInforme = {
        idInforme: informe.id,
        entidadeId: informe.entidadeId,
        categoria: informe.categoria,
        status: 'ciencia',
        dataHora: new Date().toISOString(),
        usuario: operador?.usuario || 'dasi',
        nome: operador?.nome || 'Operador DASI',
        observacao: observacao?.trim() || undefined,
      };
      setRespostasInformes((atual) => {
        const proximo = { ...atual, [informe.id]: novaResposta };
        salvarRespostasInformes(proximo);
        return proximo;
      });
    },
    [],
  );

  const sinalizarContatoDesatualizado = useCallback(
    (
      informe: InformeAtualizacao,
      observacao?: string,
      operador?: { usuario: string; nome: string },
    ) => {
      const novaResposta: RespostaInforme = {
        idInforme: informe.id,
        entidadeId: informe.entidadeId,
        categoria: informe.categoria,
        status: 'possivel_desatualizado',
        dataHora: new Date().toISOString(),
        usuario: operador?.usuario || 'dasi',
        nome: operador?.nome || 'Operador DASI',
        observacao: observacao?.trim() || undefined,
      };
      setRespostasInformes((atual) => {
        const proximo = { ...atual, [informe.id]: novaResposta };
        salvarRespostasInformes(proximo);
        return proximo;
      });
    },
    [],
  );

  const reabrirInforme = useCallback((informe: InformeAtualizacao) => {
    setRespostasInformes((atual) => {
      if (!(informe.id in atual)) return atual;
      const proximo = { ...atual };
      delete proximo[informe.id];
      salvarRespostasInformes(proximo);
      return proximo;
    });
  }, []);

  const confirmarContatoAtualizado = useCallback(
    (contato: ContatoIntegrado) => {
      if (contato.origem === 'sig') {
        const ids = contato.competenciasVinculadas.map((c) => c.id);
        atualizarContatoNoSig(ids, {
          nome: contato.nome,
          cargo: contato.cargo,
          email: contato.email,
          telefone: contato.telefone,
          ramal: contato.ramal,
        });
      } else {
        atualizarContatoManual(contato.id, {
          nome: contato.nome,
          cargo: contato.cargo,
          secretaria: contato.secretaria,
          departamento: contato.departamento,
          setorSigla: contato.setorSigla,
          setor: contato.setor,
          email: contato.email,
          telefone: contato.telefone,
          ramal: contato.ramal,
          observacao: contato.observacao,
        });
      }

      const idInforme = gerarIdInformeContato(contato.id);
      setRespostasInformes((atual) => {
        if (!(idInforme in atual)) return atual;
        const proximo = { ...atual };
        delete proximo[idInforme];
        salvarRespostasInformes(proximo);
        return proximo;
      });
      setUltimaVerificacaoInformes(new Date().toISOString());
    },
    [atualizarContatoNoSig, atualizarContatoManual],
  );

  return {
    // Dados
    registros,
    origem,
    aceiteExcel,
    nomePlanilhaAtiva,
    salvarAceiteExcel: salvarAceiteExcelComNotif,
    reverterAceiteExcel,
    carregarBasePlanilha,
    restaurarBasePadrao,
    campos,
    campoAtivo,
    anotacoes,
    eCampoLivre,
    eCampoContatos,
    contatos,
    contatoSelecionado: contatoSelecionadoSincronizado,
    setContatoSelecionado,
    totalContatos,
    totalContatosDoSig,
    totalContatosManuais,
    totalContatosSemCanal,
    atualizarContatoNoSig,
    criarContatoManual,
    atualizarContatoManual,
    excluirContatoManual,
    limparDadosLocais,

    // Informes e temporizador
    configTemporizador,
    respostasInformes,
    resumoInformes,
    ultimaVerificacaoInformes,
    proximaVerificacaoEm,
    painelInformesAberto,
    faixaAvisoTemporizador,
    salvarConfigTemporizador,
    verificarInformesAgora,
    abrirPainelInformes,
    fecharPainelInformes,
    dispensarFaixaAvisoTemporizador,
    registrarCienciaInforme,
    sinalizarContatoDesatualizado,
    reabrirInforme,
    confirmarContatoAtualizado,

    // Campos (cofres)
    definirCampoAtivo,
    criarCampo,
    atualizarCampo,
    excluirCampo,
    contarItens,
    menuCampos,
    abrirMenuCampos,
    fecharMenuCampos,

    // Registro selecionado / formulário de competência
    selecionado: selecionadoSincronizado,
    setSelecionado: selecionarRegistro,
    posicaoSelecionado,
    navegarRegistroAnterior,
    navegarProximoRegistro,
    formulario,
    valorInicialFormulario,
    abrirCriacao,
    abrirEdicao,
    fecharFormulario,
    salvarFormulario,
    pedirExclusao,
    alternarFavoritoDoRegistro,
    adicionarComentario: adicionarComentarioComNotif,
    moverColunaKanban,
    registrarParecerUrgencia: registrarParecerUrgenciaComNotif,
    salvarNotaPessoal,

    // Itens de campo livre
    anotacaoEmEdicao,
    abrirAnotacao,
    criarNovaAnotacao,
    fecharAnotacao,
    salvarAnotacao,
    pedirExclusaoAnotacao,
  };
}
