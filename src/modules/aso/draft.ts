import type { AsoSolicitacao, ExtracaoAso, ValidacaoCbo } from './types';

const PREFIXO = 'monte-verde:aso:rascunho:';
const VALIDACOES: ValidacaoCbo[] = ['PENDENTE', 'VALIDADO', 'ATENCAO', 'NAO_ENCONTRADO', 'INDISPONIVEL'];

type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export interface RascunhoAso {
  version: 1;
  draft: AsoSolicitacao;
  step: number;
  confianca: ExtracaoAso['confianca'];
  avisoDocumento: string;
  cargoLivre: boolean;
  salvarCargo: boolean;
  validacao: ValidacaoCbo;
}

export type RascunhoAsoDados = Omit<RascunhoAso, 'version'>;

function chave(userId: string) {
  return `${PREFIXO}${userId}`;
}

export function carregarRascunhoAso(storage: StorageLike, userId: string): RascunhoAso | null {
  if (!userId) return null;
  try {
    const parsed = JSON.parse(storage.getItem(chave(userId)) || 'null');
    if (parsed?.version !== 1 || !parsed.draft?.id || !parsed.draft?.empresa_snapshot) return null;
    return {
      version: 1,
      draft: parsed.draft as AsoSolicitacao,
      step: Math.max(0, Math.min(3, Number.isInteger(parsed.step) ? parsed.step : 0)),
      confianca: parsed.confianca && typeof parsed.confianca === 'object' ? parsed.confianca : {},
      avisoDocumento: typeof parsed.avisoDocumento === 'string' ? parsed.avisoDocumento : '',
      cargoLivre: parsed.cargoLivre === true,
      salvarCargo: parsed.salvarCargo === true,
      validacao: VALIDACOES.includes(parsed.validacao) ? parsed.validacao : 'PENDENTE',
    };
  } catch {
    return null;
  }
}

export function salvarRascunhoAso(storage: StorageLike, userId: string, dados: RascunhoAsoDados) {
  if (!userId) return;
  try {
    storage.setItem(chave(userId), JSON.stringify({ version: 1, ...dados }));
  } catch {
    // O preenchimento na tela continua disponível se o navegador bloquear o armazenamento.
  }
}

export function limparRascunhoAso(storage: StorageLike, userId: string) {
  if (!userId) return;
  try {
    storage.removeItem(chave(userId));
  } catch {
    // Não impede a emissão caso o navegador bloqueie o armazenamento.
  }
}
