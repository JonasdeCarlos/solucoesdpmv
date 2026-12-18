import { buildExternalAppLink } from '@/utils/publicLinks';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ArrowLeft, Copy as CopyIcon, FileDown, RefreshCw, Loader2, Trash2 } from 'lucide-react';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import {
  AdmissionRequest, getRequestById, STATUS_LABELS, useAdmissaoRequests, AdmissionStatus, updatePreAdmissao,
} from '@/hooks/useAdmissaoRequests';
import { useNavigate } from 'react-router-dom';
import { listFilesForRequest } from '@/hooks/useAdmissaoFiles';
import type { AdmissionFileRow } from '@/utils/admissao/dossieBuilder';
import { buildDossie, extractEmployeeIdentity } from '@/utils/admissao/dossieBuilder';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { saveAs } from 'file-saver';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Checkbox } from '@/components/ui/checkbox';

const STATUSES: AdmissionStatus[] = ['rascunho','enviado','em_analise','pendente','aguardando_documentos','aguardando_informacoes','aguardando_sst','aprovado','concluido','cancelado'];

const AdmissaoDetalhePage = () => {
  const { id = '' } = useParams();
  const { updateStatus, updateResponsible, remove } = useAdmissaoRequests();
  const navigate = useNavigate();
  const [req, setReq] = useState<AdmissionRequest | null>(null);
  const [files, setFiles] = useState<AdmissionFileRow[]>([]);
  const [busy, setBusy] = useState(false);
  const [hasDossie, setHasDossie] = useState(false);
  const [delOpen, setDelOpen] = useState(false);
  const [completed, setCompleted] = useState<'sim' | 'nao' | ''>('');
  const [responsible, setResponsible] = useState('');
  const [respEdit, setRespEdit] = useState('');
  const [savingPreAdmissao, setSavingPreAdmissao] = useState(false);

  const reload = async () => {
    const r = await getRequestById(id);
    setReq(r);
    if (r) {
      setRespEdit(r.responsible_name || '');
      const fs = await listFilesForRequest(r.id);
      setFiles(fs);
      const { data: dossiers } = await supabase
        .from('admission_dossiers' as any)
        .select('id')
        .eq('request_id', r.id)
        .limit(1);
      setHasDossie(!!(dossiers && dossiers.length));
    }
  };

  useEffect(() => { reload(); }, [id]);

  if (!req) return <p className="text-sm text-muted-foreground">Carregando...</p>;

  const copyLink = async () => {
    const url = buildExternalAppLink(`/admissao/preencher/${req.token}`);
    await navigator.clipboard.writeText(url);
    toast.success('Link copiado');
  };

  const generateDossie = async () => {
    setBusy(true);
    try {
      const answers = req.status === 'rascunho' ? req.draft_answers : req.answers;
      const id = extractEmployeeIdentity(req.template_schema_snapshot, answers);
      const submittedAt = req.submitted_at
        ? new Date(req.submitted_at).toLocaleDateString('pt-BR')
        : new Date().toLocaleDateString('pt-BR');
      const { pdfBytes, fileName } = await buildDossie({
        schema: req.template_schema_snapshot,
        answers,
        files,
        meta: {
          companyName: req.company_name,
          companyCnpj: req.company_cnpj,
          employeeName: id.name || req.employee_name,
          employeeCpf: id.cpf,
          submittedAt,
          templateName: req.template_name_snapshot,
          status: STATUS_LABELS[req.status],
        },
      });
      const blob = new Blob([pdfBytes as any], { type: 'application/pdf' });
      saveAs(blob, fileName);

      // Save to storage + table
      const path = `${req.id}/dossie-${Date.now()}.pdf`;
      await supabase.storage.from('admissao-dossies').upload(path, blob, {
        contentType: 'application/pdf', upsert: false,
      });
      await supabase.from('admission_dossiers' as any).insert({
        request_id: req.id, pdf_path: path, file_name: fileName,
      } as any);

      toast.success('Dossiê gerado');
      setHasDossie(true);
    } catch (e) {
      console.error(e);
      toast.error('Falha ao gerar dossiê');
    } finally {
      setBusy(false);
    }
  };

  const answers = req.status === 'rascunho' ? req.draft_answers : req.answers;
  const ident = extractEmployeeIdentity(req.template_schema_snapshot, answers);
  const collabName = req.employee_name || ident.name || '(sem nome)';
  const headerTitle = `${req.company_name || '—'} · ${collabName}`;

  const openDelete = () => {
    setCompleted('');
    setResponsible('');
    setDelOpen(true);
  };

  const confirmDelete = async () => {
    if (!req) return;
    if (!completed) return toast.error('Informe se a admissão foi concluída');
    if (!responsible.trim()) return toast.error('Informe o responsável pela admissão');
    setBusy(true);
    try {
      const { error: archErr } = await supabase
        .from('admission_archive' as any)
        .insert({
          original_request_id: req.id,
          employee_name: req.employee_name || ident.name || '',
          company_name: req.company_name || '',
          company_cnpj: req.company_cnpj || '',
          template_name: req.template_name_snapshot || '',
          previous_status: req.status,
          original_created_at: req.created_at,
          request_snapshot: req as any,
          admission_completed: completed === 'sim',
          responsible_name: responsible.trim(),
        } as any);
      if (archErr) throw archErr;

      // remove storage files
      const paths = files.map((f) => f.storage_path).filter(Boolean);
      if (paths.length) await supabase.storage.from('admissao-uploads').remove(paths);
      // remove file rows + dossiers + request
      await supabase.from('admission_files' as any).delete().eq('request_id', req.id);
      await supabase.from('admission_dossiers' as any).delete().eq('request_id', req.id);
      await remove(req.id);
      toast.success('Admissão arquivada e excluída');
      setDelOpen(false);
      navigate('/admissao/escritorio');
    } catch (e) {
      console.error(e);
      toast.error('Falha ao excluir');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <Button asChild variant="ghost" size="sm">
          <Link to="/admissao/escritorio"><ArrowLeft className="w-4 h-4 mr-1" /> Voltar</Link>
        </Button>
        <div className="flex-1" />
        <Button variant="outline" size="sm" onClick={copyLink}>
          <CopyIcon className="w-4 h-4 mr-1" /> Copiar link
        </Button>
        <Button variant="outline" size="sm" onClick={reload}>
          <RefreshCw className="w-4 h-4 mr-1" /> Recarregar
        </Button>
        <Button onClick={generateDossie} disabled={busy}>
          {busy ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : <FileDown className="w-4 h-4 mr-1" />}
          Gerar Dossiê PDF
        </Button>
        {hasDossie && (
          <Button variant="destructive" size="sm" onClick={openDelete} disabled={busy}>
            <Trash2 className="w-4 h-4 mr-1" /> Excluir
          </Button>
        )}
      </div>

      <Card className="p-4 space-y-2">
        <div className="flex items-center gap-2">
          <h2 className="text-xl font-bold flex-1">
            {headerTitle}
          </h2>
          <Badge>{STATUS_LABELS[req.status]}</Badge>
        </div>
        <p className="text-sm text-muted-foreground">
          {req.company_name} {req.company_cnpj && <>· {req.company_cnpj}</>} · {req.template_name_snapshot}
        </p>
        <div className="flex items-center gap-2 pt-2">
          <span className="text-sm">Status:</span>
          <Select
            value={req.status}
            onValueChange={async (v) => {
              await updateStatus(req.id, v as AdmissionStatus);
              await reload();
              toast.success('Status atualizado');
            }}
          >
            <SelectTrigger className="w-48"><SelectValue /></SelectTrigger>
            <SelectContent>
              {STATUSES.map((s) => <SelectItem key={s} value={s}>{STATUS_LABELS[s]}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="flex items-center gap-2 pt-2">
          <span className="text-sm whitespace-nowrap">Responsável:</span>
          <Input
            value={respEdit}
            onChange={(e) => setRespEdit(e.target.value)}
            placeholder="Funcionário tratando a demanda"
            className="max-w-xs"
          />
          <Button
            size="sm"
            variant="outline"
            disabled={respEdit === (req.responsible_name || '')}
            onClick={async () => {
              const { error } = await updateResponsible(req.id, respEdit.trim());
              if (error) return toast.error('Erro ao salvar responsável');
              await reload();
              toast.success('Responsável atualizado');
            }}
          >
            Salvar
          </Button>
        </div>
      </Card>

      <div className="flex items-center gap-2">
        <Checkbox id="pre-admissao" checked={req.pre_admissao_realizada} disabled={savingPreAdmissao}
          onCheckedChange={async (value) => {
            setSavingPreAdmissao(true);
            try {
              const { data, error } = await updatePreAdmissao(req.id, value === true);
              if (error || !data) throw error || new Error('Registro não atualizado');
              setReq((current) => current ? { ...current, pre_admissao_realizada: data.pre_admissao_realizada === true } : current);
              toast.success('Pré-admissão atualizada');
            } catch {
              toast.error('Não foi possível salvar a pré-admissão. Tente novamente.');
            } finally {
              setSavingPreAdmissao(false);
            }
          }} />
        <Label htmlFor="pre-admissao">Pré-admissão realizada</Label>
        {savingPreAdmissao && <span className="text-sm text-muted-foreground">Salvando...</span>}
      </div>

      <Card className="p-4">
        <h3 className="font-semibold mb-3">Respostas</h3>
        {req.template_schema_snapshot.sections.map((sec) => (
          <div key={sec.id} className="mb-4">
            <h4 className="font-medium text-sm border-b pb-1 mb-2">{sec.title}</h4>
            <dl className="space-y-2">
              {sec.fields.map((f) => {
                const v = answers[f.field_key];
                if (f.type === 'file') {
                  const arr = Array.isArray(v) ? v : [];
                  return (
                    <div key={f.id} className="grid grid-cols-3 gap-2 text-sm">
                      <dt className="text-muted-foreground">{f.label}</dt>
                      <dd className="col-span-2">{arr.length > 0 ? `${arr.length} arquivo(s)` : <span className="text-muted-foreground italic">não enviado</span>}</dd>
                    </div>
                  );
                }
                let display: React.ReactNode = '';
                if (f.type === 'work_schedule' && v && typeof v === 'object' && (v as any).dias) {
                  const ws = v as any;
                  const lines = ws.dias
                    .filter((d: any) => d.ativo && (d.marcacoes || []).some((m: string) => m))
                    .map((d: any) => `${d.dia}: ${(d.marcacoes || []).filter(Boolean).join(' - ')}`);
                  display = lines.length ? <span className="whitespace-pre-line">{lines.join('\n')}</span> : '';
                } else if (Array.isArray(v)) {
                  display = v.join(', ');
                } else if (v && typeof v === 'object') {
                  display = JSON.stringify(v);
                } else {
                  display = v ?? '';
                }
                return (
                  <div key={f.id} className="grid grid-cols-3 gap-2 text-sm">
                    <dt className="text-muted-foreground">{f.label}</dt>
                    <dd className="col-span-2">{display || <span className="text-muted-foreground italic">não informado</span>}</dd>
                  </div>
                );
              })}
            </dl>
          </div>
        ))}
      </Card>

      <Card className="p-4">
        <h3 className="font-semibold mb-3">Anexos ({files.length})</h3>
        {files.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhum arquivo enviado.</p>
        ) : (
          <ul className="space-y-1 text-sm">
            {files.map((f) => (
              <li key={f.id} className="flex items-center justify-between border-b pb-1">
                <span className="truncate">{f.original_name}</span>
                <span className="text-xs text-muted-foreground">{f.field_key}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Dialog open={delOpen} onOpenChange={(o) => !busy && setDelOpen(o)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Excluir admissão</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            "{headerTitle}" será arquivada antes da exclusão. Responda os campos abaixo para confirmar.
          </p>
          <div className="space-y-3 pt-2">
            <div className="space-y-2">
              <Label>A admissão foi concluída? *</Label>
              <RadioGroup value={completed} onValueChange={(v) => setCompleted(v as any)}>
                <div className="flex items-center gap-2">
                  <RadioGroupItem id="adm-sim" value="sim" />
                  <Label htmlFor="adm-sim" className="font-normal">Sim</Label>
                </div>
                <div className="flex items-center gap-2">
                  <RadioGroupItem id="adm-nao" value="nao" />
                  <Label htmlFor="adm-nao" className="font-normal">Não</Label>
                </div>
              </RadioGroup>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="resp">Responsável pela admissão *</Label>
              <Input id="resp" value={responsible} onChange={(e) => setResponsible(e.target.value)} placeholder="Nome do responsável" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDelOpen(false)} disabled={busy}>Cancelar</Button>
            <Button onClick={confirmDelete} disabled={busy} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              {busy ? 'Arquivando...' : 'Arquivar e excluir'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default AdmissaoDetalhePage;