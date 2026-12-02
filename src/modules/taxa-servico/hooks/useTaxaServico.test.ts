// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  update: vi.fn(),
  upsert: vi.fn(),
  eq: vi.fn(),
  select: vi.fn(),
  single: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => ({ update: mocks.update, upsert: mocks.upsert }),
  },
}));

import { saveCompetencia, type TsCompetencia } from './useTaxaServico';

const competencia: TsCompetencia = {
  id: 'competencia-12',
  empresa_id: 'empresa-1',
  competencia: '2026-12-01',
  valor_arrecadado: 1000,
  percentual_retencao: 5,
  valor_retido: 50,
  saldo_utilizado: 0,
  valor_liquido: 950,
  codigo_verba: '25',
  tipo_processo: '11',
  saldo_nao_distribuido: 0,
  status: 'rascunho',
  created_at: '2026-12-02T00:00:00Z',
};

describe('competência da Taxa de Serviço', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.update.mockReturnValue({ eq: mocks.eq });
    mocks.upsert.mockReturnValue({ select: mocks.select });
    mocks.eq.mockReturnValue({ select: mocks.select });
    mocks.select.mockReturnValue({ single: mocks.single });
    mocks.single.mockResolvedValue({ data: { ...competencia, competencia: '2026-11-01' }, error: null });
  });

  it('corrige 12/2026 para 11/2026 no mesmo rascunho, sem criar outra apuração', async () => {
    const resultado = await saveCompetencia({ ...competencia, competencia: '2026-11-01' });

    expect(mocks.update).toHaveBeenCalledWith(expect.not.objectContaining({ id: competencia.id }));
    expect(mocks.update).toHaveBeenCalledWith(expect.objectContaining({ competencia: '2026-11-01' }));
    expect(mocks.eq).toHaveBeenCalledWith('id', 'competencia-12');
    expect(mocks.upsert).not.toHaveBeenCalled();
    expect(resultado.data?.competencia).toBe('2026-11-01');
  });

  it('mantém a criação de uma competência nova pelo cadastro inicial', async () => {
    await saveCompetencia({ empresa_id: 'empresa-1', competencia: '2026-12-01', status: 'rascunho' });

    expect(mocks.upsert).toHaveBeenCalledWith(
      { empresa_id: 'empresa-1', competencia: '2026-12-01', status: 'rascunho' },
      { onConflict: 'empresa_id,competencia' },
    );
    expect(mocks.update).not.toHaveBeenCalled();
  });
});
