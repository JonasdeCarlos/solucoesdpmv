import { base13AnosAnteriores } from './fgtsDetail';
export type MotivoRescisao =
  | 'pedido_demissao'
  | 'dispensa_sem_justa_causa'
  | 'dispensa_justa_causa'
  | 'comum_acordo'
  | 'termino_contrato'
  | 'outros';

export const MOTIVO_LABELS: Record<MotivoRescisao, string> = {
  pedido_demissao: 'Pedido de demissão',
  dispensa_sem_justa_causa: 'Dispensa sem justa causa',
  dispensa_justa_causa: 'Dispensa por justa causa',
  comum_acordo: 'Rescisão em comum acordo (art. 484-A)',
  termino_contrato: 'Término de contrato por prazo determinado / experiência',
  outros: 'Outros',
};

export const MOTIVO_TERMO_TITULO: Record<MotivoRescisao, string> = {
  pedido_demissao: 'POR PEDIDO DE DEMISSÃO',
  dispensa_sem_justa_causa: 'POR DISPENSA SEM JUSTA CAUSA',
  dispensa_justa_causa: 'POR DISPENSA POR JUSTA CAUSA',
  comum_acordo: 'POR RESCISÃO EM COMUM ACORDO (ART. 484-A CLT)',
  termino_contrato: 'POR TÉRMINO DE CONTRATO POR PRAZO DETERMINADO/EXPERIÊNCIA',
  outros: '',
};

export const MOTIVO_TERMO_CORPO: Record<MotivoRescisao, string> = {
  pedido_demissao: 'por pedido de demissão',
  dispensa_sem_justa_causa: 'por dispensa sem justa causa',
  dispensa_justa_causa: 'por dispensa por justa causa',
  comum_acordo: 'por rescisão em comum acordo (art. 484-A CLT)',
  termino_contrato: 'por término de contrato por prazo determinado',
  outros: '',
};

export interface Step1Data {
  dataAdmissao: Date | null;
  dataDesligamento: Date | null;
  salarioMensal: number;
  verbasBase?: VerbaBase[];
  motivo: MotivoRescisao;
  motivoOutroTexto: string;
  descontaAvisoPrevio: boolean;
  diasAvisoDesconto: number;
  temFeriasVencidas: boolean;
  periodosVencidos: number;
  calculaFGTS: boolean;
  fgtsApenasMesRescisao: boolean;
  calculaMultaFGTS: boolean;
  percentualMultaFGTS: number;
  calculaAvisoPrevioIndenizado: boolean;
  diasAvisoPrevioIndenizado: number;
  calcula13AnosAnteriores: boolean;
  anos13Selecionados: number[];
}

export interface VerbaBase {
  id: string;
  descricao: string;
  valor: number;
  /** 'base' = integra a base de todas as verbas; 'saldo' = só compõe o saldo do mês da rescisão */
  aplicacao?: 'base' | 'saldo';
  /** false = apenas compõe a base, sem pagamento proporcional no saldo. Ausente preserva cálculos anteriores. */
  calcularNoSaldo?: boolean;
}

/** Base de cálculo dos proventos = salário mensal + verbas adicionais habituais */
export function getBaseCalculo(step1: Step1Data): number {
  const extras = (step1.verbasBase || [])
    .filter((v) => (v.aplicacao ?? 'base') === 'base')
    .reduce((s, v) => s + (v.valor || 0), 0);
  return round2((step1.salarioMensal || 0) + extras);
}

/** Base das verbas habilitadas para pagamento no saldo do mês da rescisão. */
export function getBaseSaldo(step1: Step1Data): number {
  const extras = (step1.verbasBase || [])
    .filter((v) => v.calcularNoSaldo !== false)
    .reduce((s, v) => s + (v.valor || 0), 0);
  return round2((step1.salarioMensal || 0) + extras);
}

export interface Step2Data {
  diasTrabalhadosMes: number;
  meses13Proporcional: number;
  mesesFeriasProporcional: number;
  consideraTercoFerias: boolean;
  outrosDescontos: LinhaExtra[];
  outrosCreditos: LinhaExtra[];
  incluir13AnosAnteriores: boolean;
  fgtsManual: number | null;
}

