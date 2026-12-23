import { afterEach, describe, expect, it, vi } from 'vitest';
import { finishPontoPrint, openPontoPrintWindow } from './pontoPrint';

const { error } = vi.hoisted(() => ({ error: vi.fn() }));
vi.mock('sonner', () => ({ toast: { error } }));
afterEach(() => { vi.unstubAllGlobals(); vi.clearAllMocks(); });

describe('impressão de ponto', () => {
  it('orienta o usuário quando a janela é bloqueada', () => {
    vi.stubGlobal('window', { open: vi.fn(() => null) });
    expect(openPontoPrintWindow()).toBeNull();
    expect(error).toHaveBeenCalledWith(expect.stringContaining('Baixar PDF'));
  });

  it('espera o carregamento e a renderização antes de imprimir uma única vez', () => {
    let onLoad: () => void;
    const frames: (() => void)[] = [];
    const popup = {
      closed: false, document: { readyState: 'loading', close: vi.fn() },
      addEventListener: vi.fn((_event, callback) => { onLoad = callback; }),
      requestAnimationFrame: vi.fn(callback => { frames.push(callback); }),
      focus: vi.fn(), print: vi.fn(),
    };
    finishPontoPrint(popup as unknown as Window);
    expect(popup.document.close).toHaveBeenCalledOnce();
    expect(popup.print).not.toHaveBeenCalled();
    onLoad!(); onLoad!();
    expect(frames).toHaveLength(1);
    frames.shift()!();
    expect(popup.print).not.toHaveBeenCalled();
    frames.shift()!();
    expect(popup.print).toHaveBeenCalledOnce();
  });
});