import type { MouseEvent, ReactElement } from "react";

import { classesDeBotao } from "../../components/ui/Botao";
import { eCliqueSimples } from "../../lib/rota";
import { Ementa } from "./Ementa";

/**
 * A página `/ementa` (P-01, ADR 0025): o "Voltar" por cima do `<h1>` e a
 * ementa por baixo.
 *
 * O `<main>` não leva `id`: o `id="conteudo"` é da inicial, e com as duas
 * páginas no DOM ao mesmo tempo um `id` repetido apontava o salto para o
 * `<main>` errado. Escondida (`hidden`), a ementa desliga o scroll-spy.
 *
 * O "Voltar" é um `<a href="/">` de verdade (abre num separador, copia-se).
 * Só o clique simples é nosso; Ctrl, o botão do meio e afins ficam para o
 * browser. Para onde o clique vai (`history.back()` ou `navegar("/")`) decide
 * o `App`, que é quem conhece o histórico.
 */
export function PaginaDaEmenta({
  escondida,
  aoVoltar,
}: {
  escondida: boolean;
  aoVoltar: () => void;
}): ReactElement {
  function aoClicar(evento: MouseEvent<HTMLAnchorElement>): void {
    if (!eCliqueSimples(evento)) return;
    evento.preventDefault();
    aoVoltar();
  }

  return (
    <main hidden={escondida} className="pt-cabecalho pb-8">
      <div className="mx-auto max-w-coluna px-4 pt-4">
        <a href="/" className={classesDeBotao("discreto")} onClick={aoClicar}>
          Voltar
        </a>
      </div>
      <Ementa visivel={!escondida} />
    </main>
  );
}
