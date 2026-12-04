import { useCallback, useEffect, useMemo, useState } from 'react';
import { Ban, Copy, Download, FilePlus2, Stethoscope } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useOfficeBranding } from '@/hooks/useOfficeBranding';
import logoFallback from '@/assets/logo-monte-verde.png';
import type { AsoSolicitacao, ClienteAso, TipoExame } from '../types';
import { formatarData, nomeArquivoAso, TIPO_EXAME_LABEL } from '../utils';
import NovaSolicitacaoDialog from '../components/NovaSolicitacaoDialog';
import { baixarBlob } from '../pdf';

const CLIENTE_SELECT = 'id,nome,nome_fantasia,cnpj,endereco,municipio,uf,cnae_principal,cnae_descricao';

export default function AsoPage() {
  const [solicitacoes, setSolicitacoes] = useState<AsoSolicitacao[]>([]);
  const [clientes, setClientes] = useState<ClienteAso[]>([]);
  const [loading, setLoading] = useState(true);
  const [novaOpen, setNovaOpen] = useState(false);
  const [duplicada, setDuplicada] = useState<AsoSolicitacao | null>(null);
  const [empresaFiltro, setEmpresaFiltro] = useState('todas');
  const [tipoFiltro, setTipoFiltro] = useState('todos');
  const [statusFiltro, setStatusFiltro] = useState('todos');
  const [busca, setBusca] = useState('');
  const { branding } = useOfficeBranding();

  const carregar = useCallback(async () => {
    setLoading(true);
    const [solicitacoesResult, clientesResult] = await Promise.all([
      supabase.from('aso_solicitacoes').select('*').order('created_at', { ascending: false }),
      supabase.from('clientes').select(CLIENTE_SELECT).order('nome'),
    ]);
    if (solicitacoesResult.error) toast.error(`Não foi possível carregar as solicitações: ${solicitacoesResult.error.message}`);
    if (clientesResult.error) toast.error(`Não foi possível carregar as empresas: ${clientesResult.error.message}`);
    setSolicitacoes((solicitacoesResult.data || []) as unknown as AsoSolicitacao[]);
    setClientes((clientesResult.data || []) as ClienteAso[]);
    setLoading(false);
  }, []);

  useEffect(() => { void carregar(); }, [carregar]);

  const filtradas = useMemo(() => solicitacoes.filter(s => {
    if (empresaFiltro !== 'todas' && s.client_id !== empresaFiltro) return false;
    if (tipoFiltro !== 'todos' && s.tipo_exame !== tipoFiltro) return false;
    if (statusFiltro !== 'todos' && s.status !== statusFiltro) return false;
    const texto = `${s.trabalhador_nome} ${s.trabalhador_cpf} ${s.cargo_nome} ${s.cbo}`.toLowerCase();
    return texto.includes(busca.toLowerCase());
  }), [solicitacoes, empresaFiltro, tipoFiltro, statusFiltro, busca]);

  const clienteNome = (id: string) => clientes.find(c => c.id === id)?.nome || 'Empresa não localizada';

  const baixar = async (s: AsoSolicitacao) => {
    if (!s.pdf_path) return toast.error('Esta solicitação não possui PDF salvo.');
    const { data, error } = await supabase.storage.from('aso-documentos').createSignedUrl(s.pdf_path, 300);
    if (error || !data?.signedUrl) return toast.error('Não foi possível liberar o PDF.');
    try {
      const response = await fetch(data.signedUrl);
      if (!response.ok) throw new Error();
      baixarBlob(await response.blob(), nomeArquivoAso(s.tipo_exame, s.trabalhador_nome));
    } catch { toast.error('O acesso ao PDF expirou ou o arquivo não está disponível.'); }
  };

  const cancelar = async (s: AsoSolicitacao) => {
    if (!window.confirm(`Cancelar o encaminhamento de ${s.trabalhador_nome}? O PDF continuará guardado para auditoria.`)) return;
    const { error } = await supabase.from('aso_solicitacoes').update({ status: 'CANCELADO' }).eq('id', s.id);
    if (error) return toast.error(`Não foi possível cancelar: ${error.message}`);
    toast.success('Solicitação cancelada.'); void carregar();
  };

  const clienteSalva = (empresa: ClienteAso) => {
    setClientes(atual => [...atual.filter(c => c.id !== empresa.id), empresa].sort((a, b) => a.nome.localeCompare(b.nome)));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div><h2 className="flex items-center gap-2 text-xl font-bold"><Stethoscope className="h-6 w-6 text-primary" />Solicitação de ASO</h2><p className="text-sm text-muted-foreground">Encaminhamentos para exame médico ocupacional</p></div>
        <Button onClick={() => { setDuplicada(null); setNovaOpen(true); }}><FilePlus2 className="mr-2 h-4 w-4" />Nova solicitação</Button>
      </div>

      <Card><CardHeader><CardTitle className="text-base">Solicitações</CardTitle><CardDescription>Documentos e dados pessoais ficam em área privada, com acesso temporário.</CardDescription></CardHeader><CardContent className="space-y-4">
        <div className="grid gap-3 md:grid-cols-4">
          <Input value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar trabalhador, CPF ou cargo" />
          <Select value={empresaFiltro} onValueChange={setEmpresaFiltro}><SelectTrigger><SelectValue placeholder="Empresa" /></SelectTrigger><SelectContent><SelectItem value="todas">Todas as empresas</SelectItem>{clientes.map(c => <SelectItem key={c.id} value={c.id}>{c.nome}</SelectItem>)}</SelectContent></Select>
          <Select value={tipoFiltro} onValueChange={setTipoFiltro}><SelectTrigger><SelectValue placeholder="Tipo" /></SelectTrigger><SelectContent><SelectItem value="todos">Todos os exames</SelectItem>{Object.entries(TIPO_EXAME_LABEL).map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}</SelectContent></Select>
          <Select value={statusFiltro} onValueChange={setStatusFiltro}><SelectTrigger><SelectValue placeholder="Status" /></SelectTrigger><SelectContent><SelectItem value="todos">Todos os status</SelectItem><SelectItem value="EMITIDO">Emitido</SelectItem><SelectItem value="RASCUNHO">Rascunho</SelectItem><SelectItem value="CANCELADO">Cancelado</SelectItem></SelectContent></Select>
        </div>
        <div className="overflow-x-auto"><Table><TableHeader><TableRow className="results-table-header"><TableHead className="text-card">Trabalhador</TableHead><TableHead className="text-card">Empresa</TableHead><TableHead className="text-card">Exame</TableHead><TableHead className="text-card">Emissão</TableHead><TableHead className="text-card">Status</TableHead><TableHead className="text-card text-right">Ações</TableHead></TableRow></TableHeader>
          <TableBody>{loading ? <TableRow><TableCell colSpan={6} className="py-8 text-center text-muted-foreground">Carregando...</TableCell></TableRow> : filtradas.length === 0 ? <TableRow><TableCell colSpan={6} className="py-8 text-center text-muted-foreground">Nenhuma solicitação encontrada.</TableCell></TableRow> : filtradas.map(s => <TableRow key={s.id}>
            <TableCell><div className="font-medium">{s.trabalhador_nome}</div><div className="text-xs text-muted-foreground">{s.cargo_nome}{s.cbo ? ` · ${s.cbo}` : ''}</div></TableCell>
            <TableCell>{clienteNome(s.client_id)}</TableCell><TableCell>{TIPO_EXAME_LABEL[s.tipo_exame]}</TableCell><TableCell>{formatarData(s.data_emissao)}</TableCell>
            <TableCell><Badge variant={s.status === 'EMITIDO' ? 'default' : s.status === 'CANCELADO' ? 'destructive' : 'secondary'}>{s.status}</Badge></TableCell>
            <TableCell><div className="flex justify-end gap-1"><Button variant="ghost" size="icon" title="Baixar PDF" disabled={!s.pdf_path} onClick={() => void baixar(s)}><Download className="h-4 w-4" /></Button><Button variant="ghost" size="icon" title="Duplicar" onClick={() => { setDuplicada(s); setNovaOpen(true); }}><Copy className="h-4 w-4" /></Button><Button variant="ghost" size="icon" title="Cancelar" disabled={s.status === 'CANCELADO'} onClick={() => void cancelar(s)}><Ban className="h-4 w-4 text-destructive" /></Button></div></TableCell>
          </TableRow>)}</TableBody></Table></div>
      </CardContent></Card>

      <NovaSolicitacaoDialog open={novaOpen} onOpenChange={setNovaOpen} clientes={clientes} onClienteSalva={clienteSalva} initial={duplicada} logoUrl={branding?.logo_url || logoFallback} onEmitted={() => void carregar()} />
    </div>
  );
}
