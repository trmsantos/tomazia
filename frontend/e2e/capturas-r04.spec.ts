import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import { SETE_FOTOS } from "../src/testes/galeria";
import { AGORA, TRES_EVENTOS } from "../src/testes/eventos";
import { TEXTOS_DO_WIFI as TW } from "../src/testes/cabecalho";
import { TEXTOS_DA_GESTAO as TG } from "../src/testes/gestao";
import { INFO_COM_WIFI, fingirInfoFixo } from "./apoio/cabecalho";
import { guardar, capturarComAnel } from "./apoio/capturas";
import { chips, fingirEmentaFixa } from "./apoio/ementa";
import { fingirEventosFixos, fingirOCartaz, tituloDosEventos } from "./apoio/eventos";
import { fingirAGaleria, seccaoDaGaleria } from "./apoio/galeria";
import { ecraChamado, esperarAnimacoes } from "./apoio/gestao-ecras";

// P-01, Menu (Tomás 2026-11-30): o texto visível diz «menu» e o endereço é `/menu`; os nomes internos ficam.

/**
 * R-04 (ADR 0031): as capturas do logótipo que volta ao início, a 390 × 844 e a
 * 1024 × 768.
 *
 * Escrevem em `test-results/capturas/R-04-<nome>.png`, como as do R-03. As que
 * vão para o PR copiam-se à mão para `docs/ecras/capturas/R-04/<nome>.png`, sem
 * o prefixo. As «-anel» têm o logótipo focado por teclado, para se ver o anel
 * inteiro (`capturarComAnel`).
 *
 * Em português de Portugal (`locale` e `--lang`, só no Chromium inteiro): ver o
 * `capturas-r02.spec.ts`.
 */

test.use({ locale: "pt-PT", channel: "chromium", launchOptions: { args: ["--lang=pt-PT"] } });

const tirar = (page: Page, nome: string) =>
  guardar(`R-04-${nome}`, (c) => page.screenshot({ path: c }));

function logotipoDoPublico(page: Page): Locator {
  return page.locator("header").getByRole("link", { name: TW.paginaInicial, exact: true });
}

function logotipoDaGestao(page: Page): Locator {
  return page.getByRole("link", { name: TG.inicioDaGestao, exact: true }).filter({ visible: true });
}

test.describe("390 × 844, o público", () => {
  test.beforeEach(async ({ page }) => {
    await page.clock.setFixedTime(AGORA);
    await fingirInfoFixo(page, INFO_COM_WIFI);
    await fingirEmentaFixa(page);
    await fingirEventosFixos(page, TRES_EVENTOS);
    await fingirOCartaz(page, { tipo: "chega" });
    await fingirAGaleria(page, SETE_FOTOS);
  });

  test("a inicial, com e sem o anel no logótipo", async ({ page }) => {
    await page.goto("/");
    await expect(tituloDosEventos(page)).toBeVisible();
    await expect(seccaoDaGaleria(page)).toBeVisible();
    await esperarAnimacoes(page);
    await tirar(page, "390-inicial");
    await capturarComAnel(page, logotipoDoPublico(page), "R-04-390-inicial-anel");
  });

  test("o menu, com o anel no logótipo", async ({ page }) => {
    await page.goto("/menu");
    await expect(chips(page).first()).toBeVisible();
    await esperarAnimacoes(page);
    await capturarComAnel(page, logotipoDoPublico(page), "R-04-390-menu-anel");
  });
});

test.describe("390 × 844, a gestão", () => {
  test("Eventos, com e sem o anel no logótipo", async ({ page }) => {
    await ecraChamado("Eventos").abrir(page);
    await esperarAnimacoes(page);
    await tirar(page, "390-gestao");
    await capturarComAnel(page, logotipoDaGestao(page), "R-04-390-gestao-anel");
  });
});

test.describe("1024 × 768, a gestão", () => {
  test.use({ viewport: { width: 1024, height: 768 }, isMobile: false, hasTouch: false });

  test("Eventos, com o logótipo na coluna, com e sem o anel", async ({ page }) => {
    await ecraChamado("Eventos").abrir(page);
    await esperarAnimacoes(page);
    await tirar(page, "1024-gestao");
    await capturarComAnel(page, logotipoDaGestao(page), "R-04-1024-gestao-anel");
  });

  test("Início", async ({ page }) => {
    await ecraChamado("Início com fotos").abrir(page);
    await tirar(page, "1024-inicio");
  });
});
