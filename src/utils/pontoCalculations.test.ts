import { describe, expect, it } from 'vitest';
import { createDefaultConfig, type PontoDia } from '@/types/ponto';
import { ALERTA_BATIDA_INCOMPLETA, batidasNasColunas, calcularDia, minutesToHHMM, ordenarBatidas } from './pontoCalculations';

const config = { ...createDefaultConfig(), colunasMarcacoes: 6 as const };
const dia = (marcacoes: string[]): PontoDia => ({
  dia: 1, diaSemana: 'Seg', tipoDia: 'normal', marcacoes, horasACumprir: '07:20', observacao: '',
});
const hhmm = (m: number) => (m > 0 ? '+' : '') + minutesToHHMM(m);

describe('apuração de ponto — ordem cronológica das batidas (jornada 07:20)', () => {
  // Batidas na ordem em que estão gravadas -> trabalhado | saldo
  const casos: [string, string, string][] = [
    ['10:00 13:00 14:30 22:00 18:00 18:30', '10:00', '+02:40'],
    ['10:01 12:55 14:28 21:00 18:45 19:35', '08:36', '+01:16'],
    ['10:15 13:30 16:59 22:07 19:30 22:00', '05:53', '-01:27'],
    ['10:02 13:00 13:35 22:30 18:05 18:39', '11:19', '+03:59'],
    ['10:00 13:40 14:55 18:30', '07:15', '00:00'],
    ['10:00 12:00 13:00 18:05', '07:05', '-00:15'],
    ['18:00 22:00 23:00 02:00', '07:00', '-00:20'],
    ['09:57 12:24 13:24', '02:27', '-04:53'],
  ];
  for (const [batidas, trabalhado, saldo] of casos) {
    it(`${batidas} -> ${trabalhado} | ${saldo}`, () => {
      const r = calcularDia(dia(batidas.split(' ')), config);
      expect(minutesToHHMM(r.trabalhoLiquido)).toBe(trabalhado);
      expect(hhmm(r.saldoMinutos)).toBe(saldo);
    });
  }

  it('calcula o noturno sobre os pares ordenados, sem contar intervalos', () => {
    const r = calcularDia(dia('10:02 13:00 13:35 22:30 18:05 18:39'.split(' ')), config);
    expect(minutesToHHMM(r.noturnoReal)).toBe('00:30');
  });

  it('alerta batida incompleta sem mudar o cálculo', () => {
    const r = calcularDia(dia(['09:57', '12:24', '13:24', '', '', '']), config);
    expect(r.batidaIncompleta).toBe(true);
    expect(r.alertas).toContain(ALERTA_BATIDA_INCOMPLETA);
  });

  it('não altera as batidas gravadas e posiciona as ordenadas nas colunas', () => {
    const gravadas = ['10:00', '13:00', '14:30', '22:00', '18:00', '18:30'];
    const r = calcularDia(dia(gravadas), config);
    expect(r.marcacoes).toEqual(gravadas);
    expect(r.foraDeOrdem).toBe(true);
    expect(r.batidasOrdenadas).toEqual(['10:00', '13:00', '14:30', '18:00', '18:30', '22:00']);
    expect(batidasNasColunas(['10:00', '18:00', '', '', '', ''], 6)).toEqual(['10:00', '', '', '', '', '18:00']);
    expect(batidasNasColunas(['10:00', '13:40', '14:55', '18:30', '', ''], 6)).toEqual(['10:00', '13:40', '14:55', '', '', '18:30']);
    expect(batidasNasColunas(['09:57', '12:24', '13:24', '', '', ''], 6)).toEqual(['09:57', '12:24', '13:24', '', '', '']);
  });

  it('compara o maior intervalo do dia com o mínimo configurado', () => {
    // intervalos de 00:35 e 00:34: o maior (00:35) fica 00:25 abaixo de 01:00
    expect(calcularDia(dia('10:02 13:00 13:35 22:30 18:05 18:39'.split(' ')), config).intervaloDevido).toBe(25);
    // intervalos de 01:30 e 00:30: o maior atende o mínimo
    expect(calcularDia(dia('10:00 13:00 14:30 22:00 18:00 18:30'.split(' ')), config).intervaloDevido).toBe(0);
  });

  it('ignora 00:00 repetido de turno único e mantém a virada da meia-noite', () => {
    const r = calcularDia(dia(['12:00', '18:03', '00:00', '00:00', '00:00', '00:00']), config);
    expect(minutesToHHMM(r.trabalhoLiquido)).toBe('06:03');
    expect(ordenarBatidas(['22:00', '02:00', '02:30', '06:00']).minutos).toEqual([1320, 1560, 1590, 1800]);
    expect(minutesToHHMM(calcularDia(dia(['19:00', '00:00', '01:00', '06:30']), config).trabalhoLiquido)).toBe('10:30');
  });

  it('emite alertas de conferência sem bloquear', () => {
    expect(calcularDia(dia(['10:00', '18:00']), config).alertas).toContain('Mais de 6h trabalhadas sem intervalo');
    expect(calcularDia(dia('10:15 13:30 16:59 22:07 19:30 22:00'.split(' ')), config).alertas).toContain('Segundo intervalo acima de 2h');
    expect(calcularDia(dia(['08:00', '12:00', '13:00', '21:00']), config).alertas).toContain('Saldo do dia acima de +04:00');
    expect(calcularDia(dia(['09:57', '12:24', '13:24']), config).alertas).toContain('Saldo do dia abaixo de -02:00');
  });
});
