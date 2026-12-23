import { useState, useEffect } from 'react';
import StepIndicator from '@/components/StepIndicator';
import Step1InitialQuestions from '@/components/Step1InitialQuestions';
import Step2ComplementaryData from '@/components/Step2ComplementaryData';
import Step3PartiesAndTerm from '@/components/Step3PartiesAndTerm';
import ResultsTable from '@/components/ResultsTable';
import { type Step1Data, type Step2Data, type Step3Data, type VerbaRescisoria, calcularVerbas, calcularTotal, resolverStep2, atualizarVerbasCalculadas, conferirVerbasCalculadas, temVerbaManual } from '@/utils/calculations';
import { diffMonths } from '@/utils/formatters';
import { formatCurrency } from '@/utils/formatters';
import { numberToWords } from '@/utils/numberToWords';
import SavedCalculations from '@/components/SavedCalculations';
import { upsertCalculation, marcarCalculo, calculoFinalizado, MOTOR_ATUAL, type SavedCalculation } from '@/utils/calcHistory';
import { Button } from '@/components/ui/button';
import { AlertTriangle } from 'lucide-react';
import { toast } from 'sonner';

const STEP_LABELS = ['Contrato', 'Complementar', 'Termo'];

const STORAGE_KEY = 'calc_rescisao_state_v1';

const loadPersisted = () => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    // Revive Date objects
    if (parsed.step1) {
      if (parsed.step1.dataAdmissao) parsed.step1.dataAdmissao = new Date(parsed.step1.dataAdmissao);
      if (parsed.step1.dataDesligamento) parsed.step1.dataDesligamento = new Date(parsed.step1.dataDesligamento);
    }
    return parsed;
  } catch {
    return null;
  }
};

