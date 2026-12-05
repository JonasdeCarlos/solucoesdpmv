import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { MOTIVOS_RESCISAO, type MotivoRescisao } from './motivos';

export interface MotivoRow {
  codigo: string; rotulo: string; subtitulo: string; motivo_extenso: string;
  aviso_previo: MotivoRescisao['avisoPrevio']; multa_fgts_percentual: number;
  declaracao: string | null; ativo: boolean; ordem: number;
}

export const paraMotivo = (m: MotivoRow): MotivoRescisao => ({
  codigo: m.codigo, rotulo: m.rotulo, subtitulo: m.subtitulo,
  motivoExtenso: m.motivo_extenso, avisoPrevio: m.aviso_previo,
  multaFgtsPercentual: Number(m.multa_fgts_percentual), declaracao: m.declaracao ?? undefined,
});

export function useMotivosRescisao(incluirInativos = false) {
  return useQuery({
    queryKey: ['motivos_rescisao', incluirInativos],
    queryFn: async () => {
      let q = (supabase as any).from('motivos_rescisao').select('*').order('ordem').order('rotulo');
      if (!incluirInativos) q = q.eq('ativo', true);
      const { data, error } = await q;
      if (error) throw error;
      return (data ?? []) as MotivoRow[];
    },
  });
}

/** Motivos ativos para o PDF; se o banco falhar, usa o catálogo do código. */
export function motivosAtivos(rows?: MotivoRow[]): MotivoRescisao[] {
  return rows && rows.length ? rows.map(paraMotivo) : MOTIVOS_RESCISAO;
}
