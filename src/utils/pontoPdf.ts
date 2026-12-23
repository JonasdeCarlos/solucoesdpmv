import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { PontoConfig, PontoIdentificacao, PontoDiaCalculado } from '@/types/ponto';
import { minutesToHHMM, batidasParaExibir, type PontoResumo } from '@/utils/pontoCalculations';

const tipos: Record<string, string> = {
  normal: 'Normal', feriado: 'Feriado', folga_dsr: 'Folga/DSR',
  folga_comp_feriado: 'Folga Comp. Feriado', falta: 'Falta', afastamento: 'Afastamento',
};

export function gerarPontoPdf(id: PontoIdentificacao, config: PontoConfig,
  dias: PontoDiaCalculado[], resumo: PontoResumo, exibirIntrajornada: boolean, compacto = false): jsPDF {
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
  doc.setFont('helvetica', 'bold').setFontSize(13);
  doc.text('APURAÇÃO DE PONTO', 12, 17);
  const [ano, mes] = id.mesAno.split('-');
  const meses = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
    'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
  const identificacao = (x: number, linhas: [string, string][]) => {
    let y = 22;
    for (const [label, value] of linhas) {
      doc.setFont('helvetica', 'bold').setFontSize(compacto ? 7.5 : 8).setTextColor(34);
      const labelWidth = doc.getTextWidth(label + ' ');
      doc.text(label, x, y);
      doc.setFont('helvetica', 'normal');
      const text = doc.splitTextToSize(value, 88 - labelWidth) as string[];
      doc.text(text, x + labelWidth, y);
      y += Math.max(text.length, 1) * (compacto ? 3.5 : 4);
    }
    return y;
  };
  const leftY = identificacao(12, [
    ['Empresa:', id.empresaNome], ['CNPJ/CPF:', id.empresaDoc],
    ...(id.empresaEndereco ? [['Endereço:', id.empresaEndereco] as [string, string]] : []),
  ]);
  const rightY = identificacao(107, [
    ['Empregado:', id.empregadoNome], ['CPF:', id.empregadoCpf],
    ...(id.empregadoFuncao ? [['Função:', id.empregadoFuncao] as [string, string]] : []),
    ['Período:', `${meses[Number(mes) - 1] || mes}/${ano}`],
    ['Jornada Semanal:', ''],
  ]);
  const endY = () => (doc as jsPDF & { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;
  autoTable(doc, {
    startY: rightY, margin: { left: 107, right: 12 }, tableWidth: 91, theme: 'grid',
    head: [Object.keys(config.jornadaSemanal)], body: [Object.values(config.jornadaSemanal)],
    styles: { fontSize: 7, cellPadding: 0.5, halign: 'center', lineColor: [204, 204, 204], lineWidth: 0.15 },
    headStyles: { fillColor: [238, 238, 238], textColor: [34, 34, 34] },
  });
  const headerY = Math.max(leftY, endY()) + 3;
  doc.setDrawColor(51).setLineWidth(0.6).line(12, headerY, 198, headerY);
  const marks = config.colunasMarcacoes === 6
    ? ['Entrada', 'S.Int.1', 'E.Int.1', 'S.Int.2', 'E.Int.2', 'Saída']
    : ['Entrada', 'Saída Int.', 'Ent. Int.', 'Saída'];
  autoTable(doc, {
    startY: headerY + 3, margin: { left: 12, right: 12, top: 12, bottom: 15 },
    head: [['Dia', 'DS', 'Tipo', ...marks, 'Cumprir', 'Trab.', 'Saldo',
      ...(exibirIntrajornada ? ['Int.Dev'] : []), 'Not.R', 'Not.C']],
    body: dias.map(d => [String(d.dia).padStart(2, '0'), d.diaSemana, tipos[d.tipoDia] || d.tipoDia,
      ...batidasParaExibir(d, config.colunasMarcacoes).slice(0, config.colunasMarcacoes),
      d.horasACumprir, minutesToHHMM(d.trabalhoLiquido), minutesToHHMM(d.saldoMinutos),
      ...(exibirIntrajornada ? [d.intervaloDevido > 0 ? minutesToHHMM(d.intervaloDevido) : ''] : []),
      d.noturnoReal > 0 ? minutesToHHMM(d.noturnoReal) : '',
      d.noturnoConvertido > 0 ? minutesToHHMM(d.noturnoConvertido) : '']),
    theme: 'grid', styles: { fontSize: compacto ? 6.5 : 7, cellPadding: compacto ? 0.2 : 0.35, halign: 'center', overflow: 'linebreak',
      textColor: [34, 34, 34], lineColor: [153, 153, 153], lineWidth: 0.15 },
    headStyles: { fillColor: [238, 238, 238], textColor: [34, 34, 34], fontSize: 6.8 },
    columnStyles: { 2: { halign: 'left' } }, rowPageBreak: 'avoid',
    didParseCell: (data) => {
      if (data.section !== 'body') return;
      const d = dias[data.row.index];
      const col = data.column.index;
      if (col === 5 + config.colunasMarcacoes && d.saldoMinutos !== 0) {
        data.cell.styles.textColor = d.saldoMinutos > 0 ? [22, 101, 52] : [153, 27, 27];
      }
      if (exibirIntrajornada && col === 6 + config.colunasMarcacoes && d.intervaloDevido > 0) {
        data.cell.styles.textColor = [194, 65, 12];
      }
    },
  });
  const totais: [string, number][] = [
    ['Total Trabalhado', resumo.totalTrabalhado], ['Total a Cumprir', resumo.totalACumprir],
    ['Saldo Positivo', resumo.totalSaldoPositivo], ['Saldo Negativo', resumo.totalSaldoNegativo],
    ['Saldo Final', resumo.saldoFinal], ['Feriados', resumo.totalFeriados],
    ['Folgas/DSR', resumo.totalFolgasDsr], ['Noturno Real', resumo.totalNoturnoReal],
    ['Noturno Convertido', resumo.totalNoturnoConvertido],
    ...(exibirIntrajornada ? [['Int. Devido', resumo.totalIntervaloDevido] as [string, number]] : []),
  ];
  let y = endY() + 3;
  const ensureSpace = (height: number) => {
    if (y + height > 278) { doc.addPage(); y = 15; }
  };
  const visiveis = totais.filter(([, valor]) => valor !== 0);
  const cardWidth = (186 - 4 * 2) / 5;
  for (let i = 0; i < visiveis.length; i += 5) {
    ensureSpace(12);
    visiveis.slice(i, i + 5).forEach(([nome, valor], col) => {
      const x = 12 + col * (cardWidth + 2);
      doc.setDrawColor(204).setLineWidth(0.2).roundedRect(x, y, cardWidth, 10, 1, 1);
      doc.setFont('helvetica', 'normal').setFontSize(6.8).setTextColor(102);
      doc.text(nome.toLocaleUpperCase('pt-BR'), x + cardWidth / 2, y + 4, { align: 'center' });
      doc.setFont('courier', 'bold').setFontSize(10);
      doc.setTextColor(nome.includes('Saldo') ? (valor > 0 ? '#166534' : '#991b1b') : nome === 'Int. Devido' ? '#c2410c' : '#222222');
      doc.text(minutesToHHMM(valor), x + cardWidth / 2, y + 8, { align: 'center' });
    });
    y += 12;
  }
  const contagem = dias.reduce<Record<string, number>>((acc, d) => {
    acc[d.tipoDia] = (acc[d.tipoDia] || 0) + 1;
    return acc;
  }, {});
  const intervalos = dias.filter(d => d.intervaloDevido > 0);
  const chips = (title: string, items: string[]) => {
    if (!items.length) return;
    const fontSize = compacto ? 7 : 8;
    doc.setFont('helvetica', 'normal').setFontSize(fontSize);
    const rows: { text: string[]; x: number; top: number; width: number; height: number }[] = [];
    let x = 15, top = 7, rowHeight = 0;
    for (const item of items) {
      const width = Math.min(doc.getTextWidth(item) + 5, 180);
      if (x + width > 195) { x = 15; top += rowHeight + 2; rowHeight = 0; }
      const text = doc.splitTextToSize(item, width - 5) as string[];
      const height = text.length * (compacto ? 3 : 3.5) + 2;
      rows.push({ text, x, top, width, height });
      x += width + 2;
      rowHeight = Math.max(rowHeight, height);
    }
    const height = top + rowHeight + 3;
    ensureSpace(height + 4);
    doc.setDrawColor(204).setLineWidth(0.2).roundedRect(12, y, 186, height, 1, 1);
    doc.setFont('helvetica', 'bold').setFontSize(8).setTextColor(85);
    doc.text(title.toLocaleUpperCase('pt-BR'), 15, y + 5);
    rows.forEach(row => {
      doc.setDrawColor(221).setFillColor(243, 244, 246).roundedRect(row.x, y + row.top, row.width, row.height, 0.5, 0.5, 'FD');
      doc.setFont('helvetica', 'normal').setFontSize(fontSize).setTextColor(34);
      doc.text(row.text, row.x + 2.5, y + row.top + 4);
    });
    y += height + 4;
  };
  chips('Resumo por tipo de dia', Object.entries(contagem).sort((a, b) => b[1] - a[1])
    .map(([tipo, qtd]) => `${tipos[tipo] || tipo}: ${qtd}`));
  const detalharDias = (tipo: string, label: string) => {
    const encontrados = dias.filter(d => d.tipoDia === tipo);
    return encontrados.length ? [`${label}: ${encontrados.length} (${encontrados.map(d => String(d.dia).padStart(2, '0')).join(', ')})`] : [];
  };
  chips('Memória — Faltas, Faltas/DSR e Intrajornada', [
    ...detalharDias('falta', 'Dias de Falta'), ...detalharDias('folga_dsr', 'Dias Folga/DSR'),
    ...(exibirIntrajornada && intervalos.length ? [
      `Dias c/ Intrajornada Devida: ${intervalos.length} (${intervalos.map(d => `${String(d.dia).padStart(2, '0')}=${minutesToHHMM(d.intervaloDevido)}`).join(', ')})`,
      `Total Intrajornada Devida: ${minutesToHHMM(resumo.totalIntervaloDevido)}`,
    ] : []),
  ]);
  ensureSpace(16);
  y += 9;
  doc.setDrawColor(60).line(15, y, 95, y).line(115, y, 195, y);
  doc.setFont('helvetica', 'normal').setFontSize(9).setTextColor(34);
  doc.text('Empregado', 55, y + 5, { align: 'center' });
  doc.text('Empresa / Responsável', 155, y + 5, { align: 'center' });
  if (!compacto && doc.getNumberOfPages() > 1) {
    return gerarPontoPdf(id, config, dias, resumo, exibirIntrajornada, true);
  }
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