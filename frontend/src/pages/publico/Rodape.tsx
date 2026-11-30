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

export function Rodape(): ReactElement {
  return (
    <footer className="superficie-escura mt-8">
      <p className="mx-auto max-w-coluna px-4 py-6 text-nota text-texto-suave">{TEXTO}</p>
    </footer>
  );
}
