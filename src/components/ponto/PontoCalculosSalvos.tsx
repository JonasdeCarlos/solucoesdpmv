import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { Save, FolderOpen, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useToast } from '@/hooks/use-toast';
import { idParaAtualizar, listarPontoCalculos, salvarPontoCalculo, type PontoSnapshot, type PontoCalculoSalvo } from '@/utils/pontoHistory';

interface Props {
  userId: string;
  isAdmin: boolean;
  snapshot: PontoSnapshot;
  onOpen: (snapshot: PontoSnapshot) => void;
  onNew: () => void;
}

export default function PontoCalculosSalvos({ userId, isAdmin, snapshot, onOpen, onNew }: Props) {
  const [selecionado, setSelecionado] = useState<PontoCalculoSalvo | null>(null);
  const [params, setParams] = useSearchParams();
  const pesquisa = params.get('pesquisaPonto') || '';
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const queryKey = ['ponto-calculos', userId];
  const { data = [], isLoading, isError, refetch } = useQuery({
    queryKey, queryFn: listarPontoCalculos, enabled: !!userId,
  });
  const salvar = useMutation({
    mutationFn: () => salvarPontoCalculo(snapshot, selecionado),
    onSuccess: (registro) => {
      setSelecionado(registro);
      queryClient.invalidateQueries({ queryKey });
      toast({ title: 'Cálculo salvo com sucesso', description: 'Disponível no histórico para você e para o administrador.' });
    },
    onError: (error: Error) => toast({ title: 'Não foi possível salvar', description: error.message, variant: 'destructive' }),
  });
  const normalizar = (texto: string) => texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const registros = data.filter(r => normalizar(`${r.empresa_nome} ${r.empregado_nome} ${r.competencia} ${r.autor_email}`).includes(normalizar(pesquisa)));
  const copia = selecionado && !idParaAtualizar(selecionado, userId);

  return <Card>
    <CardHeader className="pb-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <CardTitle className="text-base">Cálculos salvos</CardTitle>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" disabled={salvar.isPending} onClick={() => {
            if (!window.confirm('Iniciar um novo cálculo? Alterações não salvas serão descartadas.')) return;
            setSelecionado(null); onNew();
          }}><Plus className="mr-1.5 h-4 w-4" />Novo cálculo</Button>
          <Button size="sm" disabled={salvar.isPending || !userId} onClick={() => salvar.mutate()}>
            <Save className="mr-1.5 h-4 w-4" />{salvar.isPending ? 'Salvando...' : copia ? 'Salvar cópia do cálculo' : 'Salvar cálculo'}
          </Button>
        </div>
      </div>
    </CardHeader>
    <CardContent className="space-y-3">
      <p className="text-sm text-muted-foreground">{isAdmin ? 'Como administrador, você pode abrir os cálculos salvos por todos os usuários.' : 'Seus cálculos salvos podem ser consultados pelo administrador.'} O ponto apenas digitado precisa ser salvo para aparecer aqui.</p>
      {selecionado && <p className="text-sm">Aberto: {selecionado.empregado_nome} — {selecionado.competencia}{copia ? '. Ao salvar, será criada uma cópia sua, sem alterar o original.' : '. Salvar atualiza este cálculo.'}</p>}
      <Input aria-label="Pesquisar cálculos salvos" placeholder="Pesquisar empresa, empregado, competência ou usuário..." value={pesquisa} onChange={e => setParams(prev => {
        const next = new URLSearchParams(prev);
        if (e.target.value) next.set('pesquisaPonto', e.target.value); else next.delete('pesquisaPonto');
        return next;
      }, { replace: true })} />
      {isLoading ? <p className="text-sm">Carregando cálculos...</p> : isError ? <div className="text-sm text-destructive">Não foi possível carregar os cálculos. <Button variant="outline" size="sm" onClick={() => refetch()}>Tentar novamente</Button></div> : registros.length === 0 ? <p className="text-sm text-muted-foreground">Nenhum cálculo salvo encontrado.</p> : <div className="max-h-72 overflow-auto space-y-2">
        {registros.map(r => <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-3">
          <div className="min-w-0 break-words text-sm">
            <p className="font-medium">{r.empregado_nome} — {r.competencia}</p>
            <p>{r.empresa_nome}</p>
            <p className="text-xs text-muted-foreground">Salvo por {r.autor_email || r.created_by} · {new Date(r.updated_at).toLocaleString('pt-BR')}</p>
          </div>
          <Button variant="outline" size="sm" disabled={salvar.isPending} aria-label={`Abrir cálculo de ${r.empregado_nome}, ${r.competencia}`} onClick={() => {
            if (!window.confirm('Abrir este cálculo? Alterações não salvas serão descartadas.')) return;
            setSelecionado(r); onOpen(r.snapshot);
          }}><FolderOpen className="mr-1.5 h-4 w-4" />Abrir</Button>
        </div>)}
      </div>}
    </CardContent>
  </Card>;
}