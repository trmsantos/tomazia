import type { ReactElement } from "react";

/**
 * O rodapé da página pública (`docs/ecras/R-02.md`, 3.9).
 *
 * Fica **fora** do `<main>` e dentro do invólucro creme do `App`, e é o
 * fundo escuro que fecha a página: com o `<body>` também escuro, o fim
 * do "puxar para cima" no iOS coincide com ele (secção 2).
 *
 * Âmbito escuro por classe, e não por herança: o invólucro é creme, e sem o
 * `superficie-escura` o rodapé seria creme também. O `text-texto-suave`
 * sobre o fundo escuro dá 9,57.
 *
 * **Não tem ligações.** "Receber novidades", a política de privacidade e o
 * Livro de Reclamações chegam na F2-07 e na F3-06b, que as acrescentam aqui.
 */

/** Confirmado pelo dominio-bar (R-02, secção 5). */
const TEXTO = "Bar da Tomazia · Estarreja";

/**
 * `margem` é a margem de cima do rodapé e **substitui** o `mt-8` (duas
 * margens de cima no mesmo elemento ficavam à mercê da ordem do CSS gerado).
 * O `App` passa `mt-auto`, que o leva ao fundo da janela numa página curta
 * (P-01, A1); a folga de 32 px passa então para o fundo de cada `<main>`.
 */
export function Rodape({ margem = "mt-8" }: { margem?: string }): ReactElement {
  return (
    <footer className={`superficie-escura ${margem}`}>
      <p className="mx-auto max-w-coluna px-4 py-6 text-nota text-texto-suave">{TEXTO}</p>
    </footer>
  );
}
