import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import { TEXTOS as T } from "../src/pages/gestao/definicoes/textos";
import { definicoesConfiguradas } from "../src/testes/gestao";
import {
  MAPA_DE_TESTE,
  TEXTOS_DO_MAPA,
  TEXTOS_DO_VISITA_NOS,
  infoCom,
  infoComMapa,
} from "../src/testes/visita-nos";
import { capturarComAnel, guardar } from "./apoio/capturas";
import { fingirApiDeSessao } from "./apoio/gestao";
import { fingirApiDeDefinicoes } from "./apoio/gestao-definicoes";
import { abrirComVisitaNos, botaoDoMaps, caixaDe, seccaoDaVisita } from "./apoio/visita-nos";

/**
 * P-05, Task 14 — as capturas do mapa que só carrega ao tocar.
 *
 * Escrevem em `test-results/capturas/P-05-<nome>.png`; as que vão para o PR
 * copiam-se à mão para `docs/ecras/capturas/P-05/<nome>.png`, sem o prefixo.
 * Nenhum pedido sai para o Google: o `iframe` mostra uma página falsa, que só
 * diz o lugar e o tamanho; o mapa a sério vê-se na Task 15.
 */

const PAGINA_FALSA = "<!doctype html><title>mapa falso</title><p>mapa falso</p>";

test.use({ locale: "pt-PT", channel: "chromium", launchOptions: { args: ["--lang=pt-PT"] } });

async function contarOGoogle(pagina: Page): Promise<{ pedidos: () => number }> {
  let total = 0;
  await pagina.route("https://www.google.com/**", async (rota) => {
    total += 1;
    await rota.fulfill({ status: 200, contentType: "text/html", body: PAGINA_FALSA });
  });
  return { pedidos: () => total };
}

function botaoMostrar(pagina: Page): Locator {
  return seccaoDaVisita(pagina).getByRole("button", { name: TEXTOS_DO_MAPA.mostrarOMapa });
}

async function abrirPublica(
  pagina: Page,
  info = infoComMapa(),
): Promise<{ pedidos: () => number }> {
  const google = await contarOGoogle(pagina);
  await abrirComVisitaNos(pagina, { tipo: "info", corpo: info });
  await expect(botaoMostrar(pagina)).toBeVisible();
  await pagina.waitForLoadState("networkidle");
  expect(google.pedidos(), "antes do toque, nada ao Google").toBe(0);
  return google;
}

/** Leva a caixa do mapa para o meio da janela, para a captura a mostrar inteira. */
async function mostrarACaixa(pagina: Page): Promise<void> {
  await pagina.addStyleTag({ content: "html { scroll-behavior: auto !important; }" });
  const alvo = botaoMostrar(pagina).locator("xpath=ancestor::div[1]");
  const topo = await alvo.evaluate(
    (el) => el.getBoundingClientRect().top + window.scrollY - (window.innerHeight - 245) / 2,
  );
  await pagina.evaluate((y) => window.scrollTo(0, y), Math.max(0, topo));
  await pagina.waitForTimeout(300);
  const y = await pagina.evaluate(() => window.scrollY);
  expect(y, "guarda: a página tem de ter deslizado até à caixa").toBeGreaterThan(100);
}

async function tocarEEsperar(pagina: Page, google: { pedidos: () => number }): Promise<void> {
  await botaoMostrar(pagina).click();
  await expect(pagina.locator("iframe")).toHaveCount(1);
  await expect.poll(() => google.pedidos()).toBe(1);
  const quadro = await pagina.locator("iframe").elementHandle();
  const conteudo = quadro === null ? null : await quadro.contentFrame();
  expect(conteudo, "o iframe tem de ter conteúdo").not.toBeNull();
  await conteudo?.waitForLoadState("load");
  await expect(conteudo!.locator("body")).toContainText("mapa falso");
  // O toque faz a página deslizar até ao iframe; esperar que assente.
  await pagina.waitForTimeout(800);
}

