// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { createDefaultDias, restaurarParamsJornada } from '@/types/jornada';
import { atualizarMarcacaoJornada, replicarLinhaJornada } from './jornadaReplicacao';

describe('Restauração da jornada ficta', () => {
  it('ativa a redução no estado antigo e preserva os demais parâmetros', () => {
    expect(restaurarParamsJornada({ noturnoHabilitado: false, empresaNome: 'Empresa', cargaSemanalContratada: '30:00' })).toMatchObject({
      noturnoHabilitado: true, empresaNome: 'Empresa', cargaSemanalContratada: '30:00',
    });
  });
  it('preserva escolha explícita feita após a atualização', () => {
    expect(restaurarParamsJornada({ noturnoHabilitado: false }, 2).noturnoHabilitado).toBe(false);
  });
});

describe('Replicação da jornada', () => {
  it('replica um par completo mesmo com quatro colunas e preserva dias inativos', () => {
    let dias = atualizarMarcacaoJornada(createDefaultDias(4), 0, 0, '22:00');
    expect(dias[1].marcacoes).toEqual(['', '', '', '']);
    dias = atualizarMarcacaoJornada(dias, 0, 1, '05:00');
    expect(dias[4].marcacoes).toEqual(['22:00', '05:00', '', '']);
    expect(dias[5].marcacoes).toEqual(['', '', '', '']);
  });
  it('acompanha alterações da linha origem sem substituir horários personalizados', () => {
    let dias = createDefaultDias(4);
    dias[0].marcacoes = ['22:00', '01:00', '02:00', '05:00'];
    dias = replicarLinhaJornada(dias, 0);
    dias[2].marcacoes = ['08:00', '12:00', '13:00', '17:00'];
    dias = atualizarMarcacaoJornada(dias, 0, 3, '06:00');
    expect(dias[1].marcacoes[3]).toBe('06:00');
    expect(dias[2].marcacoes).toEqual(['08:00', '12:00', '13:00', '17:00']);
  });
  it('botão replica explicitamente sobre dias preenchidos', () => {
    const dias = createDefaultDias(2);
    dias[0].marcacoes = ['22:00', '05:00'];
    dias[1].marcacoes = ['08:00', '17:00'];
    expect(replicarLinhaJornada(dias, 0, true)[1].marcacoes).toEqual(['22:00', '05:00']);
  });
  it('não replica horários inválidos nem pares incompletos', () => {
    const dias = createDefaultDias(4);
    dias[0].marcacoes = ['25:00', '05:00', '', ''];
    expect(replicarLinhaJornada(dias, 0, true)[1].marcacoes).toEqual(['', '', '', '']);
    dias[0].marcacoes = ['22:00', '01:00', '02:00', ''];
    expect(replicarLinhaJornada(dias, 0, true)[1].marcacoes).toEqual(['', '', '', '']);
  });
});