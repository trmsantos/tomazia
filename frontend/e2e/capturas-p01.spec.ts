import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { semanaDeTeste } from "../src/testes/gestao";
import { TRES_EVENTOS } from "../src/testes/eventos";
import { SETE_FOTOS } from "../src/testes/galeria";
import { LINHAS_DO_MOMENTO, infoCompleta } from "../src/testes/visita-nos";
import { cabecalho, fingirOInfo, ligacaoDeSalto } from "./apoio/cabecalho";
import { capturarComAnel, guardar } from "./apoio/capturas";
import { TEXTOS_DA_EMENTA } from "../src/testes/ementa";
import { campoDePesquisa, cartoes, fingirEmentaFixa, lupa } from "./apoio/ementa";
import { fingirEventosFixos, fingirOCartaz } from "./apoio/eventos";
import { fingirAGaleria, fingirOMedia } from "./apoio/galeria";

// P-01, Menu (Tomás 2026-11-30): o texto visível diz «menu» e o endereço é `/menu`; os nomes internos ficam.

/**
 * P-01, Task 14 — as capturas da inicial e da ementa à parte.
 *
 * Escrevem em `test-results/capturas/P-01-<nome>.png`; as que vão para o PR
 * copiam-se à mão para `docs/ecras/capturas/P-01/<nome>.png`, sem o prefixo.
 * Mesmo molde do `capturas-r02.spec.ts` (Chromium inteiro e `--lang=pt-PT`).
 */

const TERCA_23H00 = new Date("2026-11-03T23:00:00Z");
const QUINTA_21H00 = new Date("2026-11-05T21:00:00Z");

test.use({ locale: "pt-PT", channel: "chromium", launchOptions: { args: ["--lang=pt-PT"] } });

async function abrir(
  pagina: Page,
  caminho: "/" | "/menu",
  relogio: Date = TERCA_23H00,
  horario?: ReturnType<typeof semanaDeTeste>,
  vazia = false,
): Promise<void> {
  await pagina.clock.setFixedTime(relogio);
  await fingirOMedia(pagina);
  await fingirOCartaz(pagina, { tipo: "chega" });
  await fingirEmentaFixa(pagina, vazia ? { categorias: [] } : undefined);
  await fingirEventosFixos(pagina, TRES_EVENTOS);
  await fingirAGaleria(pagina, SETE_FOTOS);
  await fingirOInfo(pagina, () => ({
    tipo: "info",
    corpo: horario ? { ...infoCompleta(), horario } : infoCompleta(),
  }));
  const resposta = await pagina.goto(caminho);
  expect(resposta?.status(), `não consegui abrir «${caminho}»`).toBe(200);
  await expect(cabecalho(pagina)).toBeVisible();
  if (caminho === "/") {
    await expect(pagina.locator("#ver-a-ementa")).toBeVisible();
    await expect(pagina.locator(".min-h-capsula > p")).toHaveCount(1);
  } else {
    await expect(pagina.getByRole("heading", { name: "Menu", level: 1 })).toBeVisible();
    if (vazia) {
      await expect(pagina.getByText(TEXTOS_DA_EMENTA.vaziaTitulo)).toBeVisible();
    } else {
      await expect(cartoes(pagina).first()).toBeVisible();
    }
  }
  await pagina.waitForLoadState("networkidle");
}

test.describe("390 × 844", () => {
  test("inicial: topo, página e foco", async ({ page }) => {
    await abrir(page, "/");
    await expect(page.getByText("Aberto até às 02:00").first()).toBeVisible();
    await guardar("P-01-390-inicial-topo", (c) => page.screenshot({ path: c }));
    await guardar("P-01-390-inicial-pagina", (c) => page.screenshot({ path: c, fullPage: true }));
    await capturarComAnel(page, page.locator("#ver-a-ementa"), "P-01-390-ver-a-ementa-foco");
  });

  test("inicial: cápsula em duas linhas", async ({ page }) => {
    await abrir(page, "/", QUINTA_21H00, semanaDeTeste({ quinta: [["17:00", "20:00"]] }));
    await expect(page.locator(".min-h-capsula > p")).toHaveText(
      LINHAS_DO_MOMENTO.fechadoAbreNaProximaQuinta,
    );
    await guardar("P-01-390-inicial-capsula-2-linhas", (c) => page.screenshot({ path: c }));
  });

  test("inicial: ligação de salto com foco", async ({ page }) => {
    await abrir(page, "/");
    await capturarComAnel(page, ligacaoDeSalto(page), "P-01-390-salto-foco-inicial");
  });

  test("ementa: topo, «Voltar» com foco e pesquisa", async ({ page }) => {
    await abrir(page, "/menu");
    await guardar("P-01-390-ementa-topo", (c) => page.screenshot({ path: c }));
    await capturarComAnel(
      page,
      page.getByRole("link", { name: "Voltar" }),
      "P-01-390-ementa-voltar-foco",
    );
    await lupa(page).click();
    await campoDePesquisa(page).fill("gin");
    await expect(cartoes(page)).not.toHaveCount(0);
    await expect(page.getByRole("status")).toHaveText(/produtos? encontrados?\./);
    await guardar("P-01-390-ementa-pesquisa", (c) => page.screenshot({ path: c }));
  });

  // Ronda 1 da Task 15: a frase do vazio mudou («Ainda não há produtos no menu.»).
  test("ementa: vazia", async ({ page }) => {
    await abrir(page, "/menu", TERCA_23H00, undefined, true);
    await guardar("P-01-390-ementa-vazia", (c) => page.screenshot({ path: c }));
  });

  test("ementa: pesquisa sem resultados, com o rodapé no fundo", async ({ page }) => {
    await abrir(page, "/menu");
    await lupa(page).click();
    await campoDePesquisa(page).fill("xkcd");
    await expect(cartoes(page)).toHaveCount(0);
    await expect(page.getByRole("status")).not.toHaveText("", { timeout: 2000 });
    await guardar("P-01-390-ementa-sem-resultados", (c) => page.screenshot({ path: c }));
  });
});

test.describe("1024 × 768", () => {
  test.use({ viewport: { width: 1024, height: 768 }, isMobile: false, hasTouch: false });

  test("inicial", async ({ page }) => {
    await abrir(page, "/");
    await guardar("P-01-1024-inicial-topo", (c) => page.screenshot({ path: c }));
    await guardar("P-01-1024-inicial-pagina", (c) => page.screenshot({ path: c, fullPage: true }));
  });

  test("ementa", async ({ page }) => {
    await abrir(page, "/menu");
    await guardar("P-01-1024-ementa-topo", (c) => page.screenshot({ path: c }));
  });
});
