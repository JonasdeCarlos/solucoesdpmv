import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, ArrowLeft, ArrowRight, Check, CheckCircle2, FileText, Loader2, Plus, Search, Sparkles, Upload, UserRound, XCircle } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { cn } from '@/lib/utils';
import type { AsoSolicitacao, CargoAso, ClienteAso, ExtracaoAso, SugestaoCbo, TipoExame, ValidacaoCbo } from '../types';
import { apenasDigitos, calcularIdade, cargoCompativelComCbo, cpfValido, dataParaInput, extensaoSegura, fileToDataUrl, mascaraCbo, mascaraCpf, nomeArquivoAso, TIPO_EXAME_LABEL } from '../utils';
import AsoDocumento from './AsoDocumento';
import EmpresaDialog from './EmpresaDialog';
import { baixarBlob, gerarAsoPdf } from '../pdf';
import { carregarRascunhoAso, limparRascunhoAso, salvarRascunhoAso } from '../draft';
const hoje = () => new Date().toISOString().slice(0, 10);
const novoDraft = (): AsoSolicitacao => ({
  id: crypto.randomUUID(), client_id: '', tipo_exame: 'ADMISSIONAL', trabalhador_nome: '', trabalhador_nascimento: '',
  trabalhador_rg: '', trabalhador_rg_orgao: '', trabalhador_cpf: '', cargo_id: null, cargo_nome: '', cbo: '',
  cbo_titulo_oficial: '', empresa_snapshot: { razao_social: '', cnpj: '', endereco: '' }, data_emissao: hoje(),
  local_emissao: 'Monte Verde', status: 'RASCUNHO',
});

function snapshot(empresa?: ClienteAso, dataExame?: string | null) {
  return empresa ? {
    data_exame: dataExame || null,
    razao_social: empresa.nome, nome_fantasia: empresa.nome_fantasia || '', cnpj: apenasDigitos(empresa.cnpj || ''),
    endereco: empresa.endereco || '', municipio: empresa.municipio || '', uf: empresa.uf || '',
    cnae_principal: empresa.cnae_principal || '', cnae_descricao: empresa.cnae_descricao || '',
  } : { razao_social: '', cnpj: '', endereco: '', data_exame: dataExame || null };
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  clientes: ClienteAso[];
  onClienteSalva: (empresa: ClienteAso) => void;
  initial?: AsoSolicitacao | null;
  logoUrl: string;
  onEmitted: () => void;
}

