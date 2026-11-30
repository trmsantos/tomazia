import type { MouseEvent, ReactElement } from "react";

import { classesDeBotao } from "../../components/ui/Botao";
import { eCliqueSimples } from "../../lib/rota";
import { Ementa } from "./Ementa";

/**
 * A página `/menu` (P-01, ADR 0025): o "Voltar" por cima do `<h1>` e a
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
 *
 * O `-ml-3` (Task 15, ui-ux sugestão 1, Tomás 2026-11-30) puxa a caixa 12 px
 * para a esquerda e aproxima o texto do início do `<h1>`. Não mais do que
 * isso: a 360 px a caixa começa 4 px dentro do ecrã, e o anel de foco
 * (espessura + afastamento) tem de caber aí (`e2e/rota.spec.ts`).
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
        <a href="/" className={`${classesDeBotao("discreto")} -ml-3`} onClick={aoClicar}>
          Voltar
        </a>
      </div>
      <Ementa visivel={!escondida} />
    </main>
  );
}
