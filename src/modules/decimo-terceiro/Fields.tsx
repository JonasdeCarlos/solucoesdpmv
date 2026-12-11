import { useId } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { formatCurrencyInput, parseCurrencyToNumber } from '@/utils/formatters';

export function Campo({ label, value, onChange, type = 'text', min, max }: { label: string; value: string | number; onChange: (v: string) => void; type?: string; min?: number; max?: number }) {
  const id = useId();
  return <div className="space-y-1.5 min-w-0"><Label htmlFor={id}>{label}</Label><Input id={id} type={type} min={min} max={max} value={value} onChange={e => onChange(e.target.value)} /></div>;
}
export function Dinheiro({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  const id = useId();
  return <div className="space-y-1.5 min-w-0"><Label htmlFor={id}>{label}</Label><Input id={id} inputMode="decimal" value={value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} onChange={e => onChange(parseCurrencyToNumber(formatCurrencyInput(e.target.value)))} /></div>;
}
export function Escolha({ label, value, onChange, options, placeholder = 'Selecione' }: { label: string; value: string; onChange: (v: string) => void; options: { value: string; label: string }[]; placeholder?: string }) {
  const id = useId();
  return <div className="space-y-1.5 min-w-0"><Label htmlFor={id}>{label}</Label><Select value={value} onValueChange={onChange}><SelectTrigger id={id} className="h-auto min-h-10 [&>span]:whitespace-normal [&>span]:text-left"><SelectValue placeholder={placeholder} /></SelectTrigger><SelectContent>{options.length ? options.map(o => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>) : <SelectItem value="__vazio" disabled>Nenhum cadastro encontrado</SelectItem>}</SelectContent></Select></div>;
}