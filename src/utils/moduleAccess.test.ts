import { describe, it, expect } from 'vitest';
import { canAccessPath, isPontoOnly } from './moduleAccess';

describe('acesso exclusivo à apuração de ponto', () => {
  it('permite ponto e bloqueia todos os demais caminhos para o papel ponto', () => {
    expect(canAccessPath(['ponto'], '/ponto')).toBe(true);
    for (const path of ['/', '/usuarios', '/clientes', '/gestao-cct', '/admissao/escritorio', '/recibo', '/ponto/extra']) {
      expect(canAccessPath(['ponto'], path)).toBe(false);
    }
  });
  it('preserva o acesso anterior e nega ausência de autorização', () => {
    expect(canAccessPath(['admin'], '/usuarios')).toBe(true);
    expect(canAccessPath(['user'], '/clientes')).toBe(true);
    expect(canAccessPath([], '/ponto')).toBe(false);
    expect(isPontoOnly(['ponto'])).toBe(true);
    expect(isPontoOnly(['ponto', 'admin'])).toBe(false);
  });
});