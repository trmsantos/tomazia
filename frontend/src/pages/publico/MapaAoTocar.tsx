import { useEffect, useRef, useState } from "react";
import type { ReactElement } from "react";

import { Botao } from "../../components/ui/Botao";
import { TEXTOS } from "./textos-do-visita-nos";

export const TITULO_DO_MAPA = TEXTOS.tituloDoMapa;

/** Sem `allow-top-navigation`: o mapa não pode levar a página para outro sítio. */
export const SANDBOX_DO_MAPA =
  "allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox";

/**
 * O mapa do Google que só carrega ao tocar (P-05, `docs/ecras/P-05.md`,
 * ADR 0026). Antes do toque não há `<iframe>` nem pedido ao Google; a escolha
 * não se guarda em lado nenhum, por isso ao montar de novo volta a caixa.
 *
 * `endereco` é o que `enderecoDoMapa` devolveu: este componente não valida.
 * Vai sempre como propriedade JSX, nunca como HTML.
 *
 * Depois do toque o `<iframe>` vai dentro de um invólucro que mostra o anel de
 * foco. No Chromium o `<iframe>` nunca casa com `:focus-visible`, nem o pai com
 * `:focus-within`, no documento pai; por isso o invólucro segue o `blur`/`focus`
 * da janela e o `focusin` do documento, e compara `document.activeElement` com o `<iframe>` (`docs/ecras/P-05.md`, 1.4).
 */
export function MapaAoTocar({ endereco }: { endereco: string }): ReactElement {
  const [mostrado, setMostrado] = useState(false);
  const [focado, setFocado] = useState(false);
  const ref = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    if (!mostrado) return undefined;
    const iframe = ref.current;
    const medir = (): void => {
      setFocado(document.activeElement === iframe);
    };
    // O foco do `<iframe>` não dispara `focus` nele: vê-se pela janela, que
    // perde o foco quando ele passa para dentro, e pelo `activeElement`.
    window.addEventListener("blur", medir);
    window.addEventListener("focus", medir);
    document.addEventListener("focusin", medir);
    iframe?.focus();
    medir();
    return () => {
      window.removeEventListener("blur", medir);
      window.removeEventListener("focus", medir);
      document.removeEventListener("focusin", medir);
    };
  }, [mostrado]);

  if (!mostrado) {
    return (
      <div className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-3 rounded-cartao border border-fio-interno p-4 text-center">
        <p className="text-nota text-texto-suave">{TEXTOS.notaDoMapa}</p>
        <Botao
          variante="secundario"
          onClick={() => {
            setMostrado(true);
          }}
        >
          {TEXTOS.mostrarOMapa}
        </Botao>
      </div>
    );
  }

  return (
    <div className={`rounded-cartao${focado ? " outline outline-foco outline-offset-foco" : ""}`}>
      <iframe
        ref={ref}
        src={endereco}
        title={TITULO_DO_MAPA}
        referrerPolicy="no-referrer"
        sandbox={SANDBOX_DO_MAPA}
        className="block aspect-[4/3] w-full rounded-cartao border-0"
      />
    </div>
  );
}
