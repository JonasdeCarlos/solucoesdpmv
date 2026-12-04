export type TipoExame = 'ADMISSIONAL' | 'PERIODICO' | 'RETORNO_TRABALHO' | 'MUDANCA_RISCO' | 'DEMISSIONAL';
export type AsoStatus = 'RASCUNHO' | 'EMITIDO' | 'CANCELADO';
export type ValidacaoCbo = 'PENDENTE' | 'VALIDADO' | 'ATENCAO' | 'NAO_ENCONTRADO' | 'INDISPONIVEL';

export interface ClienteAso {
  id: string;
  nome: string;
  nome_fantasia?: string;
  cnpj?: string;
  endereco?: string;
  municipio?: string;
  uf?: string;
  cnae_principal?: string;
  cnae_descricao?: string;
}

export interface CargoAso {
  id: string;
  client_id: string;
  nome: string;
  cbo?: string;
}

export interface EmpresaSnapshot {
  data_exame?: string | null;
  razao_social: string;
  nome_fantasia?: string;
  cnpj: string;
  endereco: string;
  municipio?: string;
  uf?: string;
  cnae_principal?: string;
  cnae_descricao?: string;
}

export interface AsoSolicitacao {
  id: string;
  client_id: string;
  tipo_exame: TipoExame;
  trabalhador_nome: string;
  trabalhador_nascimento?: string | null;
  trabalhador_rg?: string | null;
  trabalhador_rg_orgao?: string | null;
  trabalhador_cpf: string;
  cargo_id?: string | null;
  cargo_nome: string;
  cbo: string;
  cbo_titulo_oficial?: string | null;
  cbo_validacao?: 'VALIDADO_MTE' | 'CONFIRMADO_USUARIO' | null;
  empresa_snapshot: EmpresaSnapshot;
  documento_path?: string | null;
  ia_extracao?: Record<string, unknown> | null;
  data_emissao: string;
  local_emissao: string;
  pdf_path?: string | null;
  status: AsoStatus;
  created_by?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface ExtracaoAso {
  nome: string;
  data_nascimento: string;
  rg: string;
  rg_orgao: string;
  cpf: string;
  tipo_documento: 'RG' | 'CIN' | 'CNH' | 'CTPS' | 'OUTRO';
  confianca: Record<string, 'alta' | 'media' | 'baixa'>;
  cpf_valido: boolean;
  aviso: string;
  ia_extracao?: Record<string, unknown>;
}

export interface SugestaoCbo {
  cbo: string;
  titulo: string;
  justificativa: string;
  titulo_oficial: string;
  validado_mte: boolean;
}
