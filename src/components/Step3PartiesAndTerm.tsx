import { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { ArrowLeft, FileText, Copy, Download, Calculator, RefreshCw, AlertTriangle } from 'lucide-react';
import { Check, ChevronsUpDown, Save } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useClientes } from '@/hooks/useClientes';
import { type Step1Data, type Step2Data, type Step3Data, type VerbaRescisoria, calcularTotal, calcularVerbas, conferirVerbasCalculadas, getBaseCalculo, getBaseFgtsMesRescisao, recalcDependents, MOTIVO_TERMO_TITULO, MOTIVO_TERMO_CORPO, MOTIVO_LABELS } from '@/utils/calculations';
import { calcularFgtsDetalhado } from '@/utils/fgtsDetail';
import { formatCurrency, formatDate } from '@/utils/formatters';
import { detalharPeriodosFerias } from '@/utils/feriasPeriodos';
import { numberToWords } from '@/utils/numberToWords';
import ResultsTable from '@/components/ResultsTable';
import { toast } from 'sonner';
import { generateDemonstrativoPDF } from '@/utils/pdfGenerator';
import { Link } from 'react-router-dom';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { gerarTermoRescisaoPdf } from '@/lib/rescisao/gerarTermoRescisaoPdf';
import { montarDadosRescisao, sugerirCodigoMotivo, descreverBaseComMedias } from '@/lib/rescisao/montarDadosRescisao';
import { useMotivosRescisao, motivosAtivos } from '@/lib/rescisao/useMotivosRescisao';

interface Step3Props {
  step1: Step1Data;
  step2: Step2Data;
  verbas: VerbaRescisoria[];
  data: Step3Data;
  onChange: (data: Step3Data) => void;
  onVerbaUpdate: (verbas: VerbaRescisoria[]) => void;
  onBack: () => void;
  onSave?: () => void;
  /** Rescisão refeita a partir dos passos 1 e 2. */
  onRecalcular?: () => void;
  /** Termo em PDF gerado. */
  onTermoGerado?: () => void;
}

