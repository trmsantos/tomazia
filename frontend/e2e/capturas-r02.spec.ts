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
import { guardar } from "./apoio/capturas";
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

// P-01, Menu (Tomás 2026-11-30): o texto visível diz «menu» e o endereço é `/menu`; os nomes internos ficam.

/**
 * R-02, Task 15 — as capturas do redesign B.
 *
 * Escrevem em `test-results/capturas/R-02-<nome>.png`, como as outras, e não
 * em `docs/`: cada corrida do Playwright sujava a árvore. As que vão para o
 * PR copiam-se à mão para `docs/ecras/capturas/R-02/<nome>.png`, sem o
 * prefixo.
 *
 * Em português de Portugal: sem isso o Chromium desenha o controlo de
 * ficheiro da Folha de enviar foto em inglês ("Choose File"), e a captura
 * mostrava ao Tomás um texto que nenhum cliente português vê. O `locale` só
 * muda o `navigator.language` e o `Intl`; o texto do controlo é da interface
 * do browser, que só o `--lang` muda, e só no Chromium inteiro (`channel:
 * "chromium"`) — o headless shell traz apenas o inglês. Verificado: sai
 * "Escolher ficheiro".
 *
 * Mesmos dados falsos dos outros e2e. O relógio está preso na terça-feira
 * 3 de novembro de 2026 às 23:00 de Lisboa (UTC+0 no inverno), um dia depois
 * do `AGORA` dos eventos, para a cápsula dizer «Aberto até às 02:00».
 */

const TERCA_23H00 = new Date("2026-11-03T23:00:00Z");

test.use({ locale: "pt-PT", channel: "chromium", launchOptions: { args: ["--lang=pt-PT"] } });

// P-01 (ADR 0025): `abrirTudo` abre a inicial por omissão; a ementa vive em
// `/menu` e as capturas dela passam o caminho.
async function abrirTudo(pagina: Page, caminho: "/" | "/menu" = "/"): Promise<void> {
  await pagina.clock.setFixedTime(TERCA_23H00);
  await fingirOMedia(pagina);
  await fingirOCartaz(pagina, { tipo: "chega" });
  await fingirEmentaFixa(pagina);
  await fingirEventosFixos(pagina, TRES_EVENTOS);
  await fingirAGaleria(pagina, SETE_FOTOS);
  await fingirOInfo(pagina, () => ({ tipo: "info", corpo: infoCompleta() }));
  const resposta = await pagina.goto(caminho);
  expect(resposta?.status(), `não consegui abrir «${caminho}»`).toBe(200);
  await expect(cabecalho(pagina)).toBeVisible();
  if (caminho === "/") {
    await expect(pagina.getByText("Aberto até às 02:00").first()).toBeVisible();
    await expect(pagina.getByRole("heading", { name: "Próximos eventos" })).toBeVisible();
  } else {
    await expect(pagina.getByRole("heading", { name: "Menu", level: 1 })).toBeVisible();
    await expect(cartoes(pagina).first()).toBeVisible();
  }
  await pagina.waitForLoadState("networkidle");
}

