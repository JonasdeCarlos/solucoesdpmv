import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Plus, Pencil } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ROTULO_AVISO } from '@/lib/rescisao/motivos';
import { useMotivosRescisao, type MotivoRow } from '@/lib/rescisao/useMotivosRescisao';

const VAZIO: MotivoRow = { codigo: '', rotulo: '', subtitulo: '', motivo_extenso: '', aviso_previo: 'nao_se_aplica', multa_fgts_percentual: 0, declaracao: null, ativo: true, ordem: 0 };

export default function MotivosRescisaoPage() {
  const { data: motivos = [], isLoading } = useMotivosRescisao(true);
  const qc = useQueryClient();
  const [form, setForm] = useState<MotivoRow | null>(null);
  const [novo, setNovo] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const set = (p: Partial<MotivoRow>) => setForm((f) => (f ? { ...f, ...p } : f));

  const salvar = async () => {
    if (!form) return;
    const codigo = form.codigo.trim().toLowerCase().replace(/[^a-z0-9_]/g, '_');
    if (!codigo || !form.rotulo.trim() || !form.subtitulo.trim() || !form.motivo_extenso.trim()) {
      toast.error('Preencha código, rótulo, subtítulo e motivo por extenso.');
      return;
    }
    setSalvando(true);
    const linha = { ...form, codigo, declaracao: form.declaracao?.trim() || null, multa_fgts_percentual: Number(form.multa_fgts_percentual) || 0, ordem: Number(form.ordem) || 0, updated_at: new Date().toISOString() };
    const tabela = (supabase as any).from('motivos_rescisao');
    const { error } = novo ? await tabela.insert(linha) : await tabela.update(linha).eq('codigo', codigo);
    setSalvando(false);
    if (error) { toast.error(error.code === '23505' ? 'Já existe um motivo com esse código.' : 'Não foi possível salvar o motivo.'); return; }
    toast.success('Motivo salvo.');
    setForm(null);
    qc.invalidateQueries({ queryKey: ['motivos_rescisao'] });
  };

  return (
    <div className="max-w-5xl mx-auto p-4 space-y-4">
      <Button asChild variant="ghost" size="sm" className="gap-2"><Link to="/"><ArrowLeft className="w-4 h-4" /> Voltar à calculadora</Link></Button>
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Motivos de rescisão</CardTitle>
          <Button className="gap-2" onClick={() => { setNovo(true); setForm({ ...VAZIO, ordem: motivos.length + 1 }); }}><Plus className="w-4 h-4" /> Novo motivo</Button>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground mb-3">Estes textos alimentam o título, a declaração e o aviso prévio do Termo de Rescisão.</p>
          {isLoading ? <p className="text-sm">Carregando…</p> : (
            <Table>
              <TableHeader><TableRow><TableHead>Ordem</TableHead><TableHead>Rótulo</TableHead><TableHead>Aviso prévio</TableHead><TableHead>Multa FGTS</TableHead><TableHead>Situação</TableHead><TableHead /></TableRow></TableHeader>
              <TableBody>
                {motivos.map((m) => (
                  <TableRow key={m.codigo} className={m.ativo ? '' : 'opacity-50'}>
                    <TableCell>{m.ordem}</TableCell>
                    <TableCell><div className="font-medium">{m.rotulo}</div><div className="text-xs text-muted-foreground">{m.codigo}</div></TableCell>
                    <TableCell>{ROTULO_AVISO[m.aviso_previo]}</TableCell>
                    <TableCell>{Number(m.multa_fgts_percentual)}%</TableCell>
                    <TableCell>{m.ativo ? 'Ativo' : 'Inativo'}</TableCell>
                    <TableCell><Button variant="ghost" size="icon" aria-label={`Editar ${m.rotulo}`} onClick={() => { setNovo(false); setForm(m); }}><Pencil className="w-4 h-4" /></Button></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Dialog open={!!form} onOpenChange={(o) => !o && setForm(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader><DialogTitle>{novo ? 'Novo motivo' : 'Editar motivo'}</DialogTitle></DialogHeader>
          {form && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="space-y-1"><Label htmlFor="mr-codigo">Código</Label><Input id="mr-codigo" value={form.codigo} disabled={!novo} onChange={(e) => set({ codigo: e.target.value })} placeholder="ex.: sem_justa_causa" /></div>
              <div className="space-y-1"><Label htmlFor="mr-rotulo">Rótulo</Label><Input id="mr-rotulo" value={form.rotulo} onChange={(e) => set({ rotulo: e.target.value })} /></div>
              <div className="space-y-1 md:col-span-2"><Label htmlFor="mr-sub">Subtítulo (título do termo)</Label><Input id="mr-sub" value={form.subtitulo} onChange={(e) => set({ subtitulo: e.target.value })} /></div>
              <div className="space-y-1 md:col-span-2"><Label htmlFor="mr-ext">Motivo por extenso ("...extinção do contrato por …")</Label><Input id="mr-ext" value={form.motivo_extenso} onChange={(e) => set({ motivo_extenso: e.target.value })} /></div>
              <div className="space-y-1"><Label>Aviso prévio</Label>
                <Select value={form.aviso_previo} onValueChange={(v) => set({ aviso_previo: v as MotivoRow['aviso_previo'] })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{Object.entries(ROTULO_AVISO).map(([k, r]) => <SelectItem key={k} value={k}>{r}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1"><Label htmlFor="mr-multa">Multa FGTS (%)</Label><Input id="mr-multa" type="number" min={0} value={form.multa_fgts_percentual} onChange={(e) => set({ multa_fgts_percentual: Number(e.target.value) })} /></div>
              <div className="space-y-1 md:col-span-2"><Label htmlFor="mr-decl">Declaração personalizada (opcional)</Label>
                <Textarea id="mr-decl" rows={4} value={form.declaracao ?? ''} onChange={(e) => set({ declaracao: e.target.value })} placeholder="Em branco usa a declaração padrão. Marcadores: {empregado} {empregador} {valor} {extenso} {motivo}" />
              </div>
              <div className="space-y-1"><Label htmlFor="mr-ordem">Ordem</Label><Input id="mr-ordem" type="number" value={form.ordem} onChange={(e) => set({ ordem: Number(e.target.value) })} /></div>
              <div className="flex items-center gap-2 pt-6"><Switch id="mr-ativo" checked={form.ativo} onCheckedChange={(v) => set({ ativo: v })} /><Label htmlFor="mr-ativo">Ativo</Label></div>
            </div>
          )}
          <DialogFooter><Button variant="outline" onClick={() => setForm(null)}>Cancelar</Button><Button onClick={salvar} disabled={salvando}>Salvar</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
