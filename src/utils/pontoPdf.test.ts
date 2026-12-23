import { describe, expect, it } from 'vitest';
import { createDefaultConfig, createDefaultIdentificacao, gerarDiasMes } from '@/types/ponto';
import { calcularDia, calcularResumo } from './pontoCalculations';
import { gerarPontoPdf } from './pontoPdf';

describe('PDF mensal do ponto em uma página', () => {
  for (const colunas of [4, 6] as const) {
    it(`mantém 31 dias, memória de todos os intervalos e assinaturas em uma página com ${colunas} marcações`, () => {
      const config = { ...createDefaultConfig(), colunasMarcacoes: colunas };
      const id = { ...createDefaultIdentificacao(), mesAno: '2026-12',
        empregadoNome: 'Empregado de teste', empresaNome: 'Empresa de teste hotelaria e serviços administrativos',
        empresaEndereco: 'Rua das Araucárias, 123, Centro, Monte Verde, Camanducaia - MG' };
      const dias = gerarDiasMes(id.mesAno, config).map(d => calcularDia({ ...d,
        marcacoes: ['22:00', '02:00', '02:30', '06:00', ...(colunas === 6 ? ['', ''] : [])],
      }, config));
      const doc = gerarPontoPdf(id, config, dias, calcularResumo(dias), true);
      expect(doc.getNumberOfPages()).toBe(1);
    });
  }
});