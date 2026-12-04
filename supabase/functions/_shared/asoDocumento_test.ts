import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { cpfValido, dataDocumentoParaIso, processarExtracaoDocumento } from "./asoDocumento.ts";

Deno.test("CPF valida dígitos e rejeita repetições", () => {
  assertEquals(cpfValido("529.982.247-25"), true);
  assertEquals(cpfValido("529.982.247-24"), false);
  assertEquals(cpfValido("111.111.111-11"), false);
});

Deno.test("data brasileira da leitura é convertida para ISO", () => {
  assertEquals(dataDocumentoParaIso("20/01/2009"), "2009-01-20");
  assertEquals(dataDocumentoParaIso("31/02/2009"), "");
  const resultado = processarExtracaoDocumento({ nome: "Maria", data_nascimento: "20/01/2009", rg: "", rg_orgao: "", cpf: "", tipo_documento: "RG", confianca: {} });
  assertEquals(resultado.data_nascimento, "2009-01-20");
});

Deno.test("RG igual ao CPF é limpo, exceto na CIN", () => {
  const base = { nome: "Maria", data_nascimento: "01/01/2000", rg: "52998224725", rg_orgao: "SSP/MG", cpf: "52998224725", confianca: {} };
  const rg = processarExtracaoDocumento({ ...base, tipo_documento: "RG" });
  assertEquals(rg.rg, "");
  assertEquals(rg.aviso, "RG lido igual ao CPF — confira o documento");
  const cin = processarExtracaoDocumento({ ...base, tipo_documento: "CIN" });
  assertEquals(cin.rg, "52998224725");
  assertEquals(cin.aviso, "");
});
