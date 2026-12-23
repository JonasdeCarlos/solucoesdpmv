import { type Step1Data, type Step2Data, type Step3Data, type VerbaRescisoria, type MotivoRescisao as MotivoCalc, getBaseCalculo, getBaseFgtsMesRescisao, MOTIVO_LABELS, DIVISOR_DIAS, DIVISOR_HORAS, referenciaLinha, calcularVerbas } from '@/utils/calculations';
import { calcularFgtsDetalhado } from '@/utils/fgtsDetail';
import { detalharPeriodosFerias } from '@/utils/feriasPeriodos';
import { formatCurrency } from '@/utils/formatters';
import type { DadosRescisao, DadosFgts, Verba } from './gerarTermoRescisaoPdf';

/** Motivo do cálculo -> código do catálogo de motivos do termo. */
export const MAPA_MOTIVO_CALC: Record<MotivoCalc, string> = {
  pedido_demissao: 'pedido_demissao',
  dispensa_sem_justa_causa: 'sem_justa_causa',
  dispensa_justa_causa: 'justa_causa',
  comum_acordo: 'acordo_484a',
  termino_contrato: 'termino_experiencia',
  outros: 'outros',
};

const normalizar = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

/**
 * Motivo do passo 1 -> código impresso no termo, respeitando a tabela.
 *
 * Usa o código mapeado quando ele existe na lista; se a empresa o renomeou,
 * procura pela linha cujo rótulo coincide com o rótulo do cálculo; se não
 * achar nenhuma, devolve o código mapeado (o PDF cai no catálogo).
 */
export function sugerirCodigoMotivo(
  motivo: MotivoCalc,
  motivos: { codigo: string; rotulo: string }[],
): string {
  const code = MAPA_MOTIVO_CALC[motivo] ?? 'outros';
  if (motivos.some((m) => m.codigo === code)) return code;
  const alvo = normalizar(MOTIVO_LABELS[motivo] ?? '');
  const porRotulo = motivos.find((m) => normalizar(m.rotulo) === alvo);
  return porRotulo?.codigo ?? code;
}

const brl = formatCurrency;
/** Explicação da base, compartilhada pela memória em texto e PDF. */
export function descreverBaseComMedias(step1: Step1Data): string[] {
  const medias = (step1.verbasBase || []).filter(v => (v.aplicacao ?? 'base') === 'base' && v.valor);
  if (!medias.length) return [];
  const total = medias.reduce((s, v) => s + v.valor, 0);
  return [
    `Salário mensal: ${brl(step1.salarioMensal)}.`,
    ...medias.map(v => `${v.descricao?.trim() || 'Média / verba habitual'}: ${brl(v.valor)} (${v.calcularNoSaldo === false ? 'somente composição da base; não paga no saldo' : 'compõe a base e é paga proporcionalmente no saldo'}).`),
    `Base com médias: ${brl(step1.salarioMensal)} + ${brl(total)} = ${brl(getBaseCalculo(step1))}.`,
  ];
}
const iso = (d: Date | null) =>
  d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : '';

