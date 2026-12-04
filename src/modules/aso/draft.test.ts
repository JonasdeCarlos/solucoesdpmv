// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { carregarRascunhoAso, limparRascunhoAso, salvarRascunhoAso } from './draft';
import type { AsoSolicitacao } from './types';

const draft: AsoSolicitacao = {
  id: '11111111-1111-1111-1111-111111111111',
  client_id: '22222222-2222-2222-2222-222222222222',
  tipo_exame: 'ADMISSIONAL',
  trabalhador_nome: 'Maria da Silva',
  trabalhador_nascimento: '2009-01-20',
  trabalhador_cpf: '52998224725',
  cargo_nome: 'Auxiliar administrativo',
  cbo: '',
  empresa_snapshot: { razao_social: 'Empresa Teste', cnpj: '', endereco: '' },
  data_emissao: '2026-12-04',
  local_emissao: 'Monte Verde',
  status: 'RASCUNHO',
};

function memoria() {
  const valores = new Map<string, string>();
  return {
    getItem: (key: string) => valores.get(key) ?? null,
    setItem: (key: string, value: string) => { valores.set(key, value); },
    removeItem: (key: string) => { valores.delete(key); },
  };
}

describe('rascunho da solicitação de ASO', () => {
  it('mantém os dados preenchidos por usuário até a emissão limpar o rascunho', () => {
    const storage = memoria();
    salvarRascunhoAso(storage, 'usuario-a', {
      draft, step: 2, confianca: { nome: 'alta' }, avisoDocumento: '', cargoLivre: true, salvarCargo: false, validacao: 'PENDENTE',
    });

    expect(carregarRascunhoAso(storage, 'usuario-a')?.draft).toMatchObject({
      trabalhador_nome: 'Maria da Silva', trabalhador_nascimento: '2009-01-20',
    });
    expect(carregarRascunhoAso(storage, 'usuario-a')?.step).toBe(2);
    expect(carregarRascunhoAso(storage, 'usuario-b')).toBeNull();

    limparRascunhoAso(storage, 'usuario-a');
    expect(carregarRascunhoAso(storage, 'usuario-a')).toBeNull();
  });
});
