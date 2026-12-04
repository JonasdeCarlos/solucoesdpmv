import type { TipoExame } from './types';

export const TIPO_EXAME_LABEL: Record<TipoExame, string> = {
  ADMISSIONAL: 'ADMISSIONAL',
  PERIODICO: 'PERIÓDICO',
  RETORNO_TRABALHO: 'RETORNO AO TRABALHO',
  MUDANCA_RISCO: 'MUDANÇA DE RISCO',
  DEMISSIONAL: 'DEMISSIONAL',
};

export function apenasDigitos(value: string) {
  return String(value || '').replace(/\D/g, '');
}

export function cpfValido(value: string) {
  const cpf = apenasDigitos(value);
  if (cpf.length !== 11 || /^(\d)\1{10}$/.test(cpf)) return false;
  const digito = (base: string) => {
    const soma = base.split('').reduce((total, n, i) => total + Number(n) * (base.length + 1 - i), 0);
    const resto = (soma * 10) % 11;
    return resto === 10 ? 0 : resto;
  };
  return digito(cpf.slice(0, 9)) === Number(cpf[9]) && digito(cpf.slice(0, 10)) === Number(cpf[10]);
}

export function mascaraCpf(value: string) {
  const v = apenasDigitos(value).slice(0, 11);
  return v.replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d{1,2})$/, '$1-$2');
}

export function mascaraCnpj(value: string) {
  const v = apenasDigitos(value).slice(0, 14);
  return v.replace(/(\d{2})(\d)/, '$1.$2').replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d)/, '$1/$2').replace(/(\d{4})(\d{1,2})$/, '$1-$2');
}

export function mascaraCbo(value: string) {
  const v = apenasDigitos(value).slice(0, 6);
  return v.length > 4 ? `${v.slice(0, 4)}-${v.slice(4)}` : v;
}

export function dataParaInput(value?: string | null) {
  const v = String(value || '').trim();
  const br = v.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  const iso = br ? `${br[3]}-${br[2]}-${br[1]}` : v;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '';
  const [ano, mes, dia] = iso.split('-').map(Number);
  const data = new Date(Date.UTC(ano, mes - 1, dia));
  return data.getUTCFullYear() === ano && data.getUTCMonth() === mes - 1 && data.getUTCDate() === dia ? iso : '';
}

export function formatarData(value?: string | null) {
  const iso = dataParaInput(value);
  if (!iso) return '—';
  const [ano, mes, dia] = iso.split('-');
  return `${dia}/${mes}/${ano}`;
}

export function calcularIdade(value?: string | null, referencia = new Date()) {
  const iso = dataParaInput(value);
  if (!iso) return null;
  const nascimento = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(nascimento.getTime()) || nascimento > referencia) return null;
  let idade = referencia.getFullYear() - nascimento.getFullYear();
  const antesDoAniversario = referencia.getMonth() < nascimento.getMonth()
    || (referencia.getMonth() === nascimento.getMonth() && referencia.getDate() < nascimento.getDate());
  if (antesDoAniversario) idade--;
  return idade >= 0 && idade <= 120 ? idade : null;
}

function normalizarTexto(value: string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
}

export function cargoCompativelComCbo(cargo: string, tituloOficial: string) {
  const cargoNorm = normalizarTexto(cargo);
  const tituloNorm = normalizarTexto(tituloOficial);
  if (!cargoNorm || !tituloNorm) return false;
  if (cargoNorm.includes(tituloNorm) || tituloNorm.includes(cargoNorm)) return true;
  const stop = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'em', 'para', 'com']);
  const palavrasCargo = new Set(cargoNorm.split(' ').filter(p => p.length > 2 && !stop.has(p)));
  const palavrasTitulo = new Set(tituloNorm.split(' ').filter(p => p.length > 2 && !stop.has(p)));
  const comuns = [...palavrasCargo].filter(p => palavrasTitulo.has(p)).length;
  return comuns > 0 && comuns / Math.min(palavrasCargo.size, palavrasTitulo.size) >= 0.34;
}

export function nomeArquivoAso(tipo: TipoExame, nome: string) {
  const partes = nome.trim().split(/\s+/).filter(Boolean).slice(0, 2).join(' ') || 'Trabalhador';
  const tipoTitulo = TIPO_EXAME_LABEL[tipo].toLocaleLowerCase('pt-BR').replace(/(^|\s)\S/g, s => s.toLocaleUpperCase('pt-BR'));
  return `ASO ${tipoTitulo} - ${partes}`.replace(/[\\/:*?"<>|]/g, '') + '.pdf';
}

export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error(`Não foi possível ler ${file.name}.`));
    reader.readAsDataURL(file);
  });
}

export function extensaoSegura(file: File) {
  if (file.type === 'application/pdf') return 'pdf';
  if (file.type === 'image/png') return 'png';
  return 'jpg';
}
