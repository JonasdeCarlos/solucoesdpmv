import { describe, it, expect } from 'vitest';
import { valorPorExtenso } from './extenso';
import { resolverMotivo, MOTIVOS_RESCISAO } from './motivos';
import { montarDadosRescisao, sugerirCodigoMotivo } from './montarDadosRescisao';

describe('termo de rescisão', () => {
  it('escreve o valor por extenso', () => {
    expect(valorPorExtenso(3254.67)).toBe('três mil, duzentos e cinquenta e quatro reais e sessenta e sete centavos');
  });

  it('motivo desconhecido não quebra e usa o rótulo livre', () => {
    expect(resolverMotivo('xyz', [], 'Motivo novo').subtitulo).toBe('Motivo novo');
  });

  it('motivo do banco tem prioridade sobre o catálogo', () => {
    const m = resolverMotivo('sem_justa_causa', [{ codigo: 'sem_justa_causa', rotulo: 'X', subtitulo: 'Banco', motivoExtenso: 'x', avisoPrevio: 'indenizado', multaFgtsPercentual: 40 }]);
    expect(m.subtitulo).toBe('Banco');
  });

  it('motivo impresso é puxado do motivo do passo 1', () => {
    expect(sugerirCodigoMotivo('dispensa_sem_justa_causa', MOTIVOS_RESCISAO)).toBe('sem_justa_causa');
    expect(sugerirCodigoMotivo('comum_acordo', MOTIVOS_RESCISAO)).toBe('acordo_484a');
    expect(sugerirCodigoMotivo('termino_contrato', MOTIVOS_RESCISAO)).toBe('termino_experiencia');
  });

  it('código renomeado na tabela é localizado pelo rótulo', () => {
    const tabela = [
      { codigo: 'scjc_2026', rotulo: 'Dispensa sem Justa Causa' },
      { codigo: 'pedido_demissao', rotulo: 'Pedido de demissão' },
    ];
    expect(sugerirCodigoMotivo('dispensa_sem_justa_causa', tabela)).toBe('scjc_2026');
    expect(sugerirCodigoMotivo('pedido_demissao', tabela)).toBe('pedido_demissao');
  });

  it('sem correspondência na tabela mantém o código mapeado', () => {
    expect(sugerirCodigoMotivo('dispensa_justa_causa', [{ codigo: 'abc', rotulo: 'Outro' }])).toBe('justa_causa');
  });

  it('mapeia motivo da calculadora e natureza dos descontos sem alterar valores', () => {
    const step1: any = { dataAdmissao: new Date(2026, 0, 5), dataDesligamento: new Date(2026, 10, 20), salarioMensal: 2000, motivo: 'pedido_demissao', motivoOutroTexto: '', diasAvisoDesconto: 30, calculaFGTS: false, periodosVencidos: 0 };
    const step2: any = { diasTrabalhadosMes: 20, meses13Proporcional: 11, mesesFeriasProporcional: 10, outrosCreditos: [], outrosDescontos: [], fgtsManual: null };
    const step3: any = { empregadorNome: 'ACME', empregadorTipo: 'empresa', empregadorCNPJ: '12.345.678/0001-99', empregadoNome: 'João', empregadoCPF: '123.456.789-01', localAssinatura: '', dataAssinatura: '' };
    const d = montarDadosRescisao(step1, step2, step3, [
      { id: 'saldo_salario', verba: 'Saldo de salário', referencia: '20 dias', valor: 1333.33, tipo: 'credito' },
      { id: 'desconto_aviso', verba: 'Desconto aviso prévio', referencia: '30 dias', valor: 2000, tipo: 'debito' },
      { id: 'zero', verba: 'Zerada', referencia: '', valor: 0, tipo: 'credito' },
    ]);
    expect(d.motivoCodigo).toBe('pedido_demissao');
    expect(d.empregador.documento).toBe('12345678000199');
    expect(d.verbas).toHaveLength(2);
    expect(d.verbas[1]).toMatchObject({ natureza: 'desconto', valor: 2000 });
    expect(d.dataAssinatura).toBe('2026-11-20');
  });
});
