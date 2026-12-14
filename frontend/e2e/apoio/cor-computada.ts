import { comporPorCima } from "./contraste-do-anel";
import type { Rgb, Rgba } from "./contraste-do-anel";

/**
 * Lê, em Node, uma cor computada: `rgb()`, `rgba()` ou `color(srgb r g b / a)`
 * (a forma de um `color-mix(in srgb, …)`, com os canais entre 0 e 1).
 * Lança com o que não conhece: «não consegui ler» nunca passa por «preto»
 * (regra 10).
 *
 * R-05: o cabeçalho e a barra dos chips são translúcidos (92 %) sobre o vídeo,
 * por isso o `contraste()` da `src/testes` (que só lê cores opacas) não os
 * lê. Mede-se contra o pior caso, o fotograma branco, com `sobreBranco`.
 */
export function lerCorComputada(texto: string): Rgba {
  const limpo = texto.trim().toLowerCase();
  const numero = "(-?\\d*\\.?\\d+)";
  const rgb = new RegExp(
    `^rgba?\\(\\s*${numero}[ ,]+${numero}[ ,]+${numero}(?:\\s*[,/]\\s*${numero})?\\s*\\)$`,
  ).exec(limpo);
  if (rgb?.[1] !== undefined && rgb[2] !== undefined && rgb[3] !== undefined) {
    return [
      Number(rgb[1]),
      Number(rgb[2]),
      Number(rgb[3]),
      rgb[4] === undefined ? 1 : Number(rgb[4]),
    ];
  }
  const srgb = new RegExp(
    `^color\\(\\s*srgb\\s+${numero}\\s+${numero}\\s+${numero}(?:\\s*/\\s*${numero})?\\s*\\)$`,
  ).exec(limpo);
  if (srgb?.[1] !== undefined && srgb[2] !== undefined && srgb[3] !== undefined) {
    return [
      Number(srgb[1]) * 255,
      Number(srgb[2]) * 255,
      Number(srgb[3]) * 255,
      srgb[4] === undefined ? 1 : Number(srgb[4]),
    ];
  }
  throw new Error(`não consegui ler a cor computada «${texto}»`);
}

export const BRANCO: Rgb = [255, 255, 255];

/** A cor computada, composta sobre um fotograma branco: o pior caso do vídeo por trás. */
export function sobreBranco(texto: string): Rgb {
  return comporPorCima(lerCorComputada(texto), BRANCO);
}
