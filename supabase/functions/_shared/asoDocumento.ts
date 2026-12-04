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

export function dataDocumentoParaIso(value: unknown): string {
  const texto = String(value || "").trim();
  const br = texto.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  const iso = br ? `${br[3]}-${br[2]}-${br[1]}` : texto;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return "";
  const [ano, mes, dia] = iso.split("-").map(Number);
  const data = new Date(Date.UTC(ano, mes - 1, dia));
  return data.getUTCFullYear() === ano && data.getUTCMonth() === mes - 1 && data.getUTCDate() === dia ? iso : "";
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
    data_nascimento: dataDocumentoParaIso(input?.data_nascimento),
    rg,
    rg_orgao: String(input?.rg_orgao || "").trim().slice(0, 40),
    cpf,
    tipo_documento: tipoDocumento,
    confianca,
    cpf_valido: cpfValido(cpf),
    aviso,
  };
}
