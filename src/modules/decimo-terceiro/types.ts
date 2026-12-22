import type { TabelasLegais, ResultadoLiquido } from '@/modules/liquido-bruto/engine';
import type { ItemRecibo } from '@/lib/recibo/gerarReciboPagamentoPdf';

export const meses = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
export const tipos = { primeira: '1ª PARCELA', segunda: '2ª PARCELA', unica: 'PARCELA ÚNICA', complemento: 'COMPLEMENTO' };
export type TipoPagamento = keyof typeof tipos;
export interface RubricaMedia {
  id: string; descricao: string; tipo: 'horas' | 'valor'; percentual: number;
  valores: number[]; pronta: boolean; mediaPronta: number;
}
export interface Adicional {
  id: string; descricao: string; natureza: 'provento' | 'desconto'; valor: number; deduzIR: boolean;
}
export interface Entrada13 {
  empresaId: string; empresaNome: string; empresaDoc: string; endereco: string;
  funcionarioId: string; nome: string; cpf: string; cargo: string; admissao: string;
  salario: number; dependentes: number; ano: number; pagamento: string; local: string;
  periodoPersonalizado?: boolean; inicioPeriodo?: string; fimPeriodo?: string;
  tipo: TipoPagamento; remuneracao: 'fixo' | 'misto' | 'variavel';
  ajustes: Record<number, { conta: boolean; observacao: string }>;
  rubricas: RubricaMedia[]; incluirDezembro: boolean; divisorHoras: number;
  divisorMedia: 'trabalhados' | 'fixo'; mesesFixos: number;
  adiantamento: number; pagoAnterior: number; inssAnterior: number; irrfAnterior: number;
  simplificado: boolean; calcularINSS?: boolean; aliquotaFGTS: number; incluirFGTSNoRecibo?: boolean; baseFGTS?: 'total' | 'parcela'; adicionais: Adicional[];
}
export interface Avo { mes: number; dias: number; automatico: boolean; conta: boolean; observacao: string; ajustado: boolean; noPeriodo: boolean }
export interface MediaCalculada { descricao: string; tipo: RubricaMedia['tipo']; percentual: number; valores: number[]; meses: number[]; soma: number; divisor: number; quantidadeMedia: number; valorHora: number; media: number; pronta: boolean }
export interface Resultado13 {
  avos: number; grade: Avo[]; medias: MediaCalculada[]; salarioFixo: number; totalMedias: number;
  baseMensal: number; integral: number; principal: number; tributos: ResultadoLiquido;
  faixasInss: { faixa: number; de: number; ate: number; base: number; aliquota: number; valor: number }[];
  inss: number; irrf: number; fgts: number; itens: ItemRecibo[];
  proventos: number; descontos: number; liquido: number; erros: string[];
}
export interface Recibo13Salvo {
  id: string; empresa_id: string | null; funcionario_chave: string; funcionario_nome: string;
  ano: number; tipo: TipoPagamento; entradas: Entrada13; resultado: Resultado13;
  tabelas: TabelasLegais; created_at: string;
}
export function novaEntrada(): Entrada13 {
  const hoje = new Date();
  const data = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, '0')}-${String(hoje.getDate()).padStart(2, '0')}`;
  return { empresaId: '', empresaNome: '', empresaDoc: '', endereco: '', funcionarioId: '', nome: '', cpf: '', cargo: '', admissao: '', salario: 0, dependentes: 0, ano: hoje.getFullYear(), pagamento: data, local: 'Monte Verde', tipo: 'segunda', remuneracao: 'fixo', ajustes: {}, rubricas: [], incluirDezembro: false, divisorHoras: 220, divisorMedia: 'trabalhados', mesesFixos: 11, adiantamento: 0, pagoAnterior: 0, inssAnterior: 0, irrfAnterior: 0, simplificado: false, calcularINSS: false, aliquotaFGTS: 0, incluirFGTSNoRecibo: false, baseFGTS: 'total', adicionais: [] };
}