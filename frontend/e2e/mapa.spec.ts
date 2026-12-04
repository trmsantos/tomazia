import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { contrasteDeCores, lerCor } from "../src/testes/contraste";
import type { Rgb } from "../src/testes/contraste";
import { SEM_EVENTOS } from "../src/testes/eventos";
import { SEM_FOTOS } from "../src/testes/galeria";
import { TEXTOS_DO_MAPA, infoCompleta, infoComMapa } from "../src/testes/visita-nos";
import { fingirInfoFixo } from "./apoio/cabecalho";
import { fingirEmentaFixa } from "./apoio/ementa";
import { fingirEventosFixos } from "./apoio/eventos";
import { focarPorTeclado } from "./apoio/foco";
import { fingirAGaleria } from "./apoio/galeria";
import { SELETOR_INTERATIVO } from "./apoio/pagina";
import {
  MOMENTOS,
  abrirComVisitaNos,
  botaoDoMaps,
  caixaDe,
  prenderORelogioEm,
  seccaoDaVisita,
} from "./apoio/visita-nos";

// P-01, Menu (Tomás 2026-11-30): o texto visível diz «menu» e o endereço é `/menu`; os nomes internos ficam.

/**
 * P-05, 11 — o mapa do Google que só carrega ao tocar, no browser.
 *
 * **Nenhum pedido sai para o Google:** `contarOGoogle` intercepta
 * `https://www.google.com/**` com uma página falsa e conta. A página falsa é
 * também o controlo positivo de todas as contagens de zero (regra 10): se o
 * `iframe` depois do toque mostrar o texto «mapa falso», a interceção
 * funcionou, e portanto «0 pedidos» antes do toque quer mesmo dizer zero.
 *
 * **O que deixa passar:** o mapa a sério (o Google nunca é contactado) e o
 * axe dentro do `iframe` (é uma página falsa, e o conteúdo do Google não é
 * nosso para medir).
 */

const PAGINA_FALSA = "<!doctype html><title>mapa falso</title><p>mapa falso</p>";

/** Intercepta o Google, responde com a página falsa e conta os pedidos. */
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

function iframes(pagina: Page): Locator {
  return pagina.locator("iframe");
}

/** A caixa antes do toque: o `<div>` que traz a nota e o botão. */
function caixaDoMapa(pagina: Page): Locator {
  return botaoMostrar(pagina).locator("xpath=ancestor::div[1]");
}

async function semViolacoesGraves(pagina: Page, ecra: string): Promise<void> {
  const resultado = await new AxeBuilder({ page: pagina }).analyze();
  const graves = resultado.violations.filter(
    (v) => v.impact === "serious" || v.impact === "critical",
  );
  expect(
    graves.map(
      (v) =>
        `[${ecra}] ${v.id} (${v.impact ?? "sem impacto"}): ${v.help} em ` +
        v.nodes.map((no) => no.target.join(" ")).join(", "),
    ),
    "o axe achou violações sérias ou críticas (Q-03)",
  ).toEqual([]);
}

/** Abre «/» com o mapa e espera que a caixa esteja à vista e a rede parada. */
async function abrirComMapa(pagina: Page): Promise<{ pedidos: () => number }> {
  const google = await contarOGoogle(pagina);
  await abrirComVisitaNos(pagina, { tipo: "info", corpo: infoComMapa() });
  await expect(botaoMostrar(pagina), "guarda: a caixa do mapa tem de existir").toBeVisible();
  await pagina.waitForLoadState("networkidle");
  return google;
}

async function tocarNoMapa(pagina: Page): Promise<void> {
  await botaoMostrar(pagina).click();
  await expect(iframes(pagina), "guarda: o toque tem de criar o iframe").toHaveCount(1);
}

/** O texto da página falsa, lido de dentro do `iframe` (o controlo positivo). */
async function textoDoMapaFalso(pagina: Page): Promise<string | null> {
  const quadro = await iframes(pagina).elementHandle();
  const conteudo = quadro === null ? null : await quadro.contentFrame();
  if (conteudo === null) return null;
  await conteudo.waitForLoadState("load");
  return conteudo.locator("body").textContent();
}

