import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Lock, Loader2 } from 'lucide-react';
import { useOfficeAuth } from '@/hooks/useOfficeAuth';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';

const EscritorioLoginPage = () => {
  const { login, loginError } = useOfficeAuth();
  const { user, loading } = useAuth();
  const [pwd, setPwd] = useState('');
  const [busy, setBusy] = useState(false);
  const nav = useNavigate();

  const handle = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const ok = await login(pwd);
    setBusy(false);
    if (ok) {
      toast.success('Acesso liberado');
      nav('/admissao/escritorio');
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-muted/30">
      <Card className="w-full max-w-md p-6 space-y-4">
        <div className="flex flex-col items-center gap-2">
          <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center">
            <Lock className="w-6 h-6 text-primary" />
          </div>
          <h1 className="text-xl font-bold">Acesso do Escritório</h1>
          <p className="text-sm text-muted-foreground text-center">
            Área restrita aos membros do escritório.
          </p>
        </div>
        {loading ? <p className="text-sm text-muted-foreground">Verificando sua sessão...</p> : !user ? (
          <div className="space-y-3">
            <p className="text-sm">Entre primeiro com seu e-mail e senha do sistema. Depois, informe a senha do escritório.</p>
            <Button asChild className="w-full">
              <Link to="/auth?retorno=admissoes">Entrar com minha conta</Link>
            </Button>
          </div>
        ) : <form onSubmit={handle} className="space-y-3">
          <p className="text-sm text-muted-foreground">Conta conectada. Informe a senha do escritório para continuar.</p>
          <div>
            <Label htmlFor="pwd">Senha</Label>
            <Input
              id="pwd"
              type="password"
              value={pwd}
              onChange={(e) => setPwd(e.target.value)}
              autoFocus
              autoComplete="current-password"
              required
            />
          </div>
          <Button type="submit" className="w-full" disabled={busy}>
            {busy && <Loader2 className="w-4 h-4 mr-1 animate-spin" />}
            Entrar
          </Button>
          {loginError && <p role="alert" className="text-sm text-destructive">{loginError}</p>}
          {loginError.includes('sessão') && <Button asChild variant="outline" className="w-full"><Link to="/auth?retorno=admissoes">Entrar com minha conta</Link></Button>}
        </form>}
      </Card>
    </div>
  );
};

export default EscritorioLoginPage;