import React from 'react';
import renderer, { act } from 'react-test-renderer';
import {
  CONFIG_TEMPORIZADOR_PADRAO,
  avaliarInformesAtualizacao,
} from '../src/data/alertasAtualizacao';
import type { ContatoIntegrado } from '../src/data/contatosIntegrados';
import DetalheContato from '../src/components/DetalheContato';
import PainelInformes from '../src/components/PainelInformes';
import { ThemeProvider } from '../src/tema/ThemeContext';
import {
  PERFIS_CELULAR_REFERENCIA,
  calcularMetricas,
} from '../src/tema/responsivo';

describe('Responsividade para Galaxy A54 (1080x2340) e Galaxy S25 Edge (1440x3120)', () => {
  test('classifica corretamente os viewports em dp do Galaxy A54 em retrato e paisagem', () => {
    const a54Base = PERFIS_CELULAR_REFERENCIA.galaxyA54.viewportsLogicosDp[0];
    const m360 = calcularMetricas(a54Base.largura, a54Base.altura);
    expect(m360.classe).toBe('compacta');
    expect(m360.compacta).toBe(true);
    expect(m360.eCelular).toBe(true);
    expect(m360.celularEstreito).toBe(true);
    expect(m360.telaAlta).toBe(true);
    expect(m360.colunas).toBe(1);
    expect(m360.margem).toBe(14);
    expect(m360.alturaMaxModal).toBe('86%');
    expect(m360.fonteMaxDensa).toBe(1.15);

    const a54Zoom = PERFIS_CELULAR_REFERENCIA.galaxyA54.viewportsLogicosDp[1];
    const m384 = calcularMetricas(a54Zoom.largura, a54Zoom.altura);
    expect(m384.compacta).toBe(true);
    expect(m384.celularEstreito).toBe(true);
    expect(m384.telaAlta).toBe(true);

    const a54Paisagem = calcularMetricas(a54Base.altura, a54Base.largura);
    expect(a54Paisagem.paisagem).toBe(true);
    expect(a54Paisagem.expandida).toBe(true);
    expect(a54Paisagem.alturaMaxModal).toBe('96%');
  });

  test('classifica corretamente os viewports em dp do Galaxy S25 Edge em retrato e paisagem', () => {
    const s25Base = PERFIS_CELULAR_REFERENCIA.galaxyS25Edge.viewportsLogicosDp[1];
    const m412 = calcularMetricas(s25Base.largura, s25Base.altura);
    expect(m412.classe).toBe('compacta');
    expect(m412.compacta).toBe(true);
    expect(m412.eCelular).toBe(true);
    expect(m412.celularEstreito).toBe(false);
    expect(m412.telaAlta).toBe(true);
    expect(m412.colunas).toBe(1);
    expect(m412.margem).toBe(16);
    expect(m412.alturaMaxModal).toBe('86%');
    expect(m412.fonteMaxDensa).toBe(1.2);

    const s25Paisagem = calcularMetricas(s25Base.altura, s25Base.largura);
    expect(s25Paisagem.paisagem).toBe(true);
    expect(s25Paisagem.expandida).toBe(true);
    expect(s25Paisagem.colunas).toBe(2);
    expect(s25Paisagem.alturaMaxModal).toBe('96%');
  });

  test('mantem comportamento de desktop/tablet sem regressao', () => {
    const desktop = calcularMetricas(1280, 800);
    expect(desktop.classe).toBe('grande');
    expect(desktop.expandida).toBe(true);
    expect(desktop.compacta).toBe(false);
    expect(desktop.eCelular).toBe(false);
    expect(desktop.celularEstreito).toBe(false);
    expect(desktop.telaAlta).toBe(false);
    expect(desktop.colunas).toBe(3);
  });

  test('modais PainelInformes e DetalheContato renderizam sem SafeAreaProvider usando fallback seguro', async () => {
    const contato: ContatoIntegrado = {
      id: 'contato-resp-1',
      origem: 'sig',
      nome: 'Servidor Teste',
      cargo: 'Gerente',
      secretaria: 'SEMUR',
      departamento: 'DRCF',
      setorSigla: 'DICI',
      setor: 'Divisão de Controle',
      telefone: '(69) 3901-1234',
      competenciasVinculadas: [],
      semContato: false,
    };

    const resumo = avaliarInformesAtualizacao({
      contatos: [contato],
      registros: [],
      config: CONFIG_TEMPORIZADOR_PADRAO,
      respostas: {},
    });

    let arvorePainel!: renderer.ReactTestRenderer;
    let arvoreContato!: renderer.ReactTestRenderer;

    await act(async () => {
      arvorePainel = renderer.create(
        <ThemeProvider>
          <PainelInformes
            visivel
            resumo={resumo}
            configTemporizador={CONFIG_TEMPORIZADOR_PADRAO}
            aoFechar={() => {}}
            aoRegistrarCiencia={() => {}}
            aoSinalizarDesatualizado={() => {}}
            aoReabrirInforme={() => {}}
          />
        </ThemeProvider>,
      );

      arvoreContato = renderer.create(
        <ThemeProvider>
          <DetalheContato contato={contato} aoFechar={() => {}} />
        </ThemeProvider>,
      );
    });

    expect(arvorePainel.root).toBeTruthy();
    expect(arvoreContato.root).toBeTruthy();
  });
});
