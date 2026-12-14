import { useState } from "react";

import { videoPodeTocar } from "../../lib/fundo/fundo";

/**
 * O estado do fundo em vídeo (R-05, R-06): se pode tocar.
 *
 * `podeTocar` lê-se uma só vez, ao montar: movimento reduzido e poupança de
 * dados não mudam a meio de uma visita. Não há pausa: o vídeo dura 5 s e pára
 * sozinho no último fotograma.
 */
export function useFundoEmVideo(): { podeTocar: boolean } {
  const [podeTocar] = useState(() => videoPodeTocar(window));
  return { podeTocar };
}
