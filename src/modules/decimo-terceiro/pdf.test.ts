// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { autoTable } from 'jspdf-autotable';
import { calcular13 } from './engine';
import { novaEntrada, type Entrada13 } from './types';
import { memoria13Pdf, recibo13Pdf, reciboMemoria13Pdf } from './pdf';
import type { TabelasLegais } from '@/modules/liquido-bruto/engine';

vi.mock('jspdf-autotable', async importOriginal => {
  const original = await importOriginal<typeof import('jspdf-autotable')>();
  return { ...original, autoTable: vi.fn(original.autoTable) };
});
const t: TabelasLegais = {
  vigencia_inicio: '2026-01-01',
  inss: [{ faixa: 1, limite_superior: 10000, aliquota: .1, parcela_deduzir: 0 }],
  irrf: [{ faixa: 1, limite_superior: 5000, aliquota: 0, parcela_deduzir: 0 }, { faixa: 2, limite_superior: null, aliquota: .2, parcela_deduzir: 1000 }],
  parametros: { deducao_dependente: 189.59, desconto_simplificado: 607.2, redutor_limite_isencao: 5000, redutor_valor_max: 312.89, redutor_limite_final: 7350, redutor_constante: 978.62, redutor_coeficiente: .133145 },
};
const entrada = (v: Partial<Entrada13> = {}): Entrada13 => ({ ...novaEntrada(), baseFGTS: undefined, nome: 'Ana Teste', empresaNome: 'Empresa Teste', admissao: '2020-01-01', pagamento: '2026-12-20', ano: 2026, tipo: 'unica', salario: 3000, aliquotaFGTS: 0, ...v });
const textoTabelas = () => JSON.stringify(vi.mocked(autoTable).mock.calls.map(([, options]) => options));
beforeEach(() => { vi.mocked(autoTable).mockClear(); });
describe('Documentos do 13º salário', () => {
  it('memória identifica início e fim do período personalizado e 3/12', () => {
    const p = entrada({ periodoPersonalizado: true, inicioPeriodo: '2026-04-26', fimPeriodo: '2026-08-05' }), r = calcular13(p, t);
    memoria13Pdf(p, r, t);
    expect(textoTabelas()).toContain('26/04/2026 a 05/08/2026');
    expect(textoTabelas()).toContain('750,00');
    expect(r.avos).toBe(3);
  });
  it('memória identifica o bruto total sem descontar a primeira parcela', () => {
    const p = entrada({ tipo: 'segunda', adiantamento: 1500, baseFGTS: 'total', aliquotaFGTS: 8, incluirFGTSNoRecibo: true });
    const r = calcular13(p, t);
    memoria13Pdf(p, r, t);
    expect(r.liquido).toBe(1740);
    expect(textoTabelas()).toContain('Bruto total do 13º');
    expect(textoTabelas()).toContain('3.000,00');
    expect(textoTabelas()).toContain('240,00');
  });
  it('FGTS incluído aparece como provento e compõe o líquido nos documentos', () => {
    const p = entrada({ aliquotaFGTS: 8, incluirFGTSNoRecibo: true }), r = calcular13(p, t);
    expect(r.liquido).toBe(3240);
    recibo13Pdf(p, r);
    expect(textoTabelas()).toContain('FGTS');
    expect(textoTabelas()).toContain('3.240,00');
    memoria13Pdf(p, r, t);
    expect(textoTabelas()).not.toContain('não integra o líquido');
    expect(textoTabelas()).toContain('240,00');
  });
  it('omite todas as menções a tributos sem valores na memória', () => {
    const p = entrada(), r = calcular13(p, t);
    memoria13Pdf(p, r, t);
    expect(textoTabelas()).not.toMatch(/INSS|IRRF|FGTS|tribut|Imposto|Redutor|Parâmetros vigentes/);
    expect(textoTabelas()).toContain('TOTAL LÍQUIDO');
    expect(textoTabelas()).toContain('3.000,00');
  });
  it('preserva IRRF efetivo sem mencionar INSS desmarcado', () => {
    const p = entrada({ salario: 9000 }), r = calcular13(p, t);
    expect(r.irrf).toBeGreaterThan(0);
    memoria13Pdf(p, r, t);
    expect(textoTabelas()).toContain('IRRF');
    expect(textoTabelas()).not.toContain('INSS');
  });
  it('preserva INSS efetivo e omite IRRF zerado', () => {
    const p = entrada({ calcularINSS: true }), r = calcular13(p, t);
    expect(r.inss).toBe(300);
    memoria13Pdf(p, r, t);
    expect(textoTabelas()).toContain('Contribuição');
    expect(textoTabelas()).not.toContain('IRRF');
  });
  it('omite impostos da primeira parcela e mantém FGTS quando informado', () => {
    const p = entrada({ tipo: 'primeira', calcularINSS: true, aliquotaFGTS: 8 }), r = calcular13(p, t);
    memoria13Pdf(p, r, t);
    expect(textoTabelas()).not.toMatch(/INSS|IRRF/);
    expect(r.fgts).toBe(120);
    expect(textoTabelas()).toContain('120,00');
    expect(textoTabelas()).toContain('8%');
  });
  it('une recibo e todas as páginas da memória sem modificar o resultado', async () => {
    const p = entrada(), r = calcular13(p, t), anterior = structuredClone(r);
    const recibo = recibo13Pdf(p, r), memoria = memoria13Pdf(p, r, t);
    const arquivo = await reciboMemoria13Pdf(p, r, t);
    const pdf = await PDFDocument.load(await arquivo.arrayBuffer());
    expect(arquivo.type).toBe('application/pdf');
    expect(pdf.getPageCount()).toBe(recibo.getNumberOfPages() + memoria.getNumberOfPages());
    expect(r).toEqual(anterior);
  });
});