test.describe("390 × 844", () => {
  test("topo, ementa, pesquisa, eventos, galeria, visita-nos e rodapé", async ({ page }) => {
    await abrirTudo(page);
    await guardar("R-02-390-topo", (c) => page.screenshot({ path: c }));

    for (const [nome, seletor] of [
      ["390-eventos", "#eventos"],
      ["390-galeria", "#galeria"],
      ["390-visita-nos", "#visita-nos"],
      ["390-rodape", "footer"],
    ] as const) {
      const alvo = page.locator(seletor);
      await expect(alvo, `não encontrei ${seletor}`).toHaveCount(1);
      await alvo.scrollIntoViewIfNeeded();
      await guardar(`R-02-${nome}`, (c) => alvo.screenshot({ path: c }));
    }
  });

  // P-01 (ADR 0025): a captura da ementa abre `/menu`.
  test("ementa", async ({ page }) => {
    await abrirTudo(page, "/menu");
    const alvo = page.locator("#ementa");
    await expect(alvo, "não encontrei #ementa").toHaveCount(1);
    await alvo.scrollIntoViewIfNeeded();
    await guardar("R-02-390-ementa", (c) => alvo.screenshot({ path: c }));
  });

  test("pesquisa", async ({ page }) => {
    // P-01 (ADR 0025): a pesquisa é da ementa, em `/menu`.
    await abrirTudo(page, "/menu");
    await lupa(page).click();
    await campoDePesquisa(page).fill("gin");
    await expect(cartoes(page)).not.toHaveCount(0);
    await expect(page.getByRole("status")).toHaveText(/produtos? encontrados?\./);
    await guardar("R-02-390-pesquisa", (c) => page.screenshot({ path: c }));
  });

  test("folha do WiFi", async ({ page }) => {
    await abrirTudo(page);
    await abrirAFolha(page);
    await guardar("R-02-390-folha-wifi", (c) => page.screenshot({ path: c }));
  });

  test("folha de enviar foto", async ({ page }) => {
    await abrirTudo(page);
    const botao = botaoEnviarUmaFoto(page);
    await botao.scrollIntoViewIfNeeded();
    await botao.click();
    await expect(dialogoAberto(page)).toBeVisible();
    await guardar("R-02-390-folha-enviar-foto", (c) => page.screenshot({ path: c }));
  });

  test("ligação de salto com foco", async ({ page }) => {
    await abrirTudo(page);
    await focarPorTeclado(page, ligacaoDeSalto(page));
    await guardar("R-02-390-foco-salto", (c) => page.screenshot({ path: c }));
  });

  // P-01 (ADR 0025): em `/` a ementa não se pede (eventos, galeria e info: 3
  // pedidos, e 0 a `/api/ementa`); em `/menu` pedem-se a ementa e o info (2).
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
    await expect.poll(() => new Set(agarrados).size, "faltam pedidos agarrados").toBe(3);
    // Os pedidos agarrados nunca assentam, por isso não há `networkidle`: dá-se
    // tempo para um pedido à ementa, se o houvesse, chegar à rota.
    await page.waitForTimeout(1000);
    expect(agarrados, "em `/` a ementa não se pede").not.toContain(ROTA_DA_EMENTA);
    await guardar("R-02-390-esqueletos", (c) => page.screenshot({ path: c, fullPage: true }));
  });

  test("esqueletos: a ementa a carregar", async ({ page }) => {
    await page.clock.setFixedTime(TERCA_23H00);
    const agarrados: string[] = [];
    for (const rota of [ROTA_DA_EMENTA, ROTA_DO_INFO]) {
      await page.route(rota, async () => {
        agarrados.push(rota);
        await new Promise<void>(() => undefined);
      });
    }
    const resposta = await page.goto("/menu");
    expect(resposta?.status(), "não consegui abrir «/ementa»").toBe(200);
    await expect(page.locator('[aria-busy="true"]').first()).toBeVisible();
    await expect.poll(() => new Set(agarrados).size, "faltam pedidos agarrados").toBe(2);
    await guardar("R-02-390-esqueletos-ementa", (c) =>
      page.screenshot({ path: c, fullPage: true }),
    );
  });
});

test.describe("1024 × 768", () => {
  test.use({ viewport: { width: 1024, height: 768 }, isMobile: false, hasTouch: false });

  test("topo, página inteira e folha do WiFi", async ({ page }) => {
    await abrirTudo(page);
    await guardar("R-02-1024-topo", (c) => page.screenshot({ path: c }));
    await guardar("R-02-1024-pagina", (c) => page.screenshot({ path: c, fullPage: true }));
    await abrirAFolha(page);
    await guardar("R-02-1024-folha-wifi", (c) => page.screenshot({ path: c }));
  });
});
