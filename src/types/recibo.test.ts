import { describe, expect, it } from 'vitest';
import { conferirLinhasRecibo, createEmptyReciboData, type ReciboLinha } from './recibo';

const he: ReciboLinha = { id: 'he', descricao: 'H. EXTRA 100%', pd: 'P', ref: '', valor: 1072.18, incideFGTS: true, tipoCalculo: 'hora_extra', quantidade: 58.97, adicionalPercent: 100 };
const manual: ReciboLinha = { id: 'm', descricao: 'Vale', pd: 'D', ref: '', valor: 500, incideFGTS: false, tipoCalculo: 'manual' };

describe('Conferência das verbas calculadas do recibo avulso', () => {
  it('não aponta nada quando o valor confere com o salário atual', () => {
    expect(conferirLinhasRecibo({ ...createEmptyReciboData(), salarioBase: 2000, linhas: [he, manual] })).toEqual([]);
  });
  it('aponta a verba calculada quando o salário mudou e ignora a manual', () => {
    expect(conferirLinhasRecibo({ ...createEmptyReciboData(), salarioBase: 3000, linhas: [he, manual] }))
      .toEqual([{ descricao: 'H. EXTRA 100%', atual: 1072.18, recalculado: 1608.27 }]);
  });
  it('aponta o DSR da verba desatualizada', () => {
    const dsr: ReciboLinha = { id: 'd', descricao: 'DSR H. EXTRA 100%', pd: 'P', ref: '', valor: 389.88, incideFGTS: true, tipoCalculo: 'manual', isDSR: true, dsrParentId: 'he' };
    const r = conferirLinhasRecibo({ ...createEmptyReciboData(), salarioBase: 3000, diasUteis: 22, diasNaoUteis: 8, linhas: [he, dsr] });
    expect(r[1]).toEqual({ descricao: 'DSR H. EXTRA 100%', atual: 389.88, recalculado: 584.83 });
  });
});
