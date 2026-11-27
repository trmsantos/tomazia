import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { TRES_EVENTOS } from "../src/testes/eventos";
import { SETE_FOTOS } from "../src/testes/galeria";
import { infoCompleta } from "../src/testes/visita-nos";
import {
  ROTA_DO_INFO,
  abrirAFolha,
  cabecalho,
  fingirOInfo,
  ligacaoDeSalto,
} from "./apoio/cabecalho";
import { guardarR02 } from "./apoio/capturas";
import { ROTA_DA_EMENTA, campoDePesquisa, cartoes, fingirEmentaFixa, lupa } from "./apoio/ementa";
import { fingirEventosFixos, fingirOCartaz, ROTA_DOS_EVENTOS } from "./apoio/eventos";
import { focarPorTeclado } from "./apoio/foco";
import {
  ROTA_DA_GALERIA,
  botaoEnviarUmaFoto,
  dialogoAberto,
  fingirAGaleria,
  fingirOMedia,
} from "./apoio/galeria";

/**
 * R-02, Task 15 — as capturas do redesign B, em `docs/ecras/capturas/R-02/`.
 *
 * Mesmos dados falsos dos outros e2e. O relógio está preso na terça-feira
 * 3 de novembro de 2026 às 23:00 de Lisboa (UTC+0 no inverno), um dia depois
 * do `AGORA` dos eventos, para a cápsula dizer «Aberto até às 02:00».
 */

const TERCA_23H00 = new Date("2026-11-03T23:00:00Z");

async function abrirTudo(pagina: Page): Promise<void> {
  await pagina.clock.setFixedTime(TERCA_23H00);
  await fingirOMedia(pagina);
  await fingirOCartaz(pagina, { tipo: "chega" });
  await fingirEmentaFixa(pagina);
  await fingirEventosFixos(pagina, TRES_EVENTOS);
  await fingirAGaleria(pagina, SETE_FOTOS);
  await fingirOInfo(pagina, () => ({ tipo: "info", corpo: infoCompleta() }));
  const resposta = await pagina.goto("/");
  expect(resposta?.status(), "não consegui abrir «/»").toBe(200);
  await expect(cabecalho(pagina)).toBeVisible();
  await expect(pagina.getByText("Aberto até às 02:00").first()).toBeVisible();
  await expect(pagina.getByRole("heading", { name: "Próximos eventos" })).toBeVisible();
  await pagina.waitForLoadState("networkidle");
}

test.describe("390 × 844", () => {
  test("topo, ementa, pesquisa, eventos, galeria, visita-nos e rodapé", async ({ page }) => {
    await abrirTudo(page);
    await guardarR02("390-topo", (c) => page.screenshot({ path: c }));

    for (const [nome, seletor] of [
      ["390-ementa", "#ementa"],
      ["390-eventos", "#eventos"],
      ["390-galeria", "#galeria"],
      ["390-visita-nos", "#visita-nos"],
      ["390-rodape", "footer"],
    ] as const) {
      const alvo = page.locator(seletor);
      await expect(alvo, `não encontrei ${seletor}`).toHaveCount(1);
      await alvo.scrollIntoViewIfNeeded();
      await guardarR02(nome, (c) => alvo.screenshot({ path: c }));
    }
  });

  test("pesquisa", async ({ page }) => {
    await abrirTudo(page);
    await lupa(page).click();
    await campoDePesquisa(page).fill("gin");
    await expect(cartoes(page)).not.toHaveCount(0);
    await expect(page.getByRole("status")).toHaveText(/produtos? encontrados?\./);
    await guardarR02("390-pesquisa", (c) => page.screenshot({ path: c }));
  });

  test("folha do WiFi", async ({ page }) => {
    await abrirTudo(page);
    await abrirAFolha(page);
    await guardarR02("390-folha-wifi", (c) => page.screenshot({ path: c }));
  });

  test("folha de enviar foto", async ({ page }) => {
    await abrirTudo(page);
    const botao = botaoEnviarUmaFoto(page);
    await botao.scrollIntoViewIfNeeded();
    await botao.click();
    await expect(dialogoAberto(page)).toBeVisible();
    await guardarR02("390-folha-enviar-foto", (c) => page.screenshot({ path: c }));
  });

  test("ligação de salto com foco", async ({ page }) => {
    await abrirTudo(page);
    await focarPorTeclado(page, ligacaoDeSalto(page));
    await guardarR02("390-foco-salto", (c) => page.screenshot({ path: c }));
  });

  test("esqueletos: tudo a carregar", async ({ page }) => {
    await page.clock.setFixedTime(TERCA_23H00);
    // Pedidos agarrados e nunca respondidos: é o estado de «a carregar».
    const agarrados: string[] = [];
    for (const rota of [ROTA_DA_EMENTA, ROTA_DOS_EVENTOS, ROTA_DA_GALERIA, ROTA_DO_INFO]) {
      await page.route(rota, async () => {
        agarrados.push(rota);
        await new Promise<void>(() => undefined);
      });
    }
    const resposta = await page.goto("/");
    expect(resposta?.status(), "não consegui abrir «/»").toBe(200);
    await expect(page.locator('[aria-busy="true"]').first()).toBeVisible();
    await expect.poll(() => new Set(agarrados).size, "faltam pedidos agarrados").toBe(4);
    await guardarR02("390-esqueletos", (c) => page.screenshot({ path: c, fullPage: true }));
  });
});

test.describe("1024 × 768", () => {
  test.use({ viewport: { width: 1024, height: 768 }, isMobile: false, hasTouch: false });

  test("topo, página inteira e folha do WiFi", async ({ page }) => {
    await abrirTudo(page);
    await guardarR02("1024-topo", (c) => page.screenshot({ path: c }));
    await guardarR02("1024-pagina", (c) => page.screenshot({ path: c, fullPage: true }));
    await abrirAFolha(page);
    await guardarR02("1024-folha-wifi", (c) => page.screenshot({ path: c }));
  });
});
