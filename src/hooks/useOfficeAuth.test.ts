// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));
import { officeLoginMessage } from './useOfficeAuth';

describe('Mensagens do acesso às admissões', () => {
  it('distingue sessão ausente de senha incorreta', () => {
    expect(officeLoginMessage(401)).toBe('Entre primeiro com sua conta do sistema. Sua sessão está ausente ou expirou.');
  });
  it('distingue falta de autorização', () => {
    expect(officeLoginMessage(403)).toBe('Sua conta não tem autorização para acessar as admissões.');
  });
  it('informa configuração ausente', () => {
    expect(officeLoginMessage(500, 'not_configured')).toBe('A senha do escritório não está configurada.');
  });
  it('não atribui erro de rede à senha', () => {
    expect(officeLoginMessage()).toBe('Não foi possível verificar o acesso. Tente novamente.');
  });
});