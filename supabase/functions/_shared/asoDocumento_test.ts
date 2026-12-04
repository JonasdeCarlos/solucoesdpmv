import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { cpfValido, processarExtracaoDocumento } from "./asoDocumento.ts";

Deno.test("CPF valida dígitos e rejeita repetições", () => {
  assertEquals(cpfValido("529.982.247-25"), true);
  assertEquals(cpfValido("529.982.247-24"), false);
  assertEquals(cpfValido("111.111.111-11"), false);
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
