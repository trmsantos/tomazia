import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { DEZ_FOTOS, DOZE_FOTOS, TEXTOS_DA_GALERIA, posicao } from "../src/testes/galeria";
import { dialogoAberto, fingirAGaleria, seccaoDaGaleria } from "./apoio/galeria";

/**
 * F3-10, secção 8 — o que só um browser a sério prova no slide: scroll-snap
 * real, o gesto, as medidas, `prefers-reduced-motion` e a ausência de rolagem
 * horizontal na página. A lógica (três vias, extremos, temporizadores) está em
 * `Galeria.test.tsx`.
 */

function faixa(pagina: Page) {
  return seccaoDaGaleria(pagina).getByRole("list");
}

/** A linha de posição do slide (o Visualizador tem a sua, `role=status`, noutro sítio). */
function posicaoDoSlide(pagina: Page, texto: string) {
  return pagina.getByRole("group", { name: "Fotos do bar" }).getByText(texto);
}

function botaoAnterior(pagina: Page) {
  return pagina.getByRole("button", { name: TEXTOS_DA_GALERIA.fotoAnterior });
}

function botaoSeguinte(pagina: Page) {
  return pagina.getByRole("button", { name: TEXTOS_DA_GALERIA.fotoSeguinte });
}

async function abrir(pagina: Page, corpo = DEZ_FOTOS): Promise<void> {
  await fingirAGaleria(pagina, corpo);
  await pagina.goto("/");
  await expect(faixa(pagina)).toBeVisible();
  await faixa(pagina).scrollIntoViewIfNeeded();
}

/** O gesto: a faixa assenta, sem animação, no item `n` (a partir de 0). */
async function deslizarPara(pagina: Page, n: number): Promise<void> {
  await faixa(pagina).evaluate((lista, indice) => {
    const itens = Array.from(lista.children) as HTMLElement[];
    const primeiro = itens[0];
    const alvo = itens[indice];
    if (primeiro === undefined || alvo === undefined) throw new Error("item em falta");
    lista.scrollTo({ left: alvo.offsetLeft - primeiro.offsetLeft, behavior: "instant" });
  }, n);
}

test("o gesto, o botão e a seta levam à mesma foto", async ({ page }) => {
  await abrir(page);
  const lida = posicaoDoSlide(page, posicao(2, 10));

  await deslizarPara(page, 1);
  await expect(lida).toBeVisible();

  await deslizarPara(page, 0);
  await expect(posicaoDoSlide(page, posicao(1, 10))).toBeVisible();

  await botaoSeguinte(page).click();
  await expect(lida).toBeVisible();

  await botaoAnterior(page).click();
  await expect(posicaoDoSlide(page, posicao(1, 10))).toBeVisible();

  await faixa(page).getByRole("button").first().focus();
  await page.keyboard.press("ArrowRight");
  await expect(lida).toBeVisible();
});

test("nos extremos os botões ficam aria-disabled, sem ciclo", async ({ page }) => {
  await abrir(page);
  await expect(botaoAnterior(page)).toHaveAttribute("aria-disabled", "true");

  await deslizarPara(page, 9);
  await expect(posicaoDoSlide(page, posicao(10, 10))).toBeVisible();
  await expect(botaoSeguinte(page)).toHaveAttribute("aria-disabled", "true");

  await botaoSeguinte(page).click({ force: true });
  await expect(posicaoDoSlide(page, posicao(10, 10))).toBeVisible();
});

test("só dez fotos entram, e só a primeira é eager", async ({ page }) => {
  await abrir(page, DOZE_FOTOS);

  await expect(faixa(page).getByRole("listitem")).toHaveCount(10);
  await expect(faixa(page).locator("img:not([loading=lazy])")).toHaveCount(1);
});

test("os botões medem pelo menos 44 × 44 e a posição não é role=status", async ({ page }) => {
  await abrir(page);

  for (const botao of [botaoAnterior(page), botaoSeguinte(page)]) {
    const caixa = await botao.boundingBox();
    expect(caixa).not.toBeNull();
    expect(caixa?.width).toBeGreaterThanOrEqual(44);
    expect(caixa?.height).toBeGreaterThanOrEqual(44);
  }
  await expect(posicaoDoSlide(page, posicao(1, 10))).not.toHaveAttribute("role", "status");
});

test("a foto atual cabe quadrada na largura do conteúdo", async ({ page }) => {
  await abrir(page);

  const caixa = await faixa(page).getByRole("img").first().boundingBox();
  expect(caixa).not.toBeNull();
  expect(caixa?.width).toBeCloseTo(358, 0);
  expect(caixa?.height).toBeCloseTo(caixa?.width ?? 0, 0);
});

