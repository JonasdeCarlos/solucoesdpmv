import { calcularLiquido, parametrosVazios, toCents, type TabelasLegais } from '@/modules/liquido-bruto/engine';
import type { Avo, Entrada13, MediaCalculada, Recibo13Salvo, Resultado13 } from './types';

export const arred = (v: number) => toCents(v) / 100;
const total = (v: number[]) => v.reduce((s, x) => s + toCents(x), 0) / 100;
const dataUTC = (s: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const [a, m, d] = s.split('-').map(Number);
  const t = new Date(Date.UTC(a, m - 1, d));
  return t.getUTCFullYear() === a && t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? t.getTime() : null;
};
export function gradeAvos(p: Entrada13): Avo[] {
  const adm = dataUTC(p.admissao);
  const pag = dataUTC(p.pagamento);
  const fim = p.tipo === 'primeira' && pag !== null ? new Date(pag).getUTCMonth() + 1 : 12;
  const inicioPersonalizado = dataUTC(p.inicioPeriodo || ''), fimPersonalizado = dataUTC(p.fimPeriodo || '');
  return Array.from({ length: 12 }, (_, i) => {
    const inicio = Date.UTC(p.ano, i, 1), ultimo = Date.UTC(p.ano, i + 1, 0);
    const valido = inicioPersonalizado !== null && fimPersonalizado !== null && inicioPersonalizado <= fimPersonalizado;
    const noPeriodo = p.periodoPersonalizado ? valido && inicio <= fimPersonalizado && ultimo >= inicioPersonalizado : i < fim;
    const dias = adm === null || (p.periodoPersonalizado && !noPeriodo) ? 0 : Math.max(0, Math.floor(((p.periodoPersonalizado ? Math.min(ultimo, fimPersonalizado!) : ultimo) - Math.max(inicio, adm, p.periodoPersonalizado ? inicioPersonalizado! : inicio)) / 86400000) + 1);
    const automatico = noPeriodo && dias >= 15;
    const ajuste = p.ajustes[i];
    return { mes: i, dias, automatico, conta: noPeriodo && (ajuste?.conta ?? automatico), observacao: ajuste?.observacao || '', ajustado: Boolean(ajuste), noPeriodo };
  });
}
export function calcularMedias(p: Entrada13): MediaCalculada[] {
  if (p.remuneracao === 'fixo') return [];
  const grade = gradeAvos(p);
  const fim = p.tipo === 'primeira' ? Math.max(0, Number(p.pagamento.slice(5, 7)) - 1) : p.incluirDezembro ? 12 : 11;
  const periodo = grade.filter(a => (p.periodoPersonalizado ? a.noPeriodo : a.mes < fim) && a.dias > 0).map(a => a.mes);
  const divisor = p.divisorMedia === 'fixo' ? p.mesesFixos : periodo.length;
  const valorHora = p.divisorHoras > 0 ? p.salario / p.divisorHoras : 0;
  return p.rubricas.map(r => {
    const soma = periodo.reduce((s, m) => s + (r.valores[m] || 0), 0);
    const quantidadeMedia = divisor > 0 ? soma / divisor : 0;
    return { descricao: r.descricao, tipo: r.tipo, percentual: r.percentual, valores: r.valores, meses: periodo, soma, divisor, quantidadeMedia, valorHora,
      media: arred(r.pronta ? r.mediaPronta : r.tipo === 'horas' ? quantidadeMedia * valorHora * (1 + r.percentual / 100) : quantidadeMedia), pronta: r.pronta };
  });
}
export function baseFGTS13(p: Entrada13, integral: number, principal: number): number {
  return arred(Math.max(0, p.baseFGTS === 'total' ? integral : p.tipo === 'primeira' || p.tipo === 'complemento' ? principal : integral - (p.tipo === 'segunda' ? p.adiantamento : 0)));
}
export function calcular13(p: Entrada13, t: TabelasLegais): Resultado13 {
  const grade = gradeAvos(p), avos = grade.filter(a => a.conta).length;
  const medias = calcularMedias(p), totalMedias = total(medias.map(m => m.media));
  const salarioFixo = p.remuneracao === 'variavel' ? 0 : p.salario;
  const baseMensal = arred(salarioFixo + totalMedias), integral = arred(baseMensal / 12 * avos);
  const deducoesIR = total(p.adicionais.filter(a => a.natureza === 'desconto' && a.deduzIR).map(a => a.valor));
  const params = { ...parametrosVazios(), dependentes: p.dependentes, descontoSimplificado: p.simplificado, pensao: { ativo: true, tipo: 'fixo' as const, valor: deducoesIR } };
  // Old saved inputs retain their original tax treatment; new inputs explicitly opt out.
  const tabelasCalculo = p.calcularINSS === false ? { ...t, inss: [{ faixa: 1, limite_superior: 0, aliquota: 0, parcela_deduzir: 0 }] } : t;
  const tributos = calcularLiquido(integral, params, tabelasCalculo);
  const primeira = p.tipo === 'primeira', comp = p.tipo === 'complemento';
  const principal = arred(primeira ? integral / 2 : comp ? integral - p.pagoAnterior : integral);
  const inss = primeira ? 0 : comp ? Math.max(0, arred(tributos.inss - p.inssAnterior)) : tributos.inss;
  const irrf = primeira ? 0 : comp ? Math.max(0, arred(tributos.irrf - p.irrfAnterior)) : tributos.irrf;
  const itens: Resultado13['itens'] = [{ descricao: primeira ? 'Adiantamento do 13º salário' : comp ? 'Complemento de médias do 13º salário' : '13º salário integral', referencia: `${avos}/12`, valor: principal, natureza: 'provento' }];
  if (p.tipo === 'segunda') itens.push({ descricao: 'Adiantamento da 1ª parcela', valor: arred(p.adiantamento), natureza: 'desconto' });
  itens.push({ descricao: 'INSS sobre 13º salário', valor: inss, natureza: 'desconto' }, { descricao: 'IRRF exclusivo sobre 13º salário', valor: irrf, natureza: 'desconto' });
  itens.push(...p.adicionais.map(a => ({ descricao: a.descricao, valor: arred(a.valor), natureza: a.natureza })));
  const fgts = arred(baseFGTS13(p, integral, principal) * p.aliquotaFGTS / 100);
  if (p.incluirFGTSNoRecibo && fgts > 0) itens.push({ descricao: 'FGTS', referencia: `${p.aliquotaFGTS}%`, valor: fgts, natureza: 'provento' });
  const proventos = total(itens.filter(i => i.natureza === 'provento').map(i => i.valor)), descontos = total(itens.filter(i => i.natureza === 'desconto').map(i => i.valor));
  const erros: string[] = [];
  if (!p.nome.trim() || !p.empresaNome.trim()) erros.push('Preencha a empresa e o funcionário.');
  if (dataUTC(p.admissao) === null || dataUTC(p.pagamento) === null) erros.push('Informe datas válidas de admissão e pagamento.');
  if (p.ano < 1900 || p.ano > 2200 || !Number.isInteger(p.ano)) erros.push('Informe um ano de referência válido.');
  if (p.periodoPersonalizado) {
    const inicio = dataUTC(p.inicioPeriodo || ''), fim = dataUTC(p.fimPeriodo || '');
    if (inicio === null || fim === null) erros.push('Informe datas válidas de início e fim do período.');
    else if (inicio > fim) erros.push('O fim do período deve ser igual ou posterior ao início.');
    else if (Number(p.inicioPeriodo!.slice(0, 4)) !== p.ano || Number(p.fimPeriodo!.slice(0, 4)) !== p.ano) erros.push('O período deve pertencer ao ano de referência. Calcule cada ano separadamente.');
    else if (dataUTC(p.admissao) !== null && p.admissao > p.fimPeriodo!) erros.push('O período termina antes da admissão.');
  }
  if (dataUTC(p.admissao) !== null && p.admissao > `${p.ano}-12-31`) erros.push('Admissão posterior ao ano de referência.');
  if (primeira && Number(p.pagamento.slice(0, 4)) !== p.ano) erros.push('Na 1ª parcela, o pagamento deve pertencer ao ano de referência.');
  if (grade.some(a => a.ajustado && a.noPeriodo && !a.observacao.trim())) erros.push('Informe uma observação em cada mês ajustado.');
  if (p.remuneracao !== 'fixo' && ((p.divisorMedia === 'fixo' && p.mesesFixos <= 0) || p.divisorHoras <= 0)) erros.push('Os divisores devem ser maiores que zero.');
  if ([p.salario, p.dependentes, p.adiantamento, p.pagoAnterior, p.inssAnterior, p.irrfAnterior, p.aliquotaFGTS, ...p.adicionais.map(a => a.valor), ...p.rubricas.flatMap(r => [r.mediaPronta, r.percentual, ...r.valores])].some(n => !Number.isFinite(n) || n < 0)) erros.push('Valores e quantidades não podem ser negativos.');
  if (p.adicionais.some(a => !a.descricao.trim()) || (p.remuneracao !== 'fixo' && p.rubricas.some(r => !r.descricao.trim()))) erros.push('Preencha a descrição das rubricas e linhas adicionais.');
  if (principal < 0 || proventos - descontos < 0) erros.push('O líquido não pode ser negativo. Revise os valores já pagos e os descontos.');
  let anterior = 0;
  const faixasInss = [...t.inss].sort((a,b) => a.faixa - b.faixa).map(f => {
    const de = anterior, ate = f.limite_superior ?? tributos.baseInss;
    const base = Math.max(0, Math.min(tributos.baseInss, ate) - de);
    // Diferença das contribuições acumuladas pela própria tabela parametrizada.
    const acumulado = Math.max(0, arred(Math.min(tributos.baseInss, ate) * f.aliquota - f.parcela_deduzir));
    const previo = de > 0 ? calcularLiquido(de, params, t).inss : 0;
    anterior = ate;
    return { faixa: f.faixa, de, ate, base, aliquota: f.aliquota, valor: base > 0 ? arred(acumulado - previo) : 0 };
  }).filter(f => f.base > 0);
  return { grade, avos, medias, salarioFixo, totalMedias, baseMensal, integral, principal, tributos, faixasInss, inss, irrf, fgts, itens: itens.filter(i => i.valor !== 0), proventos, descontos, liquido: arred(proventos - descontos), erros };
}
export function chaveFuncionario(p: Entrada13) {
  return p.cpf.replace(/\D/g, '') || p.funcionarioId || `${p.nome.trim().toLocaleUpperCase('pt-BR')}|${p.admissao}`;
}
export function valoresHistorico(h: Recibo13Salvo[], p: Entrada13, id?: string | null) {
  const registros = h.filter(r => r.id !== id && Boolean(r.entradas.periodoPersonalizado) === Boolean(p.periodoPersonalizado) && (!p.periodoPersonalizado || (r.entradas.inicioPeriodo === p.inicioPeriodo && r.entradas.fimPeriodo === p.fimPeriodo)) && r.ano === p.ano && r.empresa_id === (p.empresaId || null) && r.funcionario_chave === chaveFuncionario(p) && (p.empresaId || r.entradas.empresaNome === p.empresaNome));
  const primeiras = registros.filter(r => r.tipo === 'primeira');
  const adiantamento = total(primeiras.map(r => r.resultado.principal));
  const pagoAnterior = total(registros.map(r => r.resultado.principal - (r.tipo === 'segunda' ? r.entradas.adiantamento : 0)));
  return { adiantamento, pagoAnterior, inssAnterior: total(registros.map(r => r.resultado.inss)), irrfAnterior: total(registros.map(r => r.resultado.irrf)), encontrou: registros.length > 0, temPrimeira: primeiras.length > 0 };
}