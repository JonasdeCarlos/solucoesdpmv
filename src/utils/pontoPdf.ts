import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { PontoConfig, PontoIdentificacao, PontoDiaCalculado } from '@/types/ponto';
import { minutesToHHMM, type PontoResumo } from '@/utils/pontoCalculations';

const tipos: Record<string, string> = {
  normal: 'Normal', feriado: 'Feriado', folga_dsr: 'Folga/DSR',
  folga_comp_feriado: 'Folga Comp. Feriado', falta: 'Falta', afastamento: 'Afastamento',
};

export function gerarPontoPdf(id: PontoIdentificacao, config: PontoConfig,
  dias: PontoDiaCalculado[], resumo: PontoResumo, exibirIntrajornada: boolean): jsPDF {
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
  doc.setFont('helvetica', 'bold').setFontSize(13);
  doc.text('APURAÇÃO DE PONTO', 12, 17);
  const [ano, mes] = id.mesAno.split('-');
  autoTable(doc, {
    startY: 22, margin: { left: 12, right: 12 }, theme: 'plain',
    styles: { fontSize: 9, cellPadding: 1.5 },
    body: [
      [`Empresa: ${id.empresaNome}`, `Empregado: ${id.empregadoNome}`],
      [`CNPJ/CPF: ${id.empresaDoc}`, `CPF: ${id.empregadoCpf}`],
      [`Endereço: ${id.empresaEndereco || '-'}`, `Função: ${id.empregadoFuncao || '-'}`],
      [`Período: ${mes}/${ano}`, ''],
    ],
  });
  const endY = () => (doc as jsPDF & { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;
  autoTable(doc, {
    startY: endY() + 3, margin: { left: 12, right: 12 },
    head: [Object.keys(config.jornadaSemanal)], body: [Object.values(config.jornadaSemanal)],
    styles: { fontSize: 8, cellPadding: 1.5, halign: 'center' },
    headStyles: { fillColor: [60, 60, 60] },
  });
  const marks = config.colunasMarcacoes === 6
    ? ['Entrada', 'S.Int.1', 'E.Int.1', 'S.Int.2', 'E.Int.2', 'Saída']
    : ['Entrada', 'Saída Int.', 'Ent. Int.', 'Saída'];
  autoTable(doc, {
    startY: endY() + 4, margin: { left: 12, right: 12, top: 12, bottom: 15 },
    head: [['Dia', 'DS', 'Tipo', ...marks, 'Cumprir', 'Trab.', 'Saldo',
      ...(exibirIntrajornada ? ['Int.Dev'] : []), 'Not.R', 'Not.C']],
    body: dias.map(d => [String(d.dia).padStart(2, '0'), d.diaSemana, tipos[d.tipoDia] || d.tipoDia,
      ...Array.from({ length: config.colunasMarcacoes }, (_, i) => d.marcacoes[i] || ''),
      d.horasACumprir, minutesToHHMM(d.trabalhoLiquido), minutesToHHMM(d.saldoMinutos),
      ...(exibirIntrajornada ? [d.intervaloDevido > 0 ? minutesToHHMM(d.intervaloDevido) : ''] : []),
      d.noturnoReal > 0 ? minutesToHHMM(d.noturnoReal) : '',
      d.noturnoConvertido > 0 ? minutesToHHMM(d.noturnoConvertido) : '']),
    theme: 'grid', styles: { fontSize: 6.5, cellPadding: 0.9, halign: 'center', overflow: 'linebreak' },
    headStyles: { fillColor: [60, 60, 60] }, rowPageBreak: 'avoid',
  });
  const totais: [string, number][] = [
    ['Total Trabalhado', resumo.totalTrabalhado], ['Total a Cumprir', resumo.totalACumprir],
    ['Saldo Positivo', resumo.totalSaldoPositivo], ['Saldo Negativo', resumo.totalSaldoNegativo],
    ['Saldo Final', resumo.saldoFinal], ['Feriados', resumo.totalFeriados],
    ['Folgas/DSR', resumo.totalFolgasDsr], ['Noturno Real', resumo.totalNoturnoReal],
    ['Noturno Convertido', resumo.totalNoturnoConvertido],
    ...(exibirIntrajornada ? [['Int. Devido', resumo.totalIntervaloDevido] as [string, number]] : []),
  ];
  autoTable(doc, {
    startY: endY() + 4, margin: { left: 12, right: 12, bottom: 15 },
    head: [['Resumo', 'Horas']], body: totais.filter(([, valor]) => valor !== 0).map(([nome, valor]) => [nome, minutesToHHMM(valor)]),
    styles: { fontSize: 8, cellPadding: 1.5 }, headStyles: { fillColor: [60, 60, 60] },
  });
  const contagem = dias.reduce<Record<string, number>>((acc, d) => {
    acc[d.tipoDia] = (acc[d.tipoDia] || 0) + 1;
    return acc;
  }, {});
  const memoria = Object.entries(contagem).map(([tipo, qtd]) => [tipos[tipo] || tipo, `${qtd} dia(s)`]);
  const intervalos = dias.filter(d => d.intervaloDevido > 0);
  if (exibirIntrajornada && intervalos.length) memoria.push(['Intrajornada devida', intervalos.map(d => `${String(d.dia).padStart(2, '0')} = ${minutesToHHMM(d.intervaloDevido)}`).join('; ')]);
  autoTable(doc, {
    startY: endY() + 4, margin: { left: 12, right: 12, bottom: 15 },
    head: [['Memória por tipo de dia', 'Detalhamento']], body: memoria,
    styles: { fontSize: 8, cellPadding: 1.5 }, headStyles: { fillColor: [60, 60, 60] },
  });
  let y = endY() + 14;
  if (y > 270) { doc.addPage(); y = 35; }
  doc.setDrawColor(60).line(15, y, 95, y).line(115, y, 195, y);
  doc.setFont('helvetica', 'normal').setFontSize(9);
  doc.text('Empregado', 55, y + 5, { align: 'center' });
  doc.text('Empresa / Responsável', 155, y + 5, { align: 'center' });
  for (let p = 1; p <= doc.getNumberOfPages(); p++) {
    doc.setPage(p).setFontSize(7).setTextColor(90);
    doc.text(`Página ${p} de ${doc.getNumberOfPages()}`, 198, 290, { align: 'right' });
  }
  return doc;
}

export function baixarPontoPdf(doc: jsPDF, id: PontoIdentificacao): void {
  const url = URL.createObjectURL(doc.output('blob'));
  const link = document.createElement('a');
  link.href = url;
  link.download = `Ponto_${id.empregadoNome.replace(/[^\p{L}\p{N}_-]/gu, '_') || 'Empregado'}_${id.mesAno}.pdf`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}