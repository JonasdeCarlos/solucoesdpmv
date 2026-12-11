import { jsPDF } from "jspdf";
import { autoTable } from "jspdf-autotable";
import { valorPorExtenso } from "../rescisao/extenso";

/* ============================================================
 * Recibo de pagamento — mesmo padrão visual do Termo de Rescisão.
 * O gerador apenas DESENHA: valores chegam calculados.
 * ============================================================ */

export interface ItemRecibo {
  descricao: string;
  referencia?: string;              // "30", "22:00", "7"
  valor: number;
  natureza: "provento" | "desconto";
}

export interface DadosRecibo {
  pagador: { nome: string; documento: string; endereco?: string };
  recebedor: { nome: string; cpf: string; cargo?: string };
  /** Complemento de "referente ao(à) ...", ex.: "pagamento do salário de novembro de 2026". */
  referente: string;
  /** Subtítulo sob o título, ex.: "Salário — Novembro/2026". */
  subtitulo?: string;
  /** Título; padrão "Recibo de Pagamento". */
  titulo?: string;
  itens: ItemRecibo[];
  local: string;                    // "Monte Verde"
  data: string;                     // "2026-11-20" ou "20/11/2026"
  /** Texto livre adicional ao final da declaração. */
  observacao?: string;
}

type RGB = [number, number, number];
const VERDE: RGB = [98, 142, 63];
const MARROM: RGB = [57, 52, 33];
const CARD: RGB = [241, 243, 236];
const LINHA: RGB = [214, 219, 204];
const TEXTO: RGB = [40, 38, 30];
const SUAVE: RGB = [112, 110, 96];
const BRANCO: RGB = [255, 255, 255];
const CLARO: RGB = [210, 214, 196];
const VERMELHO: RGB = [150, 60, 45];
export const reciboPalette = { verde: VERDE, marrom: MARROM, card: CARD, linha: LINHA, texto: TEXTO, suave: SUAVE, branco: BRANCO };

const PAG_L = 210, PAG_A = 297, MX = 16;
const LARG = PAG_L - MX * 2;

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho",
  "agosto", "setembro", "outubro", "novembro", "dezembro"];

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
const dataExtenso = (s: string) => {
  const d = paraData(s);
  return `${d.getDate()} de ${MESES[d.getMonth()]} de ${d.getFullYear()}`;
};

function mascaraDoc(doc: string): string {
  const n = doc.replace(/\D/g, "");
  if (n.length === 11) return n.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4");
  if (n.length === 14) return n.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, "$1.$2.$3/$4-$5");
  return doc;
}

