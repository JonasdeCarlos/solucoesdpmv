export function cpfValido(value: string): boolean {
  const cpf = String(value || "").replace(/\D/g, "");
  if (cpf.length !== 11 || /^(\d)\1{10}$/.test(cpf)) return false;
  const digito = (base: string) => {
    let soma = 0;
    for (let i = 0; i < base.length; i++) soma += Number(base[i]) * (base.length + 1 - i);
    const resto = (soma * 10) % 11;
    return resto === 10 ? 0 : resto;
  };
  return digito(cpf.slice(0, 9)) === Number(cpf[9]) && digito(cpf.slice(0, 10)) === Number(cpf[10]);
}

export function processarExtracaoDocumento(input: any) {
  const tipoDocumento = ["RG", "CIN", "CNH", "CTPS", "OUTRO"].includes(input?.tipo_documento)
    ? input.tipo_documento : "OUTRO";
  const cpf = String(input?.cpf || "").replace(/\D/g, "").slice(0, 11);
  let rg = String(input?.rg || "").trim().slice(0, 40);
  let aviso = "";
  if (tipoDocumento !== "CIN" && rg.replace(/\D/g, "") && rg.replace(/\D/g, "") === cpf) {
    rg = "";
    aviso = "RG lido igual ao CPF — confira o documento";
  }
  const bruta = input?.confianca && typeof input.confianca === "object" ? input.confianca : {};
  const confianca: Record<string, string> = {};
  for (const campo of ["nome", "data_nascimento", "rg", "rg_orgao", "cpf", "tipo_documento"]) {
    confianca[campo] = ["alta", "media", "baixa"].includes(bruta[campo]) ? bruta[campo] : "baixa";
  }
  return {
    nome: String(input?.nome || "").trim().slice(0, 180),
    data_nascimento: String(input?.data_nascimento || "").trim().slice(0, 10),
    rg,
    rg_orgao: String(input?.rg_orgao || "").trim().slice(0, 40),
    cpf,
    tipo_documento: tipoDocumento,
    confianca,
    cpf_valido: cpfValido(cpf),
    aviso,
  };
}
