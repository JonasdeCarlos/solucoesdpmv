export interface ReciboLinha {
  id: string;
  descricao: string;
  pd: 'P' | 'D';
  ref: string;
  valor: number;
  incideFGTS: boolean;
  tipoCalculo: 'manual' | 'dias' | 'horas' | 'hora_extra' | 'adicional_noturno';
  // Campos para cálculos automáticos
  quantidade?: number; // dias ou horas (centesimal)
  adicionalPercent?: number; // para hora extra / adicional noturno
  _horaInput?: string; // campo auxiliar para digitação HH:MM
  // DSR automático
  isDSR?: boolean;
  dsrParentId?: string; // id da linha que originou este DSR
  geraDSR?: boolean; // marca que esta verba gera linha de DSR no cálculo
}

export interface ReciboData {
  emitidoPor: string;
  clienteId: string;
  clienteNome: string;
  clienteDoc: string;
  clienteTipo: 'PF' | 'PJ';
  recebedorNome: string;
  recebedorCPF: string;
  cidadeUF: string;
  competencia: string; // MM/AAAA
  /** Complemento de "referente ao ..."; vazio = salário da competência. */
  referente?: string;
  diasUteis: number;
  diasNaoUteis: number;
  dataEmissao: string; // YYYY-MM-DD
  salarioBase: number;
  jornadaMensal: number;
  divisorDiario: number;
  calcularFGTS: boolean;
  aliquotaFGTS: number;
  horista?: boolean;
  linhas: ReciboLinha[];
}

export function createEmptyReciboData(): ReciboData {
  return {
    emitidoPor: 'MONTE VERDE CONTABILIDADE S/S LTDA, CNPJ 09.250.785/0001-25',
    clienteId: '',
    clienteNome: '',
    clienteDoc: '',
    clienteTipo: 'PJ',
    recebedorNome: '',
    recebedorCPF: '',
    cidadeUF: 'Monte Verde',
    competencia: '',
    diasUteis: 0,
    diasNaoUteis: 0,
    dataEmissao: new Date().toISOString().split('T')[0],
    salarioBase: 0,
    jornadaMensal: 220,
    divisorDiario: 30,
    calcularFGTS: true,
    aliquotaFGTS: 8,
    horista: false,
    linhas: [],
  };
}

export function createEmptyLinha(): ReciboLinha {
  return {
    id: crypto.randomUUID(),
    descricao: '',
    pd: 'P',
    ref: '',
    valor: 0,
    incideFGTS: true,
    tipoCalculo: 'manual',
    quantidade: 0,
    adicionalPercent: 50,
  };
}

export function calcularValorLinha(
  linha: ReciboLinha,
  salarioBase: number,
  jornadaMensal: number,
  divisorDiario: number,
  horista: boolean = false
): number {
  if (linha.tipoCalculo === 'manual') return linha.valor;
  if (salarioBase <= 0) return linha.valor;

  const qtd = linha.quantidade || 0;

  switch (linha.tipoCalculo) {
    case 'dias':
      return round2((salarioBase / divisorDiario) * qtd);
    case 'horas':
      // Horista: salário informado já é o valor-hora, multiplica direto pelas horas trabalhadas.
      if (horista) return round2(salarioBase * qtd);
      return round2((salarioBase / jornadaMensal) * qtd);
    case 'hora_extra': {
      const adicional = (linha.adicionalPercent || 50) / 100;
      const valorHora = horista ? salarioBase : (salarioBase / jornadaMensal);
      return round2(qtd * valorHora * (1 + adicional));
    }
    case 'adicional_noturno': {
      const adicionalNot = (linha.adicionalPercent || 20) / 100;
      const valorHora = horista ? salarioBase : (salarioBase / jornadaMensal);
      return round2(qtd * valorHora * adicionalNot);
    }
    default:
      return linha.valor;
  }
}

/**
 * Refaz a conta das verbas calculadas do recibo e devolve as que estão
 * com valor diferente (acima de R$ 0,01) do que os parâmetros atuais produzem.
 */
export function conferirLinhasRecibo(recibo: ReciboData): { descricao: string; atual: number; recalculado: number }[] {
  const divergencias: { descricao: string; atual: number; recalculado: number }[] = [];
  const refeitas = new Map<string, number>();
  recibo.linhas.forEach((l) => {
    if (l.tipoCalculo === 'manual' || l.isDSR) return;
    const recalculado = calcularValorLinha(l, recibo.salarioBase, recibo.jornadaMensal, recibo.divisorDiario, !!recibo.horista);
    refeitas.set(l.id, recalculado);
    if (Math.round(Math.abs(recalculado - l.valor) * 100) > 1) {
      divergencias.push({ descricao: l.descricao || 'Verba', atual: l.valor, recalculado });
    }
  });
  recibo.linhas.forEach((l) => {
    if (!l.isDSR || !l.dsrParentId || !refeitas.has(l.dsrParentId) || recibo.diasUteis <= 0) return;
    const recalculado = round2((refeitas.get(l.dsrParentId)! / recibo.diasUteis) * recibo.diasNaoUteis);
    if (Math.round(Math.abs(recalculado - l.valor) * 100) > 1) {
      divergencias.push({ descricao: l.descricao || 'DSR', atual: l.valor, recalculado });
    }
  });
  return divergencias;
}

export function calcularTotaisRecibo(linhas: ReciboLinha[], calcularFGTS: boolean, aliquotaFGTS: number) {
  const proventos = linhas.filter((l) => l.pd === 'P').reduce((s, l) => s + l.valor, 0);
  const descontos = linhas.filter((l) => l.pd === 'D').reduce((s, l) => s + l.valor, 0);

  let fgtsValor = 0;
  let baseFGTS = 0;
  if (calcularFGTS) {
    const proventosFGTS = linhas
      .filter((l) => l.incideFGTS && l.pd === 'P')
      .reduce((s, l) => s + l.valor, 0);
    const descontosFGTS = linhas
      .filter((l) => l.incideFGTS && l.pd === 'D')
      .reduce((s, l) => s + l.valor, 0);
    baseFGTS = round2(proventosFGTS - descontosFGTS);
    fgtsValor = round2(Math.max(0, baseFGTS) * (aliquotaFGTS / 100));
  }

  const totalLiquido = round2(proventos + fgtsValor - descontos);

  return { proventos: round2(proventos), descontos: round2(descontos), fgtsValor, baseFGTS, totalLiquido };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
