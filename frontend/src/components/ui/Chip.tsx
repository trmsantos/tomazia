import type { ReactElement, ReactNode } from "react";

import { juntar } from "./juntar";

/**
 * Chip de categoria (secção 7.3 de `docs/ecras/F3-01.md`).
 *
 * Na área pública os chips **navegam** para uma secção da página, por isso são
 * ligações e não botões nem rádios: assim o leitor de ecrã anuncia-os como
 * ligações e o teclado funciona sem uma linha de código nossa.
 *
 * O estado ativo não vem só pela cor — o `aria-current` di-lo, e o
 * preenchimento cheio distingue-o de todos os outros. Nos fundos escuros o
 * `bg-acao` é dourado (um dos três usos lá: ação principal, chip ativo e
 * foco); no creme e no papel é a cor de marca escura, porque aí o dourado
 * só aparece no Botão `dourado` (R-01 / ADR 0023).
 *
 * Cápsula (`rounded-cheio`), como o Interruptor (R-01 / ADR 0023). Os dois
 * estados têm a mesma caixa — `border` e `font-medio` nos dois — para a barra
 * não saltar ao mudar de chip; o ativo leva a borda da cor do preenchimento.
 * O `bg-controlo` do inativo é papel no creme e transparente nos escuros.
 */
export type PropriedadesDoChip = {
  /** "#cafes" — a secção da página para onde o chip leva. */
  href: string;
  ativo?: boolean;
  children: ReactNode;
};

/**
 * As classes do Chip (`R-01.md` 6.3), exportadas (R-03, D5) para o
 * `ChipDaGestao`, que é uma ligação com `aria-disabled` e não pode ser o
 * `Chip`. Uma só lista, para as duas não divergirem.
 */
export function classesDeChip(ativo: boolean): string {
  return juntar(
    "inline-flex items-center justify-center whitespace-nowrap",
    "min-h-toque min-w-toque px-4 rounded-cheio border",
    "text-nota font-medio",
    ativo ? "border-acao bg-acao text-sobre-acao" : "border-contorno bg-controlo text-texto",
  );
}

export function Chip({ href, ativo = false, children }: PropriedadesDoChip): ReactElement {
  return (
    <a href={href} aria-current={ativo ? "true" : undefined} className={classesDeChip(ativo)}>
      {children}
    </a>
  );
}
