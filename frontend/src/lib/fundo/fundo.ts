/**
 * O fundo em vídeo das páginas públicas (R-05): a decisão de tocar.
 */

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