test("a ordem de tabulação: anterior, foto, seguinte, enviar", async ({ page }) => {
  await abrir(page);

  await botaoAnterior(page).focus();
  await page.keyboard.press("Tab");
  await expect(faixa(page).getByRole("button").first()).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(botaoSeguinte(page)).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: TEXTOS_DA_GALERIA.enviarUmaFoto })).toBeFocused();
});

test("ao fechar o Visualizador, o slide fica na foto onde ele terminou", async ({ page }) => {
  await abrir(page);

  await faixa(page).getByRole("button").first().click();
  const visualizador = dialogoAberto(page);
  await expect(visualizador).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await expect(visualizador.getByRole("status")).toContainText("3");
  await page.keyboard.press("Escape");
  await expect(visualizador).toBeHidden();

  await expect(posicaoDoSlide(page, posicao(3, 10))).toBeVisible();
  await expect(faixa(page).getByRole("button").nth(2)).toBeFocused();
});

test("abrir e fechar o Visualizador na mesma foto não prende o slide", async ({ page }) => {
  await abrir(page);

  await faixa(page).getByRole("button").first().click();
  await expect(dialogoAberto(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialogoAberto(page)).toBeHidden();

  await deslizarPara(page, 3);
  await expect(posicaoDoSlide(page, posicao(4, 10))).toBeVisible();
  await botaoSeguinte(page).click();
  await expect(posicaoDoSlide(page, posicao(5, 10))).toBeVisible();
});

test("com larguras fracionárias a última foto é a «Foto 10 de 10.»", async ({ page }) => {
  await abrir(page);
  await page.evaluate(() => {
    document.documentElement.style.zoom = "0.97";
  });

  await deslizarPara(page, 9);
  await expect(posicaoDoSlide(page, posicao(10, 10))).toBeVisible();
});

for (const largura of [360, 390]) {
  test(`a ${String(largura)} px a página não tem rolagem horizontal`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 844 });
    await abrir(page);

    const medidas = await page.evaluate(() => ({
      conteudo: document.documentElement.scrollWidth,
      janela: document.documentElement.clientWidth,
    }));
    expect(medidas.conteudo).toBeLessThanOrEqual(medidas.janela);
  });
}

test.describe("movimento", () => {
  test("com prefers-reduced-motion o scroll-behavior da faixa é auto", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await abrir(page);

    await expect(faixa(page)).toHaveCSS("scroll-behavior", "auto");
  });

  test("sem essa preferência é smooth", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await abrir(page);

    await expect(faixa(page)).toHaveCSS("scroll-behavior", "smooth");
  });
});

test.describe("1024 × 768", () => {
  test.use({ viewport: { width: 1024, height: 768 }, isMobile: false, hasTouch: false });

  test("os botões estão a 44 × 44 e cada foto mede um terço de 1024 − 213 px (R-06)", async ({
    page,
  }) => {
    await abrir(page);

    const foto = await faixa(page).getByRole("img").first().boundingBox();
    expect(foto?.width).toBeCloseTo((1024 - 213) / 3, 0);
    for (const botao of [botaoAnterior(page), botaoSeguinte(page)]) {
      const caixa = await botao.boundingBox();
      expect(caixa?.width).toBeGreaterThanOrEqual(44);
      expect(caixa?.height).toBeGreaterThanOrEqual(44);
    }
  });
});

test.describe("1440 × 900, poucas fotos", () => {
  test.use({ viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false });

  test("com 2 fotos ficam centradas: a folga até «anterior» e até «seguinte» é igual (R-06)", async ({
    page,
  }) => {
    await abrir(page, { ...DEZ_FOTOS, fotos: DEZ_FOTOS.fotos.slice(0, 2) });

    const fotos = faixa(page).getByRole("img");
    await expect(fotos).toHaveCount(2);
    const primeira = await fotos.first().boundingBox();
    const ultima = await fotos.last().boundingBox();
    const anterior = await botaoAnterior(page).boundingBox();
    const seguinte = await botaoSeguinte(page).boundingBox();
    if (primeira === null || ultima === null || anterior === null || seguinte === null) {
      throw new Error("caixa em falta");
    }
    const folgaEsquerda = primeira.x - (anterior.x + anterior.width);
    const folgaDireita = seguinte.x - (ultima.x + ultima.width);
    expect(folgaEsquerda).toBeGreaterThan(0);
    expect(Math.abs(folgaEsquerda - folgaDireita)).toBeLessThanOrEqual(2);
  });
});
