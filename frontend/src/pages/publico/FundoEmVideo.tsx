import { useEffect, useRef, useState } from "react";
import type { ReactElement } from "react";

import urlDoVideo from "../../assets/fundo/fundo-720.mp4";

/**
 * O poster é de `public/`, referido por caminho e **não importado**, como os
 * logótipos: nenhuma imagem passa pelo Vite (Q-02). O vídeo é importado.
 */
const URL_DO_POSTER = "/fundo/fundo-720.webp";

/**
 * O fundo em vídeo das páginas públicas (R-05).
 *
 * Fica atrás de tudo (`fixed`, `z-index` negativo) e é decoração: `muted`,
 * `aria-hidden`, sem controlos. O véu bordô por cima é o que garante o
 * contraste do texto, seja qual for o frame que esteja a passar.
 *
 * **O vídeo não atrasa a página.** No primeiro render não há `src` nem
 * `autoplay`, e `preload="none"`: o browser pinta o `poster` (um `.webp` de
 * 1200 × 675) e não pede o `.mp4`. O `src` só entra depois do `load` da
 * janela, e só se `ativo` (sem movimento reduzido, sem poupança de dados, sem
 * pausa). O React monta o `App` muitas vezes depois do `load`, numa página em
 * cache ou num teste, por isso quem já viu `readyState === "complete"` começa
 * logo, em vez de esperar por um evento que não volta.
 *
 * Depois de ter `src`, pausar é `pause()` e retomar é `play()`: o ficheiro não
 * se pede outra vez, e o `src` fica.
 */
export function FundoEmVideo({ ativo }: { ativo: boolean }): ReactElement {
  const video = useRef<HTMLVideoElement>(null);
  const [carregou, setCarregou] = useState(() => document.readyState === "complete");
  // Latch: uma vez com `src`, fica com `src`, mesmo pausado.
  const [comSrc, setComSrc] = useState(false);

  // Escuta o `load` mesmo em pausa: quem retoma depois dele não o veria outra vez.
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

  // O padrão do React para ajustar estado a uma mudança de entrada: durante o render.
  if (ativo && carregou && !comSrc) setComSrc(true);

  useEffect(() => {
    const elemento = video.current;
    if (elemento === null || !comSrc) return;
    if (ativo) {
      // O `play()` é recusado quando o iOS está em poupança de energia: fica o
      // poster, e a rejeição é engolida de propósito (não há nada a mostrar).
      elemento.play().catch(() => undefined);
    } else {
      elemento.pause();
    }
  }, [ativo, comSrc]);

  return (
    <>
      <video
        ref={video}
        className="fundo-video"
        src={comSrc ? urlDoVideo : undefined}
        poster={URL_DO_POSTER}
        muted
        loop
        playsInline
        preload="none"
        aria-hidden="true"
      />
      <div className="fundo-video-veu" aria-hidden="true" />
    </>
  );
}
