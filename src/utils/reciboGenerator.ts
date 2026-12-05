import { gerarReciboPagamentoPdf, type DadosRecibo, type ItemRecibo } from '@/lib/recibo/gerarReciboPagamentoPdf';
import { type ReciboData, type ReciboLinha, calcularTotaisRecibo } from '@/types/recibo';
import { formatCurrency } from '@/utils/formatters';
import { numberToWords } from '@/utils/numberToWords';

const MARGIN = 25;
const PAGE_WIDTH = 210;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;

function competenciaExtenso(competencia: string): string {
  const meses = [
    '', 'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
    'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
  ];
  const parts = competencia.split('/');
  if (parts.length === 2) {
    const mes = parseInt(parts[0], 10);
    return `${meses[mes] || parts[0]} de ${parts[1]}`;
  }
  return competencia;
}

function dataExtenso(dateStr: string): string {
  const meses = [
    'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
    'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro',
  ];
  const d = new Date(dateStr + 'T12:00:00');
  return `${d.getDate()} de ${meses[d.getMonth()]} de ${d.getFullYear()}`;
}

/** Texto padrão de "referente ao ...", usado quando o formulário não traz outro. */
export function referentePadrao(competencia: string): string {
  const c = competenciaExtenso(competencia);
  return c ? `pagamento do salário de ${c.toLowerCase()}` : 'pagamento do salário';
}

export function referenteRecibo(recibo: ReciboData): string {
  return recibo.referente?.trim() || referentePadrao(recibo.competencia);
}

export function montarDadosRecibo(recibo: ReciboData): DadosRecibo {
  const { fgtsValor, baseFGTS } = calcularTotaisRecibo(recibo.linhas, recibo.calcularFGTS, recibo.aliquotaFGTS);
  const itens: ItemRecibo[] = recibo.linhas.map((l) => ({
    descricao: l.descricao,
    referencia: l.ref,
    valor: l.valor,
    natureza: l.pd === 'D' ? 'desconto' : 'provento',
  }));
  if (recibo.calcularFGTS && fgtsValor > 0) {
    itens.push({
      descricao: 'FGTS',
      referencia: `${recibo.aliquotaFGTS}% s/ ${formatCurrency(baseFGTS)}`,
      valor: fgtsValor,
      natureza: 'provento',
    });
  }
  const comp = competenciaExtenso(recibo.competencia);
  return {
    pagador: { nome: recibo.clienteNome || '[EMPREGADOR]', documento: recibo.clienteDoc || '' },
    recebedor: { nome: recibo.recebedorNome || '[NOME DO RECEBEDOR]', cpf: recibo.recebedorCPF || '' },
    referente: referenteRecibo(recibo),
    subtitulo: comp ? `Competência ${comp.replace(' de ', '/')}` : undefined,
    itens,
    local: recibo.cidadeUF,
    data: recibo.dataEmissao,
  };
}

export function generateReciboPDF(recibo: ReciboData) {
  const pdf = gerarReciboPagamentoPdf(montarDadosRecibo(recibo));
  const nome = (recibo.recebedorNome || 'Recebedor').trim().replace(/\s+/g, '_');
  pdf.save(`Recibo_${nome}_${(recibo.competencia || '').replace('/', '-')}.pdf`);
}

export function generateReciboTexto(recibo: ReciboData): string {
  const { fgtsValor, baseFGTS, totalLiquido } = calcularTotaisRecibo(
    recibo.linhas,
    recibo.calcularFGTS,
    recibo.aliquotaFGTS
  );

  const docLabel = recibo.clienteTipo === 'PJ' ? 'CNPJ' : 'CPF';
  const entityLabel = recibo.clienteTipo === 'PJ' ? 'empresa' : 'empregador';

  let text = `RECIBO DE PAGAMENTO\n\n`;
  text += `Recebi da ${entityLabel} ${recibo.clienteNome || '[EMPREGADOR]'}, ${docLabel} sob número ${recibo.clienteDoc || `[${docLabel}]`} o valor de ${formatCurrency(totalLiquido)} (${numberToWords(totalLiquido)}) referente ao ${referenteRecibo(recibo)}. Conforme a planilha abaixo demonstra.\n\n`;

  text += `DESCRIÇÃO | P/D | REF. | VALOR\n`;
  text += `${'—'.repeat(50)}\n`;

  for (const l of recibo.linhas) {
    text += `${l.descricao} | ${l.pd} | ${l.ref} | ${formatCurrency(l.valor)}\n`;
  }

  if (recibo.calcularFGTS && fgtsValor > 0) {
    text += `FGTS | P | ${recibo.aliquotaFGTS}% s/ ${formatCurrency(baseFGTS)} | ${formatCurrency(fgtsValor)}\n`;
  }

  text += `${'—'.repeat(50)}\n`;
  text += `TOTAL = ${formatCurrency(totalLiquido)}\n\n`;
  text += `${recibo.cidadeUF}, ${dataExtenso(recibo.dataEmissao)}.\n\n`;
  text += `______________________________________________\n`;
  text += `${recibo.recebedorNome || '[NOME DO RECEBEDOR]'}\n`;
  if (recibo.recebedorCPF && recibo.recebedorCPF.trim()) {
    text += `CPF: ${recibo.recebedorCPF}\n`;
  }

  return text;
}
