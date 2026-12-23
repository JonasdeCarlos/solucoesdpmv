import { describe, expect, it } from 'vitest';
import {
  atualizarVerbasCalculadas, calcularTotal, calcularVerbas, conferirVerbasCalculadas, formatarHorasReferencia,
  resolverStep2, temVerbaManual, type LinhaExtra, type Step1Data, type Step2Data,
} from './calculations';
import { montarDadosRescisao } from '@/lib/rescisao/montarDadosRescisao';
import { detalharPeriodosFerias } from './feriasPeriodos';

const step1 = (salarioMensal: number, extra: Partial<Step1Data> = {}): Step1Data => ({
  dataAdmissao: null, dataDesligamento: null, salarioMensal, motivo: 'pedido_demissao', motivoOutroTexto: '',
  descontaAvisoPrevio: false, diasAvisoDesconto: 30, temFeriasVencidas: false, periodosVencidos: 0,
  calculaFGTS: false, fgtsApenasMesRescisao: false, calculaMultaFGTS: false, percentualMultaFGTS: 0,
  calculaAvisoPrevioIndenizado: false, diasAvisoPrevioIndenizado: 30, calcula13AnosAnteriores: false, anos13Selecionados: [],
  ...extra,
});
const he = (quantidade: number, valor = 0): LinhaExtra => ({
  id: 'he', descricao: 'H. EXTRA 100%', valor, tipoCalculo: 'hora_extra', quantidade, adicionalPercent: 100, incideFGTS: true,
});
const step2 = (extra: Partial<Step2Data> = {}): Step2Data => ({
  diasTrabalhadosMes: 30, meses13Proporcional: 0, mesesFeriasProporcional: 0, consideraTercoFerias: true,
  outrosDescontos: [], outrosCreditos: [], incluir13AnosAnteriores: false, fgtsManual: null, ...extra,
});
const valor = (verbas: ReturnType<typeof calcularVerbas>, id: string) => verbas.find((v) => v.id === id)?.valor;
const step3 = { empregadorNome: '', empregadorCPF: '', empregadorEndereco: '', empregadorTipo: 'empresa' as const, empregadorCNPJ: '', empregadoNome: 'ANA MEYRE', empregadoCPF: '', empregadoEndereco: '', localAssinatura: '', dataAssinatura: '2026-10-31' };

