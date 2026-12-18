import { supabase } from '@/integrations/supabase/client';
import type { PontoState, PontoDiaCalculado } from '@/types/ponto';
import { calcularResumo } from '@/utils/pontoCalculations';

export interface PontoSnapshot extends PontoState {
  diasCalculados: PontoDiaCalculado[];
  resumo: ReturnType<typeof calcularResumo>;
}

export interface PontoCalculoSalvo {
  id: string;
  created_by: string;
  autor_email: string;
  empresa_nome: string;
  empregado_nome: string;
  competencia: string;
  snapshot: PontoSnapshot;
  updated_at: string;
}

export function idParaAtualizar(registro: PontoCalculoSalvo | null, userId: string) {
  return registro?.created_by === userId ? registro.id : undefined;
}

export async function listarPontoCalculos() {
  const registros: PontoCalculoSalvo[] = [];
  for (let inicio = 0; ; inicio += 1000) {
    const { data, error } = await supabase.from('ponto_calculos')
      .select('*').order('updated_at', { ascending: false }).order('id')
      .range(inicio, inicio + 999);
    if (error) throw error;
    registros.push(...data as unknown as PontoCalculoSalvo[]);
    if (data.length < 1000) return registros;
  }
}

export async function salvarPontoCalculo(snapshot: PontoSnapshot, registro: PontoCalculoSalvo | null) {
  if (!snapshot.identificacao.empresaNome.trim() || !snapshot.identificacao.empregadoNome.trim()) {
    throw new Error('Preencha o nome da empresa e do empregado antes de salvar.');
  }
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) throw new Error('Entre na sua conta para salvar o cálculo.');
  const row = {
    created_by: user.id,
    autor_email: user.email || '',
    empresa_nome: snapshot.identificacao.empresaNome.trim(),
    empregado_nome: snapshot.identificacao.empregadoNome.trim(),
    competencia: snapshot.identificacao.mesAno,
    snapshot: JSON.parse(JSON.stringify(snapshot)),
  };
  const id = idParaAtualizar(registro, user.id);
  const query = id
    ? supabase.from('ponto_calculos').update(row).eq('id', id).eq('created_by', user.id)
    : supabase.from('ponto_calculos').insert(row);
  const { data, error } = await query.select('*').single();
  if (error) throw error;
  return data as unknown as PontoCalculoSalvo;
}