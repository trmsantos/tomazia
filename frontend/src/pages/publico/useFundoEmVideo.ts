import { useCallback, useState } from "react";

import { guardarPausa, lerPausa, videoPodeTocar } from "../../lib/fundo/fundo";

/**
 * O estado do fundo em vídeo (R-05): se pode tocar e se está em pausa.
 *
 * `podeTocar` lê-se uma só vez, ao montar: movimento reduzido e poupança de
 * dados não mudam a meio de uma visita. Sem `podeTocar` não há vídeo nem
 * botão de pausa. A pausa vem do `localStorage` e guarda-se lá, mas o estado
 * em memória é o que manda: se o armazenamento falhar, o botão pausa na mesma.
 */
export function useFundoEmVideo(): {
  podeTocar: boolean;
  pausado: boolean;
  alternarPausa: () => void;
} {
  const [podeTocar] = useState(() => videoPodeTocar(window));
  const [pausado, setPausado] = useState(lerPausa);

  const alternarPausa = useCallback(() => {
    setPausado((anterior) => {
      guardarPausa(!anterior);
      return !anterior;
    });
  }, []);

  return { podeTocar, pausado, alternarPausa };
}