export type TipoCalculoLinha = 'manual' | 'dias' | 'horas' | 'hora_extra' | 'adicional_noturno';

export interface LinhaExtra {
  id?: string;
  descricao: string;
  valor: number;
  tipoCalculo?: TipoCalculoLinha;
  quantidade?: number;
  adicionalPercent?: number;
  _horaInput?: string;
  calculaDSR?: boolean;
  diasUteis?: number;
  diasNaoUteis?: number;
  isDSR?: boolean;
  dsrParentId?: string;
  incideFGTS?: boolean;
}

/** Divisor mensal usado nas verbas por hora. */
export const DIVISOR_HORAS = 220;
/** Divisor mensal usado nas verbas por dia. */
export const DIVISOR_DIAS = 30;

/** Verba com valor derivado de base, divisor, quantidade e percentual (não digitado). */
export function linhaEhCalculada(linha: LinhaExtra): boolean {
  return !!linha.tipoCalculo && linha.tipoCalculo !== 'manual' && !linha.isDSR;
}

/** Verba com valor digitado pelo usuário; nunca é recalculada. */
export function linhaEhManual(linha: LinhaExtra): boolean {
  return !linha.isDSR && !linhaEhCalculada(linha);
}

export function temVerbaManual(step2: Step2Data): boolean {
  return [...(step2.outrosCreditos || []), ...(step2.outrosDescontos || [])]
    .some((l) => linhaEhManual(l) && (l.valor || 0) > 0);
}

/**
 * Único cálculo das verbas adicionais: sempre a partir da base atual,
 * do divisor, da quantidade e do percentual. Linhas manuais mantêm o valor digitado.
 */
export function calcularValorLinha(linha: LinhaExtra, base: number): number {
  if (!linhaEhCalculada(linha)) return linha.valor || 0;
  const qtd = linha.quantidade || 0;
  const b = base || 0;
  switch (linha.tipoCalculo) {
    case 'dias':
      return round2((b / DIVISOR_DIAS) * qtd);
    case 'horas':
      return round2((b / DIVISOR_HORAS) * qtd);
    case 'hora_extra':
      return round2((b / DIVISOR_HORAS) * qtd * (1 + (linha.adicionalPercent ?? 50) / 100));
    case 'adicional_noturno':
      return round2((b / DIVISOR_HORAS) * qtd * ((linha.adicionalPercent ?? 20) / 100));
    default:
      return linha.valor || 0;
  }
}

/** Refaz os valores das linhas calculadas e, em seguida, dos DSRs que dependem delas. */
export function resolverLinhas(linhas: LinhaExtra[], base: number): LinhaExtra[] {
  const calculadas = (linhas || []).map((l) => {
    if (!linhaEhCalculada(l)) return l;
    const valor = calcularValorLinha(l, base);
    return valor === l.valor ? l : { ...l, valor };
  });
  return calculadas.map((l) => {
    if (!l.isDSR || !l.dsrParentId) return l;
    const pai = calculadas.find((p) => p.id === l.dsrParentId);
    if (!pai) return l;
    const du = pai.diasUteis || 0;
    const dnu = pai.diasNaoUteis || 0;
    const valor = du > 0 ? round2((pai.valor / du) * dnu) : 0;
    return valor === l.valor ? l : { ...l, valor };
  });
}

/** Passo 2 com todas as verbas calculadas refeitas pela base atual. Devolve o mesmo objeto se nada mudou. */
export function resolverStep2(step1: Step1Data, step2: Step2Data): Step2Data {
  const base = getBaseCalculo(step1);
  const outrosCreditos = resolverLinhas(step2.outrosCreditos || [], base);
  const outrosDescontos = resolverLinhas(step2.outrosDescontos || [], base);
  const igual = (a: LinhaExtra[], b: LinhaExtra[]) => a.length === b.length && a.every((l, i) => l === b[i]);
  if (igual(outrosCreditos, step2.outrosCreditos || []) && igual(outrosDescontos, step2.outrosDescontos || [])) return step2;
  return { ...step2, outrosCreditos, outrosDescontos };
}

