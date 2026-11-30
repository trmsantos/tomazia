import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { TEXTOS as TD } from "../src/pages/gestao/definicoes/textos";
import { TEXTOS as TE } from "../src/pages/gestao/eventos/textos";
import { TEXTOS as TF } from "../src/pages/gestao/galeria/textos";
import { TEXTOS_DA_EMENTA_GESTAO as TM } from "../src/testes/gestao";
import { guardar } from "./apoio/capturas";
import { ECRAS, FOLHAS, ecraChamado, esperarAnimacoes } from "./apoio/gestao-ecras";

// P-01, Menu (Tomás 2026-11-30): o texto visível diz «menu» e o endereço é `/menu`; os nomes internos ficam.

/**
 * R-03, Tarefa 11 — as capturas da gestão no estilo B (390 × 844 e 1024 × 768).
 *
 * Escrevem em `test-results/capturas/R-03-<nome>.png`, como as do R-02, e não
 * em `docs/`. As que vão para o PR copiam-se à mão para
 * `docs/ecras/capturas/R-03/<nome>.png`, sem o prefixo.
 *
 * Em português de Portugal (`locale` e `--lang`, só no Chromium inteiro): ver o
 * `capturas-r02.spec.ts`. Chegam-se aos ecrãs e às Folhas pelo catálogo da
 * Tarefa 9, com os mesmos dados falsos.
 */

test.use({ locale: "pt-PT", channel: "chromium", launchOptions: { args: ["--lang=pt-PT"] } });

async function ecra(page: Page, nome: string): Promise<void> {
  await ecraChamado(nome).abrir(page);
}

async function folha(page: Page, nome: string): Promise<void> {
  const f = FOLHAS.find((x) => x.nome === nome);
  if (f === undefined) throw new Error(`não há Folha «${nome}» no catálogo`);
  await ecra(page, f.ecra);
  await f.abrir(page);
  await esperarAnimacoes(page);
}

const tirar = (page: Page, nome: string) =>
  guardar(`R-03-${nome}`, (c) => page.screenshot({ path: c }));

/**
 * R-03, vaga final (C2): a fila deixa os botões inertes uns 700 ms depois de
 * chegar (`aria-disabled`, com o esbatido do desativado), para um toque que já
 * vinha a caminho não aprovar a foto errada. Captura-se depois disso, com o
 * "Aprovar" como o dono o vê quando pode tocar.
 */
async function filaPronta(page: Page): Promise<void> {
  await expect(page.getByRole("button", { name: TF.aprovar })).not.toHaveAttribute(
    "aria-disabled",
    "true",
  );
  await esperarAnimacoes(page);
}

/**
 * R-03, vaga final (C3): sem foco na captura. O anel do último campo
 * preenchido saía na imagem e não é o estado de quem só olha para a Folha.
 */
async function semFoco(page: Page): Promise<void> {
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  });
}

test.describe("390 × 844", () => {
  test("a abrir (esqueleto da moldura)", async ({ page }) => {
    await page.route("**/api/auth/eu", async () => {
      await new Promise<void>(() => undefined);
    });
    await page.goto("/gestao/ementa");
    await expect(page.locator("main[aria-busy='true']")).toBeVisible();
    await tirar(page, "390-a-abrir");
  });

  test("Entrar", async ({ page }) => {
    await ecra(page, "Entrar");
    await tirar(page, "390-entrar");
  });

  test("Início, com e sem fotos", async ({ page }) => {
    await ecra(page, "Início com fotos");
    await tirar(page, "390-inicio");
    await ecra(page, "Início sem fotos");
    await tirar(page, "390-inicio-sem-fotos");
  });

  test("Ementa, a ordenar e a Folha do produto", async ({ page }) => {
    await ecra(page, "Menu");
    await tirar(page, "390-ementa");
    await page.getByRole("button", { name: TM.ordenar }).tap();
    await expect(page.getByText("A ordenar ")).toBeVisible();
    await esperarAnimacoes(page);
    await tirar(page, "390-ementa-ordenar");
  });

  test("Folha do produto", async ({ page }) => {
    await folha(page, "produto");
    await tirar(page, "390-folha-produto");
  });

  test("Galeria e a Folha de rejeitar", async ({ page }) => {
    await ecra(page, "Galeria com fila");
    await filaPronta(page);
    await tirar(page, "390-galeria");
    await folha(page, "rejeitar foto");
    await tirar(page, "390-folha-rejeitar");
  });

  test("Eventos", async ({ page }) => {
    await ecra(page, "Eventos");
    await tirar(page, "390-eventos");
  });

  test("Folha do evento com a pré-visualização", async ({ page }) => {
    await folha(page, "evento");
    await page.getByLabel(TE.etiquetaTitulo, { exact: true }).fill("Fado de sexta");
    await page
      .getByLabel(TE.etiquetaDescricao, { exact: true })
      .fill("Primeira linha.\nSegunda linha.");
    await page.getByLabel(TE.etiquetaData, { exact: true }).fill("2026-11-27");
    await page.getByLabel(TE.etiquetaHora, { exact: true }).fill("00:30");
    await esperarAnimacoes(page);
    await semFoco(page);
    await tirar(page, "390-folha-evento");

    // C3: o fim da Folha, com o "Publicar" (o principal) à vista.
    const publicar = page.getByRole("dialog").getByRole("button", { name: TE.publicar });
    await publicar.scrollIntoViewIfNeeded();
    await expect(publicar).toBeInViewport({ ratio: 1 });
    await semFoco(page);
    await tirar(page, "390-folha-evento-fim");
  });

  test("Mais, Definições e Clientes", async ({ page }) => {
    await ecra(page, "Mais");
    await tirar(page, "390-mais");
    await ecra(page, "Definições");
    await expect(page.getByLabel(TD.etiquetaRede, { exact: true })).toBeVisible();
    await tirar(page, "390-definicoes");
    await ecra(page, "Clientes");
    await tirar(page, "390-clientes");
  });
});

// R-03, Tarefa 12, ronda 1 (ui-ux): o título «Gestão do Bar da Tomazia» na largura mais estreita
// que se mede, sem a linha do nome por cima.
test.describe("360 × 780", () => {
  test.use({ viewport: { width: 360, height: 780 } });
  test("Entrar", async ({ page }) => {
    await ecra(page, "Entrar");
    await tirar(page, "360-entrar");
  });
});

test.describe("1024 × 768", () => {
  test.use({ viewport: { width: 1024, height: 768 }, isMobile: false, hasTouch: false });

  for (const [nome, ecraDoCatalogo] of [
    ["inicio", "Início com fotos"],
    ["ementa", "Menu"],
    ["galeria", "Galeria com fila"],
    ["eventos", "Eventos"],
  ] as const) {
    test(nome, async ({ page }) => {
      expect(ECRAS.some((e) => e.nome === ecraDoCatalogo)).toBe(true);
      await ecra(page, ecraDoCatalogo);
      if (nome === "galeria") await filaPronta(page);
      await tirar(page, `1024-${nome}`);
    });
  }
});