async function gestao(pagina: Page, falsa = definicoesConfiguradas()) {
  const sessao = await fingirApiDeSessao(pagina, { sessaoAberta: true });
  const servidor = await fingirApiDeDefinicoes(pagina, { sessao, definicoes: falsa });
  await pagina.goto("/gestao/mais/definicoes");
  await expect(pagina.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(pagina.getByLabel(T.etiquetaRede, { exact: true })).toBeVisible();
  return servidor;
}

const medidas: Record<string, unknown> = {};

test.afterAll(() => {
  console.log(`MEDIDAS ${JSON.stringify(medidas)}`);
});

test.describe("390 × 844", () => {
  test("visita-nos: antes, depois e foco", async ({ page }) => {
    const google = await abrirPublica(page);
    await mostrarACaixa(page);
    await guardar("P-05-390-visita-nos-antes", (c) => page.screenshot({ path: c }));
    const caixa = await caixaDe(botaoMostrar(page).locator("xpath=ancestor::div[1]"), "a caixa");
    medidas["caixa antes 390"] = caixa;
    medidas["abrir top no documento antes 390"] = await botaoDoMaps(page).evaluate(
      (el) => el.getBoundingClientRect().top + window.scrollY,
    );

    await capturarComAnel(page, botaoMostrar(page), "P-05-390-mostrar-foco");

    await tocarEEsperar(page, google);
    const quadro = page.locator("iframe");
    expect(await page.evaluate(() => document.activeElement?.tagName)).toBe("IFRAME");
    const iframe = await caixaDe(quadro, "o iframe");
    const abrir = await botaoDoMaps(page).evaluate(
      (el) => el.getBoundingClientRect().top + window.scrollY,
    );
    medidas["iframe depois 390"] = iframe;
    medidas["abrir top no documento depois 390"] = abrir;
    await guardar("P-05-390-visita-nos-depois", (c) => page.screenshot({ path: c }));
    expect(google.pedidos()).toBe(1);
  });

  test("só o mapa, sem morada", async ({ page }) => {
    await abrirPublica(page, infoCom({ ...infoComMapa(), morada: null }));
    await expect(
      seccaoDaVisita(page).getByText(TEXTOS_DO_VISITA_NOS.etiquetaLocalizacao),
    ).toBeVisible();
    await mostrarACaixa(page);
    await guardar("P-05-390-so-mapa", (c) => page.screenshot({ path: c }));
  });

  test("gestão: campo, erro e colado", async ({ page }) => {
    await gestao(page);
    const campo = page.getByLabel(T.etiquetaMapa, { exact: true });
    await campo.scrollIntoViewIfNeeded();
    await campo.evaluate((el) => {
      el.scrollIntoView({ block: "center" });
    });
    await guardar("P-05-390-gestao-campo", (c) => page.screenshot({ path: c }));

    await campo.fill("isto não é um mapa");
    await page.getByRole("button", { name: T.guardar, exact: true }).tap();
    await expect(page.getByText(T.erroMapa)).toBeVisible();
    await campo.evaluate((el) => {
      el.scrollIntoView({ block: "center" });
    });
    await guardar("P-05-390-gestao-erro", (c) => page.screenshot({ path: c }));

    const codigo =
      `<iframe src="${MAPA_DE_TESTE}" width="600" height="450" style="border:0;" ` +
      'allowfullscreen="" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe>';
    await campo.fill(codigo);
    await page.getByRole("button", { name: T.guardar, exact: true }).tap();
    await expect(page.getByText(T.sucesso).first()).toBeVisible();
    await expect(campo).toHaveValue(MAPA_DE_TESTE);
    await campo.evaluate((el) => {
      el.scrollIntoView({ block: "center" });
    });
    await guardar("P-05-390-gestao-colado", (c) => page.screenshot({ path: c }));
  });
});

test.describe("360", () => {
  test.use({ viewport: { width: 360, height: 800 } });

  test("antes, e com o texto a 200 %", async ({ page }) => {
    await abrirPublica(page);
    await mostrarACaixa(page);
    await guardar("P-05-360-visita-nos-antes", (c) => page.screenshot({ path: c }));

    await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
    // A caixa fica mais alta do que a janela: centrar o botão, que é o que se quer ver.
    await botaoMostrar(page).evaluate((el) => {
      el.scrollIntoView({ block: "center" });
    });
    await page.waitForTimeout(300);
    const m = await page.evaluate(() => ({
      documento: document.documentElement.scrollWidth,
      janela: document.documentElement.clientWidth,
      botao:
        [...document.querySelectorAll("#visita-nos button")]
          .find((b) => b.textContent.trim() === "Mostrar o mapa")
          ?.getBoundingClientRect().right ?? -1,
    }));
    medidas["360 a 200 %"] = { ...m, scrollHorizontal: m.documento > m.janela };
    await guardar("P-05-360-visita-nos-antes-200", (c) => page.screenshot({ path: c }));
  });
});

test.describe("1024 × 768", () => {
  test.use({ viewport: { width: 1024, height: 768 }, isMobile: false, hasTouch: false });

  test("antes e depois", async ({ page }) => {
    const google = await abrirPublica(page);
    await mostrarACaixa(page);
    await guardar("P-05-1024-visita-nos-antes", (c) => page.screenshot({ path: c }));
    await tocarEEsperar(page, google);
    medidas["iframe depois 1024"] = await caixaDe(page.locator("iframe"), "o iframe");
    await guardar("P-05-1024-visita-nos-depois", (c) => page.screenshot({ path: c }));
  });
});
