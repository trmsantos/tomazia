import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { SETE_FOTOS, TEXTOS_DA_GALERIA } from "../src/testes/galeria";
import { AGORA, TRES_EVENTOS } from "../src/testes/eventos";
import { INFO_COM_WIFI, fingirInfoFixo } from "./apoio/cabecalho";
import { guardar } from "./apoio/capturas";
import { chips, fingirEmentaFixa } from "./apoio/ementa";
import { fingirEventosFixos, fingirOCartaz, tituloDosEventos } from "./apoio/eventos";
import { fingirAGaleria, seccaoDaGaleria } from "./apoio/galeria";
import { esperarAnimacoes } from "./apoio/gestao-ecras";

// P-01, Menu (Tomás 2026-11-30): o texto visível diz «menu» e o endereço é `/menu`; os nomes internos ficam.

/**
 * R-05 (ADR 0032): as capturas do fundo com vídeo e da coluna de 1140 px, a
 * 390 × 844 e a 1440 × 900.
 *
 * Escrevem em `test-results/capturas/R-05-<nome>.png`, como as do R-04. As que
 * vão para o PR copiam-se à mão para `docs/ecras/capturas/R-05/<nome>.png`, sem
 * o prefixo.
 *
 * Os pedidos de `.mp4` abortam-se: o vídeo não chega e fica o poster, que é
 * determinístico (um vídeo a mexer daria uma imagem diferente a cada corrida),
 * e sem movimento reduzido o cabeçalho mostra o botão «Pausar», que é o que o
 * visitante vê. A captura «pausado» pede a pausa guardada no `localStorage`,
 * que é o caminho de quem carregou no botão.
 *
 * Em português de Portugal (`locale` e `--lang`, só no Chromium inteiro): ver o
 * `capturas-r02.spec.ts`.
 */

test.use({ locale: "pt-PT", channel: "chromium", launchOptions: { args: ["--lang=pt-PT"] } });

const tirar = (page: Page, nome: string) =>
  guardar(`R-05-${nome}`, (c) => page.screenshot({ path: c }));

test.beforeEach(async ({ page }) => {
  await page.route("**/*.mp4", (rota) => rota.abort());
  await page.clock.setFixedTime(AGORA);
  await fingirInfoFixo(page, INFO_COM_WIFI);
  await fingirEmentaFixa(page);
  await fingirEventosFixos(page, TRES_EVENTOS);
  await fingirOCartaz(page, { tipo: "chega" });
  await fingirAGaleria(page, SETE_FOTOS);
});

async function abrirInicial(page: Page): Promise<void> {
  await page.goto("/");
  await expect(tituloDosEventos(page)).toBeVisible();
  await expect(seccaoDaGaleria(page)).toBeVisible();
  await esperarAnimacoes(page);
}

async function abrirMenu(page: Page): Promise<void> {
  await page.goto("/menu");
  await expect(chips(page).first()).toBeVisible();
  await esperarAnimacoes(page);
}

test.describe("390 × 844, o poster (o vídeo não chega)", () => {
  test("a inicial", async ({ page }) => {
    await abrirInicial(page);
    await expect(
      page.getByRole("button", { name: "Pausar o vídeo de fundo" }),
      "guarda: o botão de pausa tem de aparecer",
    ).toBeVisible();
    await tirar(page, "390-inicial");
  });

  test("o menu", async ({ page }) => {
    await abrirMenu(page);
    await tirar(page, "390-menu");
  });
});

test.describe("390 × 844, o fundo pausado", () => {
  test("a inicial, com o botão de pausa carregado", async ({ page }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem("tomazia.fundo.pausado", "1");
    });
    await abrirInicial(page);
    await expect(
      page.getByRole("button", { name: "Retomar o vídeo de fundo" }),
      "guarda: o fundo tem de estar pausado",
    ).toBeVisible();
    await expect(page.locator("video"), "guarda: pausado, o vídeo não tem src").not.toHaveAttribute(
      "src",
      /.+/,
    );
    await tirar(page, "390-inicial-pausado");
  });
});

test.describe("1440 × 900, o poster (o vídeo não chega)", () => {
  test.use({
    viewport: { width: 1440, height: 900 },
    isMobile: false,
    hasTouch: false,
  });

  test("a inicial", async ({ page }) => {
    await abrirInicial(page);
    await expect(
      page.getByRole("button", { name: "Pausar o vídeo de fundo" }),
      "guarda: o botão de pausa tem de aparecer",
    ).toBeVisible();
    await tirar(page, "1440-inicial");
  });

  test("a galeria, com as setas junto à foto", async ({ page }) => {
    await abrirInicial(page);
    const seccao = seccaoDaGaleria(page);
    await seccao.scrollIntoViewIfNeeded();
    await expect(
      seccao.getByRole("button", { name: TEXTOS_DA_GALERIA.fotoSeguinte }),
    ).toBeVisible();
    await esperarAnimacoes(page);
    await tirar(page, "1440-galeria");
  });

  test("o menu", async ({ page }) => {
    await abrirMenu(page);
    await tirar(page, "1440-menu");
  });
});
