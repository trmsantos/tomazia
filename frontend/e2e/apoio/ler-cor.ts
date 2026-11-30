import type { Page } from "@playwright/test";

/**
 * Ler uma cor computada como sRGB de 8 bits, dentro do browser (R-03, vaga final, I1).
 *
 * O `getComputedStyle` não devolve sempre `rgb(…)`: um `color-mix(in srgb, …)`
 * chega como `color(srgb 0.549 0.2 0.3)`, com os canais entre 0 e 1. Uma regex
 * que lê "os três primeiros números" e os divide por 255 trata esse 0,549 como se
 * fosse 0,549/255 — quase preto — e o contraste sai com um valor qualquer que
 * não depende da cor (o teste do esqueleto do destaque dava sempre ≈ 1,72).
 *
 * Aqui a cor passa por um `<canvas>` de 1 × 1, que converte qualquer forma que o
 * browser escreva (`rgb()`, `color(srgb …)`, `oklab()`) e devolve os bytes
 * pintados. O alfa vem de 0 a 1. Uma cor que o canvas recusa **lança**: "não
 * consegui ler" nunca pode passar por "preto" (regra 10).
 *
 * Vive num sítio só e é instalado como o `apoio/pintura.ts`: `addInitScript`,
 * antes do `goto`, para sobreviver às navegações. Assim o `medirParagem` de
 * `gestao-alvos-e-foco.spec.ts` (que corre por `page.evaluate` e não pode
 * importar nada) e o teste do esqueleto do Início usam a mesma leitura.
 */

declare global {
  interface Window {
    __lerCor: (cor: string) => [number, number, number, number];
  }
}

export async function instalarLeitorDeCores(pagina: Page): Promise<void> {
  await pagina.addInitScript(() => {
    const tela = document.createElement("canvas");
    tela.width = 1;
    tela.height = 1;
    const contexto = tela.getContext("2d", { willReadFrequently: true });
    window.__lerCor = (cor: string): [number, number, number, number] => {
      if (contexto === null) throw new Error("não consegui abrir o canvas para ler cores");
      // Duas sentinelas: se a cor for recusada, o fillStyle fica na anterior, e com
      // duas sentinelas diferentes a recusa não se confunde com uma cor igual a uma.
      contexto.fillStyle = "#010203";
      contexto.fillStyle = cor;
      const a = contexto.fillStyle;
      contexto.fillStyle = "#040506";
      contexto.fillStyle = cor;
      const b = contexto.fillStyle;
      if (a !== b) throw new Error(`não consegui ler a cor «${cor}»`);
      contexto.clearRect(0, 0, 1, 1);
      contexto.fillRect(0, 0, 1, 1);
      const d = contexto.getImageData(0, 0, 1, 1).data;
      return [d[0] ?? 0, d[1] ?? 0, d[2] ?? 0, (d[3] ?? 0) / 255];
    };
  });
}
