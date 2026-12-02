import type { MouseEvent, ReactElement } from "react";

import { classesDeBotao } from "../../components/ui/Botao";
import { juntar } from "../../components/ui/juntar";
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
 * O "Voltar" alinha o **texto** com o do `<h1>` (Task 15, ronda 1 da ui-ux):
 * `-ml-2` puxa a caixa 8 px para fora da coluna e o `!px-2` troca o `px-6`
 * do botão por 8 px, por isso o texto começa a 1,5 px (a borda) do início da
 * coluna, que é onde começa o do `<h1>`. O `!` é preciso porque o
 * `classesDeBotao` junta por concatenação e o `px-6` vem depois do `px-2` no
 * CSS gerado; uma opção «compacta» no `classesDeBotao` só para este caso era
 * mais código para o mesmo resultado. A 360 px a caixa fica a 8 px da borda
 * e o anel de foco (2 + 2 px) a 4 px (`e2e/rota.spec.ts`).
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
        <a
          href="/"
          className={juntar(classesDeBotao("discreto"), "-ml-2 !px-2")}
          onClick={aoClicar}
        >
          Voltar
        </a>
      </div>
      <Ementa visivel={!escondida} />
    </main>
  );
}