const Index = () => {
  const persisted = loadPersisted();

  const [currentStep, setCurrentStep] = useState<number>(persisted?.currentStep ?? 1);
  const [verbas, setVerbas] = useState<VerbaRescisoria[]>(persisted?.verbas ?? []);
  const [currentCalcId, setCurrentCalcId] = useState<string | null>(persisted?.currentCalcId ?? null);

  const [step1, setStep1] = useState<Step1Data>(persisted?.step1 ?? {
    dataAdmissao: null,
    dataDesligamento: null,
    salarioMensal: 0,
    motivo: 'pedido_demissao',
    motivoOutroTexto: '',
    descontaAvisoPrevio: false,
    diasAvisoDesconto: 30,
    temFeriasVencidas: false,
    periodosVencidos: 1,
    calculaFGTS: false,
    fgtsApenasMesRescisao: false,
    calculaMultaFGTS: false,
    percentualMultaFGTS: 0,
    calculaAvisoPrevioIndenizado: false,
    diasAvisoPrevioIndenizado: 30,
    calcula13AnosAnteriores: false,
    anos13Selecionados: [],
  });

  const [step2, setStep2] = useState<Step2Data>(persisted?.step2 ?? {
    diasTrabalhadosMes: 15,
    meses13Proporcional: 0,
    mesesFeriasProporcional: 0,
    consideraTercoFerias: true,
    outrosDescontos: [],
    outrosCreditos: [],
    incluir13AnosAnteriores: false,
    fgtsManual: null,
  });

  const [step3, setStep3] = useState<Step3Data>(persisted?.step3 ?? {
    empregadorNome: '',
    empregadorCPF: '',
    empregadorEndereco: '',
    empregadorTipo: 'domestico',
    empregadorCNPJ: '',
    empregadoNome: '',
    empregadoCPF: '',
    empregadoEndereco: '',
    localAssinatura: '',
    dataAssinatura: new Date().toISOString().split('T')[0],
  });

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ currentStep, verbas, step1, step2, step3, currentCalcId })
      );
    } catch {}
  }, [currentStep, verbas, step1, step2, step3, currentCalcId]);

  // Auto-save / update history whenever we have computed verbas (i.e. user reached step 3)
  useEffect(() => {
    if (verbas.length === 0) return;
    const saved = upsertCalculation({
      id: currentCalcId,
      step1,
      step2,
      step3,
      verbas,
    });
    if (saved.id !== currentCalcId) setCurrentCalcId(saved.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [verbas, step3, step1, step2]);

  const handleGoToStep2 = () => {
    if (step1.dataAdmissao && step1.dataDesligamento) {
      // 13º proporcional: meses trabalhados no ano do desligamento (desde admissão ou janeiro)
      const anoDesl = step1.dataDesligamento.getFullYear();
      const inicioAno = step1.dataAdmissao.getFullYear() < anoDesl
        ? new Date(anoDesl, 0, 1)
        : step1.dataAdmissao;
      const meses13 = Math.min(12, diffMonths(inicioAno, step1.dataDesligamento));
      const totalMesesVinculo = diffMonths(step1.dataAdmissao, step1.dataDesligamento);
      const restoFerias = totalMesesVinculo % 12;
      // Se completou período aquisitivo exato (12/12, 24/12...), mantém 12 avos proporcionais
      const mesesFerias = restoFerias === 0 && totalMesesVinculo > 0 ? 12 : restoFerias;
      const diaDesl = step1.dataDesligamento.getDate();
      const ultimoDiaMes = new Date(step1.dataDesligamento.getFullYear(), step1.dataDesligamento.getMonth() + 1, 0).getDate();
      const diasMes = diaDesl >= ultimoDiaMes ? 30 : diaDesl;
      setStep2((prev) => ({
        ...prev,
        meses13Proporcional: meses13,
        mesesFeriasProporcional: mesesFerias,
        diasTrabalhadosMes: diasMes,
      }));
    }
    setCurrentStep(2);
  };

  const [avisoManual, setAvisoManual] = useState(false);

  // Verbas manuais não são recalculadas: avisa quando o salário muda.
  const handleStep1Change = (next: Step1Data) => {
    if (next.salarioMensal !== step1.salarioMensal && temVerbaManual(step2)) setAvisoManual(true);
    setStep1(next);
  };

  const handleCalculate = () => {
    const atual = resolverStep2(step1, step2);
    if (atual !== step2) setStep2(atual);
    setVerbas(calcularVerbas(step1, atual));
    // Refeito pelos dados atuais: deixa de ser um cálculo finalizado.
    marcarCalculo(currentCalcId, { motor: MOTOR_ATUAL, finalizadoEm: null });
    setCurrentStep(3);
  };

  const handleLoad = (item: SavedCalculation) => {
    setAvisoManual(false);
    setStep1(item.step1);
    setStep3(item.step3);
    setCurrentCalcId(item.id);
    setCurrentStep(3);
    if (calculoFinalizado(item)) {
      // Rescisão finalizada: nada muda sozinho; a divergência é apenas apontada.
      setStep2(item.step2);
      setVerbas(item.verbas);
      const divergencias = conferirVerbasCalculadas(item.verbas, item.step1, item.step2);
      if (divergencias.length > 0) {
        toast.warning(`Cálculo finalizado com divergência em: ${divergencias.map((d) => d.descricao).join(', ')}. Nada foi alterado.`);
        return;
      }
    } else {
      const atual = atualizarVerbasCalculadas(item.verbas, item.step1, item.step2);
      setStep2(atual.step2);
      setVerbas(atual.verbas);
      if (atual.alteradas.length > 0) {
        toast.info(`Verbas atualizadas pelo salário atual: ${atual.alteradas.map((d) => d.descricao).join(', ')}.`);
        return;
      }
    }
    toast.success(`Cálculo carregado: ${item.label}`);
  };

  const handleNew = () => {
    if (!confirm('Iniciar um novo cálculo? O cálculo atual permanece salvo no histórico.')) return;
    setCurrentCalcId(null);
    setAvisoManual(false);
    setVerbas([]);
    setStep1({
      dataAdmissao: null,
      dataDesligamento: null,
      salarioMensal: 0,
      motivo: 'pedido_demissao',
      motivoOutroTexto: '',
      descontaAvisoPrevio: false,
      diasAvisoDesconto: 30,
      temFeriasVencidas: false,
      periodosVencidos: 1,
      calculaFGTS: false,
      fgtsApenasMesRescisao: false,
      calculaMultaFGTS: false,
      percentualMultaFGTS: 0,
      calculaAvisoPrevioIndenizado: false,
      diasAvisoPrevioIndenizado: 30,
      calcula13AnosAnteriores: false,
      anos13Selecionados: [],
    });
    setStep2({
      diasTrabalhadosMes: 15,
      meses13Proporcional: 0,
      mesesFeriasProporcional: 0,
      consideraTercoFerias: true,
      outrosDescontos: [],
      outrosCreditos: [],
      incluir13AnosAnteriores: false,
      fgtsManual: null,
    });
    setStep3({
      empregadorNome: '',
      empregadorCPF: '',
      empregadorEndereco: '',
      empregadorTipo: 'domestico',
      empregadorCNPJ: '',
      empregadoNome: '',
      empregadoCPF: '',
      empregadoEndereco: '',
      localAssinatura: '',
      dataAssinatura: new Date().toISOString().split('T')[0],
    });
    setCurrentStep(1);
  };

  return (
    <div>
      <SavedCalculations currentId={currentCalcId} onLoad={handleLoad} onNew={handleNew} />
      <StepIndicator currentStep={currentStep} totalSteps={3} labels={STEP_LABELS} />

      {avisoManual && (
        <div role="alert" className="mb-4 flex items-center justify-between gap-3 rounded-md border border-amber-500/50 bg-amber-50 p-3 text-sm text-amber-900">
          <span className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            Há verbas com valor manual. Confira se precisam de ajuste.
          </span>
          <Button size="sm" variant="outline" onClick={() => setAvisoManual(false)}>Entendi</Button>
        </div>
      )}

      {currentStep === 1 && (
        <Step1InitialQuestions data={step1} onChange={handleStep1Change} onNext={handleGoToStep2} />
      )}

      {currentStep === 2 && (
        <Step2ComplementaryData
          step1={step1}
          data={step2}
          onChange={setStep2}
          onBack={() => setCurrentStep(1)}
          onCalculate={handleCalculate}
        />
      )}

      {currentStep === 3 && (
        <Step3PartiesAndTerm
          step1={step1}
          step2={step2}
          verbas={verbas}
          data={step3}
          onChange={setStep3}
          onVerbaUpdate={setVerbas}
          onBack={() => setCurrentStep(2)}
          onRecalcular={() => {
            const atual = resolverStep2(step1, step2);
            if (atual !== step2) setStep2(atual);
            marcarCalculo(currentCalcId, { motor: MOTOR_ATUAL, finalizadoEm: null });
          }}
          onTermoGerado={() => marcarCalculo(currentCalcId, { finalizadoEm: Date.now() })}
          onSave={() => {
            const saved = upsertCalculation({ id: currentCalcId, step1, step2, step3, verbas });
            if (saved.id !== currentCalcId) setCurrentCalcId(saved.id);
            toast.success(`Cálculo salvo: ${saved.label}`);
          }}
        />
      )}
    </div>
  );
};

export default Index;
