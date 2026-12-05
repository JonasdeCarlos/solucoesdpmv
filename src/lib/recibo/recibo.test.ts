// @vitest-environment node
import { describe, it, expect } from "vitest";
import { valorPorExtenso } from "../rescisao/extenso";
import { montarDadosRecibo } from "@/utils/reciboGenerator";
import { createEmptyReciboData, calcularTotaisRecibo } from "@/types/recibo";
import { gerarReciboPagamentoPdf } from "./gerarReciboPagamentoPdf";

describe("recibo de pagamento", () => {
  it("escreve 2.395,59 por extenso", () => {
    expect(valorPorExtenso(2395.59)).toBe("dois mil, trezentos e noventa e cinco reais e cinquenta e nove centavos");
  });
  it("líquido do PDF bate com o total da tela (inclui FGTS)", () => {
    const r = { ...createEmptyReciboData(), competencia: "11/2026", clienteNome: "Hotel X", clienteDoc: "12345678000199",
      recebedorNome: "Ana Souza", recebedorCPF: "12345678901",
      linhas: [
        { id: "1", descricao: "Salário", pd: "P" as const, ref: "30", valor: 2000, incideFGTS: true, tipoCalculo: "manual" as const },
        { id: "2", descricao: "INSS", pd: "D" as const, ref: "", valor: 150, incideFGTS: false, tipoCalculo: "manual" as const },
      ] };
    const d = montarDadosRecibo(r);
    const prov = d.itens.filter(i => i.natureza === "provento").reduce((s, i) => s + i.valor, 0);
    const desc = d.itens.filter(i => i.natureza === "desconto").reduce((s, i) => s + i.valor, 0);
    expect(Math.round((prov - desc) * 100) / 100).toBe(calcularTotaisRecibo(r.linhas, r.calcularFGTS, r.aliquotaFGTS).totalLiquido);
    expect(d.referente).toBe("pagamento do salário de novembro de 2026");
    const pdf = gerarReciboPagamentoPdf(d);
    expect(pdf.getNumberOfPages()).toBe(1);
  });
});
