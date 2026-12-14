import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { abrirAPaginaPublica } from "./apoio/cabecalho";

/**
 * R-05: o fundo em vídeo carrega depois da página, não toca a quem pede menos
 * movimento, e a pausa sobrevive a um reload.
 *
 * **Prova:** nenhum pedido de `.mp4` antes do `load`, e um depois; com
 * `prefers-reduced-motion: reduce` nenhum pedido e nenhum botão de pausa; e
 * depois de «Pausar o vídeo de fundo» e de recarregar, o botão diz «Retomar» e
 * continua sem pedido de `.mp4`.
 *
 * **Deixa passar:** o aspeto (véu, contraste), que é das capturas da R-05.
 *
 * **Sem backend.** `abrirAPaginaPublica` finge o que a página pede.
 */

/**
 * Conta os pedidos de `.mp4`. Tem de ser chamado antes do `goto`.
 *
 * Em desenvolvimento o Vite serve o `import` do ficheiro como um módulo JS, em
 * `….mp4?import`: esse pedido não é o vídeo (traz um `export default "/…mp4"`)
 * e acontece sempre, por isso não conta.
 */
function contarMp4(pagina: Page): { total: number; antesDoLoad: number | null } {
  const contador: { total: number; antesDoLoad: number | null } = { total: 0, antesDoLoad: null };
  // Os eventos do Playwright chegam pela ordem em que aconteceram: o que se
  // conta aqui é o que foi pedido **até** ao `load` da página.
  pagina.on("load", () => {
    contador.antesDoLoad ??= contador.total;
  });
  pagina.on("request", (pedido) => {
    const url = new URL(pedido.url());
    if (url.pathname.endsWith(".mp4") && !url.searchParams.has("import")) contador.total += 1;
  });
  return contador;
}

test.describe("o fundo em vídeo", () => {
  test("não pede o vídeo antes do `load`, e pede-o depois", async ({ page }) => {
    const pedidos = contarMp4(page);
    await abrirAPaginaPublica(page, undefined, "/");
    await page.waitForLoadState("load");
    expect(pedidos.antesDoLoad, "guarda: o `load` tem de ter sido visto").not.toBeNull();
    expect(pedidos.antesDoLoad, "o vídeo não pode ser pedido antes do `load`").toBe(0);

    await expect.poll(() => pedidos.total).toBeGreaterThan(0);
  });

  test("«Pausar» pára mesmo o vídeo, e o botão não tem aria-pressed", async ({ page }) => {
    await abrirAPaginaPublica(page, undefined, "/");
    const video = page.locator("video.fundo-video");
    // O vídeo tem de ter começado: sem isto, «paused» já seria verdade à partida.
    await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.paused)).toBe(false);

    const botao = page.getByRole("button", { name: "Pausar o vídeo de fundo" });
    await expect(botao).not.toHaveAttribute("aria-pressed");
    await botao.click();

    await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.paused)).toBe(true);
    await expect(
      page.getByRole("button", { name: "Retomar o vídeo de fundo" }),
    ).not.toHaveAttribute("aria-pressed");
  });

  test("a pausa sobrevive a um reload e não pede o vídeo", async ({ page }) => {
    await abrirAPaginaPublica(page, undefined, "/");
    await page.getByRole("button", { name: "Pausar o vídeo de fundo" }).click();
    await expect(page.getByRole("button", { name: "Retomar o vídeo de fundo" })).toBeVisible();

    const pedidos = contarMp4(page);
    await page.reload();
    await page.waitForLoadState("load");

    await expect(page.getByRole("button", { name: "Retomar o vídeo de fundo" })).toBeVisible();
    // Dá tempo ao que fosse pedido depois do `load`.
    await page.waitForTimeout(500);
    expect(pedidos.total).toBe(0);
  });

  test.describe("com movimento reduzido", () => {
    test.use({ reducedMotion: "reduce" });

    test("não pede o vídeo e não há botão de pausa", async ({ page }) => {
      const pedidos = contarMp4(page);
      await abrirAPaginaPublica(page, undefined, "/");
      await page.waitForLoadState("load");
      await page.waitForTimeout(500);

      expect(pedidos.total).toBe(0);
      await expect(page.getByRole("button", { name: /^(Pausar|Retomar)/ })).toHaveCount(0);
    });
  });
});