export function gerarReciboPagamentoPdf(dados: DadosRecibo): jsPDF {
  const doc = new jsPDF({ unit: "mm", format: "a4", compress: true });

  const proventos = dados.itens.filter((i) => i.natureza === "provento");
  const descontos = dados.itens.filter((i) => i.natureza === "desconto");
  const totProv = proventos.reduce((s, i) => s + i.valor, 0);
  const totDesc = descontos.reduce((s, i) => s + i.valor, 0);
  const liquido = Math.round((totProv - totDesc) * 100) / 100;
  const extenso = valorPorExtenso(liquido);

  const cor = (c: RGB) => doc.setTextColor(...c);
  const fill = (c: RGB) => doc.setFillColor(...c);
  const draw = (c: RGB) => doc.setDrawColor(...c);
  const fonte = (t: number, e: "normal" | "bold" | "italic" = "normal") => { doc.setFont("helvetica", e); doc.setFontSize(t); };
  const espacado = (t: string, x: number, y: number, esp = 0.6) => { doc.setCharSpace(esp); doc.text(t, x, y); doc.setCharSpace(0); };
  const larguraEspacada = (t: string, esp: number) => doc.getTextWidth(t) + t.length * esp;

  const tituloSecao = (t: string, y: number) => {
    fill(VERDE); doc.rect(MX, y - 3, 2.2, 3.6, "F");
    fonte(8.5, "bold"); cor(MARROM);
    const tt = t.toUpperCase();
    espacado(tt, MX + 4.5, y, 0.7);
    draw(LINHA); doc.setLineWidth(0.25);
    doc.line(MX + 7 + larguraEspacada(tt, 0.7), y - 1.1, MX + LARG, y - 1.1);
    return y + 5;
  };

  // Cabeçalho
  fill(VERDE); doc.rect(0, 0, PAG_L, 5, "F");
  fill(MARROM); doc.rect(0, 5, PAG_L, 1.2, "F");

  let y = 16;
  fonte(7.5, "bold"); cor(VERDE); espacado("COMPROVANTE", MX, y, 1);
  fonte(16, "bold"); cor(MARROM);
  const tit = doc.splitTextToSize(dados.titulo ?? "Recibo de Pagamento", 105);
  doc.text(tit, MX, y + 7.5);
  let yTit = y + 7.5 + (tit.length - 1) * 6.5;
  if (dados.subtitulo) {
    fonte(10, "bold"); cor(VERDE);
    const sub = doc.splitTextToSize(dados.subtitulo, 105);
    doc.text(sub, MX, yTit + 6.5);
    yTit += 6.5 + (sub.length - 1) * 4.5;
  }

  // Painel do líquido
  const pW = 62, pX = MX + LARG - pW, pY = y - 2;
  fill(MARROM); doc.roundedRect(pX, pY, pW, 27, 2, 2, "F");
  fill(VERDE); doc.rect(pX, pY + 25, pW, 2, "F");
  fonte(7, "bold"); cor(CLARO); espacado("VALOR LÍQUIDO", pX + 5, pY + 7, 0.8);
  fonte(17, "bold"); cor(BRANCO); doc.text(brl(liquido), pX + 5, pY + 16);
  fonte(7); cor(CLARO); doc.text(`Pago em ${paraData(dados.data).toLocaleDateString("pt-BR")}`, pX + 5, pY + 21.5);

  y = Math.max(yTit, pY + 27) + 7;

  // Partes
  y = tituloSecao("Partes", y);
  const cW = (LARG - 5) / 2;
  const docPag = mascaraDoc(dados.pagador.documento);
  const partes = [
    { rot: "PAGADOR", nome: dados.pagador.nome, lbl: docPag.length === 18 ? "CNPJ" : "CPF", val: docPag,
      extra: dados.pagador.endereco ? [dados.pagador.endereco] : [], barra: MARROM },
    { rot: "RECEBEDOR(A)", nome: dados.recebedor.nome, lbl: "CPF", val: mascaraDoc(dados.recebedor.cpf),
      extra: dados.recebedor.cargo ? [`Cargo: ${dados.recebedor.cargo}`] : [], barra: VERDE },
  ].map((p) => {
    fonte(10, "bold"); const nomeL = doc.splitTextToSize(p.nome, cW - 8);
    fonte(7.5); const extraL = p.extra.flatMap((e) => doc.splitTextToSize(e, cW - 8));
    return { ...p, nomeL, extraL, h: 11 + nomeL.length * 4.3 + 4 + extraL.length * 3.4 + 2 };
  });
  const hP = Math.max(...partes.map((p) => p.h));
  partes.forEach((p, i) => {
    const x = MX + i * (cW + 5);
    fill(CARD); doc.roundedRect(x, y, cW, hP, 1.5, 1.5, "F");
    fill(p.barra); doc.rect(x, y, 1.4, hP, "F");
    fonte(6.8, "bold"); cor(VERDE); espacado(p.rot, x + 5, y + 5.5, 0.8);
    fonte(10, "bold"); cor(TEXTO); doc.text(p.nomeL, x + 5, y + 10.5);
    let yy = y + 10.5 + p.nomeL.length * 4.3;
    fonte(7.5, "bold"); cor(SUAVE); doc.text(p.lbl, x + 5, yy);
    fonte(7.5); cor(TEXTO); doc.text(p.val, x + 5 + doc.getTextWidth(p.lbl + " ") + 1, yy);
    yy += 4;
    fonte(7.5); cor(SUAVE); doc.text(p.extraL, x + 5, yy);
  });
  y += hP + 7;

  // Discriminação
  y = tituloSecao("Discriminação dos valores", y);
  autoTable(doc, {
    startY: y - 1,
    margin: { left: MX, right: MX },
    head: [["DESCRIÇÃO", "REFERÊNCIA", "PROVENTOS", "DESCONTOS"]],
    body: [
      ...proventos.map((i) => [i.descricao, i.referencia ?? "", brl(i.valor), ""]),
      ...descontos.map((i) => [i.descricao, i.referencia ?? "", "", brl(i.valor)]),
    ],
    foot: [["Totais", "", brl(totProv), totDesc ? brl(totDesc) : "—"]],
    theme: "plain",
    styles: { font: "helvetica", fontSize: 8.5, textColor: TEXTO, cellPadding: { top: 2, bottom: 2, left: 3, right: 3 } },
    headStyles: { fillColor: MARROM, textColor: BRANCO, fontStyle: "bold", fontSize: 7.2 },
    footStyles: { fillColor: [226, 231, 216], textColor: MARROM, fontStyle: "bold" },
    alternateRowStyles: { fillColor: CARD },
    columnStyles: {
      1: { cellWidth: 28, halign: "center", textColor: SUAVE },
      2: { cellWidth: 32, halign: "right" },
      3: { cellWidth: 32, halign: "right", textColor: VERMELHO },
    },
    didParseCell: (d) => {
      if (d.section === "head" && d.column.index === 1) d.cell.styles.halign = "center";
      if (d.section !== "body" && d.column.index >= 2) d.cell.styles.halign = "right";
    },
  });
  y = (doc as any).lastAutoTable.finalY + 3;

  // Faixa do líquido
  fonte(7.5, "italic");
  const extL = doc.splitTextToSize(`(${extenso})`, LARG - 10);
  const hLiq = 10 + extL.length * 3.6;
  fill(MARROM); doc.roundedRect(MX, y, LARG, hLiq, 1.5, 1.5, "F");
  fonte(8, "bold"); cor(CLARO); espacado("LÍQUIDO RECEBIDO", MX + 5, y + 6.2, 0.8);
  fonte(12, "bold"); cor(BRANCO); doc.text(brl(liquido), MX + LARG - 5, y + 6.6, { align: "right" });
  fonte(7.5, "italic"); cor([220, 222, 208]); doc.text(extL, MX + 5, y + 11);
  y += hLiq + 9;

  // Declaração
  y = tituloSecao("Declaração", y);
  const decl =
    `Eu, ${dados.recebedor.nome}, inscrito(a) no CPF sob o nº ${mascaraDoc(dados.recebedor.cpf)}, declaro ter recebido de ` +
    `${dados.pagador.nome}, inscrita no ${docPag.length === 18 ? "CNPJ" : "CPF"} sob o nº ${docPag}, a importância líquida de ` +
    `${brl(liquido)} (${extenso}), referente ao ${dados.referente}, conforme discriminado acima.` +
    (dados.observacao ? ` ${dados.observacao}` : "");
  fonte(8.4); cor(TEXTO);
  const declL = doc.splitTextToSize(decl, LARG);
  doc.text(declL, MX, y, { align: "justify", maxWidth: LARG, lineHeightFactor: 1.25 });
  y += declL.length * 3.7 + 10;

  // Local, data e assinatura
  fonte(8.5); cor(TEXTO);
  doc.text(`${dados.local}, ${dataExtenso(dados.data)}.`, PAG_L / 2, y, { align: "center" });
  y += 20;
  const aW = 90, aX = (PAG_L - aW) / 2;
  draw(MARROM); doc.setLineWidth(0.3); doc.line(aX, y, aX + aW, y);
  fonte(8.5, "bold"); cor(TEXTO); doc.text(dados.recebedor.nome, PAG_L / 2, y + 4.2, { align: "center" });
  fonte(7.5); cor(SUAVE); doc.text(`CPF ${mascaraDoc(dados.recebedor.cpf)}`, PAG_L / 2, y + 8, { align: "center" });
  fonte(6.8, "bold"); cor(VERDE);
  const papel = "RECEBEDOR(A)";
  doc.setCharSpace(0.6); doc.text(papel, PAG_L / 2 - larguraEspacada(papel, 0.6) / 2, y + 12); doc.setCharSpace(0);

  // Rodapé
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
