/**
 * O fundo em vídeo das páginas públicas (R-05): a pausa e a decisão de tocar.
 *
 * A pausa guarda-se no `localStorage`, e o `localStorage` lança em Safari
 * privado e com os cookies bloqueados. Por isso toda a leitura e escrita
 * está num `try/catch`: se não der para guardar, a pausa vale para esta
 * visita e a página desenha-se na mesma.
 */

/** Valor `"1"` quando pausado; sem chave é «não pausado». */
export const CHAVE_DA_PAUSA = "tomazia.fundo.pausado";

/** `false` quando não se consegue ler: «não consegui procurar» não é «está pausado». */
export function lerPausa(): boolean {
  try {
    return localStorage.getItem(CHAVE_DA_PAUSA) === "1";
  } catch {
    return false;
  }
}

/** `false` remove a chave. Engole os erros: a pausa continua a valer em memória. */
export function guardarPausa(pausado: boolean): void {
  try {
    if (pausado) localStorage.setItem(CHAVE_DA_PAUSA, "1");
    else localStorage.removeItem(CHAVE_DA_PAUSA);
  } catch {
    // Sem armazenamento: a pausa dura só esta visita.
  }
}

/** O que o Chromium expõe e o `lib.dom` não tem. */
type LigacaoDeRede = { saveData?: boolean };

/**
 * Sem vídeo para quem pede menos movimento ou poupança de dados: nem sequer se
 * lhe pede o ficheiro. Sem `navigator.connection` (Safari, Firefox) toca.
 */
export function videoPodeTocar(janela: Window): boolean {
  if (janela.matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
  const ligacao = (janela.navigator as Navigator & { connection?: LigacaoDeRede }).connection;
  return ligacao?.saveData !== true;
}
