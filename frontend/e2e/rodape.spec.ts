import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { INFO_COM_WIFI, fingirInfoFixo } from "./apoio/cabecalho";
import { campoDePesquisa, cartoes, fingirEmentaFixa, lupa } from "./apoio/ementa";
import { AGORA, TRES_EVENTOS } from "../src/testes/eventos";
import { fingirEventosFixos, fingirOCartaz } from "./apoio/eventos";
import { SETE_FOTOS } from "../src/testes/galeria";
import { fingirAGaleria } from "./apoio/galeria";

// P-01, Menu (Tomás 2026-11-30): o texto visível diz «menu» e o endereço é `/menu`; os nomes internos ficam.

/**
 * P-01, vaga final A1: o rodapé fica no fundo da janela quando a `/menu` é
 * curta (uma pesquisa com poucos resultados, ou nenhum). Antes ficava a meio
 * do ecrã, com o creme do invólucro por baixo.
 *
 * Mede-se o `bottom` do `contentinfo` contra a altura da janela (844), com 1
 * px de tolerância. Em jsdom não há layout: só se prova aqui.
 *
 * Deixa passar: a ementa vazia e o erro, que encolhem a página da mesma
 * maneira e passam pelo mesmo invólucro, mas não se medem aqui.
 */

const ALTURA_DA_JANELA = 844;
const PIXEL = 1;

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(AGORA);
  await fingirInfoFixo(page, INFO_COM_WIFI);
  await fingirEmentaFixa(page);
  await fingirEventosFixos(page, TRES_EVENTOS);
  await fingirOCartaz(page, { tipo: "chega" });
  await fingirAGaleria(page, SETE_FOTOS);
});

async function pesquisar(pagina: Page, texto: string): Promise<void> {
  const resposta = await pagina.goto("/menu");
  expect(resposta?.status(), "não consegui abrir «/ementa»").toBe(200);
  await expect(cartoes(pagina).first()).toBeVisible();
  await lupa(pagina).click();
  await campoDePesquisa(pagina).fill(texto);
}

async function fundoDoRodape(pagina: Page): Promise<number> {
  return pagina.getByRole("contentinfo").evaluate((el) => el.getBoundingClientRect().bottom);
}

test("pesquisa com 2 resultados: o rodapé acaba no fundo da janela", async ({ page }) => {
  expect(page.viewportSize()?.height).toBe(ALTURA_DA_JANELA);
  await pesquisar(page, "água");
  await expect(page.getByRole("status")).toHaveText("2 produtos encontrados.");
  // A página cabe na janela: sem isto o teste não prova o caso curto.
  const altura = await page.evaluate(() => document.documentElement.scrollHeight);
  expect(altura, "a página não é curta; o teste não prova nada").toBeLessThanOrEqual(
    ALTURA_DA_JANELA + PIXEL,
  );
  expect(Math.abs((await fundoDoRodape(page)) - ALTURA_DA_JANELA)).toBeLessThanOrEqual(PIXEL);
});

test("pesquisa sem resultados: o rodapé acaba no fundo da janela", async ({ page }) => {
  await pesquisar(page, "xkcd");
  await expect(page.getByRole("status")).toHaveText(/./, { timeout: 2000 });
  await expect(cartoes(page)).toHaveCount(0);
  const altura = await page.evaluate(() => document.documentElement.scrollHeight);
  expect(altura, "a página não é curta; o teste não prova nada").toBeLessThanOrEqual(
    ALTURA_DA_JANELA + PIXEL,
  );
  expect(Math.abs((await fundoDoRodape(page)) - ALTURA_DA_JANELA)).toBeLessThanOrEqual(PIXEL);
});
