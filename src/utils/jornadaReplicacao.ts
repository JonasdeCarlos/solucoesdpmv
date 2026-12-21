import type { JornadaDiaConfig } from '@/types/jornada';

const horarioValido = (valor: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(valor);

export function linhaJornadaCompleta(marcacoes: string[]): boolean {
  let pares = 0;
  for (let i = 0; i < marcacoes.length; i += 2) {
    const entrada = marcacoes[i];
    const saida = marcacoes[i + 1];
    if (!entrada && !saida) continue;
    if (!horarioValido(entrada ?? '') || !horarioValido(saida ?? '')) return false;
    pares++;
  }
  return pares > 0;
}

export function replicarLinhaJornada(dias: JornadaDiaConfig[], origem: number, substituir = false, anteriores?: string[]): JornadaDiaConfig[] {
  const linha = dias[origem];
  if (!linha?.ativo || !linhaJornadaCompleta(linha.marcacoes)) return dias;
  return dias.map((d, i) => {
    if (i <= origem || !d.ativo) return d;
    const vazio = d.marcacoes.every(m => !m);
    const igualAnterior = anteriores && d.marcacoes.every((m, j) => m === anteriores[j]);
    return substituir || vazio || igualAnterior ? { ...d, marcacoes: [...linha.marcacoes] } : d;
  });
}

export function atualizarMarcacaoJornada(dias: JornadaDiaConfig[], diaIdx: number, slotIdx: number, valor: string): JornadaDiaConfig[] {
  const anteriores = dias[diaIdx].marcacoes;
  const atualizados = dias.map((d, i) => i === diaIdx ? {
    ...d, marcacoes: d.marcacoes.map((m, j) => j === slotIdx ? valor : m),
  } : d);
  return replicarLinhaJornada(atualizados, diaIdx, false, anteriores);
}