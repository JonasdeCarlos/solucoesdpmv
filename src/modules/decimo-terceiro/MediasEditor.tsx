import { Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { meses, type Entrada13, type RubricaMedia } from './types';
import { Campo, Dinheiro, Escolha } from './Fields';
import { gradeAvos } from './engine';
import { referencia13 } from './pdf';
import { formatCurrencyInput, parseCurrencyToNumber } from '@/utils/formatters';

export function MediasEditor({ p, patch }: { p: Entrada13; patch: (v: Partial<Entrada13>) => void }) {
  const update = (id: string, v: Partial<RubricaMedia>) => patch({ rubricas: p.rubricas.map(r => r.id === id ? { ...r, ...v } : r) });
  const fim = p.tipo === 'primeira' ? Math.max(0, Number(p.pagamento.slice(5,7)) - 1) : p.incluirDezembro ? 12 : 11;
  const indices = p.periodoPersonalizado ? gradeAvos(p).filter(a => a.noPeriodo && a.dias > 0).map(a => a.mes) : Array.from({ length: fim }, (_, i) => i);
  return <section className="space-y-4 border-t pt-6">
    <div className="flex flex-wrap justify-between gap-3 items-center"><h3 className="text-lg font-semibold">Médias de remuneração</h3><Button variant="outline" onClick={() => patch({ rubricas: [...p.rubricas, { id: crypto.randomUUID(), descricao: '', tipo: 'valor', percentual: 50, valores: Array(12).fill(0), pronta: false, mediaPronta: 0 }] })}><Plus className="mr-2 h-4 w-4" />Adicionar rubrica</Button></div>
    <div className="grid sm:grid-cols-3 gap-4">
      <Campo label="Divisor de horas" type="number" min={1} value={p.divisorHoras} onChange={v => patch({ divisorHoras: Number(v) })} />
      <Escolha label="Divisor da média" value={p.divisorMedia} onChange={v => patch({ divisorMedia: v as Entrada13['divisorMedia'] })} options={[{ value: 'trabalhados', label: 'Meses trabalhados no período' }, { value: 'fixo', label: 'Nº fixo de meses' }]} />
      {p.divisorMedia === 'fixo' && <Campo label="Nº de meses" type="number" min={1} value={p.mesesFixos} onChange={v => patch({ mesesFixos: Number(v) })} />}
    </div>
    {!p.periodoPersonalizado && p.tipo !== 'primeira' && <label className="flex gap-2 items-center text-sm"><Checkbox checked={p.incluirDezembro} onCheckedChange={v => patch({ incluirDezembro: v === true })} />Incluir dezembro na média</label>}
    <p className="text-sm text-muted-foreground">Período: {p.periodoPersonalizado ? referencia13(p) : fim ? `janeiro a ${meses[fim - 1].toLowerCase()}` : 'nenhum mês anterior ao pagamento'}.</p>
    {p.rubricas.map(r => <div key={r.id} className="border rounded-md p-4 space-y-4 bg-card">
      <div className="grid sm:grid-cols-[1fr_220px_auto] gap-3 items-end">
        <Campo label="Descrição da rubrica" value={r.descricao} onChange={v => update(r.id, { descricao: v })} />
        <Escolha label="Tipo da média" value={r.tipo} onChange={v => update(r.id, { tipo: v as RubricaMedia['tipo'] })} options={[{ value: 'valor', label: 'Por valor (R$)' }, { value: 'horas', label: 'Quantidade de horas' }]} />
        <Button variant="ghost" size="icon" title="Excluir rubrica" aria-label={`Excluir rubrica ${r.descricao || 'sem descrição'}`} onClick={() => patch({ rubricas: p.rubricas.filter(x => x.id !== r.id) })}><Trash2 className="h-4 w-4 text-destructive" /></Button>
      </div>
      <div className="flex flex-wrap gap-4 items-center"><label className="flex gap-2 items-center text-sm"><Checkbox checked={r.pronta} onCheckedChange={v => update(r.id, { pronta: v === true })} />Informar média pronta</label>{r.pronta ? <Dinheiro label="Média pronta (R$)" value={r.mediaPronta} onChange={v => update(r.id, { mediaPronta: v })} /> : r.tipo === 'horas' && <Campo label="Adicional (%)" value={r.percentual} type="number" min={0} onChange={v => update(r.id, { percentual: Number(v) })} />}</div>
      {!r.pronta && <div className="overflow-x-auto"><Table className="min-w-[840px]"><TableHeader><TableRow>{indices.map(i => <TableHead key={i}>{meses[i]}</TableHead>)}</TableRow></TableHeader><TableBody><TableRow>{indices.map(i => <TableCell key={i} className="p-1"><Input aria-label={`${r.descricao || 'Rubrica'} ${meses[i]}`} className="min-w-20" inputMode="decimal" type={r.tipo === 'horas' ? 'number' : 'text'} min={0} step="0.01" value={r.tipo === 'horas' ? r.valores[i] || 0 : (r.valores[i] || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })} onChange={e => { const valores = [...r.valores]; valores[i] = r.tipo === 'horas' ? Number(e.target.value) : parseCurrencyToNumber(formatCurrencyInput(e.target.value)); update(r.id, { valores }); }} /></TableCell>)}</TableRow></TableBody></Table></div>}
    </div>)}
  </section>;
}