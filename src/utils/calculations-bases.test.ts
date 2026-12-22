import { describe, expect, it } from 'vitest';
import { calcularVerbas, getBaseCalculo, getBaseSaldo, recalcDependents, type Step1Data, type Step2Data } from './calculations';
import { montarDadosRescisao } from '@/lib/rescisao/montarDadosRescisao';

const contrato: Step1Data = {
  dataAdmissao: new Date(2026, 0, 1), dataDesligamento: new Date(2026, 0, 15), salarioMensal: 3000,
  motivo: 'dispensa_sem_justa_causa', motivoOutroTexto: '', descontaAvisoPrevio: false, diasAvisoDesconto: 30,
  temFeriasVencidas: false, periodosVencidos: 0, calculaFGTS: true, fgtsApenasMesRescisao: true,
  calculaMultaFGTS: false, percentualMultaFGTS: 40, calculaAvisoPrevioIndenizado: true,
  diasAvisoPrevioIndenizado: 30, calcula13AnosAnteriores: false, anos13Selecionados: [],
};
const periodo: Step2Data = {
  diasTrabalhadosMes: 15, meses13Proporcional: 1, mesesFeriasProporcional: 1,
  consideraTercoFerias: true, outrosDescontos: [], outrosCreditos: [], incluir13AnosAnteriores: false, fgtsManual: null,
};
const entrada = (calcularNoSaldo?: boolean): Step1Data => ({ ...contrato,
  verbasBase: [{ id: 'habitual', descricao: 'Gratificação', valor: 600, aplicacao: 'base', calcularNoSaldo }],
});

describe('Bases habituais e pagamento no saldo', () => {
  it('paga a verba marcada proporcionalmente, separada do salário', () => {
    const verbas = calcularVerbas(entrada(true), periodo);
    expect(verbas.find(v => v.id === 'saldo_salario')?.valor).toBe(1500);
    expect(verbas.find(v => v.id === 'saldo_verba_habitual')?.valor).toBe(300);
  });
  it('apenas compõe a base quando desmarcada, mantendo férias, 13º e aviso', () => {
    const dados = entrada(false);
    const verbas = calcularVerbas(dados, periodo);
    expect(getBaseCalculo(dados)).toBe(3600);
    expect(getBaseSaldo(dados)).toBe(3000);
    expect(verbas.find(v => v.id === 'saldo_verba_habitual')).toBeUndefined();
    expect(verbas.find(v => v.id === 'saldo_salario')?.valor).toBe(1500);
    expect(verbas.find(v => v.id === '13_proporcional')?.valor).toBe(300);
    expect(verbas.find(v => v.id === 'ferias_proporcionais')?.valor).toBe(300);
    expect(verbas.find(v => v.id === 'aviso_previo_indenizado')?.valor).toBe(3600);
  });
  it('preserva o pagamento dos cálculos anteriores sem a opção', () => {
    expect(calcularVerbas(entrada(), periodo)).toEqual(calcularVerbas(entrada(true), periodo));
  });
  it('mantém apenas saldo fora da base dos demais proventos', () => {
    const dados = entrada(true);
    dados.verbasBase![0].aplicacao = 'saldo';
    expect(getBaseCalculo(dados)).toBe(3000);
    expect(calcularVerbas(dados, periodo).find(v => v.id === 'saldo_verba_habitual')?.valor).toBe(300);
  });
  it('não muda a base de FGTS ao recalcular uma verba que apenas compõe base', () => {
    const dados = entrada(false);
    const verbas = calcularVerbas(dados, periodo);
    expect(verbas.find(v => v.id === 'fgts')?.valor).toBe(168);
    expect(recalcDependents(verbas, dados, periodo).find(v => v.id === 'fgts')?.valor).toBe(168);
  });
  it('limita o pagamento da verba a 30 dias', () => {
    expect(calcularVerbas(entrada(true), { ...periodo, diasTrabalhadosMes: 31 })
      .find(v => v.id === 'saldo_verba_habitual')?.valor).toBe(600);
  });
  it('leva ao termo somente verbas pagas e usa o salário mensal na memória do saldo', () => {
    const dados = entrada(false);
    const doc = montarDadosRescisao(dados, periodo, {
      empregadorNome: '', empregadorCPF: '', empregadorEndereco: '', empregadorTipo: 'empresa', empregadorCNPJ: '',
      empregadoNome: '', empregadoCPF: '', empregadoEndereco: '', localAssinatura: '', dataAssinatura: '',
    }, calcularVerbas(dados, periodo));
    const texto = JSON.stringify(doc);
    expect(texto).not.toContain('Gratificação');
    expect(texto).toContain('3.000,00');
    expect(texto).toContain('1.500,00');
  });
});