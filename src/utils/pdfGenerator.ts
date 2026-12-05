import { detalharPeriodosFerias } from '@/utils/feriasPeriodos';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { type Step1Data, type Step2Data, type Step3Data, type VerbaRescisoria, calcularTotal, getBaseCalculo, MOTIVO_TERMO_TITULO, MOTIVO_TERMO_CORPO, MOTIVO_LABELS } from './calculations';
import { calcularFgtsDetalhado } from './fgtsDetail';
import { formatCurrency, formatDate } from './formatters';
import { numberToWords } from './numberToWords';

const MARGIN = 20;
const PAGE_WIDTH = 210;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;

function addHeader(doc: jsPDF, title: string, compact = false) {
  doc.setFont('helvetica', 'bold');
  const fontSize = compact ? 10 : 13;
  doc.setFontSize(fontSize);
  const lines = doc.splitTextToSize(title, CONTENT_WIDTH);
  const startY = MARGIN + (compact ? 3 : 5);
  doc.text(lines, PAGE_WIDTH / 2, startY, { align: 'center' });
  const lineH = compact ? 4 : 6;
  return startY + lines.length * lineH + (compact ? 2 : 4);
}

function addParagraph(doc: jsPDF, text: string, y: number, opts?: { bold?: boolean; fontSize?: number; align?: 'left' | 'center' | 'justify'; compact?: boolean }): number {
  const fontSize = opts?.fontSize ?? 10;
  const compact = opts?.compact ?? false;
  doc.setFont('helvetica', opts?.bold ? 'bold' : 'normal');
  doc.setFontSize(fontSize);
  const lines = doc.splitTextToSize(text, CONTENT_WIDTH);
  const lineH = compact ? 3.8 : 5;
  const gap = compact ? 1.5 : 3;
  
  // Check if we need a new page
  if (y + lines.length * lineH > 280) {
    doc.addPage();
    y = MARGIN;
  }
  
  doc.text(lines, opts?.align === 'center' ? PAGE_WIDTH / 2 : MARGIN, y, { align: opts?.align ?? 'justify', maxWidth: CONTENT_WIDTH });
  return y + lines.length * lineH + gap;
}

function checkPageBreak(doc: jsPDF, y: number, needed: number): number {
  if (y + needed > 280) {
    doc.addPage();
    return MARGIN;
  }
  return y;
}

function buildVerbasTable(verbas: VerbaRescisoria[], total: number) {
  const verbasNaoZero = verbas.filter(v => v.valor !== 0);
  const hasDebito = verbasNaoZero.some(v => v.tipo === 'debito');

  if (hasDebito) {
    const body = verbasNaoZero.map(v => [
      v.verba, v.referencia,
      v.tipo === 'debito' ? '' : formatCurrency(v.valor),
      v.tipo === 'debito' ? formatCurrency(v.valor) : '',
    ]);
    const totalCreditos = verbasNaoZero
      .filter(v => v.tipo !== 'debito')
      .reduce((s, v) => s + v.valor, 0);
    const totalDebitos = verbasNaoZero
      .filter(v => v.tipo === 'debito')
      .reduce((s, v) => s + v.valor, 0);
    const bold = { fontStyle: 'bold' as const };
    body.push([
      { content: 'TOTAL PROVENTOS', styles: bold } as any, '',
      { content: formatCurrency(totalCreditos), styles: bold } as any,
      { content: '', styles: bold } as any,
    ]);
    body.push([
      { content: 'TOTAL DESCONTOS', styles: bold } as any, '',
      { content: '', styles: bold } as any,
      { content: formatCurrency(totalDebitos), styles: bold } as any,
    ]);
    body.push([
      { content: 'LÍQUIDO A RECEBER', styles: bold } as any, '',
      { content: formatCurrency(Math.max(0, total)), styles: bold } as any,
      { content: total < 0 ? formatCurrency(Math.abs(total)) : '', styles: bold } as any,
    ]);
    return { head: [['VERBA', 'REF', 'CRÉDITO (R$)', 'DÉBITO (R$)']], body, hasDebito };
  } else {
    const body = verbasNaoZero.map(v => [
      v.verba, v.referencia, formatCurrency(v.valor),
    ]);
    body.push([
      { content: 'TOTAL GERAL', styles: { fontStyle: 'bold' as const } } as any, '',
      { content: formatCurrency(total), styles: { fontStyle: 'bold' as const } } as any,
    ]);
    return { head: [['VERBA', 'REF', 'VALOR (R$)']], body, hasDebito };
  }
}

export function generateDemonstrativoPDF(verbas: VerbaRescisoria[]) {
  const doc = new jsPDF('p', 'mm', 'a4');
  const total = calcularTotal(verbas);

  let y = addHeader(doc, 'DEMONSTRATIVO DE VERBAS RESCISÓRIAS');
  y += 5;

  const { head, body: tableBody, hasDebito } = buildVerbasTable(verbas, total);
  const colStyles = hasDebito
    ? { 0: { cellWidth: 65 }, 1: { cellWidth: 30, halign: 'center' as const }, 2: { cellWidth: 35, halign: 'right' as const }, 3: { cellWidth: 30, halign: 'right' as const } }
    : { 0: { cellWidth: 75 }, 1: { cellWidth: 40, halign: 'center' as const }, 2: { cellWidth: 45, halign: 'right' as const } };

  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN, right: MARGIN },
    head,
    body: tableBody,
    styles: { fontSize: 9, cellPadding: 3, lineColor: [0, 0, 0], lineWidth: 0.2, textColor: [0, 0, 0] },
    headStyles: { fillColor: [40, 40, 40], textColor: [255, 255, 255], fontStyle: 'bold', halign: 'center' },
    columnStyles: colStyles,
    alternateRowStyles: { fillColor: [245, 245, 245] },
  });

  y = (doc as any).lastAutoTable.finalY + 6;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text(`Total por extenso: ${numberToWords(total)}`, MARGIN, y);

  doc.save('demonstrativo-verbas.pdf');
}

