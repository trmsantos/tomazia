/** Textos e ajudas de teste do encaminhamento público (P-01, ADR 0025). */
export const TEXTOS_DA_ROTA = {
  verAEmenta: "Ver a ementa",
  voltar: "Voltar",
  tituloDaInicial: "Bar da Tomazia",
  tituloDaEmenta: "Ementa · Bar da Tomazia",
} as const;

/** Põe o browser (jsdom) num caminho, sem criar entrada nem disparar `popstate`. */
export function irPara(caminho: string): void {
  history.replaceState(null, "", caminho);
}
