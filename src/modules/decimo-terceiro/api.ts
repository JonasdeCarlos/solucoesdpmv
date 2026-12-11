import { supabase } from '@/integrations/supabase/client';
import type { Json } from '@/integrations/supabase/types';
import type { FormSchema } from '@/utils/admissao/formSchema';
import { parseCurrencyToNumber } from '@/utils/formatters';
import type { Entrada13, Recibo13Salvo, Resultado13 } from './types';
import type { TabelasLegais } from '@/modules/liquido-bruto/engine';
import { chaveFuncionario } from './engine';

export async function listarRecibos13(): Promise<Recibo13Salvo[]> {
  const registros: Recibo13Salvo[] = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await supabase.from('decimo_terceiro_recibos').select('*').order('created_at', { ascending: false }).order('id').range(offset, offset + 999);
    if (error) throw error;
    registros.push(...(data || []) as unknown as Recibo13Salvo[]);
    if ((data?.length || 0) < 1000) return registros;
  }
}
export async function salvarRecibo13(p: Entrada13, r: Resultado13, t: TabelasLegais, id?: string | null) {
  if (r.erros.length) throw new Error(r.erros.join(' '));
  const { data: auth, error: authError } = await supabase.auth.getUser();
  if (authError || !auth.user) throw new Error('Entre novamente para salvar o recibo.');
  const row = { empresa_id: p.empresaId || null, funcionario_chave: chaveFuncionario(p), funcionario_nome: p.nome, ano: p.ano, tipo: p.tipo, entradas: p as unknown as Json, resultado: r as unknown as Json, tabelas: t as unknown as Json };
  const query = id ? supabase.from('decimo_terceiro_recibos').update(row).eq('id', id) : supabase.from('decimo_terceiro_recibos').insert({ ...row, created_by: auth.user.id });
  const { data, error } = await query.select().single();
  if (error) throw error;
  return data as unknown as Recibo13Salvo;
}
export async function excluirRecibo13(id: string) {
  const { error } = await supabase.from('decimo_terceiro_recibos').delete().eq('id', id);
  if (error) throw error;
}
const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export interface Cadastro13 { id: string; nome: string; cpf: string; cargo: string; admissao: string; salario: number; dependentes: number }
export function dadosAdmissao(schema: FormSchema, answers: Record<string, unknown>, fallback: string): Omit<Cadastro13, 'id'> {
  const fields = (schema?.sections || []).flatMap(s => s.fields || []);
  const ler = (re: RegExp): unknown => {
    const campo = fields.find(f => re.test(norm(`${f.label} ${f.field_key}`)));
    return campo ? answers[campo.field_key] ?? answers[campo.id] : undefined;
  };
  const texto = (v: unknown) => typeof v === 'string' || typeof v === 'number' ? String(v) : '';
  const adm = texto(ler(/admissao|data.*inicio.*contrato/));
  const data = /^\d{2}\/\d{2}\/\d{4}$/.test(adm) ? adm.split('/').reverse().join('-') : adm.slice(0, 10);
  const salario = ler(/salario|remuneracao/);
  const dependentes = ler(/dependentes.*(ir|renda)|numero.*dependentes|quantidade.*dependentes|n.*dependentes/);
  return { nome: texto(ler(/nome completo|nome.*(empregado|funcionario|colaborador|trabalhador)/)) || fallback, cpf: texto(ler(/\bcpf\b/)), cargo: texto(ler(/cargo|funcao/)), admissao: data, salario: typeof salario === 'number' ? salario : parseCurrencyToNumber(texto(salario)), dependentes: Array.isArray(dependentes) ? dependentes.length : Number(dependentes) || 0 };
}
export async function listarAdmissoes13(empresaNome: string, empresaDoc: string): Promise<Cadastro13[]> {
  const out: Cadastro13[] = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await supabase.from('admission_requests').select('id,employee_name,company_name,company_cnpj,answers,draft_answers,template_schema_snapshot,status').neq('status', 'cancelado').order('updated_at', { ascending: false }).order('id').range(offset, offset + 999);
    if (error) throw error;
    for (const r of data || []) {
      const doc = empresaDoc.replace(/\D/g, '');
      if (doc ? r.company_cnpj.replace(/\D/g, '') !== doc : norm(r.company_name) !== norm(empresaNome)) continue;
      const answers = r.status === 'rascunho' ? r.draft_answers : r.answers;
      out.push({ id: r.id, ...dadosAdmissao(r.template_schema_snapshot as unknown as FormSchema, (answers || {}) as Record<string, unknown>, r.employee_name) });
    }
    if ((data?.length || 0) < 1000) return out;
  }
}