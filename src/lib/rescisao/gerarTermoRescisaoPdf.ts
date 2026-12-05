import { jsPDF } from "jspdf";
import { autoTable } from "jspdf-autotable";
import {
  DECLARACAO_PADRAO,
  MotivoRescisao,
  ROTULO_AVISO,
  resolverMotivo,
} from "./motivos";
import { valorPorExtenso } from "./extenso";

/* ============================================================
 * Tipos de entrada — o módulo calculadora monta este objeto.
 * O gerador apenas DESENHA: não recalcula nem decide verbas.
 * ============================================================ */

export interface DetalheMemoria {
  rotulo: string;
  valor: string;
}

export interface Verba {
  descricao: string;
  referencia?: string;              // "24/30 dias", "3/12", "8%"
  valor: number;
  natureza: "provento" | "desconto";
  memoria?: {
    formula?: string;
    calculo?: string;
    observacao?: string;
    detalhes?: DetalheMemoria[];    // ex.: períodos aquisitivos
  };
}

export interface CompetenciaFgts {
  competencia: string;              // "Set/2026"
  dias?: number;
  base: number;
}

export interface DadosFgts {
  meses: CompetenciaFgts[];
  base13?: number;                  // 13º que integra a base
  outrasBases?: { rotulo: string; base: number }[]; // aviso prévio indenizado etc.
  aliquota?: number;                // padrão 8
  /** true = FGTS entra como verba paga no termo (o app deve incluí-lo em `verbas`). */
  pagoNoTermo: boolean;
  /** Saldo para fins rescisórios, se diferente dos depósitos do período. */
  saldoParaMulta?: number;
}

export interface DadosRescisao {
  empregador: { nome: string; documento: string; endereco?: string };
  empregado: { nome: string; cpf: string; endereco?: string; cargo?: string };
  contrato: {
    admissao: string;               // "2026-09-01" ou "01/09/2026"
    desligamento: string;
    salarioBase: number;
    avisoPrevio?: string;           // sobrescreve o texto padrão do motivo
    observacao?: string;            // ex.: "contrato não registrado"
  };
  motivoCodigo: string;
  motivoRotuloLivre?: string;       // usado se o código não existir no catálogo
  verbas: Verba[];
  fgts?: DadosFgts;
  local: string;                    // "Camanducaia/MG"
  dataAssinatura?: string;          // padrão = desligamento
}

export interface OpcoesPdf {
  motivosExternos?: MotivoRescisao[];  // motivos carregados do Supabase
  incluirTestemunhas?: boolean;
  incluirMemoria?: boolean;            // padrão true
}

/* ============================================================
 * Identidade visual
 * ============================================================ */
type RGB = [number, number, number];
const VERDE: RGB = [98, 142, 63];
const MARROM: RGB = [57, 52, 33];
const CARD: RGB = [241, 243, 236];
const LINHA: RGB = [214, 219, 204];
const TEXTO: RGB = [40, 38, 30];
const SUAVE: RGB = [112, 110, 96];
const BRANCO: RGB = [255, 255, 255];

const PAG_L = 210, PAG_A = 297, MX = 16;
const LARG = PAG_L - MX * 2;
const LIMITE_Y = 276;

/* ============================================================
 * Utilitários
 * ============================================================ */
const brl = (v: number) =>
  "R$ " + v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function paraData(s: string): Date {
  if (s.includes("/")) {
    const [d, m, a] = s.split("/").map(Number);
    return new Date(a, m - 1, d);
  }
  const [a, m, d] = s.slice(0, 10).split("-").map(Number);
  return new Date(a, m - 1, d);
}
const somaOutras = (f: DadosFgts) => (f.outrasBases ?? []).reduce((s, o) => s + o.base, 0);
const dataBR = (s: string) => paraData(s).toLocaleDateString("pt-BR");

