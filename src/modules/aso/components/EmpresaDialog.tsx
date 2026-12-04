import { useEffect, useState } from 'react';
import { Building2, Loader2, Search } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { ClienteAso } from '../types';
import { apenasDigitos, mascaraCnpj } from '../utils';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  empresa?: ClienteAso | null;
  onSaved: (empresa: ClienteAso) => void;
}

const vazia = (): Partial<ClienteAso> => ({ nome: '', nome_fantasia: '', cnpj: '', endereco: '', municipio: '', uf: '', cnae_principal: '', cnae_descricao: '' });

function formatCnae(value: string) {
  const digits = apenasDigitos(value).slice(0, 7);
  return digits.length === 7 ? `${digits.slice(0, 4)}-${digits.slice(4, 5)}/${digits.slice(5)}` : value;
}

export default function EmpresaDialog({ open, onOpenChange, empresa, onSaved }: Props) {
  const [draft, setDraft] = useState<Partial<ClienteAso>>(vazia);
  const [busy, setBusy] = useState<'cnpj' | 'save' | null>(null);

  useEffect(() => {
    if (open) setDraft(empresa ? { ...empresa } : vazia());
  }, [open, empresa]);

  const set = (field: keyof ClienteAso, value: string) => setDraft(d => ({ ...d, [field]: value }));

  const buscarCnpj = async () => {
    const cnpj = apenasDigitos(draft.cnpj || '');
    if (cnpj.length !== 14) return toast.error('Informe um CNPJ com 14 dígitos.');
    setBusy('cnpj');
    try {
      const response = await fetch(`https://brasilapi.com.br/api/cnpj/v1/${cnpj}`);
      const data = await response.json();
      if (!response.ok) throw new Error(data?.message || 'CNPJ não localizado na BrasilAPI.');
      const endereco = [data.logradouro, data.numero, data.complemento, data.bairro].filter(Boolean).join(', ');
      setDraft(d => ({
        ...d,
        nome: data.razao_social || d.nome,
        nome_fantasia: data.nome_fantasia || d.nome_fantasia,
        cnpj: mascaraCnpj(cnpj), endereco, municipio: data.municipio || '', uf: data.uf || '',
        cnae_principal: formatCnae(String(data.cnae_fiscal || '')), cnae_descricao: data.cnae_fiscal_descricao || '',
      }));
      toast.success('Dados do CNPJ preenchidos. Revise antes de salvar.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível consultar o CNPJ.');
    } finally { setBusy(null); }
  };

  const salvar = async () => {
    if (!draft.nome?.trim()) return toast.error('Informe a razão social.');
    if (apenasDigitos(draft.cnpj || '').length !== 14) return toast.error('Informe um CNPJ válido com 14 dígitos.');
    setBusy('save');
    const row = {
      nome: draft.nome.trim(), nome_fantasia: draft.nome_fantasia || '', cnpj: apenasDigitos(draft.cnpj || ''),
      endereco: draft.endereco || '', municipio: draft.municipio || '', uf: (draft.uf || '').toUpperCase().slice(0, 2),
      cnae_principal: draft.cnae_principal || '', cnae_descricao: draft.cnae_descricao || '', tipo: 'PJ',
    };
    const query = empresa?.id
      ? supabase.from('clientes').update(row).eq('id', empresa.id)
      : supabase.from('clientes').insert(row);
    const { data, error } = await query.select('id,nome,nome_fantasia,cnpj,endereco,municipio,uf,cnae_principal,cnae_descricao').single();
    setBusy(null);
    if (error) return toast.error(`Não foi possível salvar a empresa: ${error.message}`);
    onSaved(data as ClienteAso);
    onOpenChange(false);
    toast.success('Empresa salva e selecionada.');
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Building2 className="h-5 w-5" />{empresa ? 'Completar cadastro da empresa' : 'Cadastrar empresa'}</DialogTitle>
          <DialogDescription>Consulte o CNPJ e revise os dados usados no encaminhamento.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2 md:col-span-2">
            <Label htmlFor="aso-cnpj">CNPJ *</Label>
            <div className="flex gap-2">
              <Input id="aso-cnpj" value={mascaraCnpj(draft.cnpj || '')} onChange={e => set('cnpj', e.target.value)} placeholder="00.000.000/0000-00" />
              <Button type="button" variant="outline" onClick={buscarCnpj} disabled={busy !== null}>
                {busy === 'cnpj' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />} Buscar
              </Button>
            </div>
          </div>
          <div className="space-y-2 md:col-span-2"><Label htmlFor="aso-razao">Razão social *</Label><Input id="aso-razao" value={draft.nome || ''} onChange={e => set('nome', e.target.value)} /></div>
          <div className="space-y-2 md:col-span-2"><Label htmlFor="aso-fantasia">Nome fantasia</Label><Input id="aso-fantasia" value={draft.nome_fantasia || ''} onChange={e => set('nome_fantasia', e.target.value)} /></div>
          <div className="space-y-2 md:col-span-2"><Label htmlFor="aso-endereco">Endereço</Label><Input id="aso-endereco" value={draft.endereco || ''} onChange={e => set('endereco', e.target.value)} placeholder="Rua, número e bairro" /></div>
          <div className="space-y-2"><Label htmlFor="aso-municipio">Município</Label><Input id="aso-municipio" value={draft.municipio || ''} onChange={e => set('municipio', e.target.value)} /></div>
          <div className="space-y-2"><Label htmlFor="aso-uf">UF</Label><Input id="aso-uf" maxLength={2} value={draft.uf || ''} onChange={e => set('uf', e.target.value.toUpperCase())} /></div>
          <div className="space-y-2"><Label htmlFor="aso-cnae">CNAE principal</Label><Input id="aso-cnae" value={draft.cnae_principal || ''} onChange={e => set('cnae_principal', formatCnae(e.target.value))} placeholder="0000-0/00" /></div>
          <div className="space-y-2 md:col-span-2"><Label htmlFor="aso-cnae-desc">Descrição do CNAE</Label><Input id="aso-cnae-desc" value={draft.cnae_descricao || ''} onChange={e => set('cnae_descricao', e.target.value)} /></div>
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button onClick={salvar} disabled={busy !== null}>{busy === 'save' && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Salvar empresa</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
