// @vitest-environment node
/**
 * F3-12 — o `srcset` das versões pequenas (ADR 0030).
 *
 * **Prova:** um nome do padrão da app (foto ou cartaz) dá as três versões, com
 * os descritores `w` certos e o caminho em `/media/`; qualquer outro nome não dá
 * `srcset` nenhum. É a fronteira que separa as imagens que têm versões das que
 * vieram do site antigo (F2-08), e um padrão mais largo do que o do backend
 * punha o browser a pedir ficheiros que nunca existiram.
 *
 * **Deixa passar:** se as versões existem mesmo no disco. Isso é o `onError` do
 * componente, que volta ao original.
 */
import { describe, expect, it } from "vitest";

import { LARGURAS_DAS_VERSOES, srcsetDe } from "./versoes";

const HEX = "0123456789abcdef0123456789abcdef";

describe("srcsetDe", () => {
  it("as larguras são 480, 640 e 960, por esta ordem", () => {
    expect(LARGURAS_DAS_VERSOES).toEqual([480, 640, 960]);
  });

  it("uma foto dá as três versões, em `/media/`", () => {
    expect(srcsetDe(`${HEX}.webp`)).toBe(
      `/media/${HEX}-480.webp 480w, /media/${HEX}-640.webp 640w, /media/${HEX}-960.webp 960w`,
    );
  });

  it("um cartaz dá as três versões, com o prefixo", () => {
    expect(srcsetDe(`cartaz-${HEX}.webp`)).toBe(
      `/media/cartaz-${HEX}-480.webp 480w, /media/cartaz-${HEX}-640.webp 640w, ` +
        `/media/cartaz-${HEX}-960.webp 960w`,
    );
  });

  it.each([
    ["um nome do site antigo", "fados.jpg"],
    ["a extensão em maiúsculas", `${HEX}.WEBP`],
    ["uma versão já", `${HEX}-480.webp`],
    ["um caminho", `x/${HEX}.webp`],
    ["vazio", ""],
    ["hexadecimais a mais", `${HEX}00.webp`],
    ["hexadecimais em maiúsculas", `${HEX.toUpperCase()}.webp`],
    ["outro prefixo", `foto-${HEX}.webp`],
  ])("%s não tem versões: %j", (_caso, nome) => {
    expect(srcsetDe(nome)).toBeUndefined();
  });
});
