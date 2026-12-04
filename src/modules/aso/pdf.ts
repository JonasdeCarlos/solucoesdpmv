import { toPng } from 'html-to-image';
import jsPDF from 'jspdf';
import logoFallback from '@/assets/logo-monte-verde.png';

async function incorporarLogo(img: HTMLImageElement): Promise<void> {
  for (const source of [...new Set([img.currentSrc || img.src, logoFallback])]) {
    try {
      const response = await fetch(source);
      if (!response.ok) throw new Error('Logo indisponível');
      const blob = await response.blob();
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Logo inválida'));
        reader.onerror = () => reject(new Error('Não foi possível ler a logo'));
        reader.readAsDataURL(blob);
      });
      img.src = dataUrl;
      await img.decode();
      if (img.naturalWidth > 0) return;
    } catch { /* Tenta a logo institucional local se o endereço configurado falhar. */ }
  }
  throw new Error('Não foi possível carregar a logo. Tente emitir novamente.');
}

export async function gerarAsoPdf(element: HTMLDivElement): Promise<Blob> {
  await document.fonts?.ready;
  await Promise.all(Array.from(element.querySelectorAll('img')).map(incorporarLogo));
  const image = await toPng(element, {
    cacheBust: false,
    pixelRatio: 2,
    width: element.offsetWidth,
    height: element.offsetHeight,
    backgroundColor: getComputedStyle(document.documentElement).getPropertyValue('--aso-paper').trim() || undefined,
  });
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
  pdf.addImage(image, 'PNG', 0, 0, 210, 297, undefined, 'FAST');
  return pdf.output('blob');
}

export function baixarBlob(blob: Blob, nome: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = nome;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
