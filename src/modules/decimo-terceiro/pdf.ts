import { jsPDF } from 'jspdf';
import { PDFDocument } from 'pdf-lib';
import { saveAs } from 'file-saver';
import { autoTable } from 'jspdf-autotable';
import { gerarReciboPagamentoPdf, reciboPalette as c, type DadosRecibo } from '@/lib/recibo/gerarReciboPagamentoPdf';
import { formatCurrency } from '@/utils/formatters';
import { meses, tipos, type Entrada13, type Resultado13 } from './types';
import type { TabelasLegais } from '@/modules/liquido-bruto/engine';
import { baseFGTS13 } from './engine';

const dataBR = (v: string) => v.split('-').reverse().join('/');
export const referencia13 = (p: Entrada13) => p.periodoPersonalizado ? `período de ${dataBR(p.inicioPeriodo || '')} a ${dataBR(p.fimPeriodo || '')}` : String(p.ano);
export function dadosRecibo13(p: Entrada13, r: Resultado13): DadosRecibo {
  return { titulo: `RECIBO DE 13º SALÁRIO – ${tipos[p.tipo]} – ${p.ano}`, pagador: { nome: p.empresaNome, documento: p.empresaDoc, endereco: p.endereco }, recebedor: { nome: p.nome, cpf: p.cpf, cargo: p.cargo }, referente: `pagamento do 13º salário — ${referencia13(p)} (${tipos[p.tipo].toLowerCase()})`, itens: r.itens, local: p.local, data: p.pagamento };
}
const nomeArquivo = (p: Entrada13) => `${p.nome.trim().replace(/[^\p{L}\p{N}]+/gu, '_')}_${p.ano}_${p.tipo}`;
export function recibo13Pdf(p: Entrada13, r: Resultado13) { return gerarReciboPagamentoPdf(dadosRecibo13(p, r)); }
export function baixarRecibo13(p: Entrada13, r: Resultado13) { recibo13Pdf(p,r).save(`Recibo_13_${nomeArquivo(p)}.pdf`); }
export function memoria13Pdf(p: Entrada13, r: Resultado13, t: TabelasLegais) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
  let y = 18;
  const table = (titulo: string, head: string[], body: (string | number)[][]) => {
    if (y > 245) { doc.addPage(); y = 18; }
    doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.setTextColor(...c.marrom);
    doc.text(titulo, 16, y); y += 4;
    autoTable(doc, { startY: y, head: [head], body, margin: { left: 16, right: 16, top: 18, bottom: 23 }, theme: 'plain', styles: { fontSize: 8, cellPadding: 2, textColor: c.texto, overflow: 'linebreak' }, headStyles: { fillColor: c.marrom, textColor: c.branco }, alternateRowStyles: { fillColor: c.card } });
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 9;
  };
  doc.setFont('helvetica', 'bold'); doc.setFontSize(15); doc.setTextColor(...c.marrom);
  doc.text('MEMÓRIA DE CÁLCULO — 13º SALÁRIO', 16, y); y += 7;
  doc.setFontSize(10); doc.setTextColor(...c.verde); doc.text(`${tipos[p.tipo]} — ${p.ano}`, 16, y); y += 9;
  table('Identificação', ['Campo', 'Dados'], [
    ...(p.periodoPersonalizado ? [['Período de cálculo', referencia13(p)]] : []),
    ['Empresa', `${p.empresaNome} — ${p.empresaDoc}`], ['Funcionário', `${p.nome} — CPF ${p.cpf}`], ['Cargo / Admissão', `${p.cargo || '—'} / ${dataBR(p.admissao)}`], ['Remuneração', { fixo: 'Fixo', misto: 'Fixo + Variáveis', variavel: 'Só Variáveis' }[p.remuneracao]], ['Salário atual / Pagamento', `${formatCurrency(p.salario)} / ${dataBR(p.pagamento)}`], ...(r.inss > 0 || r.irrf > 0 ? [['Parâmetros vigentes desde', dataBR(t.vigencia_inicio)]] : [])
  ]);
  table(`Avos mês a mês — ${r.avos}/12`, ['Mês', 'Dias no contrato', 'Conta avo', 'Ajuste / Observação'], r.grade.map(a => [meses[a.mes], a.dias, a.noPeriodo ? a.conta ? 'Sim' : 'Não' : 'Fora do período', a.ajustado ? a.observacao : 'Automático']));
  for (const m of r.medias) {
    table(`Média: ${m.descricao}`, ['Mês', m.tipo === 'horas' ? 'Horas' : 'Valor'], m.pronta ? [['Média informada diretamente', formatCurrency(m.media)]] : m.meses.map(i => [meses[i], m.tipo === 'horas' ? String(m.valores[i] || 0) : (m.valores[i] ? formatCurrency(m.valores[i]) : '—')]));
    table('Apuração da média', ['Composição', 'Valor'], [
      ...(m.pronta ? [] : [['Soma / Divisor', `${m.tipo === 'horas' ? m.soma.toLocaleString('pt-BR') : formatCurrency(m.soma)} / ${m.divisor}`], ['Média da quantidade / valor', m.quantidadeMedia.toLocaleString('pt-BR', { maximumFractionDigits: 6 })], ...(m.tipo === 'horas' ? [['Valor-hora atual (salário ÷ divisor)', `${formatCurrency(p.salario)} ÷ ${p.divisorHoras} = ${m.valorHora.toLocaleString('pt-BR', { maximumFractionDigits: 6 })}`], ['Multiplicador', `1 + ${m.percentual}%`]] : [])]), ['Média da rubrica', formatCurrency(m.media)]
    ]);
  }
  table('Composição do 13º salário', ['Composição', 'Valor'], [
    ...(r.salarioFixo ? [['Salário fixo', formatCurrency(r.salarioFixo)]] : []), ...(r.totalMedias ? [['Soma das médias', formatCurrency(r.totalMedias)]] : []), ['Base mensal', formatCurrency(r.baseMensal)], [`13º integral = base mensal ÷ 12 × ${r.avos}`, formatCurrency(r.integral)], [p.tipo === 'primeira' ? '50% do integral proporcional' : p.tipo === 'complemento' ? `Diferença: integral − ${formatCurrency(p.pagoAnterior)} já pagos (bruto)` : 'Provento do recibo', formatCurrency(r.principal)]
  ]);
  if (p.tipo !== 'primeira') {
    if (r.inss > 0) table('INSS — cálculo exclusivo do 13º', ['Faixa', 'Intervalo', 'Base na faixa', 'Alíquota', 'Contribuição'], r.faixasInss.map(f => [f.faixa, `${formatCurrency(f.de)} a ${formatCurrency(f.ate)}`, formatCurrency(f.base), `${f.aliquota * 100}%`, formatCurrency(f.valor)]));
    const ir = r.tributos;
    if (r.irrf > 0) table('IRRF — tributação exclusiva', ['Composição', 'Valor'], [
      ['Rendimento bruto (13º integral)', formatCurrency(r.integral)], ...(ir.inss > 0 ? [['INSS dedutível', formatCurrency(ir.inss)]] : []), ...(p.dependentes ? [[`${p.dependentes} dependente(s) × ${formatCurrency(t.parametros.deducao_dependente)}`, formatCurrency(p.dependentes * t.parametros.deducao_dependente)]] : []), ...(ir.pensao ? [['Descontos dedutíveis da base do IR', formatCurrency(ir.pensao)]] : []), ['Regime', ir.regimeIrrf === 'legal' ? 'Deduções legais' : 'Simplificado'], ['Base tributável', formatCurrency(Math.max(0, ir.regimeIrrf === 'legal' ? ir.baseIrrfLegal : ir.baseIrrfSimplificada))], ['Imposto pela tabela', formatCurrency(ir.impostoBruto)], ...(ir.reducaoLei15270 > 0 ? [['Redutor aplicado', formatCurrency(ir.reducaoLei15270)]] : []), ['IRRF final sobre o total do 13º', formatCurrency(ir.irrf)], ...(p.tipo === 'complemento' ? [...(r.inss > 0 ? [['INSS já retido / diferença a reter', `${formatCurrency(p.inssAnterior)} / ${formatCurrency(r.inss)}`]] : []), ['IRRF já retido / diferença a reter', `${formatCurrency(p.irrfAnterior)} / ${formatCurrency(r.irrf)}`]] : [])
    ]);
  }
  table('Resumo do pagamento', ['Descrição', 'Provento', 'Desconto'], [...r.itens.map(i => [i.descricao, i.natureza === 'provento' ? formatCurrency(i.valor) : '', i.natureza === 'desconto' ? formatCurrency(i.valor) : '']), ['TOTAL LÍQUIDO', formatCurrency(r.liquido), '']]);
  if (r.fgts) table(p.incluirFGTSNoRecibo ? 'FGTS — incluído no recibo e no líquido' : 'FGTS — apenas informativo, não integra o líquido', ['Base escolhida', 'Base bruta', 'Alíquota', 'Valor do FGTS'], [[p.baseFGTS === 'total' ? 'Bruto total do 13º' : 'Bruto desta parcela', formatCurrency(baseFGTS13(p, r.integral, r.principal)), `${p.aliquotaFGTS}%`, formatCurrency(r.fgts)]]);
  if (y > 240) { doc.addPage(); y = 18; }
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(...c.texto);
  doc.text(`${p.local}, ${dataBR(p.pagamento)}.`, 105, y, { align: 'center' });
  doc.setDrawColor(...c.marrom); doc.line(60, y + 18, 150, y + 18);
  const linhas = doc.splitTextToSize(p.nome, 170); doc.text(linhas, 105, y + 23, { align: 'center' });
  doc.setFontSize(8); doc.text('Assinatura do empregado', 105, y + 24 + linhas.length * 4, { align: 'center' });
  for (let i = 1; i <= doc.getNumberOfPages(); i++) {
    doc.setPage(i); doc.setFillColor(...c.verde); doc.rect(0, 0, 210, 5, 'F'); doc.rect(0, 293, 210, 4, 'F'); doc.setFillColor(...c.marrom); doc.rect(0, 5, 210, 1.2, 'F'); doc.setFontSize(7); doc.setTextColor(...c.suave); doc.text(`Página ${i} de ${doc.getNumberOfPages()}`, 194, 286, { align: 'right' });
  }
  return doc;
}
export function baixarMemoria13(p: Entrada13, r: Resultado13, t: TabelasLegais) { memoria13Pdf(p,r,t).save(`Memoria_13_${nomeArquivo(p)}.pdf`); }
/** Preserve both vector documents and the saved calculation, receipt first. */
export async function reciboMemoria13Pdf(p: Entrada13, r: Resultado13, t: TabelasLegais): Promise<Blob> {
  const conjunto = await PDFDocument.create();
  for (const doc of [recibo13Pdf(p, r), memoria13Pdf(p, r, t)]) {
    const origem = await PDFDocument.load(doc.output('arraybuffer'));
    const paginas = await conjunto.copyPages(origem, origem.getPageIndices());
    paginas.forEach(pagina => conjunto.addPage(pagina));
  }
  const bytes = await conjunto.save();
  return new Blob([new Uint8Array(bytes).buffer], { type: 'application/pdf' });
}
export async function baixarReciboMemoria13(p: Entrada13, r: Resultado13, t: TabelasLegais) {
  saveAs(await reciboMemoria13Pdf(p, r, t), `Recibo_Memoria_13_${nomeArquivo(p)}.pdf`);
}
