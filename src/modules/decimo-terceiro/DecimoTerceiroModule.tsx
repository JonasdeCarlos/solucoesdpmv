import { useEffect, useMemo, useState } from 'react';
import { Copy, FileDown, Plus, Save, Trash2, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { useClientes } from '@/hooks/useClientes';
import { useEmpregados } from '@/hooks/useEmpregados';
import { useToast } from '@/hooks/use-toast';
import { useTabelasLegais, tabelasDaCompetencia } from '@/modules/liquido-bruto/api';
import { formatCurrency } from '@/utils/formatters';
import { Campo, Dinheiro, Escolha } from './Fields';
import { MediasEditor } from './MediasEditor';
import { novaEntrada, meses, tipos, type Entrada13, type Recibo13Salvo } from './types';
import { calcular13, gradeAvos, chaveFuncionario, valoresHistorico, baseFGTS13 } from './engine';
import { listarRecibos13, salvarRecibo13, excluirRecibo13, listarAdmissoes13, type Cadastro13 } from './api';
import { baixarMemoria13, baixarRecibo13, baixarReciboMemoria13, referencia13 } from './pdf';

export function DecimoTerceiroModule() {
  const [p, setP] = useState<Entrada13>(novaEntrada);
  const [id, setId] = useState<string | null>(null);
  const [historico, setHistorico] = useState<Recibo13Salvo[]>([]);
  const [ready, setReady] = useState(false);
  const [erroHistorico, setErroHistorico] = useState(false);
  const [busy, setBusy] = useState(false);
  const [admissoes, setAdmissoes] = useState<Cadastro13[]>([]);
  const { clientes } = useClientes(); const { empregados } = useEmpregados();
  const { dados, erro } = useTabelasLegais(); const { toast } = useToast();
  const patch = (v: Partial<Entrada13>) => setP(prev => ({ ...prev, ...v }));
  const t = useMemo(() => dados ? tabelasDaCompetencia(dados, p.pagamento.slice(0, 7)) : null, [dados, p.pagamento]);
  const r = useMemo(() => t ? calcular13(p, t) : null, [p, t]);
  const grade = r?.grade ?? gradeAvos(p);
  async function carregar() {
    setReady(false); setErroHistorico(false);
    try { setHistorico(await listarRecibos13()); setReady(true); }
    catch { setErroHistorico(true); }
  }
  useEffect(() => { void carregar(); }, []);
  useEffect(() => {
    let ativo = true;
    setAdmissoes([]);
    if (p.empresaNome) listarAdmissoes13(p.empresaNome, p.empresaDoc).then(v => { if (ativo) setAdmissoes(v); }).catch(() => { if (ativo) toast({ title: 'Não foi possível consultar os dados de admissão', description: 'Você pode preencher os dados manualmente.', variant: 'destructive' }); });
    return () => { ativo = false; };
  }, [p.empresaNome, p.empresaDoc, toast]);
  useEffect(() => {
    if (!ready) return;
    setP(prev => {
      const v = valoresHistorico(historico, prev, id);
      return { ...prev, ...(prev.tipo === 'segunda' ? { adiantamento: v.temPrimeira ? v.adiantamento : prev.adiantamento } : {}), ...(prev.tipo === 'complemento' && v.encontrou ? { pagoAnterior: v.pagoAnterior, inssAnterior: v.inssAnterior, irrfAnterior: v.irrfAnterior } : {}) };
    });
  }, [p.empresaId, p.nome, p.cpf, p.funcionarioId, p.admissao, p.ano, p.tipo, p.periodoPersonalizado, p.inicioPeriodo, p.fimPeriodo, historico, id, ready]);
  const funcionarios = useMemo(() => {
    const cadastrados: Cadastro13[] = empregados.filter(e => e.empresaNome.trim().toUpperCase() === p.empresaNome.trim().toUpperCase()).map(e => {
      const a = admissoes.find(a => a.cpf && a.cpf.replace(/\D/g, '') === e.cpf.replace(/\D/g, '') || a.nome.trim().toUpperCase() === e.nome.trim().toUpperCase());
      return { id: e.id, nome: e.nome, cpf: e.cpf || a?.cpf || '', cargo: e.funcao || a?.cargo || '', admissao: a?.admissao || '', salario: a?.salario || 0, dependentes: a?.dependentes || 0 };
    });
    for (const a of admissoes) if (!cadastrados.some(e => a.cpf && e.cpf.replace(/\D/g, '') === a.cpf.replace(/\D/g, '') || e.nome.trim().toUpperCase() === a.nome.trim().toUpperCase())) cadastrados.push(a);
    return cadastrados.sort((a,b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  }, [empregados, admissoes, p.empresaNome]);
  const filtrados = historico.filter(h => h.ano === p.ano && h.empresa_id === (p.empresaId || null) && (p.empresaId || h.entradas.empresaNome === p.empresaNome) && (!p.nome && !p.cpf || h.funcionario_chave === chaveFuncionario(p)));
  async function emitir(documento: 'recibo' | 'memoria' | 'conjunto' = 'recibo') {
    if (!r || !t || busy || !ready) return;
    if (r.erros.length) return toast({ title: 'Revise os dados antes de emitir', description: r.erros.join(' '), variant: 'destructive' });
    setBusy(true);
    try {
      const saved = await salvarRecibo13(p,r,t,id);
      setId(saved.id); setHistorico(prev => [saved, ...prev.filter(h => h.id !== saved.id)]);
      if (documento === 'conjunto') await baixarReciboMemoria13(p,r,t);
      else if (documento === 'memoria') baixarMemoria13(p,r,t); else baixarRecibo13(p,r);
      toast({ title: 'Recibo salvo e PDF gerado' });
    } catch { toast({ title: 'Não foi possível salvar o recibo', description: 'Os dados continuam preenchidos. Tente novamente.', variant: 'destructive' }); }
    finally { setBusy(false); }
  }
  async function excluir(item: Recibo13Salvo) {
    if (!window.confirm(`Excluir o recibo de ${item.funcionario_nome} (${tipos[item.tipo]}, ${item.ano})?`)) return;
    setBusy(true);
    try { await excluirRecibo13(item.id); setHistorico(prev => prev.filter(h => h.id !== item.id)); if (id === item.id) setId(null); }
    catch { toast({ title: 'Não foi possível excluir o recibo', variant: 'destructive' }); }
    finally { setBusy(false); }
  }
  function selecionarEmpresa(value: string) {
    if (value === '__manual') { setId(null); patch({ empresaId: '', funcionarioId: '' }); return; }
    const c = clientes.find(c => c.id === value); if (!c) return;
    setId(null); setP(prev => ({ ...novaEntrada(), ano: prev.ano, pagamento: prev.pagamento, empresaId: c.id, empresaNome: c.nome, empresaDoc: c.tipo === 'PJ' ? c.cnpj : c.cpf, endereco: c.endereco }));
  }
  function selecionarFuncionario(value: string) {
    if (value === '__manual') { setId(null); patch({ funcionarioId: '' }); return; }
    const f = funcionarios.find(f => f.id === value); if (!f) return;
    setId(null); setP(prev => ({ ...novaEntrada(), empresaId: prev.empresaId, empresaNome: prev.empresaNome, empresaDoc: prev.empresaDoc, endereco: prev.endereco, ano: prev.ano, pagamento: prev.pagamento, tipo: prev.tipo, funcionarioId: f.id, nome: f.nome, cpf: f.cpf, cargo: f.cargo, admissao: f.admissao, salario: f.salario, dependentes: f.dependentes }));
  }
  return <div className="space-y-6">
    <div className="flex flex-wrap justify-between items-center gap-3"><h2 className="text-xl font-bold">13º Salário</h2><Button variant="outline" disabled={busy} onClick={() => { setId(null); setP(novaEntrada()); }}><Plus className="mr-2 h-4 w-4" />Novo recibo</Button></div>
    <section className="space-y-4">
      <h3 className="font-semibold text-lg">Empresa e funcionário</h3>
      <p className="text-sm text-muted-foreground">Não é necessário cadastrar o funcionário ou a empresa. Preencha os dados abaixo para calcular e emitir o recibo; os cadastros são apenas uma opção para facilitar o preenchimento.</p>
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <Escolha label="Empresa cadastrada (opcional)" value={p.empresaId || '__manual'} onChange={selecionarEmpresa} options={[{ value: '__manual', label: 'Preencher empresa na hora' }, ...clientes.map(c => ({ value: c.id, label: c.nome }))]} />
        <Escolha label="Funcionário cadastrado (opcional)" value={p.funcionarioId || '__manual'} onChange={selecionarFuncionario} options={[{ value: '__manual', label: 'Preencher funcionário na hora' }, ...funcionarios.map(f => ({ value: f.id, label: f.nome }))]} />
        <Campo label="Empresa / pagador" value={p.empresaNome} onChange={v => patch({ empresaNome: v })} />
        <Campo label="CNPJ / CPF do pagador" value={p.empresaDoc} onChange={v => patch({ empresaDoc: v })} />
        <Campo label="Endereço do pagador" value={p.endereco} onChange={v => patch({ endereco: v })} />
        <Campo label="Nome do funcionário" value={p.nome} onChange={v => patch({ nome: v })} />
        <Campo label="CPF do funcionário" value={p.cpf} onChange={v => patch({ cpf: v })} />
        <Campo label="Cargo" value={p.cargo} onChange={v => patch({ cargo: v })} />
        <Campo label="Data de admissão" value={p.admissao} type="date" onChange={v => patch({ admissao: v, ajustes: {} })} />
        <Dinheiro label="Salário atual / base para valor-hora (R$)" value={p.salario} onChange={v => patch({ salario: v })} />
        <Campo label="Dependentes para IRRF" value={p.dependentes} type="number" min={0} onChange={v => patch({ dependentes: Number(v) })} />
        <Campo label="Local do pagamento" value={p.local} onChange={v => patch({ local: v })} />
      </div>
    </section>
    <section className="space-y-4 border-t pt-6">
      <h3 className="font-semibold text-lg">Pagamento</h3><div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Campo label="Ano de referência" type="number" value={p.ano} min={1900} max={2200} onChange={v => patch({ ano: Number(v), ajustes: {} })} />
        <Campo label="Data de pagamento" type="date" value={p.pagamento} onChange={v => patch({ pagamento: v })} />
        <Escolha label="Tipo de pagamento" value={p.tipo} onChange={v => patch({ tipo: v as Entrada13['tipo'] })} options={Object.entries(tipos).map(([value,label]) => ({value,label}))} />
        <Escolha label="Tipo de remuneração" value={p.remuneracao} onChange={v => patch({ remuneracao: v as Entrada13['remuneracao'] })} options={[{ value: 'fixo', label: 'Fixo' }, { value: 'misto', label: 'Fixo + Variáveis' }, { value: 'variavel', label: 'Só Variáveis' }]} />
      </div>
      <label className="flex items-center gap-2 text-sm"><Checkbox checked={p.periodoPersonalizado === true} onCheckedChange={v => patch({ periodoPersonalizado: v === true, inicioPeriodo: p.inicioPeriodo || (p.admissao.startsWith(String(p.ano)) ? p.admissao : `${p.ano}-01-01`), fimPeriodo: p.fimPeriodo || (p.pagamento.startsWith(String(p.ano)) ? p.pagamento : `${p.ano}-12-31`), ajustes: {}, adiantamento: 0, pagoAnterior: 0, inssAnterior: 0, irrfAnterior: 0 })} />Calcular 13º por período personalizado</label>
      {p.periodoPersonalizado && <div className="grid sm:grid-cols-2 gap-4"><Campo label="Início do período" type="date" value={p.inicioPeriodo || ''} onChange={v => patch({ inicioPeriodo: v, ajustes: {} })} /><Campo label="Fim do período" type="date" value={p.fimPeriodo || ''} onChange={v => patch({ fimPeriodo: v, ajustes: {} })} /></div>}
      <p className="text-sm text-muted-foreground">{p.periodoPersonalizado ? `Cálculo limitado ao ${referencia13(p)}. Cada mês com pelo menos 15 dias conta 1/12; dias anteriores à admissão não contam. O período deve estar no ano de referência. Na 1ª parcela, paga-se 50% do valor proporcional.` : 'Cálculo anual: as parcelas finais consideram até dezembro. Ative o período personalizado para calcular no meio do ano.'}</p>
      {p.tipo === 'segunda' && <Dinheiro label="Adiantamento da 1ª parcela (R$)" value={p.adiantamento} onChange={v => patch({ adiantamento: v })} />}
      {p.tipo === 'complemento' && <div className="grid sm:grid-cols-3 gap-4"><Dinheiro label="13º já pago — bruto, sem adicionais (R$)" value={p.pagoAnterior} onChange={v => patch({ pagoAnterior: v })} /><Dinheiro label="INSS já retido (R$)" value={p.inssAnterior} onChange={v => patch({ inssAnterior: v })} /><Dinheiro label="IRRF já retido (R$)" value={p.irrfAnterior} onChange={v => patch({ irrfAnterior: v })} /></div>}
      {p.tipo !== 'primeira' && <label className="flex items-center gap-2 text-sm"><Checkbox checked={p.simplificado} onCheckedChange={v => patch({ simplificado: v === true })} />Permitir desconto simplificado do IRRF quando mais vantajoso</label>}
      <label className="flex items-center gap-2 text-sm"><Checkbox checked={p.calcularINSS !== false} onCheckedChange={v => patch({ calcularINSS: v === true })} />Calcular INSS sobre o 13º salário</label>
      <p className="text-sm text-muted-foreground">O INSS só será descontado se esta opção estiver marcada. Na 1ª parcela, não há desconto de INSS, mesmo com a opção marcada.</p>
      <label className="flex items-center gap-2 text-sm"><Checkbox checked={p.aliquotaFGTS > 0} onCheckedChange={v => patch({ aliquotaFGTS: v === true ? 8 : 0, ...(v !== true ? { incluirFGTSNoRecibo: false } : {}) })} />Calcular FGTS informativo</label>
      {p.aliquotaFGTS > 0 && <Campo label="FGTS informativo (%)" type="number" min={0} value={p.aliquotaFGTS} onChange={v => patch({ aliquotaFGTS: Number(v) })} />}
      {p.aliquotaFGTS > 0 && <><Escolha label="Base de cálculo do FGTS" value={p.baseFGTS || 'parcela'} onChange={v => patch({ baseFGTS: v as Entrada13['baseFGTS'] })} options={[{ value: 'total', label: 'Bruto total do 13º — antes de adiantamento e descontos' }, { value: 'parcela', label: 'Bruto desta parcela — antes de INSS e IRRF' }]} /><p className="text-sm text-muted-foreground">O FGTS não é calculado sobre o líquido nem sobre o próprio FGTS. Na base total, o adiantamento da 1ª parcela não reduz a base. Confira o FGTS já pago para evitar incluí-lo novamente.</p></>}
      <label className="flex items-center gap-2 text-sm"><Checkbox disabled={p.aliquotaFGTS <= 0} checked={p.aliquotaFGTS > 0 && p.incluirFGTSNoRecibo === true} onCheckedChange={v => patch({ incluirFGTSNoRecibo: v === true })} />Incluir FGTS no recibo e somar ao líquido</label>
      <p className="text-sm text-muted-foreground">Ative o cálculo do FGTS para incluir o valor como provento no recibo. Sem esta opção, ele permanece apenas informativo e não aumenta o pagamento.</p>
    </section>
    <section className="space-y-4 border-t pt-6"><div className="flex items-center gap-3"><h3 className="font-semibold text-lg">Avos por mês</h3><Badge variant="secondary">{grade.filter(a => a.conta).length}/12</Badge></div>
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">{grade.map(a => <div key={a.mes} className={`border rounded-md p-3 space-y-2 ${a.noPeriodo ? 'bg-card' : 'bg-muted'}`}><label className="flex gap-2 items-center font-medium"><Checkbox disabled={!a.noPeriodo} checked={a.conta} onCheckedChange={v => { const ajustes = { ...p.ajustes }; if ((v === true) === a.automatico) delete ajustes[a.mes]; else ajustes[a.mes] = { conta: v === true, observacao: a.observacao }; patch({ ajustes }); }} />{meses[a.mes]}</label><div className="text-xs text-muted-foreground">{a.noPeriodo ? `${a.dias} dias — ${a.conta ? 'Conta avo' : 'Não conta avo'}` : 'Fora do período'}</div>{a.ajustado && <Input aria-label={`Observação ${meses[a.mes]}`} placeholder="Observação obrigatória" value={a.observacao} onChange={e => patch({ ajustes: { ...p.ajustes, [a.mes]: { conta: a.conta, observacao: e.target.value } } })} />}</div>)}</div>
    </section>
    {p.remuneracao !== 'fixo' && <MediasEditor p={p} patch={patch} />}
    <section className="space-y-4 border-t pt-6">
      <div className="flex flex-wrap justify-between gap-3 items-center"><h3 className="font-semibold text-lg">Proventos e descontos adicionais</h3><Button variant="outline" onClick={() => patch({ adicionais: [...p.adicionais, { id: crypto.randomUUID(), descricao: '', natureza: 'desconto', valor: 0, deduzIR: false }] })}><Plus className="mr-2 h-4 w-4" />Adicionar linha</Button></div>
      {p.adicionais.map(a => <div key={a.id} className="grid sm:grid-cols-2 lg:grid-cols-[1fr_170px_170px_180px_40px] gap-3 items-end"><Campo label="Descrição" value={a.descricao} onChange={v => patch({ adicionais: p.adicionais.map(x => x.id === a.id ? { ...x, descricao: v } : x) })} /><Escolha label="Natureza" value={a.natureza} options={[{ value: 'provento', label: 'Provento' }, { value: 'desconto', label: 'Desconto' }]} onChange={v => patch({ adicionais: p.adicionais.map(x => x.id === a.id ? { ...x, natureza: v as typeof a.natureza } : x) })} /><Dinheiro label="Valor (R$)" value={a.valor} onChange={v => patch({ adicionais: p.adicionais.map(x => x.id === a.id ? { ...x, valor: v } : x) })} /><label className="flex items-center gap-2 text-sm min-h-10"><Checkbox checked={a.deduzIR && a.natureza === 'desconto'} disabled={a.natureza !== 'desconto'} onCheckedChange={v => patch({ adicionais: p.adicionais.map(x => x.id === a.id ? { ...x, deduzIR: v === true } : x) })} />Deduz da base do IR</label><Button variant="ghost" size="icon" title="Excluir linha" aria-label={`Excluir linha ${a.descricao || 'sem descrição'}`} onClick={() => patch({ adicionais: p.adicionais.filter(x => x.id !== a.id) })}><Trash2 className="h-4 w-4 text-destructive" /></Button></div>)}
    </section>
    <section className="space-y-4 border-t pt-6">
      <h3 className="font-semibold text-lg">Resumo do pagamento</h3>
      {r && r.fgts > 0 && <p className="text-sm">Base do FGTS — {p.baseFGTS === 'total' ? 'bruto total do 13º' : 'bruto desta parcela'}: <strong>{formatCurrency(baseFGTS13(p, r.integral, r.principal))}</strong> × {p.aliquotaFGTS}% = <strong>{formatCurrency(r.fgts)}</strong></p>}
      {!t && <p role="alert" className="text-destructive">{erro || (dados ? 'Não há tabelas de INSS/IRRF vigentes para a data de pagamento. Cadastre os parâmetros antes de emitir.' : 'Carregando tabelas de INSS/IRRF…')}</p>}
      {r && <><div className="grid sm:grid-cols-3 gap-4 text-sm"><p>Base mensal <strong>{formatCurrency(r.baseMensal)}</strong></p><p>13º integral ({r.avos}/12) <strong>{formatCurrency(r.integral)}</strong></p><p>Médias <strong>{formatCurrency(r.totalMedias)}</strong></p></div><Table><TableHeader><TableRow><TableHead>Descrição</TableHead><TableHead className="text-right">Proventos</TableHead><TableHead className="text-right">Descontos</TableHead></TableRow></TableHeader><TableBody>{r.itens.map((i,ix) => <TableRow key={ix}><TableCell>{i.descricao}</TableCell><TableCell className="text-right">{i.natureza === 'provento' ? formatCurrency(i.valor) : '—'}</TableCell><TableCell className="text-right">{i.natureza === 'desconto' ? formatCurrency(i.valor) : '—'}</TableCell></TableRow>)}<TableRow><TableCell>Totais</TableCell><TableCell className="text-right">{formatCurrency(r.proventos)}</TableCell><TableCell className="text-right">{formatCurrency(r.descontos)}</TableCell></TableRow><TableRow className="results-table-total"><TableCell className="font-bold">TOTAL LÍQUIDO</TableCell><TableCell colSpan={2} className="text-right font-bold">{formatCurrency(r.liquido)}</TableCell></TableRow></TableBody></Table>{r.fgts > 0 && <p className="text-sm text-muted-foreground">{p.incluirFGTSNoRecibo ? 'FGTS incluído no recibo: ' : 'FGTS informativo: '}{formatCurrency(r.fgts)}{p.incluirFGTSNoRecibo ? ' — compõe o valor líquido.' : ' — não integra o valor líquido.'}</p>}{r.erros.length > 0 && <ul className="text-sm text-destructive list-disc pl-5" role="alert">{r.erros.map(e => <li key={e}>{e}</li>)}</ul>}</>}
      <div className="flex flex-wrap gap-2"><Button disabled={busy || !ready || !r || Boolean(r.erros.length)} onClick={() => void emitir()}><Save className="mr-2 h-4 w-4" />{busy ? 'Salvando…' : 'Salvar e gerar recibo PDF'}</Button><Button variant="outline" disabled={busy || !ready || !r || Boolean(r.erros.length)} onClick={() => void emitir('conjunto')}><FileDown className="mr-2 h-4 w-4" />Recibo + memória PDF</Button><Button variant="outline" disabled={busy || !ready || !r || Boolean(r.erros.length)} onClick={() => void emitir('memoria')}><FileDown className="mr-2 h-4 w-4" />Memória de cálculo PDF</Button></div>
    </section>
    <section className="space-y-4 border-t pt-6">
      <div className="flex items-center justify-between gap-3"><h3 className="font-semibold text-lg">Histórico — {p.ano}</h3><Button variant="ghost" size="icon" title="Atualizar histórico" aria-label="Atualizar histórico" onClick={() => void carregar()}><RefreshCw className="h-4 w-4" /></Button></div>
      {erroHistorico ? <p role="alert" className="text-destructive">Não foi possível carregar o histórico. Atualize antes de emitir para conferir os pagamentos anteriores.</p> : !ready ? <p className="text-muted-foreground">Carregando histórico…</p> : !filtrados.length ? <p className="text-sm text-muted-foreground">Nenhum recibo salvo para este funcionário e ano.</p> : <div className="overflow-x-auto"><Table className="min-w-[680px]"><TableHeader><TableRow><TableHead>Funcionário</TableHead><TableHead>Parcela / Pagamento</TableHead><TableHead>Líquido</TableHead><TableHead>Ações</TableHead></TableRow></TableHeader><TableBody>{filtrados.map(h => <TableRow key={h.id}><TableCell>{h.funcionario_nome}</TableCell><TableCell>{h.entradas.periodoPersonalizado && <div className="text-xs">{referencia13(h.entradas)}</div>}{tipos[h.tipo]} · {h.entradas.pagamento.split('-').reverse().join('/')}</TableCell><TableCell>{formatCurrency(h.resultado.liquido)}</TableCell><TableCell><div className="flex gap-1"><Button variant="outline" size="icon" title="Reemitir recibo" aria-label={`Reemitir ${tipos[h.tipo]}`} onClick={() => baixarRecibo13(h.entradas, h.resultado)}><FileDown className="h-4 w-4" /></Button><Button variant="outline" size="sm" onClick={() => baixarMemoria13(h.entradas, h.resultado, h.tabelas)}>Memória</Button><Button variant="outline" size="sm" disabled={busy} onClick={async () => { setBusy(true); try { await baixarReciboMemoria13(h.entradas, h.resultado, h.tabelas); } catch { toast({ title: 'Não foi possível gerar o PDF', variant: 'destructive' }); } finally { setBusy(false); } }}>Recibo + memória</Button><Button variant="ghost" size="icon" title="Duplicar recibo" aria-label={`Duplicar ${tipos[h.tipo]}`} onClick={() => { setId(null); setP(structuredClone(h.entradas)); toast({ title: 'Cópia pronta para editar' }); }}><Copy className="h-4 w-4" /></Button><Button variant="ghost" size="icon" title="Excluir recibo" aria-label={`Excluir ${tipos[h.tipo]}`} disabled={busy} onClick={() => void excluir(h)}><Trash2 className="h-4 w-4 text-destructive" /></Button></div></TableCell></TableRow>)}</TableBody></Table></div>}
    </section>
  </div>;
}