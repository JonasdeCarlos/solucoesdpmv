// @vitest-environment node
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { idParaAtualizar, salvarPontoCalculo, type PontoCalculoSalvo, type PontoSnapshot } from './pontoHistory';
import { createDefaultConfig, createDefaultIdentificacao, gerarDiasMes } from '@/types/ponto';
import { calcularDia, calcularResumo } from './pontoCalculations';

const mocks = vi.hoisted(() => ({ from: vi.fn(), getUser: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: mocks.from, auth: { getUser: mocks.getUser } } }));
const proprio = { id: 'calculo-1', created_by: 'usuario' } as PontoCalculoSalvo;
function snapshot(): PontoSnapshot {
  const identificacao = { ...createDefaultIdentificacao(), empresaNome: 'Empresa teste', empregadoNome: 'Empregado teste', mesAno: '2026-12' };
  const config = createDefaultConfig();
  const dias = gerarDiasMes(identificacao.mesAno, config);
  dias[0].marcacoes = ['08:00', '12:00', '13:00', '17:00'];
  const diasCalculados = dias.map(d => calcularDia(d, config));
  return { identificacao, config, dias, diasCalculados, resumo: calcularResumo(diasCalculados) };
}
describe('Salvar apuração de ponto', () => {
  beforeEach(() => vi.clearAllMocks());
  it('atualiza apenas cálculo do próprio usuário', () => {
    expect(idParaAtualizar(proprio, 'usuario')).toBe('calculo-1');
  });
  it('administrador salva cópia, sem sobrescrever cálculo de outro usuário', () => {
    expect(idParaAtualizar(proprio, 'administrador')).toBeUndefined();
  });
  it('novo cálculo recebe novo registro', () => {
    expect(idParaAtualizar(null, 'usuario')).toBeUndefined();
  });
  it('guarda marcações, configurações e totais completos com autor autenticado', async () => {
    const state = snapshot();
    mocks.getUser.mockResolvedValue({ data: { user: { id: 'usuario', email: 'teste@example.com' } } });
    const single = vi.fn().mockResolvedValue({ data: proprio, error: null });
    const insert = vi.fn().mockReturnValue({ select: () => ({ single }) });
    mocks.from.mockReturnValue({ insert });
    await salvarPontoCalculo(state, null);
    expect(insert).toHaveBeenCalledWith(expect.objectContaining({ created_by: 'usuario', snapshot: state, competencia: '2026-12' }));
    expect(insert.mock.calls[0][0].snapshot.dias[0].marcacoes).toEqual(['08:00', '12:00', '13:00', '17:00']);
  });
  it('exige identificação, sem exigir funcionário cadastrado', async () => {
    const state = snapshot();
    state.identificacao.empregadoNome = '';
    await expect(salvarPontoCalculo(state, null)).rejects.toThrow('Preencha o nome');
    expect(mocks.from).not.toHaveBeenCalled();
  });
  it('não salva sem sessão válida', async () => {
    mocks.getUser.mockResolvedValue({ data: { user: null }, error: null });
    await expect(salvarPontoCalculo(snapshot(), null)).rejects.toThrow('Entre na sua conta');
    expect(mocks.from).not.toHaveBeenCalled();
  });
});