function tempoServico(adm: string, desl: string): string {
  const a = paraData(adm);
  const b = paraData(desl);
  b.setDate(b.getDate() + 1); // contagem inclusiva
  let meses = (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth());
  const somar = (n: number) => new Date(a.getFullYear(), a.getMonth() + n, a.getDate());
  if (somar(meses) > b) meses--;
  const dias = Math.round((b.getTime() - somar(meses).getTime()) / 86_400_000);
  const anos = Math.floor(meses / 12);
  const m = meses % 12;
  const partes: string[] = [];
  if (anos) partes.push(`${anos} ${anos === 1 ? "ano" : "anos"}`);
  if (m) partes.push(`${m} ${m === 1 ? "mês" : "meses"}`);
  if (dias) partes.push(`${dias} ${dias === 1 ? "dia" : "dias"}`);
  return partes.length ? partes.join(", ").replace(/, ([^,]*)$/, " e $1") : "0 dia";
}

function mascaraDoc(doc: string): string {
  const n = doc.replace(/\D/g, "");
  if (n.length === 11) return n.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4");
  if (n.length === 14) return n.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, "$1.$2.$3/$4-$5");
  return doc;
}

function preencher(tpl: string, v: Record<string, string>) {
  return tpl.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? `{${k}}`);
}

/* ============================================================
 * Gerador
 * ============================================================ */
