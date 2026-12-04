import { toPng } from 'html-to-image';
import jsPDF from 'jspdf';

export async function gerarAsoPdf(element: HTMLDivElement): Promise<Blob> {
  await document.fonts?.ready;
  const image = await toPng(element, {
    cacheBust: true,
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