/** O topo no documento (não no viewport): o toque faz a página deslizar até ao iframe. */
async function topoNoDocumento(alvo: Locator, nome: string): Promise<number> {
  const topo = await alvo.evaluate((el) => el.getBoundingClientRect().top + window.scrollY);
  expect(Number.isFinite(topo), `não consegui medir ${nome}`).toBe(true);
  return topo;
}

async function focoNoIframe(pagina: Page): Promise<boolean> {
  return pagina.evaluate(() => document.activeElement?.tagName === "IFRAME");
}

/** O anel do elemento e o fundo opaco mais próximo, por cima do elemento. */
async function medirAnel(alvo: Locator): Promise<{
  estilo: string;
  espessura: number;
  afastamento: number;
  cor: Rgb | null;
  fundo: Rgb | null;
}> {
  const bruto = await alvo.evaluate((el) => {
    const estilo = getComputedStyle(el);
    let fundo: string | null = null;
    // O anel assenta na folga, pintada pelo que está por trás: o pai.
    for (let no = el.parentElement; no !== null; no = no.parentElement) {
      const cor = getComputedStyle(no).backgroundColor;
      if (!/rgba\(0, 0, 0, 0\)|transparent/.test(cor)) {
        fundo = cor;
        break;
      }
    }
    return {
      estilo: estilo.outlineStyle,
      espessura: Number.parseFloat(estilo.outlineWidth),
      afastamento: Number.parseFloat(estilo.outlineOffset),
      cor: estilo.outlineColor,
      fundo,
    };
  });
  return {
    ...bruto,
    cor: lerCor(bruto.cor),
    fundo: bruto.fundo === null ? null : lerCor(bruto.fundo),
  };
}