/** 58,97 -> "58:58 h"; 74,20 -> "74:12 h". Apenas exibição: o cálculo usa a quantidade decimal. */
export function formatarHorasReferencia(quantidade: number): string {
  const totalMin = Math.round((quantidade || 0) * 60);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return `${h}:${String(m).padStart(2, '0')} h`;
}

/** Coluna REFERÊNCIA das verbas adicionais. */
export function referenciaLinha(linha: LinhaExtra): string {
  const porHora = linha.tipoCalculo === 'horas' || linha.tipoCalculo === 'hora_extra' || linha.tipoCalculo === 'adicional_noturno';
  return porHora && !linha.isDSR ? formatarHorasReferencia(linha.quantidade || 0) : '-';
}

export interface VerbaRescisoria {
  id: string;
  verba: string;
  referencia: string;
  valor: number;
  tipo: 'credito' | 'debito';
}

/** Base mensal efetivamente paga, sem médias usadas apenas nos reflexos. */
export function getBaseFgtsMesRescisao(verbas: VerbaRescisoria[]): number {
  return round2(verbas
    .filter(v => v.tipo === 'credito' && (v.id === 'saldo_salario' || v.id.startsWith('saldo_verba_')))
    .reduce((total, v) => total + (v.valor || 0), 0));
}

export interface Step3Data {
  empregadorNome: string;
  empregadorCPF: string;
  empregadorEndereco: string;
  empregadorTipo: 'domestico' | 'empresa';
  empregadorCNPJ: string;
  empregadoNome: string;
  empregadoCPF: string;
  empregadoEndereco: string;
  localAssinatura: string;
  dataAssinatura: string;
}

