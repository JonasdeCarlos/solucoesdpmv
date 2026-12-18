import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ from: vi.fn(), single: vi.fn(), update: vi.fn(), eq: vi.fn(), select: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: mocks.from } }));
vi.mock('@/utils/admissao/linkClient', () => ({ admissionClient: vi.fn() }));
import { updatePreAdmissao, getRequestById } from './useAdmissaoRequests';

beforeEach(() => {
  vi.clearAllMocks();
  const chain = { update: mocks.update, eq: mocks.eq, select: mocks.select, single: mocks.single, maybeSingle: mocks.single, returns: () => chain };
  mocks.from.mockReturnValue(chain);
  mocks.update.mockReturnValue(chain);
  mocks.eq.mockReturnValue(chain);
  mocks.select.mockReturnValue(chain);
});

describe('Pré-admissão realizada', () => {
  it.each([true, false])('salva a marcação %s sem alterar respostas ou status', async (realizada) => {
    mocks.single.mockResolvedValue({ data: { id: 'admissao-1', pre_admissao_realizada: realizada }, error: null });
    const result = await updatePreAdmissao('admissao-1', realizada);
    expect(mocks.from).toHaveBeenCalledWith('admission_requests');
    expect(mocks.update).toHaveBeenCalledWith({ pre_admissao_realizada: realizada });
    expect(mocks.eq).toHaveBeenCalledWith('id', 'admissao-1');
    expect(result.data.pre_admissao_realizada).toBe(realizada);
  });
  it('mantém admissão antiga desmarcada e preserva as respostas', async () => {
    mocks.single.mockResolvedValue({ data: { id: 'antiga', answers: { nome: 'Teste' } }, error: null });
    const result = await getRequestById('antiga');
    expect(result.pre_admissao_realizada).toBe(false);
    expect(result.answers).toEqual({ nome: 'Teste' });
  });
  it('retorna erro de gravação sem simular sucesso', async () => {
    const error = { message: 'Sem permissão' };
    mocks.single.mockResolvedValue({ data: null, error });
    expect(await updatePreAdmissao('admissao-1', true)).toEqual({ data: null, error });
  });
});