export default function NovaSolicitacaoDialog({ open, onOpenChange, clientes, onClienteSalva, initial, logoUrl, onEmitted }: Props) {
  const { user } = useAuth();
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<AsoSolicitacao>(novoDraft);
  const [files, setFiles] = useState<File[]>([]);
  const [cargos, setCargos] = useState<CargoAso[]>([]);
  const [confianca, setConfianca] = useState<ExtracaoAso['confianca']>({});
  const [avisoDocumento, setAvisoDocumento] = useState('');
  const [rascunhoRestaurado, setRascunhoRestaurado] = useState(false);
  const [busy, setBusy] = useState<'ocr' | 'cbo' | 'mte' | 'emitir' | null>(null);
  const [empresaOpen, setEmpresaOpen] = useState(false);
  const [empresaBusca, setEmpresaBusca] = useState('');
  const [empresaPopover, setEmpresaPopover] = useState(false);
  const [cargoPopover, setCargoPopover] = useState(false);
  const [cargoBusca, setCargoBusca] = useState('');
  const [cargoLivre, setCargoLivre] = useState(false);
  const [salvarCargo, setSalvarCargo] = useState(false);
  const [sugestoes, setSugestoes] = useState<SugestaoCbo[]>([]);
  const [sugestoesOpen, setSugestoesOpen] = useState(false);
  const [avisoMte, setAvisoMte] = useState('');
  const [validacao, setValidacao] = useState<ValidacaoCbo>('PENDENTE');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [conferido, setConferido] = useState(false);
  const pdfRef = useRef<HTMLDivElement>(null);
  const emitidoRef = useRef(false);
  const empresa = useMemo(() => clientes.find(c => c.id === draft.client_id), [clientes, draft.client_id]);
  const idade = calcularIdade(draft.trabalhador_nascimento, new Date(`${draft.data_emissao}T12:00:00`));
  const cboFinal = apenasDigitos(draft.cbo).length === 6 ? draft.cbo : '';
  const empresaSnapshotAtual = empresa ? snapshot(empresa, draft.empresa_snapshot.data_exame) : draft.empresa_snapshot;

  useEffect(() => {
    if (!open) return;
    emitidoRef.current = false;
    const cached = !initial && user?.id ? carregarRascunhoAso(window.localStorage, user.id) : null;
    const original = initial
      ? { ...initial, id: crypto.randomUUID(), status: 'RASCUNHO' as const, pdf_path: null, documento_path: null }
      : cached?.draft || novoDraft();
    const base = { ...original, trabalhador_nascimento: dataParaInput(original.trabalhador_nascimento) || '' };
    setDraft(base);
    setStep(initial ? 0 : cached?.step || 0);
    setFiles(current => initial || !cached ? [] : current);
    setConfianca(cached?.confianca || {});
    setAvisoDocumento(cached?.avisoDocumento || '');
    setValidacao(cached?.validacao || (base.cbo_titulo_oficial ? 'VALIDADO' : 'PENDENTE'));
    setCargoLivre(cached?.cargoLivre ?? (!base.cargo_id && !!base.cargo_nome));
    setSalvarCargo(cached?.salvarCargo || false);
    setSugestoes([]);
    setConferido(false);
    setRascunhoRestaurado(Boolean(cached && (cached.draft.trabalhador_nome || cached.draft.ia_extracao)));
  }, [open, initial, user?.id]);

  useEffect(() => {
    if (!open || !user?.id || emitidoRef.current) return;
    salvarRascunhoAso(window.localStorage, user.id, { draft, step, confianca, avisoDocumento, cargoLivre, salvarCargo, validacao });
  }, [open, user?.id, draft, step, confianca, avisoDocumento, cargoLivre, salvarCargo, validacao]);

  useEffect(() => {
    if (!draft.client_id) { setCargos([]); return; }
    supabase.from('cargos').select('id,client_id,nome,cbo').eq('client_id', draft.client_id).order('nome')
      .then(({ data, error }) => { if (!error) setCargos((data || []) as CargoAso[]); });
  }, [draft.client_id]);

  const set = <K extends keyof AsoSolicitacao>(key: K, value: AsoSolicitacao[K]) => setDraft(d => ({ ...d, [key]: value }));
  const setDocumento = (key: 'trabalhador_nome' | 'trabalhador_nascimento' | 'trabalhador_rg' | 'trabalhador_rg_orgao' | 'trabalhador_cpf', value: string) => {
    set(key, value); setConfianca(c => ({ ...c, [key.replace('trabalhador_', '')]: 'alta' }));
  };
  const escolherEmpresa = (c: ClienteAso) => {
    setDraft(d => ({ ...d, client_id: c.id, cargo_id: null, cargo_nome: '', cbo: '', cbo_titulo_oficial: '', empresa_snapshot: snapshot(c, d.empresa_snapshot.data_exame) }));
    setValidacao('PENDENTE'); setEmpresaPopover(false);
  };
  const empresaSalva = (c: ClienteAso) => { onClienteSalva(c); escolherEmpresa(c); };

  const lerDocumento = async (selecionados: File[]) => {
    setBusy('ocr');
    try {
      const arquivos = await Promise.all(selecionados.map(async file => ({ dataUrl: await fileToDataUrl(file) })));
      const { data, error } = await supabase.functions.invoke('aso-extrair-documento', { body: { arquivos, client_id: draft.client_id } });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      const result = data as ExtracaoAso;
      setDraft(d => ({ ...d,
        trabalhador_nome: result.nome || d.trabalhador_nome,
        trabalhador_nascimento: result.data_nascimento ? dataParaInput(result.data_nascimento) : d.trabalhador_nascimento,
        trabalhador_rg: result.rg || '', trabalhador_rg_orgao: result.rg_orgao || '', trabalhador_cpf: result.cpf || d.trabalhador_cpf,
        ia_extracao: result.ia_extracao || result as unknown as Record<string, unknown>,
      }));
      setConfianca(result.confianca || {}); setAvisoDocumento(result.aviso || '');
      if (result.cpf && !result.cpf_valido) toast.warning('O CPF lido não passou na validação. Confira os números.');
      toast.success('Leitura concluída. Revise os campos antes de continuar.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível ler o documento. Preencha manualmente.');
    } finally { setBusy(null); }
  };

  const adicionarArquivos = async (lista: FileList | File[]) => {
    const novos = Array.from(lista);
    if (novos.some(f => !['application/pdf', 'image/jpeg', 'image/png'].includes(f.type))) return toast.error('Use somente PDF, JPG ou PNG.');
    if (novos.some(f => f.size > 8 * 1024 * 1024)) return toast.error('Cada arquivo deve ter no máximo 8 MB.');
    const selecionados = [...files, ...novos].slice(0, 2);
    setFiles(selecionados);
    await lerDocumento(selecionados);
  };

  const escolherCargo = (cargo: CargoAso) => {
    setDraft(d => ({ ...d, cargo_id: cargo.id, cargo_nome: cargo.nome, cbo: mascaraCbo(cargo.cbo || ''), cbo_titulo_oficial: '' }));
    setCargoLivre(false); setCargoPopover(false); setValidacao('PENDENTE');
  };

  const alterarCbo = (value: string) => {
    setDraft(d => ({ ...d, cbo: mascaraCbo(value), cbo_titulo_oficial: '' })); setValidacao('PENDENTE');
  };

  const validarCbo = async (): Promise<ValidacaoCbo> => {
    const cbo = apenasDigitos(draft.cbo);
    if (cbo.length !== 6) { setValidacao('PENDENTE'); return 'PENDENTE'; }
    setBusy('mte');
    try {
      const { data, error } = await supabase.functions.invoke('cargo-cbo-mte', { body: { cbo, nome: draft.cargo_nome } });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      const titulo = String(data?.titulo_oficial || '');
      setDraft(d => ({ ...d, cbo_titulo_oficial: titulo }));
      const estado: ValidacaoCbo = !titulo ? 'NAO_ENCONTRADO' : cargoCompativelComCbo(draft.cargo_nome, titulo) ? 'VALIDADO' : 'ATENCAO';
      setValidacao(estado); return estado;
    } catch {
      setValidacao('INDISPONIVEL'); return 'INDISPONIVEL';
    } finally { setBusy(null); }
  };

  const sugerirCbo = async () => {
    if (!draft.cargo_nome.trim()) return toast.error('Informe o cargo antes de sugerir o CBO.');
    setBusy('cbo');
    try {
      const { data, error } = await supabase.functions.invoke('cbo-sugerir', { body: { cargo_nome: draft.cargo_nome, client_id: draft.client_id } });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      setSugestoes(data?.sugestoes || []); setAvisoMte(data?.aviso || ''); setSugestoesOpen(true);
      if (!data?.sugestoes?.length) toast.info('Nenhum candidato foi confirmado. Digite o CBO e confira no MTE.');
    } catch (error) { toast.error(error instanceof Error ? error.message : 'Não foi possível sugerir o CBO.'); }
    finally { setBusy(null); }
  };

  const proximo = () => {
    if (step === 0 && !draft.client_id) return toast.error('Selecione ou cadastre a empresa.');
    if (step === 1) {
      if (!draft.trabalhador_nome.trim()) return toast.error('Informe o nome do trabalhador.');
      if (!cpfValido(draft.trabalhador_cpf)) return toast.error('Informe um CPF válido.');
    }
    if (step === 2) {
      if (!draft.cargo_nome.trim()) return toast.error('Informe o cargo.');
    }
    setStep(s => Math.min(3, s + 1));
  };

  const abrirConfirmacao = async () => {
    setConferido(false);
    await validarCbo();
    setConfirmOpen(true);
  };

  const emitir = async () => {
    if (!conferido || (cboFinal && (validacao === 'NAO_ENCONTRADO' || validacao === 'PENDENTE'))) return;
    const nascimento = dataParaInput(draft.trabalhador_nascimento);
    if (draft.trabalhador_nascimento && !nascimento) return toast.error('Confira a data de nascimento antes de emitir.');
    setBusy('emitir');
    let id = draft.id || crypto.randomUUID();
    try {
      if (!pdfRef.current) throw new Error('A prévia do documento não está disponível.');
      let cargoId = draft.cargo_id;
      if (salvarCargo && !cargoId) {
        const { data, error } = await supabase.from('cargos').insert({ client_id: draft.client_id, nome: draft.cargo_nome.trim(), cbo: cboFinal || null }).select('id').single();
        if (error) throw new Error(`Não foi possível salvar o cargo: ${error.message}`);
        cargoId = data.id;
      }
      const final: AsoSolicitacao = { ...draft, id, cargo_id: cargoId, trabalhador_nascimento: nascimento || null,
        trabalhador_cpf: apenasDigitos(draft.trabalhador_cpf), created_by: undefined,
        empresa_snapshot: empresaSnapshotAtual, status: 'EMITIDO', cbo: cboFinal,
        cbo_titulo_oficial: cboFinal ? draft.cbo_titulo_oficial : '', cbo_validacao: !cboFinal ? null : validacao === 'INDISPONIVEL' ? 'CONFIRMADO_USUARIO' : 'VALIDADO_MTE' };
      const pdf = await gerarAsoPdf(pdfRef.current);
      const pdfPath = `${final.client_id}/${id}/encaminhamento.pdf`;
      const row = { ...final, pdf_path: pdfPath, documento_path: null, updated_at: undefined, created_at: undefined };
      const { error } = await supabase.from('aso_solicitacoes').upsert(row as any);
      if (error) throw new Error(`Não foi possível salvar a solicitação: ${error.message}`);
      const upload = await supabase.storage.from('aso-documentos').upload(pdfPath, pdf, { contentType: 'application/pdf', upsert: true });
      if (upload.error) {
        await supabase.from('aso_solicitacoes').update({ status: 'RASCUNHO', pdf_path: null }).eq('id', id);
        throw new Error(`O PDF não pôde ser guardado: ${upload.error.message}`);
      }
      let falhaAnexo = false;
      if (files.length) {
        const paths: string[] = [];
        for (const [index, file] of files.entries()) {
          const path = `${final.client_id}/${id}/${index === 0 ? 'documento' : 'documento-verso'}.${extensaoSegura(file)}`;
          const result = await supabase.storage.from('aso-documentos').upload(path, file, { contentType: file.type, upsert: true });
          if (result.error) { falhaAnexo = true; continue; }
          paths.push(path);
        }
        if (paths.length) await supabase.from('aso_solicitacoes').update({ documento_path: paths[0] }).eq('id', id);
      }
      if (falhaAnexo) toast.warning('O encaminhamento foi emitido, mas um documento de identificação não pôde ser anexado.');
      baixarBlob(pdf, nomeArquivoAso(final.tipo_exame, final.trabalhador_nome));
      toast.success('Encaminhamento emitido, salvo e baixado.');
      emitidoRef.current = true;
      if (user?.id) limparRascunhoAso(window.localStorage, user.id);
      setFiles([]); setRascunhoRestaurado(false);
      setConfirmOpen(false); onOpenChange(false); onEmitted();
    } catch (error) { toast.error(error instanceof Error ? error.message : 'Não foi possível emitir o encaminhamento.'); }
    finally { setBusy(null); }
  };

  const campoConfianca = (campo: string) => confianca[campo] === 'baixa' ? 'border-warning' : '';
  const dicaConfianca = (campo: string) => confianca[campo] === 'baixa' ? <p className="text-xs text-warning">Confira este campo</p> : null;
  const tipos = Object.entries(TIPO_EXAME_LABEL) as [TipoExame, string][];

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-6xl max-h-[94vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Nova solicitação de ASO</DialogTitle>
            <DialogDescription>Etapa {step + 1} de 4 · {['Empresa', 'Documento do trabalhador', 'Cargo e CBO', 'Revisão e emissão'][step]}</DialogDescription>
          </DialogHeader>
          <div className="flex gap-2" aria-label="Etapas">{[0, 1, 2, 3].map(i => <div key={i} className={cn('h-1.5 flex-1 rounded-full', i <= step ? 'bg-primary' : 'bg-muted')} />)}</div>

          {step === 0 && <div className="space-y-4">
            <Label>Empresa *</Label>
            <Popover open={empresaPopover} onOpenChange={setEmpresaPopover}>
              <PopoverTrigger asChild><Button variant="outline" className="w-full justify-between">{empresa ? `${empresa.nome} · ${empresa.cnpj || ''}` : 'Buscar por razão social, nome fantasia ou CNPJ'}<Search className="h-4 w-4" /></Button></PopoverTrigger>
              <PopoverContent className="w-[560px] p-0" align="start">
                <Command><CommandInput value={empresaBusca} onValueChange={setEmpresaBusca} placeholder="Digite para pesquisar..." /><CommandList>
                  <CommandEmpty>Nenhuma empresa encontrada.</CommandEmpty>
                  <CommandGroup>{clientes.map(c => <CommandItem key={c.id} value={`${c.nome} ${c.nome_fantasia || ''} ${c.cnpj || ''}`} onSelect={() => escolherEmpresa(c)}>{c.nome}<span className="ml-auto text-xs text-muted-foreground">{c.cnpj}</span></CommandItem>)}</CommandGroup>
                </CommandList></Command>
              </PopoverContent>
            </Popover>
            <Button variant="link" className="px-0" onClick={() => setEmpresaOpen(true)}><Plus className="mr-1 h-4 w-4" /> Cadastrar empresa</Button>
            {empresa && (!empresa.cnae_principal || !empresa.endereco) && <Alert className="border-warning bg-warning/10"><AlertTriangle className="h-4 w-4" /><AlertTitle>Cadastro incompleto</AlertTitle><AlertDescription>Complete o endereço e o CNAE para o documento sair correto.<Button className="ml-3" size="sm" variant="outline" onClick={() => setEmpresaOpen(true)}>Completar cadastro</Button></AlertDescription></Alert>}
          </div>}

          {step === 1 && <div className="space-y-5">
            <div onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); void adicionarArquivos(e.dataTransfer.files); }} className="rounded-lg border border-dashed p-6 text-center">
              <Upload className="mx-auto mb-2 h-7 w-7 text-primary" />
              <p className="font-medium">Arraste o documento ou escolha os arquivos</p>
              <p className="text-sm text-muted-foreground">RG, CIN, CNH ou CTPS · PDF, JPG ou PNG · até 2 arquivos de 8 MB</p>
              <Input className="mx-auto mt-3 max-w-sm" type="file" accept="application/pdf,image/jpeg,image/png" multiple disabled={busy === 'ocr' || files.length >= 2} onChange={e => e.target.files && void adicionarArquivos(e.target.files)} />
              {files.length > 0 && <div className="mt-2 text-xs text-muted-foreground">{files.map(f => f.name).join(' · ')}</div>}
            </div>
            {rascunhoRestaurado && <Alert><CheckCircle2 className="h-4 w-4 text-primary" /><AlertTitle>Dados restaurados</AlertTitle><AlertDescription>A leitura continua preenchida até a emissão; não é necessário usar a IA novamente. Após recarregar a página, anexe o arquivo somente se quiser guardá-lo com a solicitação.</AlertDescription></Alert>}
            {busy === 'ocr' && <Alert><Loader2 className="h-4 w-4 animate-spin" /><AlertTitle>Lendo documento…</AlertTitle><AlertDescription>A IA está conferindo os dados impressos.</AlertDescription></Alert>}
            {avisoDocumento && <Alert className="border-warning bg-warning/10"><AlertTriangle className="h-4 w-4" /><AlertDescription>{avisoDocumento}</AlertDescription></Alert>}
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2 md:col-span-2"><Label htmlFor="aso-nome">Nome civil completo *</Label><Input id="aso-nome" className={campoConfianca('nome')} value={draft.trabalhador_nome} onChange={e => setDocumento('trabalhador_nome', e.target.value)} />{dicaConfianca('nome')}</div>
              <div className="space-y-2"><Label htmlFor="aso-nascimento">Data de nascimento</Label><Input id="aso-nascimento" type="date" className={campoConfianca('data_nascimento')} value={dataParaInput(draft.trabalhador_nascimento)} onChange={e => setDocumento('trabalhador_nascimento', e.target.value)} />{dicaConfianca('data_nascimento')}{idade !== null && <p className="text-xs text-muted-foreground">{idade} anos na data de emissão</p>}</div>
              <div className="space-y-2"><Label htmlFor="aso-cpf">CPF *</Label><Input id="aso-cpf" className={campoConfianca('cpf')} value={mascaraCpf(draft.trabalhador_cpf)} onChange={e => setDocumento('trabalhador_cpf', e.target.value)} />{dicaConfianca('cpf')}{draft.trabalhador_cpf && !cpfValido(draft.trabalhador_cpf) && <p className="text-xs text-destructive">CPF inválido</p>}</div>
              <div className="space-y-2"><Label htmlFor="aso-rg">RG</Label><Input id="aso-rg" className={campoConfianca('rg')} value={draft.trabalhador_rg || ''} onChange={e => setDocumento('trabalhador_rg', e.target.value)} />{dicaConfianca('rg')}</div>
              <div className="space-y-2"><Label htmlFor="aso-orgao">Órgão emissor/UF</Label><Input id="aso-orgao" className={campoConfianca('rg_orgao')} value={draft.trabalhador_rg_orgao || ''} onChange={e => setDocumento('trabalhador_rg_orgao', e.target.value)} placeholder="SSP/MG" />{dicaConfianca('rg_orgao')}</div>
            </div>
            {idade !== null && idade < 18 && <Alert className="border-warning bg-warning/10"><UserRound className="h-4 w-4" /><AlertTitle><Badge variant="secondary">Menor de idade</Badge></AlertTitle><AlertDescription>Trabalhador menor de 18 anos: vedado trabalho noturno, perigoso ou insalubre (CF, art. 7º, XXXIII; CLT, arts. 404 e 405). Informe a clínica.</AlertDescription></Alert>}
          </div>}

          {step === 2 && <div className="space-y-5">
            <div className="space-y-2"><Label>Cargo *</Label>
              <div className="flex gap-2">
                <Popover open={cargoPopover} onOpenChange={setCargoPopover}><PopoverTrigger asChild><Button variant="outline" className="flex-1 justify-between">{draft.cargo_nome || 'Selecionar cargo cadastrado'}<Search className="h-4 w-4" /></Button></PopoverTrigger>
                  <PopoverContent className="w-[480px] p-0" align="start"><Command><CommandInput value={cargoBusca} onValueChange={setCargoBusca} placeholder="Pesquisar cargo..." /><CommandList><CommandEmpty>Nenhum cargo cadastrado.</CommandEmpty><CommandGroup>{cargos.map(c => <CommandItem key={c.id} value={c.nome} onSelect={() => escolherCargo(c)}>{c.nome}<span className="ml-auto text-xs text-muted-foreground">{c.cbo}</span></CommandItem>)}</CommandGroup></CommandList></Command></PopoverContent>
                </Popover>
                <Button variant="outline" onClick={() => { setCargoLivre(true); set('cargo_id', null); }}>Cargo livre</Button>
              </div>
              {cargoLivre && <Input value={draft.cargo_nome} onChange={e => set('cargo_nome', e.target.value)} placeholder="Digite o cargo" />}
              {draft.cargo_id && <p className="text-xs text-muted-foreground">CBO vindo do cadastro de cargos; você ainda pode editá-lo.</p>}
              {cargoLivre && <div className="flex items-center gap-2"><Checkbox id="salvar-cargo" checked={salvarCargo} onCheckedChange={v => setSalvarCargo(v === true)} /><Label htmlFor="salvar-cargo">Salvar este cargo no cadastro da empresa</Label></div>}
            </div>
            <div className="space-y-2"><Label htmlFor="aso-cbo">CBO (opcional)</Label><div className="flex gap-2"><Input id="aso-cbo" value={draft.cbo} onChange={e => alterarCbo(e.target.value)} onBlur={() => void validarCbo()} placeholder="0000-00" /><Popover open={sugestoesOpen} onOpenChange={setSugestoesOpen}><PopoverTrigger asChild><Button variant="outline" onMouseDown={e => e.preventDefault()} onClick={() => void sugerirCbo()} disabled={busy !== null}>{busy === 'cbo' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />} Sugerir CBO</Button></PopoverTrigger><PopoverContent className="w-[480px]"><div className="space-y-2">{avisoMte && <p className="text-sm text-warning">{avisoMte}</p>}{sugestoes.map(s => <button type="button" key={s.cbo} className="w-full rounded-md border p-3 text-left hover:bg-accent" onClick={() => { alterarCbo(s.cbo); setDraft(d => ({ ...d, cbo: s.cbo, cbo_titulo_oficial: s.titulo_oficial })); setValidacao(s.validado_mte ? 'VALIDADO' : 'INDISPONIVEL'); setSugestoesOpen(false); }}><div className="flex items-center justify-between gap-2"><b>{s.cbo} · {s.titulo_oficial || s.titulo}</b><Badge variant={s.validado_mte ? 'default' : 'secondary'}>{s.validado_mte ? 'Confirmado no MTE' : 'Não confirmado'}</Badge></div><p className="mt-1 text-sm text-muted-foreground">{s.justificativa}</p></button>)}</div></PopoverContent></Popover></div>
              {busy === 'mte' && <p className="text-xs text-muted-foreground">Consultando o MTE…</p>}{draft.cbo_titulo_oficial && <p className="text-sm text-primary">{draft.cbo_titulo_oficial}</p>}{validacao === 'NAO_ENCONTRADO' && <p className="text-sm text-destructive">CBO não localizado no MTE. Confira o código.</p>}{validacao === 'INDISPONIVEL' && <p className="text-sm text-warning">Não foi possível confirmar no site do MTE.</p>}
              {!cboFinal && <p className="text-xs text-muted-foreground">Opcional: sem o CBO, o encaminhamento é emitido apenas com o cargo.</p>}
            </div>
            <div className="space-y-3"><Label>Tipo de exame *</Label><RadioGroup value={draft.tipo_exame} onValueChange={v => set('tipo_exame', v as TipoExame)} className="grid gap-2 md:grid-cols-2">{tipos.map(([value, label]) => <div key={value} className="flex items-center space-x-2 rounded-md border p-3"><RadioGroupItem value={value} id={`exame-${value}`} /><Label htmlFor={`exame-${value}`}>{label}</Label></div>)}</RadioGroup></div>
            <div className="space-y-2"><Label htmlFor="aso-data-exame">Data do exame (opcional)</Label><Input id="aso-data-exame" type="date" value={draft.empresa_snapshot.data_exame || ''} onChange={e => set('empresa_snapshot', { ...draft.empresa_snapshot, data_exame: e.target.value || null })} /></div>
          </div>}

          {step === 3 && <div className="grid gap-5 lg:grid-cols-[1fr_280px]">
            <div className="aso-preview"><AsoDocumento ref={pdfRef} solicitacao={{ ...draft, cbo: cboFinal, cbo_titulo_oficial: cboFinal ? draft.cbo_titulo_oficial : '', empresa_snapshot: empresaSnapshotAtual }} logoUrl={logoUrl} /></div>
            <div className="space-y-4"><h3 className="font-semibold">Resumo</h3><div className="text-sm"><p className="text-muted-foreground">Trabalhador</p><p className="font-medium">{draft.trabalhador_nome}</p></div><div className="text-sm"><p className="text-muted-foreground">Cargo{cboFinal ? ' e CBO' : ''}</p><p className="font-medium">{draft.cargo_nome}{cboFinal ? ` · ${cboFinal}` : ''}</p></div><div className="text-sm"><p className="text-muted-foreground">Exame</p><p className="font-medium">{TIPO_EXAME_LABEL[draft.tipo_exame]}</p></div><div className="space-y-2"><Label htmlFor="aso-local">Local de emissão</Label><Input id="aso-local" value={draft.local_emissao} onChange={e => set('local_emissao', e.target.value)} /></div><div className="space-y-2"><Label htmlFor="aso-data">Data de emissão</Label><Input id="aso-data" type="date" value={draft.data_emissao} onChange={e => set('data_emissao', e.target.value)} /></div><Alert><FileText className="h-4 w-4" /><AlertDescription>{cboFinal ? 'O CBO será validado novamente antes da emissão.' : 'Sem o CBO, o documento será emitido apenas com o cargo informado.'}</AlertDescription></Alert><Button className="w-full" onClick={() => void abrirConfirmacao()} disabled={busy !== null}>{busy === 'mte' ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Check className="mr-2 h-4 w-4" />}Emitir encaminhamento</Button></div>
          </div>}

          <DialogFooter className="flex-row justify-between sm:justify-between">
            <Button variant="outline" onClick={() => setStep(s => Math.max(0, s - 1))} disabled={step === 0 || busy === 'emitir'}><ArrowLeft className="mr-2 h-4 w-4" />Voltar</Button>
            {step < 3 ? <Button onClick={proximo} disabled={busy === 'ocr'}>Avançar<ArrowRight className="ml-2 h-4 w-4" /></Button> : <span />}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <EmpresaDialog open={empresaOpen} onOpenChange={setEmpresaOpen} empresa={empresa} onSaved={empresaSalva} />
      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}><DialogContent><DialogHeader><DialogTitle>Confirme o cargo{cboFinal ? ' e o CBO' : ''}</DialogTitle><DialogDescription>{draft.cargo_nome}{cboFinal ? ` · ${cboFinal}` : ''}{draft.cbo_titulo_oficial ? ` · ${draft.cbo_titulo_oficial}` : ''}</DialogDescription></DialogHeader>
        {cboFinal ? <>
        {validacao === 'VALIDADO' && <Alert><CheckCircle2 className="h-4 w-4 text-primary" /><AlertTitle>CBO confirmado no MTE</AlertTitle><AlertDescription>O título oficial é compatível com o cargo.</AlertDescription></Alert>}
        {validacao === 'ATENCAO' && <Alert className="border-warning bg-warning/10"><AlertTriangle className="h-4 w-4" /><AlertTitle>Atenção</AlertTitle><AlertDescription>O título oficial do CBO “{draft.cbo_titulo_oficial}” parece não corresponder ao cargo “{draft.cargo_nome}”. Confira as atividades efetivamente exercidas.</AlertDescription></Alert>}
        {validacao === 'NAO_ENCONTRADO' && <Alert variant="destructive"><XCircle className="h-4 w-4" /><AlertTitle>CBO não localizado no MTE</AlertTitle><AlertDescription>Confira o código antes de emitir.</AlertDescription></Alert>}
        {validacao === 'INDISPONIVEL' && <Alert className="border-warning bg-warning/10"><AlertTriangle className="h-4 w-4" /><AlertTitle>Confirmação manual necessária</AlertTitle><AlertDescription>Não foi possível confirmar no site do MTE. Você pode prosseguir após conferir o código.</AlertDescription></Alert>}
        <p className="text-sm">O CBO informado será utilizado no registro do empregado e no eSocial (S-2200). Confirme que ele corresponde às atividades efetivamente exercidas.</p>
        </> : <>
          <Alert className="border-warning bg-warning/10"><AlertTriangle className="h-4 w-4" /><AlertTitle>CBO não informado</AlertTitle><AlertDescription>O encaminhamento será emitido apenas com o cargo. Informe o CBO depois para o registro do empregado e o eSocial (S-2200).</AlertDescription></Alert>
          <p className="text-sm">Confirme que o cargo informado corresponde às atividades efetivamente exercidas.</p>
        </>}
        <div className="flex items-center gap-2"><Checkbox id="conferi-cbo" checked={conferido} onCheckedChange={v => setConferido(v === true)} /><Label htmlFor="conferi-cbo">Conferi o cargo{cboFinal ? ' e o CBO' : ''}</Label></div>
        <DialogFooter><Button variant="outline" onClick={() => setConfirmOpen(false)}>Voltar</Button><Button onClick={() => void emitir()} disabled={!conferido || busy !== null || (cboFinal && (validacao === 'NAO_ENCONTRADO' || validacao === 'PENDENTE'))}>{busy === 'emitir' && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Confirmar e emitir</Button></DialogFooter>
      </DialogContent></Dialog>
    </>
  );
}
