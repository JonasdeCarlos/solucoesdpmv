// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { copiarCargoWord, montarCargoWord } from './cargoWord';

const cargo = { nome: 'Recepcionista', descricao_sumaria: 'Atender hóspedes.\n\nOrientar sobre reservas.', atividades: ['Receber hóspedes', 'Organizar reservas'], requisitos: { escolaridade: 'Ensino médio' } };

beforeEach(() => {
  vi.stubGlobal('window', { getSelection: () => null });
  vi.stubGlobal('document', Object.assign(new EventTarget(), {
    activeElement: null,
    createElement: () => ({ style: {}, remove: vi.fn() }),
    createRange: () => ({ selectNodeContents: vi.fn() }),
    body: { appendChild: vi.fn() },
  }));
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('cópia da descrição para Word', () => {
  it('entrega HTML e texto na mesma operação de cópia', async () => {
    const write = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { write } });
    vi.stubGlobal('ClipboardItem', class { constructor(public formats: Record<string, Blob>) {} });
    expect(await copiarCargoWord(cargo, 'Hotel teste')).toBe(true);
    expect(write).toHaveBeenCalledTimes(1);
    const formats = write.mock.calls[0][0][0].formats;
    expect(Object.keys(formats).sort()).toEqual(['text/html', 'text/plain']);
    expect(formats['text/html'].type).toBe('text/html');
    expect(formats['text/plain'].type).toBe('text/plain');
    expect(montarCargoWord(cargo, 'Hotel teste').text).toContain('Atender hóspedes.\n\nOrientar sobre reservas.');
    expect(montarCargoWord(cargo, 'Hotel teste').text).toContain('• Receber hóspedes\n• Organizar reservas');
  });

  it('usa o evento de cópia com os dois formatos quando a API é recusada', async () => {
    vi.stubGlobal('navigator', { clipboard: { write: vi.fn().mockRejectedValue(new Error('Denied')) } });
    vi.stubGlobal('ClipboardItem', class {});
    const setData = vi.fn();
    Object.defineProperty(document, 'execCommand', { configurable: true, value: vi.fn(() => {
      const event = new Event('copy', { cancelable: true });
      Object.defineProperty(event, 'clipboardData', { value: { setData } });
      document.dispatchEvent(event);
      return true;
    }) });
    expect(await copiarCargoWord(cargo)).toBe(true);
    expect(setData).toHaveBeenCalledWith('text/html', montarCargoWord(cargo).html);
    expect(setData).toHaveBeenCalledWith('text/plain', montarCargoWord(cargo).text);
  });

  it('não anuncia sucesso quando nenhuma cópia com formatação foi possível', async () => {
    vi.stubGlobal('navigator', {});
    vi.stubGlobal('ClipboardItem', undefined);
    Object.defineProperty(document, 'execCommand', { configurable: true, value: vi.fn(() => false) });
    expect(await copiarCargoWord(cargo)).toBe(false);
  });
});