export function calcularVerbas(step1: Step1Data, step2Informado: Step2Data): VerbaRescisoria[] {
  // Verbas adicionais calculadas são sempre refeitas pela base atual (nunca valor congelado).
  const step2 = resolverStep2(step1, step2Informado);
  const verbas: VerbaRescisoria[] = [];
  const sal = getBaseCalculo(step1);

  // Saldo de salário (teto: 30/30 = salário integral) — apenas o salário mensal
  const diasSaldo = Math.min(step2.diasTrabalhadosMes, 30);
  const proporcional = (v: number) => (diasSaldo >= 30 ? v : (v / 30) * diasSaldo);
  verbas.push({
    id: 'saldo_salario',
    verba: 'Saldo de salário',
    referencia: `${diasSaldo}/30 dias`,
    valor: round2(proporcional(step1.salarioMensal || 0)),
    tipo: 'credito',
  });

  // Apenas verbas habilitadas para pagamento saem em linha própria no saldo.
  (step1.verbasBase || []).forEach((vb) => {
    if (!vb.valor || vb.calcularNoSaldo === false) return;
    verbas.push({
      id: `saldo_verba_${vb.id}`,
      verba: vb.descricao?.trim() || 'Verba adicional',
      referencia: `${diasSaldo}/30 dias`,
      valor: round2(proporcional(vb.valor)),
      tipo: 'credito',
    });
  });

  // 13º proporcional
  const decimo = sal * (step2.meses13Proporcional / 12);
  verbas.push({
    id: '13_proporcional',
    verba: '13º salário proporcional',
    referencia: `${step2.meses13Proporcional}/12`,
    valor: round2(decimo),
    tipo: 'credito',
  });

  // Férias proporcionais
  const feriasProp = sal * (step2.mesesFeriasProporcional / 12);
  verbas.push({
    id: 'ferias_proporcionais',
    verba: 'Férias proporcionais',
    referencia: `${step2.mesesFeriasProporcional}/12`,
    valor: round2(feriasProp),
    tipo: 'credito',
  });

  // Férias vencidas
  let totalFerias = feriasProp;
  if (step1.temFeriasVencidas && step1.periodosVencidos > 0) {
    const feriasVenc = sal * step1.periodosVencidos;
    verbas.push({
      id: 'ferias_vencidas',
      verba: 'Férias vencidas',
      referencia: `${step1.periodosVencidos} período(s)`,
      valor: round2(feriasVenc),
      tipo: 'credito',
    });
    totalFerias += feriasVenc;
  }

  // 1/3 férias
  if (step2.consideraTercoFerias) {
    const terco = totalFerias / 3;
    verbas.push({
      id: 'terco_ferias',
      verba: '1/3 constitucional sobre férias',
      referencia: '1/3',
      valor: round2(terco),
      tipo: 'credito',
    });
  }

  // Aviso prévio indenizado + dias por ano completo + reflexos (projeção)
  if (step1.calculaAvisoPrevioIndenizado) {
    const diasAvisoBase = step1.diasAvisoPrevioIndenizado;
    const avisoBase = (sal / 30) * diasAvisoBase;
    verbas.push({
      id: 'aviso_previo_indenizado',
      verba: 'Aviso prévio indenizado',
      referencia: `${diasAvisoBase} dias`,
      valor: round2(avisoBase),
      tipo: 'credito',
    });

    // Dias indenizados por ano completo (3 dias por ano completo de serviço)
    let anosCompletos = 0;
    if (step1.dataAdmissao && step1.dataDesligamento) {
      const totalMeses = diffMonthsFull(step1.dataAdmissao, step1.dataDesligamento);
      anosCompletos = Math.floor(totalMeses / 12);
    }
    const diasPorAno = Math.min(anosCompletos * 3, 60); // Lei 12.506/2011: máx. 90 dias no total
    let valorDiasPorAno = 0;
    if (diasPorAno > 0) {
      valorDiasPorAno = (sal / 30) * diasPorAno;
      verbas.push({
        id: 'dias_indenizados_ano',
        verba: 'Dias indenizados por ano completo',
        referencia: `${anosCompletos} ano(s) × 3 = ${diasPorAno} dias`,
        valor: round2(valorDiasPorAno),
        tipo: 'credito',
      });
    }

    // Total de dias para projeção = aviso base + dias por ano
    const diasTotalProjecao = diasAvisoBase + diasPorAno;
    const mesesProjecao = diasTotalProjecao / 30;
    const avosProjecao = Math.round(mesesProjecao);

    // Projeção no 13º
    const reflexo13 = (sal / 12) * mesesProjecao;
    verbas.push({
      id: 'reflexo_aviso_13',
      verba: '13º salário — projeção aviso prévio',
      referencia: `${avosProjecao}/12 avos`,
      valor: round2(reflexo13),
      tipo: 'credito',
    });

    // Projeção nas férias
    const reflexoFerias = (sal / 12) * mesesProjecao;
    verbas.push({
      id: 'reflexo_aviso_ferias',
      verba: 'Férias — projeção aviso prévio',
      referencia: `${avosProjecao}/12 avos`,
      valor: round2(reflexoFerias),
      tipo: 'credito',
    });

    // 1/3 sobre férias da projeção
    if (step2.consideraTercoFerias) {
      const tercoReflexo = reflexoFerias / 3;
      verbas.push({
        id: 'reflexo_aviso_terco',
        verba: '1/3 férias — projeção aviso prévio',
        referencia: '1/3',
        valor: round2(tercoReflexo),
        tipo: 'credito',
      });
    }
  }

  // Desconto aviso prévio (pedido demissão)
  if (step1.motivo === 'pedido_demissao' && step1.descontaAvisoPrevio) {
    const desc = (sal / 30) * step1.diasAvisoDesconto;
    verbas.push({
      id: 'desconto_aviso',
      verba: 'Desconto aviso prévio',
      referencia: `${step1.diasAvisoDesconto} dias`,
      valor: round2(desc),
      tipo: 'debito',
    });
  }

  // FGTS
  if (step1.calculaFGTS) {
    let fgtsTotal: number;
    if (step2.fgtsManual !== null && step2.fgtsManual > 0) {
      fgtsTotal = step2.fgtsManual;
    } else {
      // Calcula base FGTS mês a mês: salário/30 × dias trabalhados no mês
      let baseFGTS = 0;
      if (step1.dataAdmissao && step1.dataDesligamento) {
        const start = new Date(step1.dataAdmissao);
        const end = new Date(step1.dataDesligamento);

        // Itera mês a mês do contrato
        const cursor = new Date(start.getFullYear(), start.getMonth(), 1);
        while (cursor.getFullYear() < end.getFullYear() || 
               (cursor.getFullYear() === end.getFullYear() && cursor.getMonth() <= end.getMonth())) {
          const year = cursor.getFullYear();
          const month = cursor.getMonth();
          const totalDiasNoMes = new Date(year, month + 1, 0).getDate();

          const isFirstMonth = year === start.getFullYear() && month === start.getMonth();
          const isLastMonth = year === end.getFullYear() && month === end.getMonth();

          // Modo "apenas mês de rescisão": pula meses anteriores (empregador já recolheu)
          if (step1.fgtsApenasMesRescisao && !isLastMonth) {
            cursor.setMonth(cursor.getMonth() + 1);
            continue;
          }

          let diasTrabalhados: number;
          if (isFirstMonth && isLastMonth) {
            // Usa o mesmo nº de dias informado pelo usuário (saldo de salário)
            diasTrabalhados = Math.min(step2.diasTrabalhadosMes, 30);
          } else if (isFirstMonth) {
            const diasReais = totalDiasNoMes - start.getDate() + 1;
            diasTrabalhados = start.getDate() === 1 ? 30 : diasReais;
          } else if (isLastMonth) {
            // Mês do desligamento: usa o mesmo valor informado no saldo de salário
            diasTrabalhados = Math.min(step2.diasTrabalhadosMes, 30);
          } else {
            // Mês completo: sempre salário integral (padrão CLT)
            diasTrabalhados = 30;
          }

          // FGTS: mês completo = salário integral; parcial = proporcional
          baseFGTS += isLastMonth
            ? getBaseFgtsMesRescisao(verbas)
            : (diasTrabalhados >= 30 ? sal : (sal / 30) * diasTrabalhados);

          cursor.setMonth(cursor.getMonth() + 1);
        }
      }
      // Adiciona 13º proporcional à base
      baseFGTS += decimo;
      if (!step1.fgtsApenasMesRescisao && step2.incluir13AnosAnteriores) {
        if (step1.dataAdmissao && step1.dataDesligamento) {
          baseFGTS += base13AnosAnteriores(sal, step1.dataAdmissao, step1.dataDesligamento);
        }
      }
      fgtsTotal = baseFGTS * 0.08;
    }
    verbas.push({
      id: 'fgts',
      verba: 'FGTS do período',
      referencia: '8%',
      valor: round2(fgtsTotal),
      tipo: 'credito',
    });

    // FGTS sobre aviso prévio indenizado, dias por ano e reflexos
    let fgtsSobreAviso = 0;
    if (step1.calculaAvisoPrevioIndenizado) {
      const diasAvisoBase = step1.diasAvisoPrevioIndenizado;
      let anosComp = 0;
      if (step1.dataAdmissao && step1.dataDesligamento) {
        anosComp = Math.floor(diffMonthsFull(step1.dataAdmissao, step1.dataDesligamento) / 12);
      }
      const diasPorAno = Math.min(anosComp * 3, 60); // Lei 12.506/2011: máx. 90 dias no total
      const diasTotalProj = diasAvisoBase + diasPorAno;
      const avisoVal = (sal / 30) * diasAvisoBase;
      const valDiasPorAno = (sal / 30) * diasPorAno;
      const mesesProj = diasTotalProj / 30;
      const reflexo13 = (sal / 12) * mesesProj;
      const reflexoFerias = (sal / 12) * mesesProj;
      const tercoReflexo = step2.consideraTercoFerias ? reflexoFerias / 3 : 0;
      // Férias indenizadas e 1/3 não incidem FGTS (Lei 8.036/90 art. 15 §6º; OJ 195 SDI-1)
      void reflexoFerias; void tercoReflexo;
      const baseAviso = avisoVal + valDiasPorAno + reflexo13;
      fgtsSobreAviso = baseAviso * 0.08;
      verbas.push({
        id: 'fgts_aviso',
        verba: 'FGTS sobre aviso prévio e reflexos',
        referencia: '8%',
        valor: round2(fgtsSobreAviso),
        tipo: 'credito',
      });
    }

    // FGTS sobre outros créditos marcados com incidência
    let fgtsSobreCreditos = 0;
    const baseCreditosFGTS = (step2.outrosCreditos || [])
      .filter((c) => c.incideFGTS && c.valor > 0)
      .reduce((acc, c) => acc + c.valor, 0);
    if (baseCreditosFGTS > 0) {
      fgtsSobreCreditos = baseCreditosFGTS * 0.08;
      verbas.push({
        id: 'fgts_outros_creditos',
        verba: 'FGTS sobre verbas adicionais',
        referencia: '8%',
        valor: round2(fgtsSobreCreditos),
        tipo: 'credito',
      });
    }

    // Multa FGTS (sobre FGTS total + FGTS aviso + FGTS verbas adicionais)
    if (step1.calculaMultaFGTS && step1.percentualMultaFGTS > 0) {
      const fgtsTotalComAviso = fgtsTotal + fgtsSobreAviso + fgtsSobreCreditos;
      const multa = fgtsTotalComAviso * (step1.percentualMultaFGTS / 100);
      verbas.push({
        id: 'multa_fgts',
        verba: 'Multa FGTS',
        referencia: `${step1.percentualMultaFGTS}%`,
        valor: round2(multa),
        tipo: 'credito',
      });
    }
  }

  // 13º de anos anteriores
  if (step1.calcula13AnosAnteriores && step1.anos13Selecionados.length > 0) {
    for (const ano of step1.anos13Selecionados) {
      // Verificar quantos meses trabalhou naquele ano
      const inicioAno = new Date(ano, 0, 1);
      const fimAno = new Date(ano, 11, 31);
      const inicioEfetivo = step1.dataAdmissao && step1.dataAdmissao > inicioAno ? step1.dataAdmissao : inicioAno;
      const fimEfetivo = step1.dataDesligamento && step1.dataDesligamento < fimAno ? step1.dataDesligamento : fimAno;
      const mesesNoAno = Math.min(12, diffMonthsFull(inicioEfetivo, fimEfetivo));
      const valor13Ano = sal * (mesesNoAno / 12);
      verbas.push({
        id: `13_ano_${ano}`,
        verba: `13º salário — ${ano}`,
        referencia: `${mesesNoAno}/12`,
        valor: round2(valor13Ano),
        tipo: 'credito',
      });
    }
  }

  // Outros créditos (múltiplas linhas)
  if (step2.outrosCreditos.length > 0) {
    step2.outrosCreditos.forEach((c, idx) => {
      if (c.valor > 0) {
        verbas.push({
          id: `outros_creditos_${idx}`,
          verba: c.descricao || 'Outros créditos',
          referencia: referenciaLinha(c),
          valor: round2(c.valor),
          tipo: 'credito',
        });
      }
    });
  }

  // Outros descontos (múltiplas linhas)
  if (step2.outrosDescontos.length > 0) {
    step2.outrosDescontos.forEach((d, idx) => {
      if (d.valor > 0) {
        verbas.push({
          id: `outros_descontos_${idx}`,
          verba: d.descricao || 'Outros descontos',
          referencia: referenciaLinha(d),
          valor: round2(d.valor),
          tipo: 'debito',
        });
      }
    });
  }

  return verbas;
}

