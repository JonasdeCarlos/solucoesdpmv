import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { summarizeAiUsage, type UserAiUsage as Usage } from '@/utils/aiUsageSummary';

export default function UserAiUsage() {
  const [month, setMonth] = useState(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; });
  const [rows, setRows] = useState<Usage[]>([]);
  const [busy, setBusy] = useState(false);
  const load = async () => {
    if (!/^\d{4}-\d{2}$/.test(month)) return;
    setBusy(true);
    const [year, m] = month.split('-').map(Number);
    const from = new Date(year, m - 1, 1).toISOString();
    const to = new Date(year, m, 1).toISOString();
    const all: Usage[] = [];
    try {
      for (let offset = 0; ; offset += 1000) {
        const { data, error } = await supabase.from('ai_user_usage').select('user_id,user_email,status,prompt_tokens,completion_tokens,total_tokens').gte('created_at', from).lt('created_at', to).eq('module', 'ponto').order('created_at').order('id').range(offset, offset + 999);
        if (error) throw error;
        all.push(...data);
        if (data.length < 1000) break;
      }
      setRows(all);
    } catch { toast.error('Não foi possível carregar o consumo de IA.'); }
    finally { setBusy(false); }
  };
  useEffect(() => { load(); }, [month]);
  const summary = summarizeAiUsage(rows);
  return <Card>
    <CardHeader><CardTitle className="text-base">Consumo de IA — Apuração de Ponto</CardTitle></CardHeader>
    <CardContent className="space-y-4">
      <div className="flex gap-2 items-center"><Input aria-label="Mês do consumo" type="month" value={month} onChange={e => setMonth(e.target.value)} className="w-44" /><Button variant="outline" size="icon" aria-label="Atualizar consumo" disabled={busy} onClick={load}><RefreshCw className={busy ? 'w-4 h-4 animate-spin' : 'w-4 h-4'} /></Button></div>
      <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="text-left text-muted-foreground"><th className="py-2">Usuário</th><th>Consultas</th><th>Concluídas</th><th>Falhas</th><th>Tokens informados</th><th>Sem informação de tokens</th></tr></thead><tbody>{summary.map(r => <tr key={r.id} className="border-t"><td className="py-3 pr-4">{r.email}</td><td>{r.calls}</td><td>{r.success}</td><td>{r.failed}</td><td>{r.tokens.toLocaleString('pt-BR')}</td><td>{r.unknown}</td></tr>)}</tbody></table></div>
      {!busy && !summary.length && <p className="text-sm text-muted-foreground">Nenhuma consulta registrada neste mês.</p>}
      <p className="text-xs text-muted-foreground">Registros a partir desta atualização. Cada tentativa enviada à IA conta uma consulta; custos e créditos não são estimados.</p>
    </CardContent>
  </Card>;
}