test.describe("o mapa só pede ao Google depois do toque (dev, 390 × 844)", () => {
  test("zero pedidos ao Google antes do toque; um depois, com o foco no iframe", async ({
    page,
  }) => {
    const google = await abrirComMapa(page);
    await seccaoDaVisita(page).scrollIntoViewIfNeeded();

    expect(google.pedidos(), "antes do toque não há pedidos ao Google").toBe(0);
    await expect(iframes(page), "antes do toque não há iframe").toHaveCount(0);

    await botaoMostrar(page).click();

    await expect(iframes(page)).toHaveCount(1);
    // Controlo positivo: a interceção funcionou, por isso o zero de cima era zero.
    await expect
      .poll(() => textoDoMapaFalso(page), { message: "o iframe devia mostrar a página falsa" })
      .toContain("mapa falso");
    expect(google.pedidos(), "depois do toque, um pedido").toBe(1);
    expect(await focoNoIframe(page), "o foco passa para o iframe").toBe(true);
  });

  test("nada salta: a caixa e o iframe têm a mesma altura e o «Abrir» fica no mesmo sítio", async ({
    page,
  }) => {
    await abrirComMapa(page);
    await expect(botaoDoMaps(page)).toBeVisible();

    const caixaAntes = await caixaDe(caixaDoMapa(page), "a caixa do mapa");
    const abrirAntes = await topoNoDocumento(botaoDoMaps(page), "o «Abrir no Google Maps»");
    expect(caixaAntes.height, "guarda: a caixa tem de ter altura a sério").toBeGreaterThan(100);

    await tocarNoMapa(page);

    const iframeDepois = await caixaDe(iframes(page), "o iframe");
    const abrirDepois = await topoNoDocumento(botaoDoMaps(page), "o «Abrir no Google Maps»");
    expect(Math.abs(iframeDepois.height - caixaAntes.height), "altura").toBeLessThanOrEqual(1);
    expect(Math.abs(abrirDepois - abrirAntes), "o «Abrir» não salta").toBeLessThanOrEqual(1);
  });

  test("Tab: o último antes do par, «Mostrar o mapa», «Abrir»; Shift+Tab volta; depois do toque, o iframe", async ({
    page,
  }) => {
    await abrirComMapa(page);
    await expect(botaoDoMaps(page)).toBeVisible();

    // O controlo focável que vem logo antes do botão, no documento, lido do DOM.
    const marcou = await page.evaluate(
      ({ seletor, texto }) => {
        const botao = [...document.querySelectorAll("#visita-nos button")].find(
          (b) => b.textContent.trim() === texto,
        );
        if (botao === undefined) return "o botão não existe";
        const antes = [...document.querySelectorAll(seletor)].filter(
          (el) =>
            el !== botao &&
            (el.compareDocumentPosition(botao) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0 &&
            el.getBoundingClientRect().height > 0,
        );
        const ultimo = antes.at(-1);
        if (ultimo === undefined) return "não há nada antes";
        ultimo.setAttribute("data-teste-antes-do-mapa", "");
        return "ok";
      },
      { seletor: SELETOR_INTERATIVO, texto: TEXTOS_DO_MAPA.mostrarOMapa },
    );
    expect(marcou, "guarda: não encontrei o controlo anterior ao mapa").toBe("ok");
    const antes = page.locator("[data-teste-antes-do-mapa]");

    await focarPorTeclado(page, antes);
    await page.keyboard.press("Tab");
    await expect(botaoMostrar(page)).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(botaoDoMaps(page)).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    await expect(botaoMostrar(page)).toBeFocused();

    await botaoMostrar(page).press("Enter");
    await expect(iframes(page)).toHaveCount(1);
    expect(await focoNoIframe(page), "depois do toque o foco está no iframe").toBe(true);

    await focarPorTeclado(page, botaoDoMaps(page));
    await expect(botaoDoMaps(page), "o «Abrir» continua focável").toBeFocused();
    await page.keyboard.press("Shift+Tab");
    expect(await focoNoIframe(page), "Shift+Tab a partir do «Abrir» volta ao iframe").toBe(true);
  });

  test("Q-04: o «Mostrar o mapa» tem 44 × 44 e anel com contraste", async ({ page }) => {
    await abrirComMapa(page);
    await expect(botaoDoMaps(page)).toBeVisible();

    await focarPorTeclado(page, botaoMostrar(page));
    const botao = await caixaDe(botaoMostrar(page), "o «Mostrar o mapa»");
    expect(botao.height, "altura do «Mostrar o mapa»").toBeGreaterThanOrEqual(44);
    expect(botao.width, "largura do «Mostrar o mapa»").toBeGreaterThanOrEqual(44);
    const anelDoBotao = await medirAnel(botaoMostrar(page));
    expect(anelDoBotao.estilo, "o botão focado tem anel").not.toBe("none");
    expect(anelDoBotao.espessura).toBeGreaterThanOrEqual(2);
    expect(anelDoBotao.cor, "guarda: não li a cor do anel").not.toBeNull();
    expect(anelDoBotao.fundo, "guarda: não li o fundo do painel").not.toBeNull();
    if (anelDoBotao.cor === null || anelDoBotao.fundo === null) return;
    expect(
      contrasteDeCores(anelDoBotao.cor, anelDoBotao.fundo),
      "anel do botão contra a caixa",
    ).toBeGreaterThanOrEqual(3);
  });

  // No Chromium o `<iframe>` nunca casa com `:focus-visible` no documento pai
  // (o foco passa para o documento de dentro) e o pai nunca casa com
  // `:focus-within`, por isso o anel é do invólucro,
  // que o mostra a partir dos eventos de foco da janela (decisão do controlador, 2026-12-03,
  // `P-05.md` 1.4). Mede-se no invólucro, com o iframe a ter o foco.
  test("Q-04: o iframe focado por teclado tem anel visível, com contraste", async ({ page }) => {
    await abrirComMapa(page);
    await tocarNoMapa(page);
    await focarPorTeclado(page, iframes(page));
    expect(await focoNoIframe(page), "guarda: o foco tem de estar no iframe").toBe(true);
    const anelDoIframe = await medirAnel(iframes(page).locator(".."));
    expect(anelDoIframe.estilo, "o invólucro do iframe focado tem anel visível").not.toBe("none");
    expect(anelDoIframe.espessura).toBeGreaterThanOrEqual(2);
    expect(
      anelDoIframe.afastamento,
      "o anel assenta na folga, fora do mapa",
    ).toBeGreaterThanOrEqual(2);
    expect(anelDoIframe.cor, "guarda: não li a cor do anel do iframe").not.toBeNull();
    expect(anelDoIframe.fundo, "guarda: não li o fundo do iframe").not.toBeNull();
    if (anelDoIframe.cor === null || anelDoIframe.fundo === null) return;
    expect(
      contrasteDeCores(anelDoIframe.cor, anelDoIframe.fundo),
      "anel do iframe contra o painel",
    ).toBeGreaterThanOrEqual(3);

    // Sai do iframe (Shift+Tab não, Tab: o «Abrir» vem depois) e o anel vai-se embora.
    await page.keyboard.press("Tab");
    expect(await focoNoIframe(page), "guarda: o foco saiu do iframe").toBe(false);
    const depois = await medirAnel(iframes(page).locator(".."));
    expect(depois.estilo, "sem foco no iframe o invólucro não tem anel").toBe("none");
  });

  test("Q-03: o axe não acha violações graves antes nem depois do toque", async ({ page }) => {
    await abrirComMapa(page);
    await expect(botaoDoMaps(page)).toBeVisible();
    await semViolacoesGraves(page, "antes do toque");

    await tocarNoMapa(page);
    await expect
      .poll(() => textoDoMapaFalso(page), { message: "guarda: o iframe tem de ter carregado" })
      .toContain("mapa falso");
    // O axe não entra no iframe falso, e assim deve ser: só mede o que é nosso.
    await semViolacoesGraves(page, "depois do toque");
  });

  test("sem mapa, como hoje: nenhum botão e nenhum pedido ao Google", async ({ page }) => {
    const google = await contarOGoogle(page);
    await abrirComVisitaNos(page, { tipo: "info", corpo: infoCompleta() });
    await expect(botaoDoMaps(page), "guarda: a secção tem de ter chegado").toBeVisible();
    await page.waitForLoadState("networkidle");

    await expect(botaoMostrar(page)).toHaveCount(0);
    await expect(iframes(page)).toHaveCount(0);
    expect(google.pedidos()).toBe(0);
    // O teste de Tab de `visita-nos.spec.ts` não mudou e corre na mesma corrida.
  });

  test("recarregar volta a pedir o toque", async ({ page }) => {
    const google = await abrirComMapa(page);
    await tocarNoMapa(page);
    await expect.poll(() => google.pedidos(), { message: "guarda: o toque pediu" }).toBe(1);

    await page.reload();
    await expect(botaoMostrar(page), "depois de recarregar, a caixa volta").toBeVisible();
    await page.waitForLoadState("networkidle");

    await expect(iframes(page)).toHaveCount(0);
    expect(google.pedidos(), "recarregar não pede outra vez").toBe(1);
  });

  // Comportamento aceite (Restrição global «Antes do toque»): quem foi ao menu
  // e voltou encontra o mapa que já tinha mostrado, porque a inicial fica
  // montada por baixo do menu.
  test("ir ao menu e voltar mantém o mapa", async ({ page }) => {
    const google = await abrirComMapa(page);
    await tocarNoMapa(page);
    await expect.poll(() => google.pedidos()).toBe(1);

    await page.locator("#ver-a-ementa").click();
    await expect(page).toHaveURL(/\/menu$/);
    await page.getByRole("link", { name: "Voltar" }).click();
    await expect(page).toHaveURL(/\/$/);

    await expect(iframes(page), "o mapa continua lá").toHaveCount(1);
    await expect(botaoMostrar(page)).toHaveCount(0);
    expect(google.pedidos(), "voltar não pede outra vez").toBe(1);
  });
});

// ---------------------------------------------------------------------------
// O pacote de produção, com a CSP de produção (porta 8076)
// ---------------------------------------------------------------------------

const BASE = "http://localhost:8076";

function cspDoHtaccess(): string {
  const texto = readFileSync(
    join(import.meta.dirname, "..", "..", "deploy", "htaccess.exemplo"),
    "utf8",
  );
  const linhas = texto
    .split("\n")
    .filter((linha) => /^\s*Header always set Content-Security-Policy\s+"/.test(linha));
  expect(linhas, "tem de haver exatamente uma linha de CSP no htaccess.exemplo").toHaveLength(1);
  const valor = /"([^"]+)"/.exec(linhas[0] ?? "")?.[1];
  expect(valor, "o valor da CSP tem de se conseguir ler").toBeDefined();
  return valor ?? "";
}