export function gerarTermoRescisaoPdf(dados: DadosRescisao, op: OpcoesPdf = {}): jsPDF {
  const motivo = resolverMotivo(dados.motivoCodigo, op.motivosExternos, dados.motivoRotuloLivre);
  const doc = new jsPDF({ unit: "mm", format: "a4", compress: true });

  const proventos = dados.verbas.filter((v) => v.natureza === "provento");
  const descontos = dados.verbas.filter((v) => v.natureza === "desconto");
  const totProv = proventos.reduce((s, v) => s + v.valor, 0);
  const totDesc = descontos.reduce((s, v) => s + v.valor, 0);
  const liquido = Math.round((totProv - totDesc) * 100) / 100;
  const extenso = valorPorExtenso(liquido);

  /* ---------- primitivas ---------- */
  const cor = (c: RGB) => doc.setTextColor(...c);
  const fill = (c: RGB) => doc.setFillColor(...c);
  const draw = (c: RGB) => doc.setDrawColor(...c);
  const fonte = (tam: number, estilo: "normal" | "bold" | "italic" | "bolditalic" = "normal") => {
    doc.setFont("helvetica", estilo);
    doc.setFontSize(tam);
  };
  const espacado = (t: string, x: number, y: number, esp = 0.6, align: "left" | "right" = "left") => {
    doc.setCharSpace(esp);
    doc.text(t, x, y, { align });
    doc.setCharSpace(0);
  };

  const cabecalho = () => {
    fill(VERDE); doc.rect(0, 0, PAG_L, 5, "F");
    fill(MARROM); doc.rect(0, 5, PAG_L, 1.2, "F");
  };

  const tituloSecao = (t: string, y: number) => {
    fill(VERDE); doc.rect(MX, y - 3, 2.2, 3.6, "F");
    fonte(8.5, "bold"); cor(MARROM);
    espacado(t.toUpperCase(), MX + 4.5, y, 0.7);
    draw(LINHA); doc.setLineWidth(0.25);
    const w = doc.getTextWidth(t.toUpperCase()) + t.length * 0.7;
    doc.line(MX + 7 + w, y - 1.1, MX + LARG, y - 1.1);
    return y + 5;
  };

  const novaPagina = () => { doc.addPage(); cabecalho(); return 16; };
  const garantir = (y: number, h: number) => (y + h > LIMITE_Y ? novaPagina() : y);

  /* ============================================================
   * PÁGINA 1 — TERMO
   * ============================================================ */
  cabecalho();
  let y = 16;

  // Título
  fonte(7.5, "bold"); cor(VERDE);
  espacado("RESCISÃO CONTRATUAL", MX, y, 1);
  fonte(16, "bold"); cor(MARROM);
  doc.text("Termo de Rescisão do", MX, y + 7.5);
  doc.text("Contrato de Trabalho", MX, y + 14);
  fonte(10, "bold"); cor(VERDE);
  const sub = doc.splitTextToSize(motivo.subtitulo, 108);
  doc.text(sub, MX, y + 21);
  let yTit = y + 21 + (sub.length - 1) * 4.5;

  // Painel do líquido
  const pW = 62, pX = MX + LARG - pW, pY = y - 2;
  fill(MARROM); doc.roundedRect(pX, pY, pW, 27, 2, 2, "F");
  fill(VERDE); doc.rect(pX, pY + 25, pW, 2, "F");
  fonte(7, "bold"); cor([210, 214, 196]);
  espacado(liquido >= 0 ? "LÍQUIDO A RECEBER" : "SALDO DEVEDOR", pX + 5, pY + 7, 0.8);
  fonte(17, "bold"); cor(BRANCO);
  doc.text(brl(Math.abs(liquido)), pX + 5, pY + 16);
  fonte(7); cor([210, 214, 196]);
  doc.text(`Desligamento em ${dataBR(dados.contrato.desligamento)}`, pX + 5, pY + 21.5);

  y = Math.max(yTit, pY + 27) + 6;

  // Partes
  y = tituloSecao("Partes", y);
  const cW = (LARG - 5) / 2;
  const blocoParte = (rot: string, nome: string, docLbl: string, docVal: string, extra: string[]) => {
    fonte(10, "bold");
    const nomeL = doc.splitTextToSize(nome, cW - 8);
    fonte(7.5);
    const extraL = extra.flatMap((e) => doc.splitTextToSize(e, cW - 8));
    return { rot, nomeL, docLbl, docVal, extraL, h: 11 + nomeL.length * 4.3 + 4 + extraL.length * 3.4 + 3 };
  };
  const pE = blocoParte("EMPREGADOR", dados.empregador.nome,
    mascaraDoc(dados.empregador.documento).length === 18 ? "CNPJ" : "CPF",
    mascaraDoc(dados.empregador.documento),
    dados.empregador.endereco ? [`Sede: ${dados.empregador.endereco}`] : []);
  const pF = blocoParte("EMPREGADO(A)", dados.empregado.nome, "CPF", mascaraDoc(dados.empregado.cpf),
    [
      ...(dados.empregado.cargo ? [`Cargo: ${dados.empregado.cargo}`] : []),
      ...(dados.empregado.endereco ? [`Residência: ${dados.empregado.endereco}`] : []),
    ]);
  const hP = Math.max(pE.h, pF.h);
  [pE, pF].forEach((p, i) => {
    const x = MX + i * (cW + 5);
    fill(CARD); doc.roundedRect(x, y, cW, hP, 1.5, 1.5, "F");
    fill(i === 0 ? MARROM : VERDE); doc.rect(x, y, 1.4, hP, "F");
    fonte(6.8, "bold"); cor(VERDE);
    espacado(p.rot, x + 5, y + 5.5, 0.8);
    fonte(10, "bold"); cor(TEXTO);
    doc.text(p.nomeL, x + 5, y + 10.5);
    let yy = y + 10.5 + p.nomeL.length * 4.3;
    fonte(7.5, "bold"); cor(SUAVE); doc.text(`${p.docLbl}`, x + 5, yy);
    fonte(7.5); cor(TEXTO); doc.text(p.docVal, x + 5 + doc.getTextWidth(p.docLbl + " ") + 1, yy);
    yy += 4;
    fonte(7.5); cor(SUAVE);
    doc.text(p.extraL, x + 5, yy);
  });
  y += hP + 4;

  fonte(8); cor(TEXTO);
  const pre =
    "As partes acima qualificadas resolvem extinguir o contrato de trabalho entre elas firmado, " +
    `por ${motivo.motivoExtenso}, conforme dados e valores discriminados a seguir.` +
    (dados.contrato.observacao ? ` ${dados.contrato.observacao}` : "");
  const preL = doc.splitTextToSize(pre, LARG);
  doc.text(preL, MX, y, { align: "justify", maxWidth: LARG });
  y += preL.length * 3.6 + 4;

  // Dados do contrato
  y = tituloSecao("Dados do contrato", y);
  const avisoTxt = dados.contrato.avisoPrevio ?? ROTULO_AVISO[motivo.avisoPrevio];
  const celulas: [string, string][] = [
    ["Admissão", dataBR(dados.contrato.admissao)],
    ["Desligamento", dataBR(dados.contrato.desligamento)],
    ["Tempo de serviço", tempoServico(dados.contrato.admissao, dados.contrato.desligamento)],
    ["Salário base", brl(dados.contrato.salarioBase)],
    ["Motivo", motivo.rotulo],
    ["Aviso prévio", avisoTxt],
  ];
  const gW = LARG / 3;
  celulas.forEach(([r, v], i) => {
    const col = i % 3, lin = Math.floor(i / 3);
    const x = MX + col * gW, yy = y + lin * 11;
    fonte(6.8, "bold"); cor(SUAVE); espacado(r.toUpperCase(), x, yy, 0.5);
    fonte(9, "bold"); cor(TEXTO);
    doc.text(doc.splitTextToSize(v, gW - 4)[0], x, yy + 4.6);
  });
  y += 27;

  // Demonstrativo
  y = tituloSecao("Demonstrativo de verbas rescisórias", y);
  const corpo = [
    ...proventos.map((v) => [v.descricao, v.referencia ?? "", brl(v.valor), ""]),
    ...descontos.map((v) => [v.descricao, v.referencia ?? "", "", brl(v.valor)]),
  ];
  autoTable(doc, {
    startY: y - 1,
    margin: { left: MX, right: MX, bottom: PAG_A - LIMITE_Y },
    head: [["VERBA", "REFERÊNCIA", "PROVENTOS", "DESCONTOS"]],
    body: corpo,
    foot: [["Totais", "", brl(totProv), totDesc ? brl(totDesc) : "—"]],
    theme: "plain",
    styles: { font: "helvetica", fontSize: 8.5, textColor: TEXTO, cellPadding: { top: 1.6, bottom: 1.6, left: 3, right: 3 } },
    headStyles: { fillColor: MARROM, textColor: BRANCO, fontStyle: "bold", fontSize: 7.2 },
    footStyles: { fillColor: [226, 231, 216], textColor: MARROM, fontStyle: "bold" },
    alternateRowStyles: { fillColor: CARD },
    columnStyles: {
      0: { cellWidth: "auto" },
      1: { cellWidth: 28, halign: "center", textColor: SUAVE },
      2: { cellWidth: 32, halign: "right" },
      3: { cellWidth: 32, halign: "right", textColor: [150, 60, 45] },
    },
    didParseCell: (d) => {
      if (d.section === "head" && d.column.index === 1) d.cell.styles.halign = "center";
      if (d.section !== "body" && d.column.index >= 2) d.cell.styles.halign = "right";
    },
    willDrawPage: () => { if (doc.getNumberOfPages() > 1) cabecalho(); },
  });
  y = (doc as any).lastAutoTable.finalY + 3;

  // Faixa do líquido + extenso
  fonte(8);
  const extL = doc.splitTextToSize(`(${extenso})`, LARG - 10);
  const hLiq = 10 + extL.length * 3.6;
  y = garantir(y, hLiq + 4);
  fill(MARROM); doc.roundedRect(MX, y, LARG, hLiq, 1.5, 1.5, "F");
  fonte(8, "bold"); cor([210, 214, 196]); espacado("LÍQUIDO A RECEBER", MX + 5, y + 6.2, 0.8);
  fonte(12, "bold"); cor(BRANCO); doc.text(brl(liquido), MX + LARG - 5, y + 6.6, { align: "right" });
  fonte(7.5, "italic"); cor([220, 222, 208]); doc.text(extL, MX + 5, y + 11);
  y += hLiq + 5;

  // FGTS informativo (quando não é pago no termo)
  if (dados.fgts && !dados.fgts.pagoNoTermo) {
    const f = dados.fgts, aliq = f.aliquota ?? 8;
    const base = f.meses.reduce((s, m) => s + m.base, 0) + (f.base13 ?? 0) + somaOutras(f);
    const dep = Math.round(base * aliq) / 100;
    const multa = Math.round((f.saldoParaMulta ?? dep) * motivo.multaFgtsPercentual) / 100;
    y = garantir(y, 14);
    draw(VERDE); doc.setLineWidth(0.35); doc.roundedRect(MX, y, LARG, 11, 1.5, 1.5, "S");
    const itens: [string, string][] = [
      ["FGTS — base do período", brl(base)],
      [`Depósito (${aliq}%)`, brl(dep)],
      [`Multa rescisória (${motivo.multaFgtsPercentual}%)`, motivo.multaFgtsPercentual ? brl(multa) : "Não devida"],
    ];
    itens.forEach(([r, v], i) => {
      const x = MX + 5 + i * (LARG / 3);
      fonte(6.6, "bold"); cor(SUAVE); doc.text(r.toUpperCase(), x, y + 4.3);
      fonte(9, "bold"); cor(VERDE); doc.text(v, x, y + 8.6);
    });
    y += 18;
  }

  // Declaração
  const decl = preencher(motivo.declaracao ?? DECLARACAO_PADRAO, {
    empregado: dados.empregado.nome,
    empregador: dados.empregador.nome,
    valor: brl(liquido),
    extenso,
    motivo: motivo.motivoExtenso,
  });
  fonte(8.2);
  const declL = doc.splitTextToSize(decl, LARG);
  const hAss = op.incluirTestemunhas ? 41 : 21;
  // declaração e assinaturas nunca se separam
  y = garantir(y, 5 + declL.length * 3.65 + 6 + hAss);
  y = tituloSecao("Declaração e quitação", y);
  cor(TEXTO); fonte(8.2);
  doc.text(declL, MX, y, { align: "justify", maxWidth: LARG, lineHeightFactor: 1.25 });
  y += declL.length * 3.65 + 6;

  // Assinaturas
  fonte(8.5); cor(TEXTO);
  doc.text(`${dados.local}, ${dataBR(dados.dataAssinatura ?? dados.contrato.desligamento)}.`, PAG_L / 2, y, { align: "center" });
  y += 13;
  const aW = 76;
  const assinar = (x: number, nome: string, papel: string, yy: number) => {
    draw(MARROM); doc.setLineWidth(0.3); doc.line(x, yy, x + aW, yy);
    fonte(8, "bold"); cor(TEXTO); doc.text(doc.splitTextToSize(nome, aW)[0], x + aW / 2, yy + 4, { align: "center" });
    fonte(6.8, "bold"); cor(VERDE);
    doc.setCharSpace(0.6);
    const w = doc.getTextWidth(papel) + papel.length * 0.6;
    doc.text(papel, x + aW / 2 - w / 2, yy + 7.8);
    doc.setCharSpace(0);
  };
  assinar(MX + 4, dados.empregado.nome, "EMPREGADO(A)", y);
  assinar(MX + LARG - aW - 4, dados.empregador.nome, "EMPREGADOR", y);
  if (op.incluirTestemunhas) {
    y += 20;
    assinar(MX + 4, "Testemunha 1 — CPF:", "TESTEMUNHA", y);
    assinar(MX + LARG - aW - 4, "Testemunha 2 — CPF:", "TESTEMUNHA", y);
  }

  /* ============================================================
   * PÁGINA 2 — MEMÓRIA DE CÁLCULO
   * ============================================================ */
  if (op.incluirMemoria !== false) {
    doc.addPage(); cabecalho();
    y = 16;
    fonte(7.5, "bold"); cor(VERDE); espacado("ANEXO", MX, y, 1);
    fonte(16, "bold"); cor(MARROM); doc.text("Memória de Cálculo", MX, y + 7.5);
    fonte(8.5); cor(SUAVE);
    doc.text(`${dados.empregado.nome}  •  ${motivo.rotulo}`, MX, y + 13);
    y += 19;

    // faixa resumo
    fill(CARD); doc.roundedRect(MX, y, LARG, 12, 1.5, 1.5, "F");
    const res: [string, string][] = [
      ["Admissão", dataBR(dados.contrato.admissao)],
      ["Desligamento", dataBR(dados.contrato.desligamento)],
      ["Salário base", brl(dados.contrato.salarioBase)],
      ["Tempo de serviço", tempoServico(dados.contrato.admissao, dados.contrato.desligamento)],
    ];
    res.forEach(([r, v], i) => {
      const x = MX + 5 + i * (LARG / 4);
      fonte(6.5, "bold"); cor(SUAVE); doc.text(r.toUpperCase(), x, y + 4.6);
      fonte(8.8, "bold"); cor(TEXTO); doc.text(v, x, y + 9.2);
    });
    y += 16;

    let n = 0;
    const cardVerba = (titulo: string, valor: number, natureza: "provento" | "desconto", m: NonNullable<Verba["memoria"]>) => {
      n++;
      const iW = LARG - 12;
      fonte(8);
      const linhas: { tipo: "rot" | "calc" | "obs" | "det"; a: string; b?: string }[] = [];
      if (m.formula) linhas.push({ tipo: "rot", a: "Fórmula", b: m.formula });
      if (m.calculo) linhas.push({ tipo: "calc", a: "Cálculo", b: m.calculo });
      (m.detalhes ?? []).forEach((d) => linhas.push({ tipo: "det", a: d.rotulo, b: d.valor }));
      const obsL = m.observacao ? doc.splitTextToSize(m.observacao, iW) : [];
      const hDet = (m.detalhes?.length ?? 0) ? 2 : 0;
      const h = 10 + linhas.length * 4.2 + hDet + obsL.length * 3.4 + (obsL.length ? 1 : 0) + 1;
      y = garantir(y, h + 2.5);
      fill(CARD); doc.roundedRect(MX, y, LARG, h, 1.5, 1.5, "F");
      // badge
      fill(natureza === "desconto" ? [150, 60, 45] : VERDE);
      doc.circle(MX + 6, y + 5.2, 2.9, "F");
      fonte(7.5, "bold"); cor(BRANCO); doc.text(String(n), MX + 6, y + 6.3, { align: "center" });
      fonte(8.5, "bold"); cor(MARROM); espacado(titulo.toUpperCase(), MX + 11, y + 6.2, 0.4);
      fonte(9.5, "bold"); cor(natureza === "desconto" ? [150, 60, 45] : MARROM);
      doc.text((natureza === "desconto" ? "– " : "") + brl(valor), MX + LARG - 5, y + 6.2, { align: "right" });
      draw(LINHA); doc.setLineWidth(0.2); doc.line(MX + 11, y + 8.3, MX + LARG - 5, y + 8.3);
      let yy = y + 12.4;
      let primeiraDet = true;
      linhas.forEach((l) => {
        if (l.tipo === "det") {
          if (primeiraDet) { yy += hDet; primeiraDet = false; }
          fill(VERDE); doc.circle(MX + 12.5, yy - 1.1, 0.6, "F");
          fonte(7.8); cor(TEXTO); doc.text(l.a, MX + 15, yy);
          fonte(7.8, "bold"); cor(SUAVE); doc.text(l.b ?? "", MX + LARG - 5, yy, { align: "right" });
        } else {
          fonte(7, "bold"); cor(SUAVE); doc.text(l.a.toUpperCase(), MX + 11, yy);
          fonte(8.3, l.tipo === "calc" ? "bold" : "normal"); cor(l.tipo === "calc" ? MARROM : TEXTO);
          doc.text(l.b ?? "", MX + 31, yy);
        }
        yy += 4.2;
      });
      if (obsL.length) {
        fonte(7.5, "italic"); cor(SUAVE); doc.text(obsL, MX + 11, yy);
      }
      y += h + 2.5;
    };

    dados.verbas.forEach((v) => cardVerba(v.descricao, v.valor, v.natureza, v.memoria ?? {}));

    // FGTS mês a mês
    if (dados.fgts) {
      const f = dados.fgts, aliq = f.aliquota ?? 8;
      const subtotal = f.meses.reduce((s, m) => s + m.base, 0);
      const base = subtotal + (f.base13 ?? 0) + somaOutras(f);
      const dep = Math.round(base * aliq) / 100;
      y = garantir(y, 26 + f.meses.length * 6);
      fonte(8, "bold"); cor(MARROM);
      espacado(`BASE DO FGTS — DETALHAMENTO MENSAL${f.pagoNoTermo ? " (PAGO NO TERMO)" : " (DEPÓSITO)"}`, MX, y + 3.6, 0.4);
      y += 6;
      autoTable(doc, {
        startY: y,
        margin: { left: MX, right: MX, bottom: PAG_A - LIMITE_Y },
        head: [["COMPETÊNCIA", "DIAS", "REMUNERAÇÃO BASE", `FGTS ${aliq}%`]],
        body: [
          ...f.meses.map((m) => [m.competencia, m.dias != null ? String(m.dias) : "—", brl(m.base), brl(Math.round(m.base * aliq) / 100)]),
          ...(f.base13 ? [["13º salário proporcional", "—", brl(f.base13), brl(Math.round(f.base13 * aliq) / 100)]] : []),
          ...(f.outrasBases ?? []).map((o) => [o.rotulo, "—", brl(o.base), brl(Math.round(o.base * aliq) / 100)]),
        ],
        foot: [["Base total", "", brl(base), brl(dep)]],
        theme: "plain",
        styles: { fontSize: 8.2, textColor: TEXTO, cellPadding: { top: 1.8, bottom: 1.8, left: 3, right: 3 } },
        headStyles: { fillColor: VERDE, textColor: BRANCO, fontStyle: "bold", fontSize: 7 },
        footStyles: { fillColor: [226, 231, 216], textColor: MARROM, fontStyle: "bold" },
        alternateRowStyles: { fillColor: CARD },
        columnStyles: { 1: { halign: "center", cellWidth: 18 }, 2: { halign: "right", cellWidth: 45 }, 3: { halign: "right", cellWidth: 35 } },
        didParseCell: (d) => {
          if (d.section !== "body" && d.column.index === 1) d.cell.styles.halign = "center";
          if (d.section !== "body" && d.column.index >= 2) d.cell.styles.halign = "right";
        },
        willDrawPage: () => { if (doc.getNumberOfPages() > 2) cabecalho(); },
      });
      y = (doc as any).lastAutoTable.finalY + 3;
      fonte(7.8); cor(SUAVE);
      const linhaF = `FGTS = ${aliq}% × ${brl(base)} = ${brl(dep)}` +
        (motivo.multaFgtsPercentual
          ? `   •   Multa rescisória ${motivo.multaFgtsPercentual}% × ${brl(f.saldoParaMulta ?? dep)} = ${brl(Math.round((f.saldoParaMulta ?? dep) * motivo.multaFgtsPercentual) / 100)}`
          : "   •   Multa rescisória: não devida para este motivo");
      doc.text(linhaF, MX, y + 1.5);
      y += 5;
    }

    // Total final
    // Mantém o total e a assinatura juntos, inclusive em memórias extensas.
    y = garantir(y, 44);
    fill(MARROM); doc.roundedRect(MX, y, LARG, 16, 1.5, 1.5, "F");
    fill(VERDE); doc.rect(MX, y + 14.5, LARG, 1.5, "F");
    fonte(7.5, "bold"); cor([210, 214, 196]); espacado("LÍQUIDO DA RESCISÃO", MX + 5, y + 6, 0.8);
    fonte(7.2, "italic"); cor([220, 222, 208]);
    doc.text(doc.splitTextToSize(extenso, LARG - 60)[0], MX + 5, y + 10.8);
    fonte(14, "bold"); cor(BRANCO); doc.text(brl(liquido), MX + LARG - 5, y + 9.5, { align: "right" });
    y += 35;
    assinar((PAG_L - aW) / 2, dados.empregado.nome, "ASSINATURA DO EMPREGADO(A)", y);
  }

  /* ---------- rodapé em todas as páginas ---------- */
  const total = doc.getNumberOfPages();
  for (let p = 1; p <= total; p++) {
    doc.setPage(p);
    draw(LINHA); doc.setLineWidth(0.25); doc.line(MX, 279, MX + LARG, 279);
    fonte(6.8, "bold"); cor(MARROM);
    doc.text(`Página ${p} de ${total}`, MX + LARG, 286.6, { align: "right" });
    fill(VERDE); doc.rect(0, PAG_A - 4, PAG_L, 4, "F");
  }

  return doc;
}
