// P-01, Menu (Tomás 2026-11-30): o texto visível diz «menu» e o endereço é `/menu`; os nomes internos ficam.
/** Textos e ajudas de teste do encaminhamento público (P-01, ADR 0025). */
export const TEXTOS_DA_ROTA = {
  verAEmenta: "Ver o menu",
  voltar: "Voltar",
  tituloDaInicial: "Bar da Tomazia",
  tituloDaEmenta: "Menu · Bar da Tomazia",
} as const;

/** Põe o browser (jsdom) num caminho, sem criar entrada nem disparar `popstate`. */
export function irPara(caminho: string): void {
  history.replaceState(null, "", caminho);
}
