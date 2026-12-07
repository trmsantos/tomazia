import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { DEZ_FOTOS, SEM_FOTOS, TEXTOS_DA_GALERIA, posicao } from "../src/testes/galeria";
import type { Galeria } from "../src/lib/api/publico";
import { fingirInfoFixo } from "./apoio/cabecalho";
import { guardar } from "./apoio/capturas";
import { fingirEmentaFixa } from "./apoio/ementa";
import { fingirEventosFixos } from "./apoio/eventos";
import {
  ROTA_DA_GALERIA,
  ROTA_DE_MEDIA,
  abrirComGaleria,
  botaoDeTentarOutraVez,
  fingirFalhaDaGaleria,
  seccaoDaGaleria,
} from "./apoio/galeria";
import { SEM_EVENTOS } from "../src/testes/eventos";

/**
 * F3-10 — as capturas do slide, para a revisão ui-ux e para o PR (o
 * `CLAUDE.md` obriga a capturas a 390 × 844 em alterações visuais).
 *
 * Não comparam com imagem de referência. As fotos são SVG de uma só cor, uma
 * por ficheiro, servidos no lugar de `/media/**` (dados falsos): assim cada
 * foto distingue-se à vista. O nome do ficheiro leva o número da foto.
 */

const CORES = ["#6b4f3a", "#3a5f6b", "#6b3a55", "#4f6b3a", "#6b5f3a"];

async function fingirFotosColoridas(pagina: Page): Promise<void> {
  await pagina.route(ROTA_DE_MEDIA, async (rota) => {
    const nome = new URL(rota.request().url()).pathname;
    const numero = Number(/(\d+)/.exec(nome)?.[1] ?? "0");
    const cor = CORES[numero % CORES.length] ?? "#444444";
    await rota.fulfill({
      status: 200,
      contentType: "image/svg+xml",
      body:
        `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="400"><rect width="600" ` +
        `height="400" fill="${cor}"/></svg>`,
    });
  });
}

async function abrir(pagina: Page, corpo: Galeria): Promise<void> {
  await fingirInfoFixo(pagina);
  await fingirEmentaFixa(pagina);
  await fingirEventosFixos(pagina, SEM_EVENTOS);
  await abrirComGaleria(pagina, corpo);
  // Depois do `abrirComGaleria`: a rota registada por último é a que vale.
  await fingirFotosColoridas(pagina);
  await seccaoDaGaleria(pagina).scrollIntoViewIfNeeded();
  await pagina.waitForLoadState("networkidle");
}

function faixa(pagina: Page) {
  return seccaoDaGaleria(pagina).getByRole("list");
}

async function deslizarPara(pagina: Page, n: number): Promise<void> {
  await faixa(pagina).evaluate((lista, indice) => {
    const itens = Array.from(lista.children) as HTMLElement[];
    const primeiro = itens[0];
    const alvo = itens[indice];
    if (primeiro === undefined || alvo === undefined) throw new Error("item em falta");
    lista.scrollTo({ left: alvo.offsetLeft - primeiro.offsetLeft, behavior: "instant" });
  }, n);
}

test.describe("390 × 844", () => {
  test("a primeira foto", async ({ page }) => {
    await abrir(page, DEZ_FOTOS);
    await expect(
      page.getByRole("group", { name: "Fotos do bar" }).getByText(posicao(1, 10)),
    ).toBeVisible();

    await guardar("390-galeria-primeira", (caminho) =>
      seccaoDaGaleria(page).screenshot({ path: caminho }),
    );
  });

  test("a foto do meio, com os dois botões ativos", async ({ page }) => {
    await abrir(page, DEZ_FOTOS);
    await deslizarPara(page, 4);
    await expect(
      page.getByRole("group", { name: "Fotos do bar" }).getByText(posicao(5, 10)),
    ).toBeVisible();

    await guardar("390-galeria-meio", (caminho) =>
      seccaoDaGaleria(page).screenshot({ path: caminho }),
    );
  });

  test("a última foto", async ({ page }) => {
    await abrir(page, DEZ_FOTOS);
    await deslizarPara(page, 9);
    await expect(
      page.getByRole("group", { name: "Fotos do bar" }).getByText(posicao(10, 10)),
    ).toBeVisible();

    await guardar("390-galeria-ultima", (caminho) =>
      seccaoDaGaleria(page).screenshot({ path: caminho }),
    );
  });

  test("o foco visível na foto", async ({ page }) => {
    await abrir(page, DEZ_FOTOS);
    await page.keyboard.press("Tab");
    await faixa(page).getByRole("button").first().focus();
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Tab");
    await expect(faixa(page).getByRole("button").first()).toBeFocused();

    await guardar("390-galeria-foco", (caminho) =>
      seccaoDaGaleria(page).screenshot({ path: caminho }),
    );
  });

  test("a carregar, o esqueleto", async ({ page }) => {
    await fingirInfoFixo(page);
    await fingirEmentaFixa(page);
    await fingirEventosFixos(page, SEM_EVENTOS);
    let libertar: () => void = () => undefined;
    const retida = new Promise<void>((resolver) => {
      libertar = resolver;
    });
    await page.route(ROTA_DA_GALERIA, async (rota) => {
      await retida;
      await rota.abort("failed");
    });
    await page.goto("/");
    await expect(page.getByRole("heading", { name: TEXTOS_DA_GALERIA.titulo })).toBeVisible();
    await seccaoDaGaleria(page).scrollIntoViewIfNeeded();

    await guardar("390-galeria-carregar", (caminho) =>
      seccaoDaGaleria(page).screenshot({ path: caminho }),
    );
    libertar();
  });

  test("a galeria vazia, o estado de lançamento", async ({ page }) => {
    await abrir(page, SEM_FOTOS);
    await expect(page.getByText(TEXTOS_DA_GALERIA.vazioTitulo)).toBeVisible();

    await guardar("390-galeria-vazia", (caminho) =>
      seccaoDaGaleria(page).screenshot({ path: caminho }),
    );
  });

  test("o erro, com o título presente por cima", async ({ page }) => {
    await fingirInfoFixo(page);
    await fingirEmentaFixa(page);
    await fingirEventosFixos(page, SEM_EVENTOS);
    await fingirFalhaDaGaleria(page);
    await page.goto("/");
    await expect(botaoDeTentarOutraVez(page)).toBeVisible();
    await seccaoDaGaleria(page).scrollIntoViewIfNeeded();

    await guardar("390-galeria-erro", (caminho) =>
      seccaoDaGaleria(page).screenshot({ path: caminho }),
    );
  });
});

test.describe("1024 × 768", () => {
  test.use({ viewport: { width: 1024, height: 1000 }, isMobile: false, hasTouch: false });

  test("o foco visível na foto", async ({ page }) => {
    await abrir(page, DEZ_FOTOS);
    await faixa(page).getByRole("button").first().focus();
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Tab");
    await expect(faixa(page).getByRole("button").first()).toBeFocused();

    await guardar("1024-galeria-foco", (caminho) =>
      seccaoDaGaleria(page).screenshot({ path: caminho }),
    );
  });

  test("a primeira foto, com os botões nas margens", async ({ page }) => {
    await abrir(page, DEZ_FOTOS);

    await guardar("1024-galeria-primeira", (caminho) =>
      seccaoDaGaleria(page).screenshot({ path: caminho }),
    );
  });
});
