import type { ReactElement, ReactNode } from "react";

/**
 * O título de cada destino da gestão (R-03, D5).
 *
 * Estava copiado em sete sítios (o Mais, o Início, a Ementa, os Eventos, a
 * Galeria, as Definições e os Clientes). O `tabIndex={-1}` é o que deixa o
 * `AppGestao` levar o foco para o `<h1>` ao mudar de destino, sem o pôr na
 * ordem de tabulação.
 *
 * R-03b: o espaço à volta do título vive num invólucro, não no `<h1>`. O anel de
 * foco global (`:focus-visible`) desenha-se à volta da caixa do elemento: com o
 * padding e a largura da linha no `<h1>`, o anel envolvia o padding e, a 1024,
 * encostava ao topo da janela. Assim o anel fica justo ao texto (`w-fit`). O `font-titulo` já traz o peso: nunca se junta a
 * `font-normal|medio|forte` (R-01, 3).
 */
export function TituloDoDestino({ children }: { children: ReactNode }): ReactElement {
  return (
    <div className="pb-3 pt-4 lg:pt-8">
      <h1 tabIndex={-1} className="w-fit font-titulo text-titulo text-texto">
        {children}
      </h1>
    </div>
  );
}