const Step3PartiesAndTerm = ({ step1, step2, verbas, data, onChange, onVerbaUpdate, onBack, onSave, onRecalcular, onTermoGerado }: Step3Props) => {
  const { clientes } = useClientes();
  const [clienteOpen, setClienteOpen] = useState(false);
  const { data: motivosRows } = useMotivosRescisao();
  const motivosTermo = motivosAtivos(motivosRows);
  const motivoSugerido = sugerirCodigoMotivo(step1.motivo, motivosTermo);
  const [motivoTermo, setMotivoTermo] = useState<string>(motivoSugerido);
  // O motivo impresso acompanha o motivo do passo 1; a troca manual vale até o passo 1 mudar.
  useEffect(() => {
    setMotivoTermo(motivoSugerido);
  }, [motivoSugerido]);
  const clientesOrdenados = [...clientes].sort((a, b) =>
    a.nome.localeCompare(b.nome, 'pt-BR', { sensitivity: 'base' })
  );

  const handleSelectCliente = (clienteId: string) => {
    const c = clientes.find((cl) => cl.id === clienteId);
    if (!c) return;
    setClienteOpen(false);
    const isEmpresa = c.tipo === 'PJ';
    onChange({
      ...data,
      empregadorNome: c.nome,
      empregadorTipo: isEmpresa ? 'empresa' : 'domestico',
      empregadorCNPJ: isEmpresa ? (c.cnpj || '') : '',
      empregadorCPF: !isEmpresa ? (c.cpf || '') : '',
      empregadorEndereco: c.endereco || '',
    });
  };

  const update = (partial: Partial<Step3Data>) => {
    onChange({ ...data, ...partial });
  };

  const handleRecalcular = () => {
    const novas = calcularVerbas(step1, step2);
    onVerbaUpdate(novas);
    onRecalcular?.();
    toast.success('Rescisão recalculada com os dados originais.');
  };

  // Trava: cada verba calculada é refeita e comparada com o valor exibido.
  const divergencias = conferirVerbasCalculadas(verbas, step1, step2);
  const liberado = (): boolean => {
    if (divergencias.length === 0) return true;
    toast.error(`Geração bloqueada: ${divergencias.map((d) => `${d.descricao} está ${formatCurrency(d.atual)}, a conta dá ${formatCurrency(d.recalculado)}`).join('; ')}. Use "Recalcular rescisão".`);
    return false;
  };

  const handleVerbaUpdate = (updated: VerbaRescisoria[]) => {
    onVerbaUpdate(recalcDependents(updated, step1, step2));
  };

  const total = calcularTotal(verbas);
  const motivoTitulo = step1.motivo === 'outros' ? (step1.motivoOutroTexto.toUpperCase() || 'OUTROS') : MOTIVO_TERMO_TITULO[step1.motivo];
  const motivoCorpo = step1.motivo === 'outros' ? (step1.motivoOutroTexto.toLowerCase() || 'outros') : MOTIVO_TERMO_CORPO[step1.motivo];
  const tipoEmpregador = data.empregadorTipo === 'domestico' ? 'empregador doméstico' : 'empresa';

  const generateTableText = (): string => {
    const verbasNaoZero = verbas.filter(v => v.valor !== 0);
    const hasDebito = verbasNaoZero.some(v => v.tipo === 'debito');

    if (hasDebito) {
      let text = 'VERBA | REF | CRÉDITO | DÉBITO\n';
      text += '-'.repeat(55) + '\n';
      verbasNaoZero.forEach((v) => {
        const credito = v.tipo === 'debito' ? '' : formatCurrency(v.valor);
        const debito = v.tipo === 'debito' ? formatCurrency(v.valor) : '';
        text += `${v.verba} | ${v.referencia} | ${credito} | ${debito}\n`;
      });
      text += '-'.repeat(55) + '\n';
      text += `TOTAL GERAL | | ${formatCurrency(total)} |\n`;
      return text;
    } else {
      let text = 'VERBA | REF | VALOR\n';
      text += '-'.repeat(50) + '\n';
      verbasNaoZero.forEach((v) => {
        text += `${v.verba} | ${v.referencia} | ${formatCurrency(v.valor)}\n`;
      });
      text += '-'.repeat(50) + '\n';
      text += `TOTAL GERAL | | ${formatCurrency(total)}\n`;
      return text;
    }
  };

  const generateTermText = (): string => {
    const dataAdm = step1.dataAdmissao ? formatDate(step1.dataAdmissao) : '___/___/______';
    const dataDesl = step1.dataDesligamento ? formatDate(step1.dataDesligamento) : '___/___/______';
    const local = data.localAssinatura || '________________';
    const dataAss = data.dataAssinatura ? formatDate(new Date(data.dataAssinatura + 'T12:00:00')) : formatDate(new Date());

    return `TERMO DE RESCISÃO DE CONTRATO DE TRABALHO EM COMUM, NÃO PERSONIFICADO, ${motivoTitulo}.

As partes desta rescisão, ${data.empregadorNome || '[NOME DO EMPREGADOR]'}, ${data.empregadorTipo === 'empresa' ? `CNPJ sob número ${data.empregadorCNPJ || '[CNPJ]'}` : `CPF sob número ${data.empregadorCPF || '[CPF]'}`}, residente e domiciliado ${data.empregadorEndereco || '[ENDEREÇO]'}, de agora em diante denominada simplesmente EMPREGADOR e ${data.empregadoNome || '[NOME DO EMPREGADO]'}, CPF sob número ${data.empregadoCPF || '[CPF]'}, residente e domiciliada ${data.empregadoEndereco || '[ENDEREÇO]'}, de agora em diante denominado simplesmente empregado.

O período trabalhado compreende a vigência de ${dataAdm} a ${dataDesl}.

Salário: ${formatCurrency(step1.salarioMensal)}

Os haveres:
${generateTableText()}
Eu ${data.empregadoNome || '[NOME DO EMPREGADO]'}, já identificada, declaro neste ato ter recebido a quantia de ${formatCurrency(total)} (${numberToWords(total)}), referentes à rescisão de contrato de trabalho não personificada, ${motivoCorpo}, com o ${tipoEmpregador} já identificado acima;
E por assim estarmos justos e contratados, firmo o presente termo em uma única via que servirá como recibo para o empregador.

${local}, ${dataAss}

_________________________________
${data.empregadoNome || '[NOME DO EMPREGADO]'}`;
  };

  const handleCopy = () => {
    if (!liberado()) return;
    navigator.clipboard.writeText(generateTermText());
    toast.success('Termo copiado para a área de transferência!');
  };

  const baixarTermo = (incluirMemoria: boolean) => {
    const dados = montarDadosRescisao(step1, step2, data, verbas, motivoTermo);
    const pdf = gerarTermoRescisaoPdf(dados, { motivosExternos: motivosTermo, incluirTestemunhas: false, incluirMemoria });
    const nome = (data.empregadoNome || 'Empregado').trim().replace(/\s+/g, '_');
    pdf.save(`Rescisao_${nome}.pdf`);
  };

  const handleDownloadTerm = () => {
    if (!liberado()) return;
    baixarTermo(false);
    onTermoGerado?.();
    toast.success('Termo PDF gerado!');
  };

  const handleDownloadTermoEMemoria = () => {
    if (!liberado()) return;
    baixarTermo(true);
    onTermoGerado?.();
    toast.success('Termo + Memória de Cálculo gerados em um único PDF!');
  };

  const handleDownloadDemo = () => {
    if (!liberado()) return;
    generateDemonstrativoPDF(verbas);
    toast.success('Demonstrativo PDF gerado!');
  };

  const generateMemoriaCalculo = (): string => {
    const sal = getBaseCalculo(step1);
    const dataAdm = step1.dataAdmissao ? formatDate(step1.dataAdmissao) : '—';
    const dataDesl = step1.dataDesligamento ? formatDate(step1.dataDesligamento) : '—';
    const motivo = step1.motivo === 'outros' ? (step1.motivoOutroTexto || 'Outros') : MOTIVO_LABELS[step1.motivo];

    // Helper: verba exists and has non-zero value
    const verbaAtiva = (id: string) => verbas.some(v => v.id === id && v.valor !== 0);
    const valorVerba = (id: string) => verbas.find(v => v.id === id)?.valor ?? 0;

    let lines: string[] = [];
    lines.push('═══════════════════════════════════════════════════');
    lines.push('           MEMÓRIA DE CÁLCULO - RESCISÃO CLT');
    lines.push('═══════════════════════════════════════════════════');
    lines.push('');
    lines.push(`Admissão: ${dataAdm}`);
    lines.push(`Desligamento: ${dataDesl}`);
    lines.push(`Salário mensal: ${formatCurrency(step1.salarioMensal)}`);
    lines.push(`Motivo: ${motivo}`);
    const composicao = descreverBaseComMedias(step1);
    if (composicao.length) {
      lines.push('', 'COMPOSIÇÃO DA BASE DE CÁLCULO — MÉDIAS E VERBAS HABITUAIS');
      lines.push(...composicao);
      lines.push('Esta base é usada no 13º, férias, aviso e respectivos reflexos. O FGTS mensal considera somente as verbas efetivamente pagas no saldo.');
    }
    lines.push('');
    lines.push('───────────────────────────────────────────────────');

    let itemNum = 1;

    // Saldo de salário
    if (verbaAtiva('saldo_salario')) {
      const saldoSalCalc = (step1.salarioMensal / 30) * Math.min(step2.diasTrabalhadosMes, 30);
      const saldoSal = valorVerba('saldo_salario');
      lines.push('');
      lines.push(`${itemNum}) SALDO DE SALÁRIO`);
      lines.push(`   Verba calculada sobre os dias informados.`);
      lines.push(`   Fórmula: Salário / 30 × dias informados`);
      lines.push(`   ${formatCurrency(step1.salarioMensal)} / 30 × ${Math.min(step2.diasTrabalhadosMes, 30)} dias = ${formatCurrency(saldoSalCalc)}`);
      if (Math.abs(saldoSal - saldoSalCalc) > 0.01) {
        lines.push(`   ⚠ Valor ajustado manualmente: ${formatCurrency(saldoSal)}`);
      }
      itemNum++;
    }

    // 13º proporcional
    if (verbaAtiva('13_proporcional')) {
      const decimoCalc = sal * (step2.meses13Proporcional / 12);
      const decimo = valorVerba('13_proporcional');
      lines.push('');
      lines.push(`${itemNum}) 13º SALÁRIO PROPORCIONAL`);
      lines.push(`   Fórmula: Salário × (meses / 12)`);
      lines.push(`   ${formatCurrency(sal)} × (${step2.meses13Proporcional}/12) = ${formatCurrency(decimoCalc)}`);
      if (Math.abs(decimo - decimoCalc) > 0.01) {
        lines.push(`   ⚠ Valor ajustado manualmente: ${formatCurrency(decimo)}`);
      }
      itemNum++;
    }

    // Férias proporcionais
    const feriasPropCalc = sal * (step2.mesesFeriasProporcional / 12);
    const feriasProp = valorVerba('ferias_proporcionais') || feriasPropCalc;
    let totalFerias = feriasProp;

    if (verbaAtiva('ferias_proporcionais')) {
      lines.push('');
      lines.push(`${itemNum}) FÉRIAS PROPORCIONAIS`);
      lines.push(`   Fórmula: Salário × (meses / 12)`);
      lines.push(`   ${formatCurrency(sal)} × (${step2.mesesFeriasProporcional}/12) = ${formatCurrency(feriasPropCalc)}`);
      const pp = detalharPeriodosFerias(step1).proporcionais;
      if (pp.length) { lines.push(`   Períodos:`); pp.forEach(l => lines.push(`     ${l}`)); }
      if (Math.abs(feriasProp - feriasPropCalc) > 0.01) {
        lines.push(`   ⚠ Valor ajustado manualmente: ${formatCurrency(feriasProp)}`);
      }
      itemNum++;
    }

    // Férias vencidas
    if (step1.temFeriasVencidas && step1.periodosVencidos > 0 && verbaAtiva('ferias_vencidas')) {
      const feriasVencCalc = sal * step1.periodosVencidos;
      const feriasVenc = valorVerba('ferias_vencidas');
      totalFerias += feriasVenc;
      lines.push('');
      lines.push(`${itemNum}) FÉRIAS VENCIDAS`);
      lines.push(`   Fórmula: Salário × períodos vencidos`);
      lines.push(`   ${formatCurrency(sal)} × ${step1.periodosVencidos} = ${formatCurrency(feriasVencCalc)}`);
      const pv = detalharPeriodosFerias(step1).vencidas;
      if (pv.length) { lines.push(`   Períodos:`); pv.forEach(l => lines.push(`     ${l}`)); }
      if (Math.abs(feriasVenc - feriasVencCalc) > 0.01) {
        lines.push(`   ⚠ Valor ajustado manualmente: ${formatCurrency(feriasVenc)}`);
      }
      itemNum++;
    }

    // 1/3 férias
    if (step2.consideraTercoFerias && verbaAtiva('terco_ferias')) {
      const terco = valorVerba('terco_ferias');
      lines.push('');
      lines.push(`${itemNum}) 1/3 CONSTITUCIONAL SOBRE FÉRIAS`);
      lines.push(`   Fórmula: (Férias proporcionais${step1.temFeriasVencidas ? ' + Férias vencidas' : ''}) / 3`);
      lines.push(`   ${formatCurrency(totalFerias)} / 3 = ${formatCurrency(terco)}`);
      itemNum++;
    }

    // Aviso prévio indenizado
    if (step1.calculaAvisoPrevioIndenizado && verbaAtiva('aviso_previo_indenizado')) {
      const aviso = (sal / 30) * step1.diasAvisoPrevioIndenizado;
      lines.push('');
      lines.push(`${itemNum}) AVISO PRÉVIO INDENIZADO`);
      lines.push(`   Fórmula: Salário / 30 × dias de aviso`);
      lines.push(`   ${formatCurrency(sal)} / 30 × ${step1.diasAvisoPrevioIndenizado} = ${formatCurrency(aviso)}`);
      itemNum++;
    }

    // Reflexos aviso prévio
    if (verbaAtiva('reflexo_aviso_13')) {
      const mesesProj = step1.diasAvisoPrevioIndenizado / 30;
      const reflexo13 = (sal / 12) * mesesProj;
      lines.push('');
      lines.push(`${itemNum}) 13º — PROJEÇÃO AVISO PRÉVIO`);
      lines.push(`   ${formatCurrency(sal)} / 12 × ${Math.round(mesesProj)} = ${formatCurrency(reflexo13)}`);
      itemNum++;
    }
    if (verbaAtiva('reflexo_aviso_ferias')) {
      const mesesProj = step1.diasAvisoPrevioIndenizado / 30;
      const reflexoFerias = (sal / 12) * mesesProj;
      lines.push('');
      lines.push(`${itemNum}) FÉRIAS — PROJEÇÃO AVISO PRÉVIO`);
      lines.push(`   ${formatCurrency(sal)} / 12 × ${Math.round(mesesProj)} = ${formatCurrency(reflexoFerias)}`);
      itemNum++;
    }
    if (verbaAtiva('reflexo_aviso_terco')) {
      const mesesProj = step1.diasAvisoPrevioIndenizado / 30;
      const reflexoFerias = (sal / 12) * mesesProj;
      const tercoRef = reflexoFerias / 3;
      lines.push('');
      lines.push(`${itemNum}) 1/3 FÉRIAS — PROJEÇÃO AVISO PRÉVIO`);
      lines.push(`   ${formatCurrency(reflexoFerias)} / 3 = ${formatCurrency(tercoRef)}`);
      itemNum++;
    }

    // Desconto aviso prévio
    if (step1.motivo === 'pedido_demissao' && step1.descontaAvisoPrevio && verbaAtiva('desconto_aviso')) {
      const desc = (sal / 30) * step1.diasAvisoDesconto;
      lines.push('');
      lines.push(`${itemNum}) DESCONTO AVISO PRÉVIO (DÉBITO)`);
      lines.push(`   Fórmula: Salário / 30 × dias de aviso`);
      lines.push(`   ${formatCurrency(sal)} / 30 × ${step1.diasAvisoDesconto} = -${formatCurrency(desc)}`);
      itemNum++;
    }

    // FGTS
    if (step1.calculaFGTS && verbaAtiva('fgts')) {
      if (step2.fgtsManual !== null && step2.fgtsManual > 0) {
        lines.push('');
        lines.push(`${itemNum}) FGTS DO PERÍODO (informado manualmente)`);
        lines.push(`   Valor informado: ${formatCurrency(step2.fgtsManual)}`);
      } else {
        const decimoEdit = valorVerba('13_proporcional');
        const fgtsDetail = calcularFgtsDetalhado(
          sal, step1.dataAdmissao, step1.dataDesligamento,
          decimoEdit, step2.incluir13AnosAnteriores, step2.diasTrabalhadosMes,
          step1.fgtsApenasMesRescisao, getBaseFgtsMesRescisao(verbas),
        );

        const baseSalarialAjustada = fgtsDetail.baseSalarial;
        const baseTotalAjustada = baseSalarialAjustada + decimoEdit + fgtsDetail.base13Anterior;
        const fgtsTotalAjustado = Math.round(baseTotalAjustada * 0.08 * 100) / 100;

        lines.push('');
        lines.push(`${itemNum}) FGTS DO PERÍODO — DETALHAMENTO MÊS A MÊS`);
        lines.push(step1.fgtsApenasMesRescisao
          ? `   Apenas mês da rescisão (empregador já recolheu meses anteriores)`
          : `   Fórmula mensal: Salário / 30 × dias trabalhados`);
        lines.push('');
        lines.push('   Mês         | Dias | Base (R$)');
        lines.push('   ' + '-'.repeat(42));
        fgtsDetail.meses.forEach(m => {
          lines.push(`   ${m.mes.padEnd(12)} | ${String(m.diasTrabalhados).padStart(4)} | ${formatCurrency(m.valorBase)}`);
        });
        lines.push('   ' + '-'.repeat(42));
        lines.push(`   Subtotal salarial: ${formatCurrency(baseSalarialAjustada)}`);
        lines.push(`   + 13º proporcional: ${formatCurrency(decimoEdit)}`);
        if (fgtsDetail.base13Anterior > 0) {
          lines.push(`   + 13º anos anteriores: ${formatCurrency(fgtsDetail.base13Anterior)}`);
        }
        lines.push(`   Base total FGTS: ${formatCurrency(baseTotalAjustada)}`);
        lines.push(`   FGTS = 8% × ${formatCurrency(baseTotalAjustada)} = ${formatCurrency(fgtsTotalAjustado)}`);
        const fgtsAtual = valorVerba('fgts');
        if (Math.abs(fgtsAtual - fgtsTotalAjustado) > 0.01) {
          lines.push(`   ⚠ Valor ajustado manualmente: ${formatCurrency(fgtsAtual)}`);
        }
      }
      itemNum++;
    }

    // FGTS sobre aviso prévio e reflexos
    if (step1.calculaFGTS && verbaAtiva('fgts_aviso')) {
      const avisoInd = valorVerba('aviso_previo_indenizado');
      const reflex13 = valorVerba('reflexo_aviso_13');
      const diasAno = valorVerba('dias_indenizados_ano');
            const baseAviso = avisoInd + diasAno + reflex13;
      const fgtsAviso = valorVerba('fgts_aviso');
      lines.push('');
      lines.push(`${itemNum}) FGTS SOBRE AVISO PRÉVIO E REFLEXOS`);
      lines.push(`   Fórmula: 8% × (aviso prévio indenizado + dias por ano + reflexo no 13º) — férias indenizadas e 1/3 não incidem FGTS`);
      lines.push(`   Base: ${formatCurrency(avisoInd)} + ${formatCurrency(diasAno)} + ${formatCurrency(reflex13)} = ${formatCurrency(baseAviso)}`);
      lines.push(`   FGTS = 8% × ${formatCurrency(baseAviso)} = ${formatCurrency(fgtsAviso)}`);
      itemNum++;
    }

    // FGTS sobre verbas adicionais (outros créditos marcados com incidência)
    if (step1.calculaFGTS && verbaAtiva('fgts_outros_creditos')) {
      const creditosFgts = (step2.outrosCreditos || [])
        .map((c, i) => ({ ...c, valor: verbaAtiva(`outros_creditos_${i}`) ? valorVerba(`outros_creditos_${i}`) : 0 }))
        .filter((c) => c.incideFGTS && c.valor > 0);
      const baseOutros = creditosFgts.reduce((acc, c) => acc + c.valor, 0);
      const fgtsOutros = valorVerba('fgts_outros_creditos');
      lines.push('');
      lines.push(`${itemNum}) FGTS SOBRE VERBAS ADICIONAIS`);
      lines.push(`   Fórmula: 8% × soma das verbas adicionais com incidência de FGTS`);
      if (creditosFgts.length > 0) {
        creditosFgts.forEach((c) => {
          lines.push(`   • ${(c.descricao || 'Verba adicional')}: ${formatCurrency(c.valor)}`);
        });
      }
      lines.push(`   Base: ${formatCurrency(baseOutros)}`);
      lines.push(`   FGTS = 8% × ${formatCurrency(baseOutros)} = ${formatCurrency(fgtsOutros)}`);
      itemNum++;
    }

    // Multa FGTS
    if (step1.calculaFGTS && step1.calculaMultaFGTS && step1.percentualMultaFGTS > 0 && verbaAtiva('multa_fgts')) {
      const fgtsPer = valorVerba('fgts');
      const fgtsAv = valorVerba('fgts_aviso');
      const fgtsAd = valorVerba('fgts_outros_creditos');
      const baseMulta = fgtsPer + fgtsAv + fgtsAd;
      const multa = valorVerba('multa_fgts');
      lines.push('');
      lines.push(`${itemNum}) MULTA FGTS`);
      lines.push(`   Fórmula: ${step1.percentualMultaFGTS}% × (FGTS período + FGTS aviso + FGTS verbas adicionais)`);
      lines.push(`   Base: ${formatCurrency(fgtsPer)} + ${formatCurrency(fgtsAv)} + ${formatCurrency(fgtsAd)} = ${formatCurrency(baseMulta)}`);
      lines.push(`   = ${step1.percentualMultaFGTS}% × ${formatCurrency(baseMulta)} = ${formatCurrency(multa)}`);
      itemNum++;
    }

    // Outros
    const memoriaDocumento = montarDadosRescisao(step1, step2, data, verbas).verbas;
    const explicarExtra = (id: string) => {
      const indice = verbas.filter(v => v.valor !== 0).findIndex(v => v.id === id);
      const memoria = memoriaDocumento[indice]?.memoria;
      if (memoria?.formula) lines.push(`   Fórmula: ${memoria.formula}`);
      if (memoria?.calculo) lines.push(`   ${memoria.calculo}`);
      if (memoria?.observacao) lines.push(`   ${memoria.observacao}`);
    };
    step2.outrosCreditos.forEach((c, idx) => {
      if (verbaAtiva(`outros_creditos_${idx}`)) {
        lines.push('');
        lines.push(`${itemNum}) ${(c.descricao || 'OUTROS CRÉDITOS').toUpperCase()}: ${formatCurrency(valorVerba(`outros_creditos_${idx}`))}`);
        explicarExtra(`outros_creditos_${idx}`);
        itemNum++;
      }
    });
    step2.outrosDescontos.forEach((d, idx) => {
      if (verbaAtiva(`outros_descontos_${idx}`)) {
        lines.push('');
        lines.push(`${itemNum}) ${(d.descricao || 'OUTROS DESCONTOS').toUpperCase()} (DÉBITO): -${formatCurrency(valorVerba(`outros_descontos_${idx}`))}`);
        explicarExtra(`outros_descontos_${idx}`);
        itemNum++;
      }
    });

    lines.push('');
    lines.push('───────────────────────────────────────────────────');
    lines.push(`TOTAL GERAL: ${formatCurrency(total)}`);
    lines.push(`Por extenso: ${numberToWords(total)}`);
    lines.push('═══════════════════════════════════════════════════');
    lines.push('');

    return lines.join('\n');
  };


  const handleCopyMemoria = () => {
    if (!liberado()) return;
    navigator.clipboard.writeText(generateMemoriaCalculo());
    toast.success('Memória de cálculo copiada!');
  };

  const downloadTextFile = (text: string, filename: string) => {
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Editable results table */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <CardTitle className="text-xl">Demonstrativo de Verbas (editável)</CardTitle>
            <Button onClick={handleRecalcular} variant="outline" size="sm" className="gap-2">
              <RefreshCw className="w-4 h-4" /> Recalcular rescisão
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {divergencias.length > 0 && (
            <div role="alert" className="mb-3 rounded-md border border-destructive/50 bg-destructive/5 p-3 text-sm">
              <p className="flex items-center gap-2 font-semibold text-destructive">
                <AlertTriangle className="h-4 w-4" /> Verba calculada com valor diferente da conta — geração do PDF bloqueada
              </p>
              <ul className="mt-2 space-y-1">
                {divergencias.map((d) => (
                  <li key={d.id}>
                    <strong>{d.descricao}</strong>: valor atual {formatCurrency(d.atual)} · recalculado {formatCurrency(d.recalculado)} · diferença {formatCurrency(d.diferenca)}
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-muted-foreground">Clique em "Recalcular rescisão" para atualizar a verba, o FGTS, os totais e o valor por extenso.</p>
            </div>
          )}
          <ResultsTable verbas={verbas} editable onUpdate={handleVerbaUpdate} />
          <p className="text-xs text-muted-foreground mt-2">
            Ao editar uma linha, os reflexos dependentes (1/3 férias, projeção do aviso prévio, FGTS sobre aviso e multa FGTS) e o total são atualizados automaticamente. Para refazer tudo a partir das etapas 1 e 2, use "Recalcular rescisão".
          </p>
          <p className="text-sm text-muted-foreground mt-2">
            Total por extenso: <strong>{numberToWords(total)}</strong>
          </p>
        </CardContent>
      </Card>

      {/* Party data */}
      <Card>
        <CardHeader>
          <CardTitle className="text-xl">Dados do Empregador</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {clientes.length > 0 && (
            <div className="space-y-2">
              <Label>Selecionar cliente cadastrado</Label>
              <Popover open={clienteOpen} onOpenChange={setClienteOpen}>
                <PopoverTrigger asChild>
                  <Button variant="outline" role="combobox" aria-expanded={clienteOpen} className="w-full justify-between font-normal">
                    <span className="truncate">{data.empregadorNome || 'Pesquisar e selecionar cliente...'}</span>
                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
                  <Command>
                    <CommandInput placeholder="Pesquisar cliente..." />
                    <CommandList>
                      <CommandEmpty>Nenhum cliente encontrado.</CommandEmpty>
                      <CommandGroup>
                        {clientesOrdenados.map((c) => {
                          const doc = c.tipo === 'PJ' ? c.cnpj : c.cpf;
                          return (
                            <CommandItem
                              key={c.id}
                              value={`${c.nome} ${doc}`}
                              onSelect={() => handleSelectCliente(c.id)}
                            >
                              <Check className={cn('mr-2 h-4 w-4', data.empregadorNome === c.nome ? 'opacity-100' : 'opacity-0')} />
                              <span className="truncate">{c.nome} {doc ? `(${doc})` : ''}</span>
                            </CommandItem>
                          );
                        })}
                      </CommandGroup>
                    </CommandList>
                  </Command>
                </PopoverContent>
              </Popover>
            </div>
          )}
          <div className="space-y-2">
            <Label>Tipo</Label>
            <RadioGroup
              value={data.empregadorTipo}
              onValueChange={(v) => update({ empregadorTipo: v as 'domestico' | 'empresa', empregadorCPF: '', empregadorCNPJ: '' })}
              className="flex gap-4"
            >
              <div className="flex items-center gap-2">
                <RadioGroupItem value="domestico" id="tipo-domestico" />
                <Label htmlFor="tipo-domestico">Empregador doméstico (CPF)</Label>
              </div>
              <div className="flex items-center gap-2">
                <RadioGroupItem value="empresa" id="tipo-empresa" />
                <Label htmlFor="tipo-empresa">Empresa (CNPJ)</Label>
              </div>
            </RadioGroup>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Nome completo</Label>
              <Input value={data.empregadorNome} onChange={(e) => update({ empregadorNome: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>{data.empregadorTipo === 'empresa' ? 'CNPJ' : 'CPF'}</Label>
              {data.empregadorTipo === 'empresa' ? (
                <Input value={data.empregadorCNPJ} onChange={(e) => update({ empregadorCNPJ: e.target.value })} placeholder="00.000.000/0000-00" />
              ) : (
                <Input value={data.empregadorCPF} onChange={(e) => update({ empregadorCPF: e.target.value })} placeholder="000.000.000-00" />
              )}
            </div>
          </div>
          <div className="space-y-2">
            <Label>Endereço completo</Label>
            <Input value={data.empregadorEndereco} onChange={(e) => update({ empregadorEndereco: e.target.value })} placeholder="Logradouro, nº, Cidade/UF, CEP" />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-xl">Motivo no Termo de Rescisão</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <Label>Motivo impresso no termo</Label>
            {motivoTermo === motivoSugerido ? (
              <span className="text-xs text-muted-foreground">puxado do passo 1</span>
            ) : (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 px-2 text-xs"
                onClick={() => setMotivoTermo(motivoSugerido)}
              >
                <RefreshCw className="w-3 h-3 mr-1" /> Sincronizar com o passo 1
              </Button>
            )}
          </div>
          <Select value={motivoTermo} onValueChange={setMotivoTermo}>
            <SelectTrigger aria-label="Motivo impresso no termo"><SelectValue placeholder="Selecione o motivo" /></SelectTrigger>
            <SelectContent>
              {!motivosTermo.some((m) => m.codigo === motivoTermo) && (
                <SelectItem value={motivoTermo}>{step1.motivo === 'outros' ? (step1.motivoOutroTexto || 'Outros') : MOTIVO_LABELS[step1.motivo]}</SelectItem>
              )}
              {motivosTermo.map((m) => <SelectItem key={m.codigo} value={m.codigo}>{m.rotulo}</SelectItem>)}
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground">Já vem preenchido pelo motivo da rescisão do passo 1; troque aqui se precisar. Define título, declaração e aviso prévio do PDF; não altera o cálculo. <Link to="/motivos-rescisao" className="underline">Gerenciar motivos</Link></p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-xl">Dados do Empregado</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Nome completo</Label>
              <Input value={data.empregadoNome} onChange={(e) => update({ empregadoNome: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>CPF</Label>
              <Input value={data.empregadoCPF} onChange={(e) => update({ empregadoCPF: e.target.value })} placeholder="000.000.000-00" />
            </div>
          </div>
          <div className="space-y-2">
            <Label>Endereço completo</Label>
            <Input value={data.empregadoEndereco} onChange={(e) => update({ empregadoEndereco: e.target.value })} placeholder="Logradouro, nº, Cidade/UF" />
          </div>
        </CardContent>
      </Card>

      {/* Local e Data */}
      <Card>
        <CardHeader>
          <CardTitle className="text-xl">Local e Data da Assinatura</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Local (cidade/UF)</Label>
              <Input value={data.localAssinatura} onChange={(e) => update({ localAssinatura: e.target.value })} placeholder="Ex: São Paulo/SP" />
            </div>
            <div className="space-y-2">
              <Label>Data da assinatura</Label>
              <Input type="date" value={data.dataAssinatura} onChange={(e) => update({ dataAssinatura: e.target.value })} />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Actions */}
      <div className="flex flex-wrap gap-3 justify-between">
        <Button variant="outline" onClick={onBack} className="gap-2">
          <ArrowLeft className="w-4 h-4" /> Voltar
        </Button>
        <div className="flex flex-wrap gap-3">
          {onSave && (
            <Button onClick={onSave} variant="default" className="gap-2">
              <Save className="w-4 h-4" /> Salvar cálculo
            </Button>
          )}
          <Button onClick={handleCopy} variant="outline" className="gap-2">
            <Copy className="w-4 h-4" /> Copiar Termo
          </Button>
          <Button onClick={handleDownloadTerm} className="gap-2">
            <FileText className="w-4 h-4" /> Gerar Termo (PDF)
          </Button>
          <Button onClick={handleDownloadDemo} variant="outline" className="gap-2">
            <Download className="w-4 h-4" /> Baixar Demonstrativo
          </Button>
          <Button onClick={handleDownloadTermoEMemoria} className="gap-2">
            <FileText className="w-4 h-4" /> Termo + Memória (PDF)
          </Button>
          <Button onClick={handleCopyMemoria} variant="outline" className="gap-2">
            <Copy className="w-4 h-4" /> Copiar Memória
          </Button>
        </div>
      </div>
    </div>
  );
};

export default Step3PartiesAndTerm;
