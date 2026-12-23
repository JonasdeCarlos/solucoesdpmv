import { toast } from 'sonner';

/** Keep the popup within the user's click; never fail silently when blocked. */
export function openPontoPrintWindow(): Window | null {
  const popup = window.open('', '_blank');
  if (!popup) {
    toast.error('O navegador bloqueou a janela de impressão. Use Baixar PDF na apuração ou permita janelas para este site.');
  }
  return popup;
}

/** Safari needs a loaded document and a rendered frame before printing. */
export function finishPontoPrint(popup: Window): void {
  let started = false;
  const print = () => {
    if (started || popup.closed) return;
    started = true;
    popup.requestAnimationFrame(() => popup.requestAnimationFrame(() => {
      if (popup.closed) return;
      popup.focus();
      popup.print();
    }));
  };
  popup.addEventListener('load', print, { once: true });
  popup.document.close();
  if (popup.document.readyState === 'complete') print();
}