export function calcularTotal(verbas: VerbaRescisoria[]): number {
  return round2(verbas.reduce((acc, v) => v.tipo === 'credito' ? acc + v.valor : acc - v.valor, 0));
}

/**
 * Recalcula verbas dependentes (reflexos) a partir dos valores atuais das verbas-base.
 * Útil após edição manual de uma linha (ex.: saldo de salário, férias, aviso prévio)
 * para que 1/3 férias, projeção do aviso, FGTS sobre aviso e multa FGTS sejam
 * atualizados automaticamente.
 */
export function recalcDependents(
  verbas: VerbaRescisoria[],
  step1: Step1Data,
  step2: Step2Data
): VerbaRescisoria[] {
  const next = verbas.map(v => ({ ...v }));
  const byId = (id: string) => next.find(v => v.id === id);
  const valOf = (id: string) => byId(id)?.valor ?? 0;
  const setVal = (id: string, valor: number) => {
    const v = byId(id);
    if (v) v.valor = round2(valor);
  };

  // 1/3 constitucional sobre férias (proporcionais + vencidas)
  if (step2.consideraTercoFerias && byId('terco_ferias')) {
    const totalFerias = valOf('ferias_proporcionais') + valOf('ferias_vencidas');
    setVal('terco_ferias', totalFerias / 3);
  }

  // 1/3 sobre férias da projeção do aviso prévio
  if (byId('reflexo_aviso_terco')) {
    setVal('reflexo_aviso_terco', valOf('reflexo_aviso_ferias') / 3);
  }

  // FGTS do período — recomputa a partir das verbas editadas (saldo / 13º)
  // quando o FGTS não foi informado manualmente.
  if (byId('fgts') && step1.calculaFGTS && (step2.fgtsManual === null || step2.fgtsManual <= 0)) {
    const sal = getBaseCalculo(step1);
    let baseSalarial = 0;
    if (step1.dataAdmissao && step1.dataDesligamento) {
      const start = new Date(step1.dataAdmissao);
      const end = new Date(step1.dataDesligamento);
      const cursor = step1.fgtsApenasMesRescisao
        ? new Date(end.getFullYear(), end.getMonth(), 1)
        : new Date(start.getFullYear(), start.getMonth(), 1);
      while (
        cursor.getFullYear() < end.getFullYear() ||
        (cursor.getFullYear() === end.getFullYear() && cursor.getMonth() <= end.getMonth())
      ) {
        const year = cursor.getFullYear();
        const month = cursor.getMonth();
        const totalDiasNoMes = new Date(year, month + 1, 0).getDate();
        const isFirstMonth = year === start.getFullYear() && month === start.getMonth();
        const isLastMonth = year === end.getFullYear() && month === end.getMonth();

        let valorBase: number;
        if (isLastMonth) {
          // Saldo de salário + verbas adicionais do mês (possivelmente editados)
          valorBase = getBaseFgtsMesRescisao(next);
        } else if (isFirstMonth) {
          const diasReais = totalDiasNoMes - start.getDate() + 1;
          const dias = start.getDate() === 1 ? 30 : diasReais;
          valorBase = dias >= 30 ? sal : (sal / 30) * dias;
        } else {
          valorBase = sal;
        }
        baseSalarial += valorBase;
        cursor.setMonth(cursor.getMonth() + 1);
      }
    }
    let base13Anterior = 0;
    if (!step1.fgtsApenasMesRescisao && step2.incluir13AnosAnteriores && step1.dataAdmissao && step1.dataDesligamento) {
      base13Anterior = base13AnosAnteriores(sal, step1.dataAdmissao, step1.dataDesligamento);
    }
    const baseTotal = baseSalarial + valOf('13_proporcional') + base13Anterior;
    setVal('fgts', baseTotal * 0.08);
  }

  // FGTS sobre aviso prévio e reflexos (8% sobre as bases)
  if (byId('fgts_aviso')) {
    const base =
      valOf('aviso_previo_indenizado') +
      valOf('dias_indenizados_ano') +
      valOf('reflexo_aviso_13');
    setVal('fgts_aviso', base * 0.08);
  }

  // FGTS sobre outros créditos com incidência marcada
  if (byId('fgts_outros_creditos')) {
    const base = (step2.outrosCreditos || [])
      .reduce((acc, c, index) => {
        const atual = byId(`outros_creditos_${index}`);
        return c.incideFGTS && atual?.tipo === 'credito' ? acc + atual.valor : acc;
      }, 0);
    setVal('fgts_outros_creditos', base * 0.08);
  }

  // Multa FGTS (sobre FGTS + FGTS aviso + FGTS outros créditos)
  if (byId('multa_fgts') && step1.calculaMultaFGTS && step1.percentualMultaFGTS > 0) {
    const baseMulta = valOf('fgts') + valOf('fgts_aviso') + valOf('fgts_outros_creditos');
    setVal('multa_fgts', baseMulta * (step1.percentualMultaFGTS / 100));
  }

  return next;
}