describe('Verbas adicionais calculadas da rescisão', () => {
  it('A) salário 2.000, divisor 220, 58,97 h a 100% = 1.072,18', () => {
    const verbas = calcularVerbas(step1(2000), step2({ outrosCreditos: [he(58.97)] }));
    expect(valor(verbas, 'outros_creditos_0')).toBe(1072.18);
  });

  it('B) alterar só o salário para 3.000 refaz a verba para 1.608,27 sem relançar', () => {
    // Valor gravado no lançamento com o salário antigo.
    const lancado = step2({ outrosCreditos: [he(58.97, 1072.18)] });
    const verbas = calcularVerbas(step1(3000), lancado);
    expect(valor(verbas, 'outros_creditos_0')).toBe(1608.27);
    expect(resolverStep2(step1(3000), lancado).outrosCreditos[0].valor).toBe(1608.27);
  });

  it('C) rescisão completa ANA MEYRE', () => {
    const s1 = step1(3000, { dataAdmissao: new Date(2026, 7, 13), dataDesligamento: new Date(2026, 9, 31), calculaFGTS: true });
    const s2 = step2({
      meses13Proporcional: 3, mesesFeriasProporcional: 3,
      outrosCreditos: [he(58.97, 1072.18)],
      outrosDescontos: [{ id: 'd', descricao: 'PAGAMENTO DE SALDO DE SALÁRIO', valor: 3000, tipoCalculo: 'manual' }],
    });
    const verbas = calcularVerbas(s1, s2);
    expect(valor(verbas, 'fgts')).toBe(692);
    expect(valor(verbas, 'fgts_outros_creditos')).toBe(128.66);
    const proventos = verbas.filter((v) => v.tipo === 'credito').reduce((s, v) => s + v.valor, 0);
    expect(Math.round(proventos * 100) / 100).toBe(7178.93);
    expect(calcularTotal(verbas)).toBe(4178.93);
    expect(conferirVerbasCalculadas(verbas, s1, s2)).toEqual([]);
    // Termo e memória usam o mesmo resultado.
    const dados = montarDadosRescisao(s1, resolverStep2(s1, s2), step3, verbas);
    const linha = dados.verbas.find((v) => v.descricao === 'H. EXTRA 100%');
    expect(linha?.valor).toBe(1608.27);
    expect(linha?.referencia).toBe('58:58 h');
    expect(linha?.memoria?.calculo?.replace(/\u00a0/g, ' ')).toContain('R$ 3.000,00 ÷ 220 × 58,97 × (1 + 100%) = R$ 1.608,27');
  });

  it('D) salário 3.000, 74,20 h a 100% = 2.023,64 com referência 74:12 h', () => {
    const verbas = calcularVerbas(step1(3000), step2({ outrosCreditos: [he(74.2)] }));
    const v = verbas.find((x) => x.id === 'outros_creditos_0');
    expect(v?.valor).toBe(2023.64);
    expect(v?.referencia).toBe('74:12 h');
    expect(formatarHorasReferencia(58.97)).toBe('58:58 h');
  });

  it('E) verba manual não muda quando o salário muda e gera aviso', () => {
    const s2 = step2({ outrosDescontos: [{ id: 'd', descricao: 'PAGAMENTO DE SALDO DE SALÁRIO', valor: 3000, tipoCalculo: 'manual' }] });
    expect(valor(calcularVerbas(step1(2000), s2), 'outros_descontos_0')).toBe(3000);
    expect(valor(calcularVerbas(step1(3000), s2), 'outros_descontos_0')).toBe(3000);
    expect(temVerbaManual(s2)).toBe(true);
    expect(temVerbaManual(step2({ outrosCreditos: [he(10)] }))).toBe(false);
  });

  it('trava: aponta a verba com valor antigo e refaz a cadeia sem mexer no restante', () => {
    const s1a = step1(2000, { calculaFGTS: true, fgtsApenasMesRescisao: true, dataAdmissao: new Date(2026, 7, 13), dataDesligamento: new Date(2026, 9, 31) });
    const s2 = step2({ outrosCreditos: [he(58.97)] });
    const antigas = calcularVerbas(s1a, s2).map((v) => (v.id === 'saldo_salario' ? { ...v, valor: 2500 } : v));
    const s1b = { ...s1a, salarioMensal: 3000 };
    const div = conferirVerbasCalculadas(antigas, s1b, s2);
    expect(div).toEqual([{ id: 'outros_creditos_0', descricao: 'H. EXTRA 100%', atual: 1072.18, recalculado: 1608.27, diferenca: 536.09 }]);
    const atual = atualizarVerbasCalculadas(antigas, s1b, s2);
    expect(valor(atual.verbas, 'outros_creditos_0')).toBe(1608.27);
    expect(valor(atual.verbas, 'fgts_outros_creditos')).toBe(128.66);
    expect(valor(atual.verbas, 'saldo_salario')).toBe(2500); // ajuste manual preservado
    expect(conferirVerbasCalculadas(atual.verbas, s1b, s2)).toEqual([]);
  });

  it('DSR acompanha a verba calculada', () => {
    const pai = { ...he(58.97, 1072.18), calculaDSR: true, diasUteis: 22, diasNaoUteis: 8 };
    const dsr: LinhaExtra = { id: 'x', descricao: 'DSR', valor: 389.88, tipoCalculo: 'manual', isDSR: true, dsrParentId: 'he' };
    expect(resolverStep2(step1(3000), step2({ outrosCreditos: [pai, dsr] })).outrosCreditos[1].valor).toBe(584.83);
  });

  it('memória de férias não usa o símbolo ≥', () => {
    const p = detalharPeriodosFerias(step1(3000, { dataAdmissao: new Date(2026, 7, 13), dataDesligamento: new Date(2026, 9, 31) }));
    const texto = p.proporcionais.join(' ');
    expect(texto).not.toContain('≥');
    expect(texto).toContain('19 dias, igual ou superior a 15');
  });
});

describe('Memória de verba ajustada à mão na tabela', () => {
  it('mostra a conta original e avisa do ajuste, sem conta falsa', () => {
    const s1 = step1(3000);
    const s2 = step2({ meses13Proporcional: 3 });
    const verbas = calcularVerbas(s1, s2).map((v) => (v.id === '13_proporcional' ? { ...v, valor: 900 } : v));
    const linha = montarDadosRescisao(s1, s2, step3, verbas).verbas.find((v) => v.descricao === '13º salário proporcional');
    const txt = (t?: string) => (t || '').replace(/\u00a0/g, ' ');
    expect(linha?.valor).toBe(900);
    expect(txt(linha?.memoria?.calculo)).toBe('R$ 3.000,00 × 3/12 = R$ 750,00');
    expect(txt(linha?.memoria?.observacao)).toContain('Valor ajustado manualmente: R$ 900,00.');
  });
});
