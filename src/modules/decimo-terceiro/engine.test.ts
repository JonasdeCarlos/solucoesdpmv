// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { calcular13, gradeAvos, valoresHistorico, chaveFuncionario } from './engine';
import { novaEntrada, type Entrada13, type Recibo13Salvo } from './types';
import type { TabelasLegais } from '@/modules/liquido-bruto/engine';
import { dadosRecibo13, memoria13Pdf, recibo13Pdf } from './pdf';
import { dadosAdmissao } from './api';

const t: TabelasLegais = {
  vigencia_inicio: '2026-01-01',
  inss: [
    { faixa: 1, limite_superior: 1621, aliquota: .075, parcela_deduzir: 0 },
    { faixa: 2, limite_superior: 2902.84, aliquota: .09, parcela_deduzir: 24.32 },
    { faixa: 3, limite_superior: 4354.27, aliquota: .12, parcela_deduzir: 111.40 },
    { faixa: 4, limite_superior: 8475.55, aliquota: .14, parcela_deduzir: 198.49 }
  ],
  irrf: [
    { faixa: 1, limite_superior: 2428.8, aliquota: 0, parcela_deduzir: 0 },
    { faixa: 2, limite_superior: 2826.65, aliquota: .075, parcela_deduzir: 182.16 },
    { faixa: 3, limite_superior: 3751.05, aliquota: .15, parcela_deduzir: 394.16 },
    { faixa: 4, limite_superior: 4664.68, aliquota: .225, parcela_deduzir: 675.49 },
    { faixa: 5, limite_superior: null, aliquota: .275, parcela_deduzir: 908.73 }
  ],
  parametros: { deducao_dependente: 189.59, desconto_simplificado: 607.2, redutor_limite_isencao: 5000, redutor_valor_max: 312.89, redutor_limite_final: 7350, redutor_constante: 978.62, redutor_coeficiente: .133145 }
};
const entrada = (v: Partial<Entrada13> = {}): Entrada13 => ({ ...novaEntrada(), baseFGTS: undefined, calcularINSS: true, aliquotaFGTS: 8, empresaId: 'empresa-a', empresaNome: 'Hotel de Teste', empresaDoc: '12345678000199', nome: 'Ana Souza', cpf: '12345678901', cargo: 'Recepcionista', admissao: '2020-01-01', salario: 3000, ano: 2026, pagamento: '2026-12-20', ...v });
const salvar = (p: Entrada13, id = 'recibo'): Recibo13Salvo => ({ id, empresa_id: p.empresaId, funcionario_chave: chaveFuncionario(p), funcionario_nome: p.nome, ano: p.ano, tipo: p.tipo, entradas: p, resultado: calcular13(p,t), tabelas: t, created_at: '2026-12-01' });
describe('13º salário — regras do pedido', () => {
  it('calcula 26/04/2026 a 05/08/2026 como 3/12, sem projetar dezembro', () => {
    const p = entrada({ periodoPersonalizado: true, inicioPeriodo: '2026-04-26', fimPeriodo: '2026-08-05', tipo: 'unica', calcularINSS: false, aliquotaFGTS: 0 });
    const r = calcular13(p, t);
    expect(r.avos).toBe(3); expect(r.integral).toBe(750); expect(r.liquido).toBe(750); expect(r.erros).toEqual([]);
    expect(r.grade.slice(3, 8).map(a => a.dias)).toEqual([5, 31, 30, 31, 5]);
    expect(r.grade[11].noPeriodo).toBe(false);
    expect(dadosRecibo13(p, r).referente).toContain('26/04/2026 a 05/08/2026');
    expect(calcular13({ ...p, tipo: 'primeira', pagamento: '2026-08-05' }, t).principal).toBe(375);
  });
  it('conta 15 dias no fim do período, mas não 14, respeitando admissão', () => {
    const p = entrada({ periodoPersonalizado: true, inicioPeriodo: '2026-01-01', fimPeriodo: '2026-08-14', admissao: '2026-08-01' });
    expect(calcular13(p, t).avos).toBe(0);
    expect(calcular13({ ...p, fimPeriodo: '2026-08-15' }, t).avos).toBe(1);
  });
  it('rejeita período inválido, invertido ou com anos diferentes', () => {
    const p = entrada({ periodoPersonalizado: true, inicioPeriodo: '2026-04-26', fimPeriodo: '2026-08-05' });
    expect(calcular13({ ...p, fimPeriodo: '' }, t).erros.join()).toContain('datas válidas de início e fim');
    expect(calcular13({ ...p, fimPeriodo: '2026-04-01' }, t).erros.join()).toContain('posterior ao início');
    expect(calcular13({ ...p, fimPeriodo: '2027-08-05' }, t).erros.join()).toContain('cada ano separadamente');
  });
  it('médias usam apenas meses com dias no período personalizado', () => {
    const p = entrada({ periodoPersonalizado: true, inicioPeriodo: '2026-04-26', fimPeriodo: '2026-08-05', remuneracao: 'misto', rubricas: [{ id: 'com', descricao: 'Comissão', tipo: 'valor', percentual: 0, valores: [900,900,900,100,200,300,400,500,900,900,900,900], pronta: false, mediaPronta: 0 }] });
    const m = calcular13(p, t).medias[0];
    expect(m.meses).toEqual([3,4,5,6,7]); expect(m.divisor).toBe(5); expect(m.media).toBe(300);
  });
  it('não puxa pagamentos de outro período ou do cálculo anual', () => {
    const p = entrada({ periodoPersonalizado: true, inicioPeriodo: '2026-04-26', fimPeriodo: '2026-08-05', tipo: 'primeira' });
    const h = [salvar(p, 'igual'), salvar({ ...p, fimPeriodo: '2026-09-05' }, 'outro'), salvar(entrada({ tipo: 'primeira' }), 'anual')];
    expect(valoresHistorico(h, p).adiantamento).toBe(375);
  });
  it('permite FGTS sobre o bruto total sem reduzir adiantamento, INSS ou IRRF', () => {
    expect(novaEntrada().baseFGTS).toBe('total');
    const p = entrada({ tipo: 'segunda', adiantamento: 1500, baseFGTS: 'total', incluirFGTSNoRecibo: true });
    const total = calcular13(p, t), parcela = calcular13({ ...p, baseFGTS: 'parcela' }, t);
    expect(total.fgts).toBe(240);
    expect(total.liquido).toBe(1491.40);
    expect(parcela.fgts).toBe(120);
    expect(parcela.liquido).toBe(1371.40);
    expect(total.inss).toBe(248.60);
    expect(calcular13({ ...p, baseFGTS: undefined }, t)).toEqual(parcela);
    expect(calcular13({ ...p, tipo: 'primeira' }, t).fgts).toBe(240);
    expect(calcular13({ ...p, tipo: 'complemento', pagoAnterior: 2000 }, t).fgts).toBe(240);
    expect(calcular13({ ...p, baseFGTS: 'parcela', tipo: 'complemento', pagoAnterior: 2000 }, t).fgts).toBe(80);
  });
  it.each(['primeira', 'segunda', 'unica', 'complemento'] as const)('FGTS compõe recibo e líquido só com opção ativa — %s', tipo => {
    const p = entrada({ tipo, adiantamento: 1000, pagoAnterior: 2000 });
    const informativo = calcular13(p, t), incluido = calcular13({ ...p, incluirFGTSNoRecibo: true }, t);
    expect(novaEntrada().incluirFGTSNoRecibo).toBe(false);
    expect(incluido.itens.filter(i => i.descricao === 'FGTS')).toEqual([{ descricao: 'FGTS', referencia: '8%', valor: incluido.fgts, natureza: 'provento' }]);
    expect(incluido.proventos).toBeCloseTo(informativo.proventos + informativo.fgts, 2);
    expect(incluido.liquido).toBeCloseTo(informativo.liquido + informativo.fgts, 2);
    expect(incluido.tributos).toEqual(informativo.tributos);
    expect(calcular13({ ...p, incluirFGTSNoRecibo: false }, t)).toEqual(informativo);
    const semCalculo = calcular13({ ...p, incluirFGTSNoRecibo: true, aliquotaFGTS: 0 }, t);
    expect(semCalculo.itens.some(i => i.descricao === 'FGTS')).toBe(false);
    expect(semCalculo.liquido).toBe(informativo.liquido);
  });
  it('novos recibos não calculam FGTS; só calcula quando indicado e não altera o líquido', () => {
    expect(novaEntrada().aliquotaFGTS).toBe(0);
    const p = entrada({ calcularINSS: false, tipo: 'unica', aliquotaFGTS: novaEntrada().aliquotaFGTS });
    const sem = calcular13(p, t), com = calcular13({ ...p, aliquotaFGTS: 8 }, t);
    expect(sem.fgts).toBe(0);
    expect(com.fgts).toBe(240);
    expect(com.liquido).toBe(sem.liquido);
    expect(calcular13({ ...p, aliquotaFGTS: 2 }, t).fgts).toBe(60);
  });
  it('novos recibos não calculam INSS até a opção ser indicada', () => {
    expect(novaEntrada().calcularINSS).toBe(false);
    const r = calcular13(entrada({ calcularINSS: false, tipo: 'unica' }), t);
    expect(r.inss).toBe(0); expect(r.liquido).toBe(3000);
    expect(r.itens.some(i => i.descricao === 'INSS sobre 13º salário')).toBe(false);
    expect(r.faixasInss).toEqual([]);
  });
  it('sem INSS não deduz contribuição inexistente da base do IR', () => {
    const r = calcular13(entrada({ salario: 6000, calcularINSS: false }), t);
    expect(r.tributos.inss).toBe(0); expect(r.tributos.baseIrrfLegal).toBe(6000);
    expect(r.irrf).toBe(561.52);
  });
  it('mantém o cálculo de recibos antigos sem a nova opção', () => {
    expect(calcular13(entrada({ calcularINSS: undefined }), t).inss).toBe(248.60);
  });
  it('permite emitir para empresa e funcionário preenchidos na hora, sem cadastro ou CPF', () => {
    const p = entrada({ empresaId: '', funcionarioId: '', cpf: '', tipo: 'unica' });
    const r = calcular13(p, t);
    expect(r.erros).toEqual([]);
    expect(chaveFuncionario(p)).toBe('ANA SOUZA|2020-01-01');
    expect(dadosRecibo13(p, r).recebedor.nome).toBe(p.nome);
    expect(recibo13Pdf(p, r).getNumberOfPages()).toBe(1);
  });
  it('conta o mês com 15 dias, mas não com 14', () => {
    expect(gradeAvos(entrada({ admissao: '2026-01-17' }))[0].conta).toBe(true);
    expect(gradeAvos(entrada({ admissao: '2026-01-18' }))[0].conta).toBe(false);
  });
  it('admissão no ano conta somente os meses do contrato', () => expect(calcular13(entrada({ admissao: '2026-07-01' }),t).avos).toBe(6));
  it('1ª parcela usa avos até o mês do pagamento e 50%, sem INSS e IRRF', () => {
    const r = calcular13(entrada({ salario: 6000, tipo: 'primeira', pagamento: '2026-06-20' }),t);
    expect(r.avos).toBe(6); expect(r.principal).toBe(1500); expect(r.inss).toBe(0); expect(r.irrf).toBe(0); expect(r.liquido).toBe(1500); expect(r.fgts).toBe(120);
  });
  it('2ª parcela considera dezembro e desconta a 1ª parcela', () => {
    const r = calcular13(entrada({ pagamento: '2026-11-20', adiantamento: 1500 }),t);
    expect(r.avos).toBe(12); expect(r.inss).toBe(248.60); expect(r.liquido).toBe(1251.40);
  });
  it('parcela única não desconta adiantamento', () => expect(calcular13(entrada({ tipo: 'unica', adiantamento: 1500 }),t).liquido).toBe(2751.40));
  it('ajuste manual exige observação e muda o valor', () => {
    const r = calcular13(entrada({ ajustes: { 0: { conta: false, observacao: '' } } }),t);
    expect(r.avos).toBe(11); expect(r.integral).toBe(2750); expect(r.erros).toContain('Informe uma observação em cada mês ajustado.');
    expect(calcular13(entrada({ ajustes: { 0: { conta: false, observacao: 'Afastamento' } } }),t).erros).toEqual([]);
  });
  it('quantidades médias usam o valor-hora atual e o percentual', () => {
    const p = entrada({ salario: 2200, remuneracao: 'misto', rubricas: [{ id: 'he', descricao: 'Horas extras', tipo: 'horas', percentual: 50, valores: Array(12).fill(10), pronta: false, mediaPronta: 0 }] });
    const r = calcular13(p,t); expect(r.medias[0].media).toBe(150); expect(r.baseMensal).toBe(2350);
  });
  it('média de valores usa meses trabalhados e a opção de divisor fixo', () => {
    const p = entrada({ admissao: '2026-07-01', remuneracao: 'misto', rubricas: [{ id: 'com', descricao: 'Comissão', tipo: 'valor', percentual: 0, valores: Array(12).fill(100), pronta: false, mediaPronta: 0 }] });
    expect(calcular13(p,t).medias[0].divisor).toBe(5); expect(calcular13(p,t).medias[0].media).toBe(100);
    expect(calcular13({ ...p, divisorMedia: 'fixo', mesesFixos: 10 },t).medias[0].media).toBe(50);
  });
  it('1ª parcela usa médias até o mês anterior e dezembro é opcional nas finais', () => {
    const p = entrada({ tipo: 'primeira', pagamento: '2026-06-20', remuneracao: 'misto', rubricas: [{ id: 'com', descricao: 'Comissão', tipo: 'valor', percentual: 0, valores: [100,100,100,100,100,900,0,0,0,0,0,1200], pronta: false, mediaPronta: 0 }] });
    expect(calcular13(p,t).medias[0].media).toBe(100);
    expect(calcular13({ ...p, tipo: 'unica' },t).medias[0].divisor).toBe(11);
    expect(calcular13({ ...p, tipo: 'unica', incluirDezembro: true },t).medias[0].divisor).toBe(12);
  });
  it('Só Variáveis não inclui fixo e aceita média pronta', () => {
    const r = calcular13(entrada({ remuneracao: 'variavel', rubricas: [{ id: 'com', descricao: 'Comissão', tipo: 'valor', percentual: 0, valores: [], pronta: true, mediaPronta: 700 }] }),t);
    expect(r.salarioFixo).toBe(0); expect(r.integral).toBe(700);
  });
  it('desconto simplificado é desmarcado por padrão', () => {
    expect(novaEntrada().simplificado).toBe(false);
    expect(calcular13(entrada({ salario: 5000 }),t).tributos.regimeIrrf).toBe('legal');
    expect(calcular13(entrada({ salario: 5000, simplificado: true }),t).tributos.regimeIrrf).toBe('simplificado');
  });
  it('redutor zera o imposto até 5.000', () => expect(calcular13(entrada({ salario: 5000 }),t).irrf).toBe(0));
  it('redutor entre 5.000 e 7.350 usa o 13º bruto e os parâmetros', () => {
    const r = calcular13(entrada({ salario: 6000, dependentes: 1 }),t);
    expect(r.tributos.reducaoLei15270).toBe(179.75);
    expect(r.tributos.baseIrrfLegal).toBe(5168.90); expect(r.irrf).toBe(332.97);
  });
  it('acima de 7.350 não há redutor', () => expect(calcular13(entrada({ salario: 7350.01 }),t).tributos.reducaoLei15270).toBe(0));
  it('flag de desconto dedutível reduz a base do IR', () => {
    const p = entrada({ salario: 6000, adicionais: [{ id: 'pensao', descricao: 'Pensão', natureza: 'desconto', valor: 500, deduzIR: true }] });
    expect(calcular13(p,t).tributos.baseIrrfLegal).toBe(4858.49);
    expect(calcular13({ ...p, adicionais: p.adicionais.map(a => ({ ...a, deduzIR: false })) },t).tributos.baseIrrfLegal).toBe(5358.49);
  });
  it('complemento paga apenas a diferença e desconta somente retenções adicionais', () => {
    const old = calcular13(entrada({ tipo: 'unica' }),t);
    const r = calcular13(entrada({ tipo: 'complemento', salario: 3300, pagoAnterior: 3000, inssAnterior: old.inss, irrfAnterior: old.irrf }),t);
    expect(r.principal).toBe(300); expect(r.inss).toBe(36); expect(r.irrf).toBe(0); expect(r.liquido).toBe(264);
  });
  it('histórico não conta o adiantamento duas vezes e isola empresa e ano', () => {
    const a = salvar(entrada({ tipo: 'primeira', pagamento: '2026-11-20' }), 'a');
    const b = salvar(entrada({ tipo: 'segunda', adiantamento: a.resultado.principal }), 'b');
    const h = [a,b,salvar(entrada({ empresaId: 'outra', tipo: 'unica' }), 'c'),salvar(entrada({ ano: 2025, tipo: 'unica' }), 'd')];
    const v = valoresHistorico(h,entrada({ tipo: 'complemento' }));
    expect(v.adiantamento).toBe(1375); expect(v.pagoAnterior).toBe(3000); expect(v.inssAnterior).toBe(248.6);
    expect(valoresHistorico(h,entrada(), 'b').pagoAnterior).toBe(1375);
  });
  it('não permite líquido negativo', () => expect(calcular13(entrada({ adiantamento: 4000 }),t).erros).toContain('O líquido não pode ser negativo. Revise os valores já pagos e os descontos.'));
  it('não fixa impostos: novas tabelas alteram a contribuição', () => {
    const novo = { ...t, inss: [{ faixa: 1, limite_superior: 10000, aliquota: .1, parcela_deduzir: 0 }] };
    expect(calcular13(entrada(),novo).inss).toBe(300);
  });
  it('as faixas da memória somam o INSS calculado', () => {
    const r = calcular13(entrada({ salario: 9000 }),t);
    expect(Math.round(r.faixasInss.reduce((s,f) => s+f.valor, 0)*100)/100).toBe(r.inss);
  });
  it('PDF recebe exatamente os valores do resumo, sem FGTS como provento', () => {
    const p = entrada({ tipo: 'unica', empresaId: '' }), r = calcular13(p,t), d = dadosRecibo13(p,r);
    expect(Math.round(d.itens.reduce((s,i) => s+(i.natureza === 'provento' ? i.valor : -i.valor),0)*100)/100).toBe(r.liquido);
    expect(d.itens.some(i => i.descricao === 'FGTS')).toBe(false);
    expect(recibo13Pdf(p,r).getNumberOfPages()).toBe(1);
    expect(memoria13Pdf(p,r,t).getNumberOfPages()).toBeGreaterThan(0);
  });
  it('preenche dados de admissão conforme os rótulos do cadastro', () => {
    const fields = ['Nome completo', 'CPF', 'Cargo', 'Data de admissão', 'Salário', 'Número de dependentes para IR'].map((label,i) => ({ id: `i${i}`, field_key: `k${i}`, type: 'short_text' as const, label, required: false }));
    const d = dadosAdmissao({ sections: [{ id: 's', title: 'Cadastro', fields }] }, { k0: 'Ana Souza', k1: '123', k2: 'Recepcionista', k3: '01/07/2026', k4: '3.000,00', k5: 2 }, '');
    expect(d.admissao).toBe('2026-07-01'); expect(d.salario).toBe(3000); expect(d.dependentes).toBe(2);
  });
});