export interface DivergenciaVerba {
  id: string;
  descricao: string;
  atual: number;
  recalculado: number;
  diferenca: number;
}

const linhasComId = (step2: Step2Data) => [
  ...(step2.outrosCreditos || []).map((linha, i) => ({ linha, id: `outros_creditos_${i}` })),
  ...(step2.outrosDescontos || []).map((linha, i) => ({ linha, id: `outros_descontos_${i}` })),
];

/**
 * Refaz a conta de cada verba calculada e compara com o valor exibido.
 * Divergência acima de R$ 0,01 é devolvida; verbas manuais ou excluídas são ignoradas.
 */
export function conferirVerbasCalculadas(
  verbas: VerbaRescisoria[],
  step1: Step1Data,
  step2: Step2Data,
): DivergenciaVerba[] {
  const original = linhasComId(step2);
  const refeito = linhasComId(resolverStep2(step1, step2));
  const divergencias: DivergenciaVerba[] = [];
  refeito.forEach(({ linha, id }, i) => {
    const derivada = linhaEhCalculada(linha) || (linha.isDSR && !!linha.dsrParentId && linhaEhCalculada(
      [...(step2.outrosCreditos || []), ...(step2.outrosDescontos || [])].find((p) => p.id === linha.dsrParentId) || { descricao: '', valor: 0 },
    ));
    if (!derivada) return;
    const verba = verbas.find((v) => v.id === id);
    if (!verba || verba.valor === 0) return;
    const diferenca = round2(linha.valor - verba.valor);
    if (Math.round(Math.abs(diferenca) * 100) > 1) {
      divergencias.push({ id, descricao: verba.verba || original[i].linha.descricao, atual: verba.valor, recalculado: linha.valor, diferenca });
    }
  });
  return divergencias;
}

