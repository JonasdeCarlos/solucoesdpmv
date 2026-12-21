// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { analisarJornada } from './jornadaCalculations';
import { createDefaultDias, createDefaultParams, type JornadaParams } from '@/types/jornada';

function analisar(marcacoes: string[], ajustes: Partial<JornadaParams> = {}, quantidade = 1) {
  const dias = createDefaultDias(marcacoes.length as 2 | 4 | 6).map((d, i) => ({
    ...d, ativo: i < quantidade, marcacoes: i < quantidade ? marcacoes : marcacoes.map(() => ''),
  }));
  return analisarJornada(dias, { ...createDefaultParams(), ...ajustes });
}

describe('Jornada ficta na verificação de jornada', () => {
  it('converte 7 horas de relógio de 22h às 5h em 8 horas fictas', () => {
    const a = analisar(['22:00', '05:00']);
    expect(a.dias[0]).toMatchObject({ totalTrabalhadoMin: 420, noturnoRealMin: 420, noturnoConvertidoMin: 480, totalFictaMin: 480 });
    expect(a.totalSemanalRelogioMin).toBe(420);
    expect(a.totalSemanalMin).toBe(480);
  });

  it('substitui somente o trecho noturno na jornada mista sem contar duas vezes', () => {
    expect(analisar(['20:00', '05:00']).dias[0]).toMatchObject({ totalTrabalhadoMin: 540, totalFictaMin: 600, noturnoRealMin: 420 });
  });

  it('exclui o intervalo noturno do trabalho e não reduz o descanso', () => {
    expect(analisar(['22:00', '01:00', '02:00', '05:00']).dias[0]).toMatchObject({
      totalTrabalhadoMin: 360, totalIntervaloMin: 60, noturnoRealMin: 360, noturnoConvertidoMin: 411, totalFictaMin: 411,
    });
  });

  it('mantém a jornada diurna e a opção desabilitada sem acréscimo', () => {
    expect(analisar(['08:00', '12:00', '13:00', '17:00']).totalSemanalMin).toBe(480);
    expect(analisar(['22:00', '05:00'], { noturnoHabilitado: false }).dias[0]).toMatchObject({ totalFictaMin: 420, noturnoRealMin: 0 });
  });

  it('usa a jornada ficta para saldo e excesso da carga semanal', () => {
    const a = analisar(['22:00', '05:00'], { cargaSemanalContratada: '44:00' }, 6);
    expect(a.totalSemanalRelogioMin).toBe(42 * 60);
    expect(a.totalSemanalMin).toBe(48 * 60);
    expect(a.saldoMin).toBe(4 * 60);
    expect(a.apontamentos.some(p => p.includes('Jornada semanal acima'))).toBe(true);
  });

  it('usa a jornada ficta no enquadramento de tempo parcial', () => {
    const a = analisar(['22:00', '05:00'], {}, 4);
    expect(a.totalSemanalRelogioMin).toBe(28 * 60);
    expect(a.totalSemanalMin).toBe(32 * 60);
    expect(a.tempoParcial.elegivel).toBe(false);
  });

  it('considera a jornada ficta no limite intrajornada sem converter o intervalo', () => {
    const a = analisar(['22:00', '03:30']);
    expect(a.dias[0].totalFictaMin).toBe(377);
    expect(a.dias[0].alertas).toContain('Intervalo intrajornada insuficiente no dia Seg (apurado: 00:00; mínimo: 01:00).');
  });

  it('mede interjornada no relógio, independentemente da hora ficta', () => {
    const a = analisar(['22:00', '05:00'], { interjornadaMinima: '18:00' }, 2);
    expect(a.apontamentos).toContain('Interjornada inferior a 18:00 entre Seg e Ter (apurado: 17:00).');
  });

  it('respeita janela configurada e turnos iniciados depois da meia-noite', () => {
    expect(analisar(['00:00', '05:00']).dias[0].noturnoRealMin).toBe(300);
    expect(analisar(['20:00', '05:00'], { noturnoInicio: '00:00', noturnoFim: '05:00' }).dias[0]).toMatchObject({
      noturnoRealMin: 300, totalFictaMin: 583,
    });
  });
});