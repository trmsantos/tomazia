import { useEffect, useRef, useState } from "react";
import type { ReactElement } from "react";

import urlDoVideo from "../../assets/fundo/fundo-5s.mp4";

/**
 * O poster é de `public/`, referido por caminho e **não importado**, como os
 * logótipos: nenhuma imagem passa pelo Vite (Q-02). O vídeo é importado.
 */
const URL_DO_POSTER = "/fundo/fundo-720.webp";

/**
 * O fundo em vídeo das páginas públicas (R-05, R-06).
 *
 * Fica atrás de tudo (`fixed`, `z-index` negativo) e é decoração: `muted`,
 * `aria-hidden`, sem controlos. O véu bordô por cima é o que garante o
 * contraste do texto, seja qual for o frame que esteja a passar.
 *
 * **Dura 5 s, toca uma vez e pára no último fotograma** (sem `loop`): é a
 * exceção dos 5 segundos da WCAG 2.2.2, por isso não há botão de pausa.
 *
 * **O vídeo não atrasa a página.** No primeiro render não há `src` nem
 * `autoplay`, e `preload="none"`: o browser pinta o `poster` (um `.webp` de
 * 1200 × 675) e não pede o `.mp4`. O `src` só entra depois do `load` da
 * janela, e só se `ativo` (sem movimento reduzido nem poupança de dados). O
 * React monta o `App` muitas vezes depois do `load`, numa página em cache ou
 * num teste, por isso quem já viu `readyState === "complete"` começa logo, em
 * vez de esperar por um evento que não volta.
 */
export function FundoEmVideo({ ativo }: { ativo: boolean }): ReactElement {
  const video = useRef<HTMLVideoElement>(null);
  const [carregou, setCarregou] = useState(() => document.readyState === "complete");
  const comSrc = ativo && carregou;

  // Escuta o `load` da janela, se ainda não passou.
  useEffect(() => {
    if (carregou) return;
    function aoCarregar(): void {
      setCarregou(true);
    }
    window.addEventListener("load", aoCarregar, { once: true });
    return () => {
      window.removeEventListener("load", aoCarregar);
    };
  }, [carregou]);

  useEffect(() => {
    if (!comSrc) return;
    // O `play()` é recusado quando o iOS está em poupança de energia: fica o
    // poster, e a rejeição é engolida de propósito (não há nada a mostrar).
    video.current?.play().catch(() => undefined);
  }, [comSrc]);

  return (
    <>
      <video
        ref={video}
        className="fundo-video"
        src={comSrc ? urlDoVideo : undefined}
        poster={URL_DO_POSTER}
        muted
        playsInline
        preload="none"
        aria-hidden="true"
      />
      <div className="fundo-video-veu" aria-hidden="true" />
    </>
  );
}
