import type { ReactElement, ReactNode } from "react";

/**
 * Cartão (secção 6.9 de `docs/ecras/R-01.md`).
 *
 * `papel` é o cartão de conteúdo, com a aresta de baixo no lugar da sombra
 * (sombras são proibidas). `destaque` é o cartão de marca com o círculo de
 * dourado, que vive em `global.css` (`.cartao-destaque::after`) e nunca em
 * `style`. O destaque leva `px-4 py-6` e não `p-6`: a 360 px, `p-6` parte
 * "Bar da Tomazia" em duas linhas.
 */
export type PropriedadesDoCartao = {
  tom?: "papel" | "destaque";
  como?: "div" | "section" | "article" | "li";
  /**
   * O cartão de um esqueleto (ADR 0024): fica `aria-hidden`, para a forma
   * vazia não entrar na árvore de acessibilidade sem um `<div>` à volta só
   * para isso.
   */
  escondido?: boolean;
  /** Classes a acrescentar (R-05: o contorno do cartão de cima sobre o vídeo). */
  classeExtra?: string;
  children: ReactNode;
};

const CLASSES = {
  papel: "superficie-papel rounded-cartao border-b border-contorno-superficie",
  destaque: "superficie-destaque cartao-destaque relative overflow-hidden rounded-grande",
} as const;

const ESPACAMENTO = { papel: "p-4", destaque: "px-4 py-6" } as const;

/**
 * As classes de cada tom, **sem o espaçamento** (R-03, D5). Para os sítios
 * onde o cartão é uma `<section aria-labelledby>`, um `<ul>` ou um `<div>`
 * com `lg:w-3/5`, que o `Cartao` não aceita: assim não há cópias das
 * classes, e quem as usa põe o espaçamento que o sítio pede.
 */
export function classesDeCartao(tom: "papel" | "destaque"): string {
  return CLASSES[tom];
}

export function Cartao({
  tom = "papel",
  como: Elemento = "div",
  escondido = false,
  classeExtra = "",
  children,
}: PropriedadesDoCartao): ReactElement {
  return (
    <Elemento
      aria-hidden={escondido ? "true" : undefined}
      className={`${classesDeCartao(tom)} ${ESPACAMENTO[tom]} ${classeExtra}`.trim()}
    >
      {children}
    </Elemento>
  );
}
