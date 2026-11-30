import type { ReactElement, ReactNode } from "react";

/**
 * O título de cada destino da gestão (R-03, D5).
 *
 * Estava copiado em sete sítios (o Mais, o Início, a Ementa, os Eventos, a
 * Galeria, as Definições e os Clientes). O `tabIndex={-1}` é o que deixa o
 * `AppGestao` levar o foco para o `<h1>` ao mudar de destino, sem o pôr na
 * ordem de tabulação. O `font-titulo` já traz o peso: nunca se junta a
 * `font-normal|medio|forte` (R-01, 3).
 */
export function TituloDoDestino({ children }: { children: ReactNode }): ReactElement {
  return (
    <h1 tabIndex={-1} className="pb-3 pt-4 font-titulo text-titulo text-texto lg:pt-8">
      {children}
    </h1>
  );
}
