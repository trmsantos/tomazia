import type { ReactElement } from "react";

import { CartaoDeCima } from "./CartaoDeCima";
import { Eventos } from "./Eventos";
import { Galeria } from "./Galeria";
import { VisitaNos } from "./VisitaNos";
import type { EstadoDaSeccao } from "./VisitaNos";

/** O destino do salto na inicial. Só este `<main>` o tem: a ementa não. */
export const ID_DO_CONTEUDO_DA_INICIAL = "conteudo";

/**
 * A página `/` (P-01, ADR 0025): o cartão de cima com "Ver a ementa", os
 * eventos, a galeria e o Visita-nos. Sem a ementa, que é outra página.
 *
 * O `<main>` já desconta o cabeçalho (`pt-cabecalho`): nenhuma secção o volta
 * a fazer. Os eventos podem não existir, a galeria nunca desaparece e o
 * Visita-nos só existe com o que mostrar. Escondida (`hidden`), fica no DOM
 * para o "Voltar" não pedir tudo outra vez nem mudar a altura da página.
 */
export function PaginaInicial({
  escondida,
  info,
  aoTentarOutraVez,
}: {
  escondida: boolean;
  info: EstadoDaSeccao;
  aoTentarOutraVez: () => Promise<void>;
}): ReactElement {
  return (
    <main id={ID_DO_CONTEUDO_DA_INICIAL} hidden={escondida} className="pt-cabecalho pb-8">
      <CartaoDeCima info={info} />
      <Eventos />
      <Galeria />
      <VisitaNos info={info} aoTentarOutraVez={aoTentarOutraVez} />
    </main>
  );
}
