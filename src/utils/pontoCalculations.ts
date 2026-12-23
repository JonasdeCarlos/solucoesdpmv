import { type PontoDia, type PontoDiaCalculado, type PontoConfig } from '@/types/ponto';

/** Parse "hh:mm" to total minutes. Returns NaN if invalid. */
export function parseHHMM(val: string): number {
  if (!val || val.length < 5) return NaN;
  const [h, m] = val.split(':').map(Number);
  if (isNaN(h) || isNaN(m) || h < 0 || h > 23 || m < 0 || m > 59) return NaN;
  return h * 60 + m;
}

/** Format minutes to "hh:mm". Handles negatives with "-" prefix. */
export function minutesToHHMM(mins: number): string {
  if (isNaN(mins)) return '--:--';
  const sign = mins < 0 ? '-' : '';
  const abs = Math.abs(Math.round(mins));
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  return `${sign}${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/** Format raw 4-digit input to hh:mm */
export function formatTimeInput(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 4);
  if (digits.length <= 2) return digits;
  return digits.slice(0, 2) + ':' + digits.slice(2);
}

/** Validate a "hh:mm" string */
export function isValidTime(val: string): boolean {
  return !isNaN(parseHHMM(val));
}

const DIA_MIN = 24 * 60;

export interface BatidasDia {
  /** Minutos em linha do tempo contínua, já em ordem cronológica. */
  minutos: number[];
  /** Horários originais (hh:mm) na ordem cronológica. */
  horarios: string[];
  /** A ordem gravada nas colunas difere da ordem cronológica. */
  foraDeOrdem: boolean;
  /** Quantidade ímpar de batidas (1, 3 ou 5). */
  incompleta: boolean;
}

/**
 * Única fonte da ordem das batidas do dia. Não altera os horários gravados:
 * batida menor que a Entrada pertence ao dia seguinte (+24h) e só então a lista é ordenada.
 * "00:00" repetido depois da Entrada é preenchimento de turno único e não conta como batida.
 */
export function ordenarBatidas(marcacoes: string[]): BatidasDia {
  const validas = (marcacoes || [])
    .map(horario => ({ horario, min: parseHHMM(horario) }))
    .filter(b => !isNaN(b.min));
  const zerosAposEntrada = validas.filter((b, i) => i > 0 && b.min === 0).length;
  const batidas = zerosAposEntrada >= 2 ? validas.filter((b, i) => i === 0 || b.min !== 0) : validas;
  if (!batidas.length) return { minutos: [], horarios: [], foraDeOrdem: false, incompleta: false };

  const entrada = batidas[0].min;
  const linha = batidas.map((b, ordem) => ({ ...b, ordem, min: b.min < entrada ? b.min + DIA_MIN : b.min }));
  const ordenadas = [...linha].sort((x, y) => x.min - y.min || x.ordem - y.ordem);
  return {
    minutos: ordenadas.map(b => b.min),
    horarios: ordenadas.map(b => b.horario),
    foraDeOrdem: ordenadas.some((b, i) => b.ordem !== i),
    incompleta: batidas.length % 2 === 1,
  };
}

/**
 * Posiciona as batidas ordenadas nas colunas: a última batida de um dia completo
 * vai sempre para a coluna Saída; dias incompletos ficam em sequência.
 */
export function batidasNasColunas(marcacoes: string[], colunas: number): string[] {
  const { horarios, incompleta } = ordenarBatidas(marcacoes);
  const total = Math.max(colunas || 0, horarios.length);
  const saida = Array<string>(total).fill('');
  if (incompleta || horarios.length >= total) {
    horarios.forEach((h, i) => { saida[i] = h; });
    return saida;
  }
  horarios.slice(0, -1).forEach((h, i) => { saida[i] = h; });
  if (horarios.length) saida[total - 1] = horarios[horarios.length - 1];
  return saida;
}

/** Batidas a exibir em relatórios: as já posicionadas pelo cálculo ou, em registros antigos, as gravadas. */
export function batidasParaExibir(dia: { marcacoes: string[]; batidasOrdenadas?: string[] }, colunas: number): string[] {
  const origem = dia.batidasOrdenadas?.length ? dia.batidasOrdenadas : dia.marcacoes || [];
  return Array.from({ length: Math.max(colunas, origem.length) }, (_, i) => origem[i] || '');
}

/** Calculate overlap in minutes against a daily recurring window on an absolute minute timeline. */
function overlapRecurringWindow(workStart: number, workEnd: number, winStart: number, winEnd: number): number {
  if (workEnd <= workStart) return 0;

  let total = 0;
  const maxDay = Math.ceil(workEnd / (24 * 60)) + 1;

  for (let day = -1; day <= maxDay; day++) {
    const base = day * 24 * 60;
    const start = base + winStart;
    const end = base + (winStart >= winEnd ? 24 * 60 + winEnd : winEnd);
    const overlapStart = Math.max(workStart, start);
    const overlapEnd = Math.min(workEnd, end);
    if (overlapEnd > overlapStart) total += overlapEnd - overlapStart;
  }

  return total;
}

export const ALERTA_BATIDA_INCOMPLETA = 'Batida incompleta';

export function calcularDia(dia: PontoDia, config: PontoConfig): PontoDiaCalculado {
  const result: PontoDiaCalculado = {
    ...dia,
    trabalhoBruto: 0,
    intervalos: 0,
    trabalhoLiquido: 0,
    saldoMinutos: 0,
    saldoAntesTolerancia: 0,
    noturnoReal: 0,
    noturnoConvertido: 0,
    alertaIntervalo: false,
    intervaloDevido: 0,
    batidasOrdenadas: batidasNasColunas(dia.marcacoes, config.colunasMarcacoes),
    batidaIncompleta: false,
    foraDeOrdem: false,
    alertas: [],
  };

  // Empty interval fields are ignored, so a night shift can be entered only as
  // Entrada/Saída (e.g. 19:00 → 06:30) even in the 4-column layout.
  const batidas = ordenarBatidas(dia.marcacoes);
  const validMarks = batidas.minutos;
  result.batidaIncompleta = batidas.incompleta;
  result.foraDeOrdem = batidas.foraDeOrdem;
  if (batidas.incompleta) result.alertas.push(ALERTA_BATIDA_INCOMPLETA);

  if (validMarks.length < 2) {
    // Not enough markings to calculate
    const cumprir = parseHHMM(dia.horasACumprir);
    if (!isNaN(cumprir) && (dia.tipoDia === 'normal' || dia.tipoDia === 'feriado')) {
      result.saldoMinutos = -cumprir;
      result.saldoAntesTolerancia = -cumprir;
    }
    return result;
  }

  const normalizedMarks = validMarks;

  // Consecutive pairs in chronological order: 1ª-2ª, 3ª-4ª, 5ª-6ª. Everything between pairs is interval.
  let totalTrabalho = 0;
  for (let i = 0; i < normalizedMarks.length - 1; i += 2) {
    totalTrabalho += normalizedMarks[i + 1] - normalizedMarks[i];
  }

  const intervalosDia: number[] = [];
  for (let i = 1; i < normalizedMarks.length - 1; i += 2) {
    intervalosDia.push(normalizedMarks[i + 1] - normalizedMarks[i]);
  }
  const totalIntervalos = intervalosDia.reduce((a, b) => a + b, 0);
  const maiorIntervalo = intervalosDia.length ? Math.max(...intervalosDia) : 0;

  result.trabalhoBruto = totalTrabalho + totalIntervalos;
  result.intervalos = totalIntervalos;
  result.trabalhoLiquido = totalTrabalho;

  // Interval alert
  const intervaloMin = parseHHMM(config.intervaloMinimo);
  // With two intervals, the longest one is compared with the configured minimum.
  if (!isNaN(intervaloMin) && maiorIntervalo < intervaloMin && maiorIntervalo > 0) {
    result.alertaIntervalo = true;
    result.intervaloDevido = intervaloMin - maiorIntervalo;
  }
  if (totalIntervalos === 0 && result.trabalhoLiquido > 6 * 60) {
    // No interval registered but worked > 6h
    result.alertaIntervalo = true;
    result.intervaloDevido = intervaloMin || 60;
  }

  // Hours to fulfill
  const cumprir = parseHHMM(dia.horasACumprir);
  const cumprirVal = isNaN(cumprir) ? 0 : cumprir;

  result.saldoAntesTolerancia = result.trabalhoLiquido - cumprirVal;
  result.saldoMinutos = result.saldoAntesTolerancia;

  // Tolerance
  if (config.tolerancia10min && Math.abs(result.saldoMinutos) <= 10) {
    result.saldoMinutos = 0;
  }

  // Conference alerts: they never block the calculation.
  if (!batidas.incompleta && totalIntervalos === 0 && result.trabalhoLiquido > 6 * 60) {
    result.alertas.push('Mais de 6h trabalhadas sem intervalo');
  }
  if (intervalosDia.length >= 2 && intervalosDia[1] > 2 * 60) {
    result.alertas.push('Segundo intervalo acima de 2h');
  }
  if (dia.tipoDia === 'normal' && result.saldoMinutos > 4 * 60) result.alertas.push('Saldo do dia acima de +04:00');
  if (dia.tipoDia === 'normal' && result.saldoMinutos < -2 * 60) result.alertas.push('Saldo do dia abaixo de -02:00');

  // Night hours calculation
  const noturnoInicio = parseHHMM(config.noturnoInicio);
  const noturnoFim = parseHHMM(config.noturnoFim);

  if (!isNaN(noturnoInicio) && !isNaN(noturnoFim)) {
    let nightWork = 0;
    for (let i = 0; i < normalizedMarks.length - 1; i += 2) {
      nightWork += overlapRecurringWindow(normalizedMarks[i], normalizedMarks[i + 1], noturnoInicio, noturnoFim);
    }

    result.noturnoReal = Math.max(0, nightWork);
    result.noturnoConvertido = Math.round(result.noturnoReal * 1.142857);
  }

  return result;
}

export interface PontoResumo {
  totalTrabalhado: number;
  totalACumprir: number;
  totalSaldoPositivo: number;
  totalSaldoNegativo: number;
  saldoFinal: number;
  totalFeriados: number;
  totalFolgasDsr: number;
  totalNoturnoReal: number;
  totalNoturnoConvertido: number;
  totalIntervaloDevido: number;
}

export function calcularResumo(dias: PontoDiaCalculado[]): PontoResumo {
  const resumo: PontoResumo = {
    totalTrabalhado: 0,
    totalACumprir: 0,
    totalSaldoPositivo: 0,
    totalSaldoNegativo: 0,
    saldoFinal: 0,
    totalFeriados: 0,
    totalFolgasDsr: 0,
    totalNoturnoReal: 0,
    totalNoturnoConvertido: 0,
    totalIntervaloDevido: 0,
  };

  for (const d of dias) {
    resumo.totalTrabalhado += d.trabalhoLiquido;
    resumo.totalACumprir += parseHHMM(d.horasACumprir) || 0;

    if (d.saldoMinutos > 0) resumo.totalSaldoPositivo += d.saldoMinutos;
    if (d.saldoMinutos < 0) resumo.totalSaldoNegativo += d.saldoMinutos;

    if (d.tipoDia === 'feriado') resumo.totalFeriados += d.trabalhoLiquido;
    if (d.tipoDia === 'folga_dsr') resumo.totalFolgasDsr += d.trabalhoLiquido;

    resumo.totalNoturnoReal += d.noturnoReal;
    resumo.totalNoturnoConvertido += d.noturnoConvertido;
    resumo.totalIntervaloDevido += d.intervaloDevido;
  }

  resumo.saldoFinal = resumo.totalSaldoPositivo + resumo.totalSaldoNegativo;

  return resumo;
}

/** Recalcula um ponto já salvo pela regra atual, sem alterar as batidas gravadas. */
export function recalcularSnapshotPonto<T extends { config: PontoConfig; diasCalculados: any[] }>(snapshot: T) {
  const diasCalculados = (snapshot.diasCalculados || []).map(d => calcularDia({
    dia: d.dia, diaSemana: d.diaSemana, tipoDia: d.tipoDia, marcacoes: d.marcacoes || [],
    horasACumprir: d.horasACumprir, observacao: d.observacao || '',
  }, snapshot.config));
  return { ...snapshot, diasCalculados, resumo: calcularResumo(diasCalculados) };
}
