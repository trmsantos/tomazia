import { useEffect, useRef, useState } from "react";
import type { ReactElement } from "react";

import { Botao } from "../../components/ui/Botao";
import { TEXTOS } from "./textos-do-visita-nos";

/**
 * O mapa do Google que só carrega ao tocar (P-05, `docs/ecras/P-05.md`,
 * ADR 0026). Antes do toque não há `<iframe>` nem pedido ao Google; a escolha
 * não se guarda em lado nenhum, por isso ao montar de novo volta a caixa.
 *
 * `endereco` é o que `enderecoDoMapa` devolveu: este componente não valida.
 * Vai sempre como propriedade JSX, nunca como HTML.
 */
export const TITULO_DO_MAPA = TEXTOS.tituloDoMapa;

/** Sem `allow-top-navigation`: o mapa não pode levar a página para outro sítio. */
export const SANDBOX_DO_MAPA =
  "allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox";

export function MapaAoTocar({ endereco }: { endereco: string }): ReactElement {
  const [mostrado, setMostrado] = useState(false);
  const ref = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    if (mostrado) ref.current?.focus();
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
    <iframe
      ref={ref}
      src={endereco}
      title={TITULO_DO_MAPA}
      referrerPolicy="no-referrer"
      sandbox={SANDBOX_DO_MAPA}
      className="aspect-[4/3] w-full rounded-cartao border-0"
    />
  );
}
