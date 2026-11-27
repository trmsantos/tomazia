import type { ReactElement } from "react";

import { Cartao } from "../../components/ui/Cartao";
import { textoDaLinhaDoMomento } from "../../lib/horario/nomes-e-textos";
import { useMomento } from "../../lib/horario/useMomento";
import type { EstadoDoInfo } from "./Cabecalho";

/**
 * O cartão de cima da página pública (R-02, 3.3).
 *
 * Tem o `<h1>` da página (D4): o texto «Bar da Tomazia», e não o logótipo do
 * cabeçalho, que passou a decorativo. Por baixo, a frase (D3) e a cápsula do
 * estado do momento.
 *
 * **A cápsula só existe quando há momento.** A carregar, com o `/info`
 * falhado, com `horario: null` ou sem Lisboa não há `<p>`: nunca «Fechado»
 * por omissão (F3-06a, regra 10). O lugar dela (`min-h-capsula`) está
 * sempre reservado, para a ementa não descer quando o `/info` chega.
 *
 * O estado diz-se pelas palavras, não pela cor, e não é região viva, como a
 * linha do Visita-nos. O momento vem do mesmo `useMomento`.
 */

/** Textos visíveis. A frase é a do Tomás de 2026-11-27 (D3, corrigida). */
const TEXTOS = { nome: "Bar da Tomazia", frase: "Estarreja · café e bar" } as const;

export function CartaoDeCima({ info }: { info: EstadoDoInfo }): ReactElement {
  const horario = info.estado === "pronto" ? (info.info.horario ?? null) : null;
  const momento = useMomento(horario);

  return (
    <div className="mx-auto max-w-coluna px-4 pt-4">
      <Cartao tom="destaque">
        <h1 className="font-titulo text-destaque text-texto">{TEXTOS.nome}</h1>
        <p className="mt-1 text-nota text-texto-suave">{TEXTOS.frase}</p>
        {/*
         * `flex`, e tem de ser (3.3): num `<div>` de bloco a cápsula assentava
         * numa linha de texto do cartão, cuja altura depende da letra. Como
         * item de `flex` mede exatamente `--altura-capsula`. `items-start`
         * para não a esticar se o lugar crescer.
         */}
        <div className="mt-3 flex min-h-capsula items-start">
          {momento !== null && (
            <p
              className={
                "superficie-creme inline-flex max-w-full items-center gap-2 rounded-cheio px-3 py-1 " +
                "text-nota font-forte " +
                (momento.tipo === "aberto" ? "text-sucesso" : "text-texto")
              }
            >
              <span
                aria-hidden="true"
                className={
                  "h-2 w-2 shrink-0 rounded-cheio " +
                  (momento.tipo === "aberto" ? "bg-sucesso" : "bg-texto-suave")
                }
              />
              {textoDaLinhaDoMomento(momento)}
            </p>
          )}
        </div>
      </Cartao>
    </div>
  );
}