/**
 * Atualiza apenas as verbas calculadas e refaz a cadeia (FGTS sobre verbas adicionais,
 * multa, totais), preservando os demais ajustes feitos na tabela.
 */
export function atualizarVerbasCalculadas(
  verbas: VerbaRescisoria[],
  step1: Step1Data,
  step2: Step2Data,
): { step2: Step2Data; verbas: VerbaRescisoria[]; alteradas: DivergenciaVerba[] } {
  const alteradas = conferirVerbasCalculadas(verbas, step1, step2);
  const novoStep2 = resolverStep2(step1, step2);
  if (alteradas.length === 0) return { step2: novoStep2, verbas, alteradas };
  const porId = new Map(linhasComId(novoStep2).map(({ linha, id }) => [id, linha]));
  const ajustadas = verbas.map((v) => {
    const alterada = alteradas.find((d) => d.id === v.id);
    if (!alterada) return v;
    const linha = porId.get(v.id);
    const referencia = linha && (!v.referencia || v.referencia === '-') ? referenciaLinha(linha) : v.referencia;
    return { ...v, valor: alterada.recalculado, referencia };
  });
  return { step2: novoStep2, verbas: recalcDependents(ajustadas, step1, novoStep2), alteradas };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function diffMonthsFull(start: Date, end: Date): number {
  const years = end.getFullYear() - start.getFullYear();
  const months = end.getMonth() - start.getMonth();
  const days = end.getDate() - start.getDate();
  let total = years * 12 + months;
  if (days >= 15) total += 1;
  return Math.max(0, total);
}