/** Monta o objeto do novo PDF a partir do resultado que a calculadora já produziu (sem recalcular verbas). */
export function montarDadosRescisao(
  step1: Step1Data,
  step2: Step2Data,
  step3: Step3Data,
  verbas: VerbaRescisoria[],
  motivoCodigo?: string,
): DadosRescisao {
  const sal = getBaseCalculo(step1);
  const ativas = verbas.filter((v) => v.valor !== 0);
  const valor = (id: string) => verbas.find((v) => v.id === id && v.valor !== 0)?.valor ?? 0;
  const periodos = detalharPeriodosFerias(step1);
  const decimo = sal * (step2.meses13Proporcional / 12);
  const totalFerias = valor('ferias_proporcionais') + valor('ferias_vencidas');

  const memoriaOriginal = (v: VerbaRescisoria): Verba['memoria'] => {
    switch (v.id) {
      case 'saldo_salario':
        return { formula: 'Salário mensal ÷ 30 × dias trabalhados', calculo: `${brl(step1.salarioMensal)} ÷ 30 × ${Math.min(step2.diasTrabalhadosMes, 30)} = ${brl(v.valor)}` };
      case '13_proporcional':
        return { formula: 'Salário × meses ÷ 12', calculo: `${brl(sal)} × ${step2.meses13Proporcional}/12 = ${brl(v.valor)}` };
      case 'ferias_proporcionais':
        return {
          formula: 'Salário × meses ÷ 12',
          calculo: `${brl(sal)} × ${step2.mesesFeriasProporcional}/12 = ${brl(v.valor)}`,
          detalhes: periodos.proporcionais.map((p, i) => ({ rotulo: `Período ${i + 1}`, valor: p })),
        };
      case 'ferias_vencidas':
        return {
          formula: 'Salário × períodos vencidos',
          calculo: `${brl(sal)} × ${step1.periodosVencidos} = ${brl(v.valor)}`,
          detalhes: periodos.vencidas.map((p, i) => ({ rotulo: `Período ${i + 1}`, valor: p })),
        };
      case 'terco_ferias':
        return { formula: 'Férias ÷ 3', calculo: `${brl(totalFerias)} ÷ 3 = ${brl(v.valor)}` };
      case 'aviso_previo_indenizado':
        return { formula: 'Salário ÷ 30 × dias de aviso', calculo: `${brl(sal)} ÷ 30 × ${step1.diasAvisoPrevioIndenizado} = ${brl(v.valor)}` };
      case 'dias_indenizados_ano':
        return { formula: 'Salário ÷ 30 × 3 dias por ano completo', calculo: `${v.referencia} = ${brl(v.valor)}` };
      case 'reflexo_aviso_13':
      case 'reflexo_aviso_ferias':
        return { formula: 'Salário ÷ 12 × avos da projeção do aviso', calculo: `${brl(sal)} ÷ 12 × ${v.referencia} = ${brl(v.valor)}` };
      case 'reflexo_aviso_terco':
        return { formula: 'Férias da projeção ÷ 3', calculo: `${brl(valor('reflexo_aviso_ferias'))} ÷ 3 = ${brl(v.valor)}` };
      case 'desconto_aviso':
        return { formula: 'Salário ÷ 30 × dias de aviso não cumpridos', calculo: `${brl(sal)} ÷ 30 × ${step1.diasAvisoDesconto} = ${brl(v.valor)}` };
      case 'fgts':
        return step2.fgtsManual ? { calculo: `Valor informado: ${brl(v.valor)}` } : { formula: '8% × base do período (detalhamento no quadro de FGTS)' };
      case 'fgts_aviso': {
        const base = valor('aviso_previo_indenizado') + valor('dias_indenizados_ano') + valor('reflexo_aviso_13');
        return { formula: '8% × (aviso indenizado + dias por ano + reflexo no 13º)', calculo: `8% × ${brl(base)} = ${brl(v.valor)}`, observacao: 'Férias indenizadas e 1/3 não integram a base.' };
      }
      case 'fgts_outros_creditos': {
        const base = (step2.outrosCreditos || []).reduce((a, c, i) => (c.incideFGTS ? a + valor(`outros_creditos_${i}`) : a), 0);
        return { formula: '8% × verbas adicionais com FGTS', calculo: `8% × ${brl(base)} = ${brl(v.valor)}` };
      }
      case 'multa_fgts': {
        const base = valor('fgts') + valor('fgts_aviso') + valor('fgts_outros_creditos');
        return { formula: `${step1.percentualMultaFGTS}% × FGTS depositado`, calculo: `${step1.percentualMultaFGTS}% × ${brl(base)} = ${brl(v.valor)}` };
      }
      default:
        return v.referencia ? { calculo: `${v.referencia} = ${brl(v.valor)}` } : undefined;
    }
  };

  const idsComBase = new Set(['13_proporcional', 'ferias_proporcionais', 'ferias_vencidas',
    'aviso_previo_indenizado', 'dias_indenizados_ano', 'reflexo_aviso_13', 'reflexo_aviso_ferias', 'desconto_aviso']);
  const composicao = descreverBaseComMedias(step1);
  // Verbas cuja conta é escrita com os dados dos passos 1 e 2: se o valor foi
  // ajustado à mão na tabela, a memória mostra a conta original e avisa do ajuste.
  const idsComConta = new Set([...idsComBase, 'saldo_salario']);
  const originais = new Map(calcularVerbas(step1, step2).map((o) => [o.id, o.valor]));
  const ajustadaManualmente = (v: VerbaRescisoria) => {
    const original = originais.get(v.id);
    return idsComConta.has(v.id) && original !== undefined && Math.round(Math.abs(original - v.valor) * 100) > 1 ? original : undefined;
  };
  const memoria = (v: VerbaRescisoria): Verba['memoria'] => {
    const original = ajustadaManualmente(v);
    let m = memoriaOriginal(original === undefined ? v : { ...v, valor: original });
    if (original !== undefined) {
      m = { ...m, observacao: [`Valor ajustado manualmente: ${brl(v.valor)}.`, m?.observacao].filter(Boolean).join('\n') };
    }
    const match = v.id.match(/^outros_(creditos|descontos)_(\d+)$/);
    const extra = match ? (match[1] === 'creditos' ? step2.outrosCreditos : step2.outrosDescontos)[Number(match[2])] : undefined;
    const tipo = extra?.tipoCalculo;
    const usaBaseExtra = tipo && tipo !== 'manual' && !extra?.isDSR;
    if (usaBaseExtra) {
      const divisor = tipo === 'dias' ? DIVISOR_DIAS : DIVISOR_HORAS;
      const adicional = extra.adicionalPercent ?? (tipo === 'hora_extra' ? 50 : 20);
      const fator = tipo === 'hora_extra' ? ` × (1 + ${adicional}%)` : tipo === 'adicional_noturno' ? ` × ${adicional}%` : '';
      m = { formula: `Base com médias ÷ ${divisor} × quantidade${fator}`,
        calculo: `${brl(sal)} ÷ ${divisor} × ${(extra.quantidade || 0).toLocaleString('pt-BR', { maximumFractionDigits: 6 })}${fator} = ${brl(v.valor)}` };
    } else if (extra && !extra.isDSR) {
      m = { calculo: `Valor informado: ${brl(v.valor)}`, observacao: 'Lançamento manual; sem aplicação automática de salário ou médias.' };
    }
    if (!(idsComBase.has(v.id) || v.id.startsWith('13_ano_') || usaBaseExtra) || !composicao.length) return m;
    return { ...m, observacao: ['Composição da base de cálculo:', ...composicao, m?.observacao].filter(Boolean).join('\n') };
  };

  const referencia = (v: VerbaRescisoria): string | undefined => {
    if (v.referencia && v.referencia !== '-') return v.referencia;
    const match = v.id.match(/^outros_(creditos|descontos)_(\d+)$/);
    const extra = match ? (match[1] === 'creditos' ? step2.outrosCreditos : step2.outrosDescontos)[Number(match[2])] : undefined;
    const ref = extra ? referenciaLinha(extra) : v.referencia;
    return ref || undefined;
  };

  const lista: Verba[] = ativas.map((v) => ({
    descricao: v.verba,
    referencia: referencia(v),
    valor: Math.abs(v.valor),
    natureza: v.tipo === 'debito' ? 'desconto' : 'provento',
    memoria: memoria(v),
  }));

  let fgts: DadosFgts | undefined;
  if (step1.calculaFGTS && valor('fgts') && !step2.fgtsManual && step1.dataAdmissao && step1.dataDesligamento) {
    const det = calcularFgtsDetalhado(sal, step1.dataAdmissao, step1.dataDesligamento, decimo, step2.incluir13AnosAnteriores, step2.diasTrabalhadosMes, step1.fgtsApenasMesRescisao, getBaseFgtsMesRescisao(verbas));
    const outras: { rotulo: string; base: number }[] = [];
    if (valor('fgts_aviso')) outras.push({ rotulo: 'Aviso prévio indenizado e reflexos', base: valor('aviso_previo_indenizado') + valor('dias_indenizados_ano') + valor('reflexo_aviso_13') });
    fgts = {
      meses: det.meses.map((m) => ({ competencia: m.mes, dias: m.diasTrabalhados, base: m.valorBase })),
      base13: det.baseDecimo + det.base13Anterior || undefined,
      outrasBases: outras,
      pagoNoTermo: true, // a calculadora já inclui o FGTS nas verbas e no líquido
    };
  }

  let avisoPrevio: string | undefined;
  if (valor('aviso_previo_indenizado')) {
    const dias = step1.diasAvisoPrevioIndenizado + (valor('dias_indenizados_ano') ? Number((verbas.find((v) => v.id === 'dias_indenizados_ano')?.referencia.match(/= (\d+)/) ?? [])[1] ?? 0) : 0);
    avisoPrevio = `Indenizado – ${dias} dias`;
  } else if (valor('desconto_aviso')) {
    avisoPrevio = `Descontado – ${step1.diasAvisoDesconto} dias`;
  }

  const empresa = step3.empregadorTipo === 'empresa';
  const codigo = motivoCodigo || MAPA_MOTIVO_CALC[step1.motivo];
  const rotuloCalc = step1.motivo === 'outros' ? (step1.motivoOutroTexto || 'Outros') : MOTIVO_LABELS[step1.motivo];
  const desl = iso(step1.dataDesligamento);

  return {
    empregador: {
      nome: step3.empregadorNome || '[NOME DO EMPREGADOR]',
      documento: ((empresa ? step3.empregadorCNPJ : step3.empregadorCPF) || '').replace(/\D/g, ''),
      endereco: step3.empregadorEndereco || undefined,
    },
    empregado: { nome: step3.empregadoNome || '[NOME DO EMPREGADO]', cpf: (step3.empregadoCPF || '').replace(/\D/g, ''), endereco: step3.empregadoEndereco || undefined },
    contrato: { admissao: iso(step1.dataAdmissao), desligamento: desl, salarioBase: step1.salarioMensal, avisoPrevio },
    motivoCodigo: codigo,
    motivoRotuloLivre: rotuloCalc,
    verbas: lista,
    fgts,
    local: step3.localAssinatura || '',
    dataAssinatura: step3.dataAssinatura || desl || undefined,
  };
}
