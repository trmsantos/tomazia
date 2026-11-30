import type { ReactElement } from "react";

/**
 * A lupa (R-02; R-03, Tarefa 12, decisão 6 do Tomás). Decorativa: vai sempre `aria-hidden`, e o
 * nome é de quem a usa (o botão «Pesquisar na ementa», o campo «Pesquisar produto»).
 *
 * Vivia dentro de `pages/publico/Ementa.tsx`. Saiu para aqui, sem mudar uma vírgula, quando a
 * pesquisa da ementa da gestão passou a ter a mesma lupa: assim há um SVG só, e não uma cópia
 * por ecrã. Inline e sem pacote de ícones, como antes; pinta com `currentColor`.
 */
export function IconeDeLupa(): ReactElement {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-6 w-6"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
    >
      <circle cx="11" cy="11" r="6" />
      <path d="M15.5 15.5 L20 20" />
    </svg>
  );
}
