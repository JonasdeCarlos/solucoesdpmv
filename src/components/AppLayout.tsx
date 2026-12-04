import { NavLink, Outlet } from 'react-router-dom';
import logoMonteVerde from '@/assets/logo-monte-verde.png';
import { Calculator, Users, FileText, Receipt, Clock, DollarSign, Percent, Building2, FileStack, ClipboardCheck, LogOut, FileCog, CalendarDays, UserPlus, Bell, ShieldCheck, Hourglass, PartyPopper, Sparkles, ScrollText, Landmark, Coins, Target, FileSpreadsheet, Timer, CalendarRange, ArrowRightLeft, Stethoscope } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useUserRole } from '@/hooks/useUserRole';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import { HoraDecimalConverter } from '@/components/HoraDecimalConverter';
import { canAccessPath } from '@/utils/moduleAccess';

const NAV_ITEMS = [
  { to: '/', label: 'Calculadora', icon: Calculator, end: true },
  { to: '/clientes', label: 'Clientes', icon: Users },
  { to: '/recibo', label: 'Recibo Avulso', icon: Receipt },
  { to: '/ponto', label: 'Apuração de Ponto', icon: Clock },
  { to: '/custo-mensal', label: 'Custo Mensal', icon: DollarSign },
  { to: '/encargos', label: 'Encargos (INSS+IRRF)', icon: Percent },
  { to: '/cprb', label: 'CPRB x Folha', icon: Building2 },
  { to: '/rescisao-pdf', label: 'Montador PDF', icon: FileStack },
  { to: '/jornada', label: 'Verif. Jornada', icon: ClipboardCheck },
  { to: '/pdf-tools', label: 'Central de PDF', icon: FileCog },
  { to: '/provisoes-dsr', label: 'Provisões DSR', icon: CalendarDays },
  { to: '/avisos', label: 'Avisos', icon: Bell },
  { to: '/banco-horas', label: 'Banco de Horas', icon: Hourglass },
  { to: '/feriados-comunicados', label: 'Feriados', icon: PartyPopper },
  { to: '/sucesso-cliente', label: 'Sucesso do Cliente', icon: Sparkles },
  { to: '/gestao-cct', label: 'Gestão de CCT', icon: ScrollText },
  { to: '/enquadramento-sindical', label: 'Enquadramento Sindical', icon: Landmark },
  { to: '/taxa-servico', label: 'Taxa de Serviço', icon: Coins },
  { to: '/bruto-alvo', label: 'Bruto Alvo', icon: Target },
  { to: '/liquido-bruto', label: 'Líquido para Bruto', icon: ArrowRightLeft },
  { to: '/conversor-dominio', label: 'Conversor Domínio', icon: FileSpreadsheet },
  { to: '/calculadora-horas', label: 'Calculadora de Horas', icon: Timer },
  { to: '/pec-5x2', label: 'PEC - 5X2', icon: CalendarRange },
  { to: '/aso', label: 'Solicitação de ASO', icon: Stethoscope },
  { to: '/admissao/escritorio', label: 'Admissão', icon: UserPlus },
];

const AppLayout = () => {
  const { user, signOut } = useAuth();
  const { isAdmin, roles } = useUserRole();

  const handleLogout = async () => {
    await signOut();
    toast.success('Sessão encerrada.');
  };

  return (
    <div className="min-h-screen bg-background flex flex-col">
      {/* Header */}
      <header className="border-b bg-card">
        <div className="container max-w-5xl mx-auto px-4 py-4 md:py-5 flex items-center gap-3">
          <img src={logoMonteVerde} alt="Monte Verde Contabilidade" className="h-10 md:h-14 w-auto" />
          <div className="flex-1">
            <h1 className="text-lg md:text-2xl font-bold leading-tight">Monte Verde Contabilidade</h1>
            <p className="text-xs md:text-sm text-muted-foreground">Sistema Trabalhista — Cálculo estimativo</p>
          </div>
          <div className="flex items-center gap-2">
            <HoraDecimalConverter />
            {user && (<>
              <span className="hidden md:inline text-xs text-muted-foreground max-w-[180px] truncate">{user.email}</span>
              <Button variant="outline" size="sm" onClick={handleLogout} title="Sair">
                <LogOut className="w-4 h-4" />
                <span className="hidden md:inline ml-1">Sair</span>
              </Button>
            </>)}
          </div>
        </div>
      </header>

      {/* Nav tabs */}
      <nav className="border-b bg-card/50">
        <div className="container max-w-5xl mx-auto px-4">
          <div className="flex gap-1 overflow-x-auto -mb-px">
            {[
              ...NAV_ITEMS,
              ...(isAdmin ? [{ to: '/usuarios', label: 'Usuários', icon: ShieldCheck, end: false }] : []),
            ].filter(item => canAccessPath(roles, item.to)).map(({ to, label, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  `flex items-center gap-1.5 px-3 py-2.5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
                    isActive
                      ? 'border-primary text-primary'
                      : 'border-transparent text-muted-foreground hover:text-foreground hover:border-border'
                  }`
                }
              >
                <Icon className="w-4 h-4" />
                {label}
              </NavLink>
            ))}
          </div>
        </div>
      </nav>

      {/* Main */}
      <main className="container max-w-5xl mx-auto px-4 py-6 md:py-10 flex-1">
        <Outlet />
      </main>

      {/* Footer */}
      <footer className="border-t mt-auto">
        <div className="container max-w-5xl mx-auto px-4 py-4">
          <p className="text-xs text-muted-foreground text-center">
            ⚠️ Cálculo estimativo. Pode variar conforme CCT, médias, adicionais, descontos legais e particularidades do contrato. Consulte um profissional.
          </p>
        </div>
      </footer>
    </div>
  );
};

export default AppLayout;
