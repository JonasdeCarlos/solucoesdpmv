import { writeSafe } from '@/utils/safePrint';
import React, { useState, useMemo, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Printer, ShieldCheck, AlertTriangle, XCircle, FileText, Eraser } from 'lucide-react';
import TimeInput from '@/components/ponto/TimeInput';
import {
  type JornadaParams,
  type JornadaDiaConfig,
  type SlotCount,
  createDefaultDias,
  restaurarParamsJornada,
} from '@/types/jornada';
import { analisarJornada, minutesToHHMM } from '@/utils/jornadaCalculations';
import { gerarParecerPdf } from '@/utils/jornadaPdfGenerator';
import { atualizarMarcacaoJornada, replicarLinhaJornada } from '@/utils/jornadaReplicacao';

const STORAGE_KEY = 'jornada_verificacao';

function loadState() {
  try {
    const s = localStorage.getItem(STORAGE_KEY);
    if (s) return JSON.parse(s);
  } catch {}
  return null;
}

const JornadaPage: React.FC = () => {
  const [params, setParams] = useState<JornadaParams>(() => {
    const salvo = loadState();
    return restaurarParamsJornada(salvo?.params, salvo?.versao);
  });
  const [dias, setDias] = useState<JornadaDiaConfig[]>(() => loadState()?.dias ?? createDefaultDias(4));
  const [previewOpen, setPreviewOpen] = useState(false);
  const [observacoes, setObservacoes] = useState(() => loadState()?.observacoes ?? '');

  // Save to localStorage
  React.useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ versao: 2, params, dias, observacoes }));
  }, [params, dias, observacoes]);

  const updateParam = useCallback(<K extends keyof JornadaParams>(key: K, value: JornadaParams[K]) => {
    setParams(prev => ({ ...prev, [key]: value }));
  }, []);

  const handleSlotsChange = useCallback((val: string) => {
    const s = Number(val) as SlotCount;
    updateParam('slots', s);
    setDias(prev => prev.map(d => {
      const newMarks = Array(s).fill('');
      d.marcacoes.forEach((m, i) => { if (i < s) newMarks[i] = m; });
      return { ...d, marcacoes: newMarks };
    }));
  }, [updateParam]);

  const handleDiaToggle = useCallback((idx: number) => {
    setDias(prev => prev.map((d, i) => i === idx ? { ...d, ativo: !d.ativo } : d));
  }, []);

  const handleMarcacao = useCallback((diaIdx: number, slotIdx: number, value: string) => {
    setDias(prev => atualizarMarcacaoJornada(prev, diaIdx, slotIdx, value));
  }, []);

  const analise = useMemo(() => analisarJornada(dias, params), [dias, params]);

  const statusIcon = analise.statusGeral === 'ok' ? <ShieldCheck className="w-5 h-5 text-green-600" /> :
    analise.statusGeral === 'atencao' ? <AlertTriangle className="w-5 h-5 text-yellow-600" /> :
    <XCircle className="w-5 h-5 text-red-600" />;

  const statusLabel = analise.statusGeral === 'ok' ? 'OK – Sem inconsistências' :
    analise.statusGeral === 'atencao' ? 'Atenção – Alertas encontrados' :
    'Crítico – Inconsistências identificadas';

  const statusVariant = analise.statusGeral === 'ok' ? 'default' as const :
    analise.statusGeral === 'atencao' ? 'secondary' as const : 'destructive' as const;

  const slotLabels = params.slots === 6 ? ['Entrada', 'S.Int.1', 'E.Int.1', 'S.Int.2', 'E.Int.2', 'Saída'] :
    params.slots === 2 ? ['Entrada', 'Saída'] :
    ['Entrada', 'Saída Int.', 'Ent. Int.', 'Saída'];

  const handleGerarPdf = () => {
    const now = new Date();
    const dataEmissao = now.toLocaleDateString('pt-BR') + ' ' + now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    const doc = gerarParecerPdf({
      params,
      dias,
      analise,
      observacoesAnalista: observacoes,
      dataEmissao,
    });
    const blob = doc.output('blob');
    const url = URL.createObjectURL(blob);
    window.open(url, '_blank');
    setPreviewOpen(false);
  };

  const handleImprimirJornada = () => {
    const slotHeaders = params.slots === 6 ? ['Entrada', 'S.Int.1', 'E.Int.1', 'S.Int.2', 'E.Int.2', 'Saída'] :
      params.slots === 2 ? ['Entrada', 'Saída'] :
      ['Entrada', 'Saída Int.', 'Ent. Int.', 'Saída'];

    const notHeaders = params.noturnoHabilitado ? '<th>Jornada ficta</th><th>Not. relógio</th><th>Not. reduzido</th>' : '';
    const notFooter = params.noturnoHabilitado
      ? `<td>${minutesToHHMM(analise.totalSemanalMin)}</td><td>${minutesToHHMM(analise.dias.reduce((s, d) => s + d.noturnoRealMin, 0))}</td><td>${minutesToHHMM(analise.dias.reduce((s, d) => s + d.noturnoConvertidoMin, 0))}</td>`
      : '';

    const rows = analise.dias.map((d, i) => {
      const marks = dias[i].marcacoes.map(m => `<td>${m || '–'}</td>`).join('');
      const notCols = params.noturnoHabilitado
        ? `<td>${d.ativo ? minutesToHHMM(d.totalFictaMin) : '–'}</td><td>${d.noturnoRealMin > 0 ? minutesToHHMM(d.noturnoRealMin) : '–'}</td><td>${d.noturnoConvertidoMin > 0 ? minutesToHHMM(d.noturnoConvertidoMin) : '–'}</td>`
        : '';
      const rowClass = d.alertas.length > 0 ? 'style="background:#fff3f3"' : '';
      return `<tr ${rowClass}><td><strong>${d.dia}</strong></td>${marks}<td>${d.ativo ? minutesToHHMM(d.totalTrabalhadoMin) : '–'}</td><td>${d.ativo ? minutesToHHMM(d.totalIntervaloMin) : '–'}</td>${notCols}</tr>`;
    }).join('');

    const saldoLabel = analise.saldoMin > 0 ? 'Acima' : analise.saldoMin < 0 ? 'Abaixo' : 'Igual';
    const saldoColor = analise.saldoMin > 0 ? '#166534' : analise.saldoMin < 0 ? '#991b1b' : '#222';

    const apontamentosHtml = analise.apontamentos.length > 0
      ? `<div style="background:#fff3f3;border:1px solid #fca5a5;border-radius:4px;padding:10px;margin-top:8px">
          <p style="font-weight:bold;color:#991b1b;margin-bottom:6px">Apontamentos:</p>
          <ul style="margin:0;padding-left:18px">${analise.apontamentos.map(a => `<li style="margin-bottom:3px">${a}</li>`).join('')}</ul>
        </div>`
      : `<div style="background:#f0fdf4;border:1px solid #86efac;border-radius:4px;padding:10px;margin-top:8px">
          <p style="color:#166534">✅ Após análise automática, NÃO foram identificadas inconsistências legais/paramétricas na jornada apresentada.</p>
        </div>`;

    const pw = window.open('', '_blank');
    if (!pw) return;
    writeSafe(pw.document, `<!DOCTYPE html><html><head><title>Jornada Verificada</title>
    <style>
      * { margin:0; padding:0; box-sizing:border-box; }
      body { font-family:Arial,sans-serif; font-size:9pt; padding:12mm; color:#222; }
      h2 { font-size:13pt; margin-bottom:4px; text-align:center; }
      .sub { font-size:8pt; color:#666; text-align:center; margin-bottom:10px; }
      .info { font-size:8pt; margin-bottom:8px; }
      .info b { display:inline; }
      table { width:100%; border-collapse:collapse; font-size:8pt; margin-bottom:12px; }
      th, td { border:1px solid #999; padding:3px 6px; text-align:center; }
      th { background:#eee; font-weight:bold; }
      tfoot td { font-weight:bold; background:#f5f5f5; }
      .summary { display:flex; gap:12px; margin:8px 0; }
      .summary-box { border:1px solid #ccc; border-radius:4px; padding:6px 12px; text-align:center; flex:1; }
      .summary-box .lbl { font-size:7pt; color:#666; }
      .summary-box .val { font-size:12pt; font-weight:bold; font-family:monospace; }
      .signatures { margin-top:30px; display:flex; justify-content:space-between; }
      .sig-line { text-align:center; width:42%; }
      .sig-line hr { border:none; border-top:1px solid #333; margin-bottom:3px; }
      .disclaimer { margin-top:12px; font-size:7pt; color:#666; text-align:center; }
      @media print { body { padding:8mm; } }
    </style></head><body>
      <h2>VERIFICAÇÃO DE JORNADA (CLT)</h2>
      <div class="sub">Emitido em: ${new Date().toLocaleDateString('pt-BR')} ${new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</div>
      <div class="info">
        ${params.empresaNome ? `<b>Empresa:</b> ${params.empresaNome} &nbsp; ` : ''}
        ${params.empresaCnpj ? `<b>CNPJ:</b> ${params.empresaCnpj}<br/>` : ''}
        ${params.colaboradorNome ? `<b>Colaborador:</b> ${params.colaboradorNome} &nbsp; ` : ''}
        ${params.colaboradorFuncao ? `<b>Função:</b> ${params.colaboradorFuncao}<br/>` : ''}
        ${params.periodoInicio ? `<b>Período:</b> ${params.periodoInicio} a ${params.periodoFim} &nbsp; ` : ''}
        <b>Carga Semanal:</b> ${params.cargaSemanalContratada}
      </div>

      <table>
        <thead><tr><th>Dia</th>${slotHeaders.map(h => `<th>${h}</th>`).join('')}<th>Relógio</th><th>Interv.</th>${notHeaders}</tr></thead>
        <tbody>${rows}</tbody>
        <tfoot><tr><td colspan="${1 + params.slots}"><strong>Total Semanal</strong></td><td>${minutesToHHMM(analise.totalSemanalRelogioMin)}</td><td>${minutesToHHMM(analise.dias.reduce((s, d) => s + d.totalIntervaloMin, 0))}</td>${notFooter}</tr></tfoot>
      </table>

      <div class="summary">
        <div class="summary-box"><div class="lbl">${params.noturnoHabilitado ? 'Jornada ficta' : 'Total apurado'}</div><div class="val">${minutesToHHMM(analise.totalSemanalMin)}</div></div>
        <div class="summary-box"><div class="lbl">Carga Contratada</div><div class="val">${minutesToHHMM(analise.cargaContratadaMin)}</div></div>
        <div class="summary-box"><div class="lbl">Saldo</div><div class="val" style="color:${saldoColor}">${minutesToHHMM(analise.saldoMin)}</div></div>
        <div class="summary-box"><div class="lbl">Indicação</div><div class="val">${saldoLabel}</div></div>
      </div>

      ${params.noturnoHabilitado ? `<p class="info">Relógio: ${minutesToHHMM(analise.totalSemanalRelogioMin)}. Jornada ficta: ${minutesToHHMM(analise.totalSemanalMin)}. Hora noturna de 52min30s (${params.noturnoInicio} às ${params.noturnoFim}). Jornada ficta = relógio − noturno real + noturno reduzido; utilizada na carga, saldo e enquadramento. Descansos medidos no relógio.</p>` : ''}
      ${apontamentosHtml}

      <div style="margin-top:10px;border:1px solid #628E3F;border-radius:4px;padding:8px">
        <div style="font-weight:bold;color:#628E3F">CONTRATO A TEMPO PARCIAL (ART. 58-A DA CLT)</div>
        <div style="font-size:11px;margin-top:3px"><strong>${analise.tempoParcial.titulo}.</strong> ${analise.tempoParcial.detalhe}</div>
      </div>

      <div class="signatures">
        <div class="sig-line"><hr/> Responsável / Analista</div>
        <div class="sig-line"><hr/> Empresa / Representante</div>
      </div>
    </body></html>`);
    pw.document.close();
    pw.print();
  };

  return (
    <div className="space-y-6">
      {/* PARAMS */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileText className="w-5 h-5" />
            Verificação de Jornada (CLT)
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <Label>Empresa</Label>
              <Input value={params.empresaNome} onChange={e => updateParam('empresaNome', e.target.value)} placeholder="Nome da empresa" />
            </div>
            <div>
              <Label>CNPJ</Label>
              <Input value={params.empresaCnpj} onChange={e => updateParam('empresaCnpj', e.target.value)} placeholder="00.000.000/0000-00" />
            </div>
            <div>
              <Label>Colaborador</Label>
              <Input value={params.colaboradorNome} onChange={e => updateParam('colaboradorNome', e.target.value)} placeholder="Nome do colaborador" />
            </div>
            <div>
              <Label>Função/Cargo</Label>
              <Input value={params.colaboradorFuncao} onChange={e => updateParam('colaboradorFuncao', e.target.value)} placeholder="Função" />
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div>
              <Label>Carga Semanal Contratada</Label>
              <Input value={params.cargaSemanalContratada} onChange={e => updateParam('cargaSemanalContratada', e.target.value)} placeholder="44:00" />
            </div>
            <div>
              <Label>Marcações/Dia</Label>
              <Select value={String(params.slots)} onValueChange={handleSlotsChange}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="2">2 colunas</SelectItem>
                  <SelectItem value="4">4 colunas</SelectItem>
                  <SelectItem value="6">6 colunas</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Período Início</Label>
              <Input type="date" value={params.periodoInicio} onChange={e => updateParam('periodoInicio', e.target.value)} />
            </div>
            <div>
              <Label>Período Fim</Label>
              <Input type="date" value={params.periodoFim} onChange={e => updateParam('periodoFim', e.target.value)} />
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div>
              <Label>Int. Mínimo (4–6h)</Label>
              <Input value={params.intervaloMinimo4a6h} onChange={e => updateParam('intervaloMinimo4a6h', e.target.value)} placeholder="00:15" />
            </div>
            <div>
              <Label>Int. Mínimo ({'>'}6h)</Label>
              <Input value={params.intervaloMinimoAcima6h} onChange={e => updateParam('intervaloMinimoAcima6h', e.target.value)} placeholder="01:00" />
            </div>
            <div>
              <Label>Interjornada Mínima</Label>
              <Input value={params.interjornadaMinima} onChange={e => updateParam('interjornadaMinima', e.target.value)} placeholder="11:00" />
            </div>
            <div>
              <Label>Tolerância (min)</Label>
              <Input type="number" value={params.toleranciaMinutos} onChange={e => updateParam('toleranciaMinutos', Number(e.target.value))} />
            </div>
          </div>

          <div className="flex items-center gap-4 flex-wrap">
            <div className="flex items-center gap-2">
              <Switch id="jornada-noturna" checked={params.noturnoHabilitado} onCheckedChange={v => updateParam('noturnoHabilitado', v)} />
              <Label htmlFor="jornada-noturna">Considerar hora noturna reduzida</Label>
            </div>
            {params.noturnoHabilitado && (
              <>
                <div className="flex items-center gap-1">
                  <Label className="text-xs">Início</Label>
                  <Input className="w-20" value={params.noturnoInicio} onChange={e => updateParam('noturnoInicio', e.target.value)} />
                </div>
                <div className="flex items-center gap-1">
                  <Label className="text-xs">Fim</Label>
                  <Input className="w-20" value={params.noturnoFim} onChange={e => updateParam('noturnoFim', e.target.value)} />
                </div>
              </>
            )}
          </div>
        </CardContent>
      </Card>

      {/* SCHEDULE GRID */}
      <Card>
        <CardHeader>
          <CardTitle>Grade de Horários</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="border-b">
                  <th className="text-left p-2 w-16">Dia</th>
                  <th className="p-2 w-12">Ativo</th>
                  {slotLabels.map((l, i) => <th key={i} className="p-2 text-center">{l}</th>)}
                  <th className="p-2 text-center">Relógio</th>
                  <th className="p-2 text-center">Interv.</th>
                  {params.noturnoHabilitado && <>
                    <th className="p-2 text-center">Jornada ficta</th>
                    <th className="p-2 text-center">Not. relógio</th>
                    <th className="p-2 text-center">Not. reduzido</th>
                  </>}
                </tr>
              </thead>
              <tbody>
                {dias.map((d, di) => {
                  const calc = analise.dias[di];
                  return (
                    <tr key={d.dia} className={`border-b ${!d.ativo ? 'opacity-40' : ''} ${calc.alertas.length > 0 ? 'bg-destructive/5' : ''}`}>
                      <td className="p-2 font-medium">{d.dia}</td>
                      <td className="p-2 text-center">
                        <Switch checked={d.ativo} onCheckedChange={() => handleDiaToggle(di)} />
                      </td>
                      {d.marcacoes.map((m, si) => (
                        <td key={si} className="p-1">
                          <label>
                            <span className="sr-only">{d.dia} — {slotLabels[si]} ({si + 1})</span>
                          <TimeInput
                            value={m}
                            onChange={v => handleMarcacao(di, si, v)}
                            disabled={!d.ativo}
                          />
                          </label>
                        </td>
                      ))}
                      <td className="p-2 text-center font-mono text-xs">{d.ativo ? minutesToHHMM(calc.totalTrabalhadoMin) : '–'}</td>
                      <td className="p-2 text-center font-mono text-xs">{d.ativo ? minutesToHHMM(calc.totalIntervaloMin) : '–'}</td>
                      {params.noturnoHabilitado && <>
                        <td className="p-2 text-center font-mono text-xs">{d.ativo ? minutesToHHMM(calc.totalFictaMin) : '–'}</td>
                        <td className="p-2 text-center font-mono text-xs">{calc.noturnoRealMin > 0 ? minutesToHHMM(calc.noturnoRealMin) : '–'}</td>
                        <td className="p-2 text-center font-mono text-xs">{calc.noturnoConvertidoMin > 0 ? minutesToHHMM(calc.noturnoConvertidoMin) : '–'}</td>
                      </>}
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t-2 font-bold">
                  <td className="p-2" colSpan={2 + params.slots}>Total Semanal</td>
                  <td className="p-2 text-center font-mono">{minutesToHHMM(analise.totalSemanalRelogioMin)}</td>
                  <td className="p-2 text-center font-mono">{minutesToHHMM(analise.dias.reduce((s, d) => s + d.totalIntervaloMin, 0))}</td>
                  {params.noturnoHabilitado && <>
                    <td className="p-2 text-center font-mono">{minutesToHHMM(analise.totalSemanalMin)}</td>
                    <td className="p-2 text-center font-mono">{minutesToHHMM(analise.dias.reduce((s, d) => s + d.noturnoRealMin, 0))}</td>
                    <td className="p-2 text-center font-mono">{minutesToHHMM(analise.dias.reduce((s, d) => s + d.noturnoConvertidoMin, 0))}</td>
                  </>}
                </tr>
              </tfoot>
            </table>
          </div>
          <div className="mt-3 flex items-center gap-3 flex-wrap">
            <Button variant="outline" onClick={() => setDias(prev => replicarLinhaJornada(prev, 0, true))}>
              Replicar primeira linha para os dias ativos
            </Button>
            <p className="text-xs text-muted-foreground">Automaticamente, os pares completos são copiados para dias vazios ou iguais à linha anterior. O botão substitui os horários dos demais dias ativos.</p>
          </div>
          {params.noturnoHabilitado && (
            <p className="mt-3 text-sm text-muted-foreground">
              Hora noturna de 52min30s, das {params.noturnoInicio} às {params.noturnoFim}.
              Jornada ficta = tempo de relógio − noturno de relógio + noturno reduzido.
              A jornada ficta compõe a carga semanal, o saldo e o enquadramento; os descansos são medidos no relógio.
            </p>
          )}
        </CardContent>
      </Card>

      {/* ANALYSIS */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            {statusIcon}
            Análise Automática da Jornada
            <Badge variant={statusVariant}>{statusLabel}</Badge>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
            <div className="border rounded p-3 text-center">
              <div className="text-muted-foreground text-xs">{params.noturnoHabilitado ? 'Jornada ficta — enquadramento' : 'Total Apurado'}</div>
              <div className="font-bold font-mono text-lg">{minutesToHHMM(analise.totalSemanalMin)}</div>
            </div>
            <div className="border rounded p-3 text-center">
              <div className="text-muted-foreground text-xs">Carga Contratada</div>
              <div className="font-bold font-mono text-lg">{minutesToHHMM(analise.cargaContratadaMin)}</div>
            </div>
            <div className="border rounded p-3 text-center">
              <div className="text-muted-foreground text-xs">Saldo</div>
              <div className={`font-bold font-mono text-lg ${analise.saldoMin > 0 ? 'text-green-600' : analise.saldoMin < 0 ? 'text-red-600' : ''}`}>
                {minutesToHHMM(analise.saldoMin)}
              </div>
            </div>
            <div className="border rounded p-3 text-center">
              <div className="text-muted-foreground text-xs">Indicação</div>
              <div className="font-bold text-lg">
                {analise.saldoMin > 0 ? 'Acima' : analise.saldoMin < 0 ? 'Abaixo' : 'Igual'}
              </div>
            </div>
          </div>

          {params.noturnoHabilitado && (
            <p className="text-sm">Total semanal de relógio: <strong className="font-mono">{minutesToHHMM(analise.totalSemanalRelogioMin)}</strong> · Jornada ficta: <strong className="font-mono">{minutesToHHMM(analise.totalSemanalMin)}</strong></p>
          )}

          {analise.apontamentos.length > 0 && (
            <div className="bg-destructive/5 rounded p-4 space-y-1">
              <p className="text-sm font-semibold text-destructive">Apontamentos:</p>
              <ul className="text-sm space-y-1">
                {analise.apontamentos.map((a, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span className="mt-1 w-2 h-2 rounded-full bg-destructive shrink-0" />
                    {a}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className={`rounded p-4 border ${analise.tempoParcial.elegivel ? 'border-primary/40 bg-primary/5' : 'bg-muted/40'}`}>
            <p className="text-sm font-semibold">Contrato a tempo parcial (art. 58-A da CLT): {analise.tempoParcial.titulo}</p>
            <p className="text-sm text-muted-foreground mt-1">{analise.tempoParcial.detalhe}</p>
          </div>

          {analise.statusGeral === 'ok' && (
            <div className="bg-green-50 dark:bg-green-950/20 rounded p-4">
              <p className="text-sm text-green-800 dark:text-green-300">
                ✅ Após análise automática, NÃO foram identificadas inconsistências legais/paramétricas na jornada apresentada.
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* PRINT BUTTONS */}
      <div className="flex justify-center gap-3 flex-wrap">
        <Button
          variant="outline"
          size="lg"
          onClick={() => {
            setDias(prev => prev.map(d => ({ ...d, marcacoes: Array(params.slots).fill('') })));
          }}
          className="gap-2"
        >
          <Eraser className="w-5 h-5" />
          Limpar Horários
        </Button>
        <Button variant="outline" size="lg" onClick={handleImprimirJornada} className="gap-2">
          <Printer className="w-5 h-5" />
          Imprimir Jornada
        </Button>
        <Button size="lg" onClick={() => setPreviewOpen(true)} className="gap-2">
          <Printer className="w-5 h-5" />
          Emitir Parecer (PDF)
        </Button>
      </div>

      {/* PREVIEW DIALOG */}
      <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Prévia do Parecer</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              {statusIcon}
              <span className="font-semibold">{statusLabel}</span>
            </div>

            {analise.apontamentos.length > 0 ? (
              <div className="bg-destructive/5 rounded p-3 text-sm space-y-1">
                {analise.apontamentos.map((a, i) => (
                  <div key={i} className="flex items-start gap-2">
                    <span className="mt-1 w-2 h-2 rounded-full bg-destructive shrink-0" />
                    {a}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-green-700">Sem inconsistências encontradas.</p>
            )}

            <div className="grid grid-cols-3 gap-2 text-center text-sm">
              <div className="border rounded p-2">
                <div className="text-xs text-muted-foreground">{params.noturnoHabilitado ? 'Jornada ficta' : 'Apurado'}</div>
                <div className="font-mono font-bold">{minutesToHHMM(analise.totalSemanalMin)}</div>
              </div>
              <div className="border rounded p-2">
                <div className="text-xs text-muted-foreground">Contratado</div>
                <div className="font-mono font-bold">{minutesToHHMM(analise.cargaContratadaMin)}</div>
              </div>
              <div className="border rounded p-2">
                <div className="text-xs text-muted-foreground">Saldo</div>
                <div className="font-mono font-bold">{minutesToHHMM(analise.saldoMin)}</div>
              </div>
            </div>

            <div>
              <Label>Observações do Analista</Label>
              <Textarea
                value={observacoes}
                onChange={e => setObservacoes(e.target.value)}
                placeholder="Insira observações adicionais que serão incluídas no parecer..."
                rows={3}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPreviewOpen(false)}>Cancelar</Button>
            <Button onClick={handleGerarPdf} className="gap-2">
              <Printer className="w-4 h-4" />
              Gerar PDF
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <p className="text-xs text-muted-foreground text-center pb-4">
        ⚠️ Verificação estimativa para conferência. Pode haver regras específicas por CCT, escalas e acordos.
      </p>
    </div>
  );
};

export default JornadaPage;
