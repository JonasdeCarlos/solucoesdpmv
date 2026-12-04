// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { calcularIdade, cargoCompativelComCbo, cpfValido, mascaraCbo, nomeArquivoAso } from './utils';

describe('validações do ASO', () => {
  it('aceita CPF com dígitos verificadores corretos', () => {
    expect(cpfValido('529.982.247-25')).toBe(true);
    expect(cpfValido('529.982.247-24')).toBe(false);
    expect(cpfValido('111.111.111-11')).toBe(false);
  });

  it('marca menor de 18 anos conforme a data de emissão', () => {
    const emissao = new Date('2026-12-04T12:00:00');
    expect(calcularIdade('05/12/2008', emissao)).toBe(17);
    expect(calcularIdade('04/12/2008', emissao)).toBe(18);
    expect(calcularIdade('04/12/2006', emissao)).toBe(20);
  });

  it('exige seis dígitos no CBO e sinaliza cargo incompatível', () => {
    expect(mascaraCbo('513205')).toBe('5132-05');
    expect(cargoCompativelComCbo('Auxiliar Administrativo', 'Auxiliar de escritório')).toBe(true);
    expect(cargoCompativelComCbo('Médico', 'Carpinteiro')).toBe(false);
  });

  it('usa os dois primeiros nomes no arquivo', () => {
    expect(nomeArquivoAso('ADMISSIONAL', 'Nicolly Sophia da Silva')).toBe('ASO Admissional - Nicolly Sophia.pdf');
  });
});
