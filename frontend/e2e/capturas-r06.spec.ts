import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import { SETE_FOTOS, TEXTOS_DA_GALERIA } from "../src/testes/galeria";
import { AGORA, TRES_EVENTOS } from "../src/testes/eventos";
import { INFO_COM_WIFI, fingirInfoFixo } from "./apoio/cabecalho";
import { guardar } from "./apoio/capturas";
import { fingirEmentaFixa } from "./apoio/ementa";
import { fingirEventosFixos, fingirOCartaz, tituloDosEventos } from "./apoio/eventos";
import { fingirAGaleria, seccaoDaGaleria } from "./apoio/galeria";
import { esperarAnimacoes } from "./apoio/gestao-ecras";
import { infoCompleta } from "../src/testes/visita-nos";
import { seccaoDaVisita } from "./apoio/visita-nos";

// P-01, Menu (Tomás 2026-11-30): o texto visível diz «menu» e o endereço é `/menu`; os nomes internos ficam.

/**
 * R-06 (ADR 0033): as capturas da galeria com três fotos, do Visita-nos com
 * os cartões da mesma altura e da inicial sem botão de pausa.
 *
 * Escrevem em `test-results/capturas/R-06-<nome>.png`, como as do R-04. As que
 * vão para o PR copiam-se à mão para `docs/ecras/capturas/R-06/<nome>.png`, sem
 * o prefixo.
 *
 * Os pedidos de `.mp4` abortam-se: o vídeo não chega e fica o poster, que é
 * determinístico (um vídeo a mexer daria uma imagem diferente a cada corrida).
 *
 * Em português de Portugal (`locale` e `--lang`, só no Chromium inteiro): ver o
 * `capturas-r02.spec.ts`.
 */

test.use({ locale: "pt-PT", channel: "chromium", launchOptions: { args: ["--lang=pt-PT"] } });

const tirar = (page: Page, nome: string) =>
  guardar(`R-06-${nome}`, (c) => page.screenshot({ path: c }));

test.beforeEach(async ({ page }) => {
  await page.route("**/*.mp4", (rota) => rota.abort());
  await page.clock.setFixedTime(AGORA);
  await fingirInfoFixo(page, INFO_COM_WIFI);
  await fingirEmentaFixa(page);
  await fingirEventosFixos(page, TRES_EVENTOS);
  await fingirOCartaz(page, { tipo: "chega" });
  await fingirAGaleria(page, SETE_FOTOS);
});

/** Põe o título da secção logo abaixo do cabeçalho fixo, para a captura não o apanhar por cima. */
async function descerAte(secao: Locator): Promise<void> {
  await secao.evaluate((el) =>
    window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 130),
  );
}

async function abrirInicial(page: Page): Promise<void> {
  await page.goto("/");
  await expect(tituloDosEventos(page)).toBeVisible();
  await expect(seccaoDaGaleria(page)).toBeVisible();
  await esperarAnimacoes(page);
}

test("390 × 844: a inicial, sem botão de pausa", async ({ page }) => {
  await abrirInicial(page);
  await tirar(page, "390-inicial");
});

test.describe("1440 × 900", () => {
  test.use({
    viewport: { width: 1440, height: 900 },
    isMobile: false,
    hasTouch: false,
  });

  test("a galeria, com três fotos à vista", async ({ page }) => {
    await abrirInicial(page);
    const seccao = seccaoDaGaleria(page);
    await descerAte(seccao);
    await expect(
      seccao.getByRole("button", { name: TEXTOS_DA_GALERIA.fotoSeguinte }),
    ).toBeVisible();
    await esperarAnimacoes(page);
    await tirar(page, "1440-galeria");
  });

  test("o Visita-nos, com os dois cartões da mesma altura", async ({ page }) => {
    await fingirInfoFixo(page, infoCompleta());
    await abrirInicial(page);
    const seccao = seccaoDaVisita(page);
    await descerAte(seccao);
    await expect(seccao).toBeVisible();
    await esperarAnimacoes(page);
    await tirar(page, "1440-visita-nos");
  });
});