test("sob a CSP de produção, o mapa carrega ao tocar e mais nada", async ({ page }) => {
  const csp = cspDoHtaccess();
  const violacoes: string[] = [];
  page.on("console", (mensagem) => {
    if (/content security policy/i.test(mensagem.text())) violacoes.push(mensagem.text());
  });
  page.on("pageerror", (erro) => {
    violacoes.push(`pageerror: ${erro.message}`);
  });

  await page.route(`${BASE}/`, async (rota) => {
    const resposta = await rota.fetch();
    await rota.fulfill({
      response: resposta,
      headers: { ...resposta.headers(), "content-security-policy": csp },
    });
  });
  const google = await contarOGoogle(page);
  let pedidosAoEvil = 0;
  await page.route("https://evil.example.test/**", async (rota) => {
    pedidosAoEvil += 1;
    await rota.fulfill({ status: 200, contentType: "text/html", body: PAGINA_FALSA });
  });

  await prenderORelogioEm(page, MOMENTOS.qui17h00);
  await fingirEmentaFixa(page);
  await fingirEventosFixos(page, SEM_EVENTOS);
  await fingirAGaleria(page, SEM_FOTOS);
  await fingirInfoFixo(page, infoComMapa());

  const resposta = await page.goto(`${BASE}/`);
  expect(resposta?.status(), "não consegui abrir «/» no pacote de produção").toBe(200);
  expect(
    resposta?.headers()["content-security-policy"],
    "o cabeçalho da CSP tem de ter chegado com o documento",
  ).toBe(csp);

  await expect(botaoMostrar(page), "guarda: a caixa do mapa tem de existir").toBeVisible();
  await page.waitForLoadState("networkidle");
  expect(google.pedidos(), "antes do toque, nada ao Google").toBe(0);
  await expect(iframes(page)).toHaveCount(0);
  expect(violacoes, "antes do toque, nenhuma violação").toEqual([]);

  // Controlo positivo (regra 10): «sem violações» e «a CSP não foi aplicada»
  // davam o mesmo verde. Um iframe para outra origem tem de ser bloqueado.
  await page.evaluate(() => {
    const intruso = document.createElement("iframe");
    intruso.id = "intruso-do-controlo";
    intruso.src = "https://evil.example.test/";
    document.body.append(intruso);
  });
  await expect
    .poll(() => violacoes.some((v) => v.includes("frame-src")), {
      message: "a violação de frame-src do controlo tem de aparecer na consola",
    })
    .toBe(true);
  expect(pedidosAoEvil, "a CSP tem de impedir o pedido à outra origem").toBe(0);
  await page.evaluate(() => {
    document.getElementById("intruso-do-controlo")?.remove();
  });
  violacoes.length = 0;

  await botaoMostrar(page).click();
  await expect(iframes(page)).toHaveCount(1);
  await expect
    .poll(() => textoDoMapaFalso(page), { message: "o iframe devia mostrar a página falsa" })
    .toContain("mapa falso");
  expect(google.pedidos(), "depois do toque, um pedido ao Google").toBe(1);
  expect(violacoes, "depois do toque, nenhuma violação").toEqual([]);
});
