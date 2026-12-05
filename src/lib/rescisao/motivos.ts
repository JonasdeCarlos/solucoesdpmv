/**
 * Catálogo de motivos de desligamento.
 *
 * O gerador do PDF NÃO conhece nenhum motivo fixo: todo texto que muda
 * conforme o motivo (título, redação da declaração, aviso prévio e
 * multa do FGTS) vem daqui. Para incluir/alterar um motivo, edite este array ou
 * carregue os motivos da tabela `motivos_rescisao` do Supabase e passe-os
 * em `resolverMotivo(codigo, motivosDoBanco)`.
 */

export type AvisoPrevioRegra =
  | "indenizado"              // pago pelo empregador
  | "cumprido_ou_descontado"  // pedido de demissão: cumpre ou sofre desconto
  | "metade_indenizado"       // acordo / culpa recíproca
  | "nao_se_aplica";

export interface MotivoRescisao {
  /** Código estável usado pelo app (ex.: o que o select do módulo grava). */
  codigo: string;
  /** Texto curto exibido no campo "Motivo". */
  rotulo: string;
  /** Complemento do título: "TERMO DE RESCISÃO ... — {subtitulo}". */
  subtitulo: string;
  /** Trecho que completa "...extinção do contrato de trabalho por {motivoExtenso}". */
  motivoExtenso: string;
  /** Regras usadas no campo "Aviso prévio" e no quadro de FGTS. */
  avisoPrevio: AvisoPrevioRegra;
  multaFgtsPercentual: number; // 0, 20 ou 40
  /** Declaração específica. Se omitida, usa DECLARACAO_PADRAO. */
  declaracao?: string;
  ativo?: boolean;
}

/**
 * Placeholders aceitos: {empregado} {empregador} {valor} {extenso} {motivo}
 */
export const DECLARACAO_PADRAO =
  "Eu, {empregado}, declaro ter recebido de {empregador} a importância líquida de {valor} ({extenso}), " +
  "referente às verbas rescisórias discriminadas neste termo, decorrentes da extinção do contrato de trabalho " +
  "por {motivo}, dando quitação exclusivamente quanto às parcelas e valores nele especificados.";

export const MOTIVOS_RESCISAO: MotivoRescisao[] = [
  {
    codigo: "pedido_demissao",
    rotulo: "Pedido de demissão",
    subtitulo: "Pedido de demissão",
    motivoExtenso: "pedido de demissão, de iniciativa do(a) empregado(a)",
    avisoPrevio: "cumprido_ou_descontado",
    multaFgtsPercentual: 0,
  },
  {
    codigo: "sem_justa_causa",
    rotulo: "Dispensa sem justa causa",
    subtitulo: "Dispensa sem justa causa",
    motivoExtenso: "dispensa sem justa causa, de iniciativa do empregador",
    avisoPrevio: "indenizado",
    multaFgtsPercentual: 40,
  },
  {
    codigo: "justa_causa",
    rotulo: "Dispensa por justa causa",
    subtitulo: "Dispensa por justa causa",
    motivoExtenso: "dispensa por justa causa",
    avisoPrevio: "nao_se_aplica",
    multaFgtsPercentual: 0,
  },
  {
    codigo: "acordo_484a",
    rotulo: "Rescisão por acordo",
    subtitulo: "Extinção por acordo entre as partes",
    motivoExtenso: "acordo entre empregado(a) e empregador",
    avisoPrevio: "metade_indenizado",
    multaFgtsPercentual: 20,
  },
  {
    codigo: "termino_experiencia",
    rotulo: "Término do contrato de experiência",
    subtitulo: "Término do contrato de experiência",
    motivoExtenso: "término do prazo do contrato de experiência",
    avisoPrevio: "nao_se_aplica",
    multaFgtsPercentual: 0,
  },
  {
    codigo: "antecipada_experiencia_empregador",
    rotulo: "Rescisão antecipada da experiência pelo empregador",
    subtitulo: "Rescisão antecipada do contrato de experiência pelo empregador",
    motivoExtenso: "rescisão antecipada do contrato de experiência, por iniciativa do empregador",
    avisoPrevio: "nao_se_aplica",
    multaFgtsPercentual: 40,
  },
  {
    codigo: "antecipada_experiencia_empregado",
    rotulo: "Rescisão antecipada da experiência pelo empregado",
    subtitulo: "Rescisão antecipada do contrato de experiência pelo(a) empregado(a)",
    motivoExtenso: "rescisão antecipada do contrato de experiência, por iniciativa do(a) empregado(a)",
    avisoPrevio: "nao_se_aplica",
    multaFgtsPercentual: 0,
  },
  {
    codigo: "rescisao_indireta",
    rotulo: "Rescisão indireta",
    subtitulo: "Rescisão indireta",
    motivoExtenso: "rescisão indireta",
    avisoPrevio: "indenizado",
    multaFgtsPercentual: 40,
  },
  {
    codigo: "culpa_reciproca",
    rotulo: "Culpa recíproca",
    subtitulo: "Rescisão por culpa recíproca",
    motivoExtenso: "culpa recíproca",
    avisoPrevio: "metade_indenizado",
    multaFgtsPercentual: 20,
  },
  {
    codigo: "falecimento",
    rotulo: "Falecimento do empregado",
    subtitulo: "Extinção por falecimento do(a) empregado(a)",
    motivoExtenso: "falecimento do(a) empregado(a)",
    avisoPrevio: "nao_se_aplica",
    multaFgtsPercentual: 0,
    declaracao:
      "Eu, {empregado}, na qualidade de dependente habilitado(a)/sucessor(a), declaro ter recebido de {empregador} " +
      "a importância líquida de {valor} ({extenso}), referente às verbas rescisórias discriminadas neste termo, " +
      "decorrentes da extinção do contrato de trabalho por {motivo}.",
  },
];

/**
 * Resolve o motivo pelo código. Motivos vindos do banco têm prioridade
 * sobre o catálogo local. Código desconhecido não quebra o documento:
 * devolve um motivo genérico com o rótulo informado.
 */
export function resolverMotivo(
  codigo: string,
  motivosExternos: MotivoRescisao[] = [],
  rotuloLivre?: string,
): MotivoRescisao {
  const achado =
    motivosExternos.find((m) => m.codigo === codigo) ??
    MOTIVOS_RESCISAO.find((m) => m.codigo === codigo);
  if (achado) return achado;
  const rotulo = rotuloLivre ?? codigo.replace(/_/g, " ");
  return {
    codigo,
    rotulo,
    subtitulo: rotulo,
    motivoExtenso: rotulo.toLowerCase(),
    avisoPrevio: "nao_se_aplica",
    multaFgtsPercentual: 0,
  };
}

export const ROTULO_AVISO: Record<AvisoPrevioRegra, string> = {
  indenizado: "Indenizado pelo empregador",
  cumprido_ou_descontado: "Cumprido ou descontado",
  metade_indenizado: "50% indenizado",
  nao_se_aplica: "Não se aplica",
};
