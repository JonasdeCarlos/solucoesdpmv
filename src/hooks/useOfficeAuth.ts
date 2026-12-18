import { useEffect, useState, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';

const KEY = 'office_member_until';
const TTL_MS = 12 * 60 * 60 * 1000; // 12h

export function officeLoginMessage(status?: number, code?: string): string {
  if (status === 401) return 'Entre primeiro com sua conta do sistema. Sua sessão está ausente ou expirou.';
  if (status === 403) return 'Sua conta não tem autorização para acessar as admissões.';
  if (status === 500 || code === 'not_configured') return 'A senha do escritório não está configurada.';
  return 'Não foi possível verificar o acesso. Tente novamente.';
}

function isAuthorized(): boolean {
  const v = localStorage.getItem(KEY);
  if (!v) return false;
  const ts = parseInt(v, 10);
  return !isNaN(ts) && Date.now() < ts;
}

export function useOfficeAuth() {
  const [authorized, setAuthorized] = useState<boolean>(() => isAuthorized());
  const [loginError, setLoginError] = useState('');

  useEffect(() => {
    const onStorage = () => setAuthorized(isAuthorized());
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const login = useCallback(async (password: string): Promise<boolean> => {
    setLoginError('');
    try {
    const { data, error } = await supabase.functions.invoke('office-auth', {
      body: { password },
    });
    if (error) {
      setLoginError(officeLoginMessage(error.context?.status));
      return false;
    }
    if (data?.ok) {
      localStorage.setItem(KEY, String(Date.now() + TTL_MS));
      setAuthorized(true);
      return true;
    }
    setLoginError(data?.error ? officeLoginMessage(undefined, data.error) : 'Senha do escritório incorreta');
    return false;
    } catch {
      setLoginError(officeLoginMessage());
      return false;
    }
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem(KEY);
    setAuthorized(false);
  }, []);

  return { authorized, login, logout, loginError };
}