import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import { contraste } from "../src/testes/contraste";
import { SETE_FOTOS } from "../src/testes/galeria";
import { INFO_COM_WIFI, fingirInfoFixo, medirToken } from "./apoio/cabecalho";
import { EMENTA_DE_TESTE, chips, esperarQueAPaginaPare, fingirEmentaFixa } from "./apoio/ementa";
import { AGORA, TRES_EVENTOS } from "../src/testes/eventos";
import { fingirEventosFixos, fingirOCartaz, tituloDosEventos } from "./apoio/eventos";
import { focarPorTeclado } from "./apoio/foco";
import { dialogoAberto, fingirAGaleria, fotosDaGrelha, seccaoDaGaleria } from "./apoio/galeria";
import { instalarPintura } from "./apoio/pintura";

// P-01, Menu (Tomás 2026-11-30): o texto visível diz «menu» e o endereço é `/menu`; os nomes internos ficam.

/**
 * P-01 (ADR 0025), Task 11: a navegação entre a inicial e a ementa, num
 * browser a sério, a 390 × 844 (o viewport do projeto).
 *
 * Escrevem-se contra o comportamento do desenho (secção 6) e não contra o
 * código: o que se prova é o que a pessoa vê (o endereço, o título, o foco, a
 * posição e o que foi pedido à rede), nunca uma peça.
 *
 * **Contagem de pedidos.** Estes testes correm contra o servidor de
 * desenvolvimento, onde o `React.StrictMode` monta cada componente duas vezes
 * e um arranque faz **dois** pedidos, o primeiro cancelado (ver
 * `apoio/ementa.ts`). Por isso "um pedido" nunca se escreve como `=== 1`: o
 * que se prova é **zero** (não houve) contra **mais do que zero** (houve), e,
 * entre duas fases, que a contagem **não cresceu**.
 *
 * Deixa passar: o `popstate` com o rato ou o gesto de recuar do sistema (o
 * `page.goBack()` é o mesmo evento, mas não é o mesmo gesto) e o iOS Safari.
 */

const PIXEL = 1;

type Pedidos = { ementa: number; eventos: number; galeria: number };

/** Conta os pedidos à API pelo caminho, desde que é chamado. */
function contarPedidos(pagina: Page): () => Pedidos {
  const contagem: Pedidos = { ementa: 0, eventos: 0, galeria: 0 };
  pagina.on("request", (pedido) => {
    const caminho = new URL(pedido.url()).pathname;
    if (caminho === "/api/ementa") contagem.ementa += 1;
    if (caminho === "/api/eventos") contagem.eventos += 1;
    if (caminho === "/api/galeria") contagem.galeria += 1;
  });
  return () => ({ ...contagem });
}

test.beforeEach(async ({ page }) => {
  await instalarPintura(page);
  // Quinta-feira à tarde: o relógio fixo, sem parar os temporizadores (o
  // `clock.install` congelava o deslize suave).
  await page.clock.setFixedTime(AGORA);
  await fingirInfoFixo(page, INFO_COM_WIFI);
  await fingirEmentaFixa(page);
  await fingirEventosFixos(page, TRES_EVENTOS);
  await fingirOCartaz(page, { tipo: "chega" });
  await fingirAGaleria(page, SETE_FOTOS);
});

function verAEmenta(pagina: Page): Locator {
  return pagina.locator("#ver-a-ementa");
}

function voltar(pagina: Page): Locator {
  return pagina.getByRole("link", { name: "Voltar" });
}

function h1(pagina: Page, nome: string): Locator {
  return pagina.getByRole("heading", { name: nome, level: 1, exact: true });
}

async function abrirAInicial(pagina: Page): Promise<void> {
  const resposta = await pagina.goto("/");
  expect(resposta?.status(), "não consegui abrir «/»").toBe(200);
  await expect(tituloDosEventos(pagina)).toBeVisible();
  await expect(seccaoDaGaleria(pagina)).toBeVisible();
  await expect(verAEmenta(pagina), "guarda: não encontrei o «Ver o menu»").toBeVisible();
}

async function abrirAEmentaDireto(pagina: Page): Promise<void> {
  const resposta = await pagina.goto("/menu");
  expect(resposta?.status(), "não consegui abrir «/menu»").toBe(200);
  await expect(h1(pagina, "Menu")).toBeVisible();
  await expect(chips(pagina).first(), "guarda: a ementa tem de ter chegado").toBeVisible();
}

/** Desliza sem animação: o relógio fixo congela o deslize suave. */
async function deslizarPara(pagina: Page, topo: number): Promise<void> {
  await pagina.evaluate((y) => {
    window.scrollTo({ top: y, behavior: "instant" });
  }, topo);
  await esperarQueAPaginaPare(pagina);
}

async function scrollY(pagina: Page): Promise<number> {
  return pagina.evaluate(() => window.scrollY);
}

/** O `y` do topo de um elemento em relação ao topo da janela. */
async function topoDe(alvo: Locator): Promise<number> {
  await expect(alvo, "guarda: não encontrei o elemento a medir").toHaveCount(1);
  return alvo.evaluate((el) => el.getBoundingClientRect().top);
}

async function colocarONoTopo(pagina: Page, alvo: Locator): Promise<void> {
  await expect(alvo, "guarda: não encontrei o elemento a pôr no topo").toHaveCount(1);
  const y = await alvo.evaluate((el) => el.getBoundingClientRect().top + window.scrollY);
  await deslizarPara(pagina, y);
}

test.describe("a ementa só se pede ao toque", () => {
  test("em `/`, a ementa não se pede até ao toque", async ({ page }) => {
    const pedidos = contarPedidos(page);
    await abrirAInicial(page);
    await page.waitForLoadState("networkidle");

    expect(pedidos().ementa, "em `/` não há nenhum GET /api/ementa").toBe(0);
    expect(pedidos().eventos, "guarda: os eventos foram pedidos, a contagem anda").toBeGreaterThan(
      0,
    );

    await verAEmenta(page).click();

    await expect(page).toHaveURL(/\/menu$/);
    await expect(h1(page, "Menu")).toBeVisible();
    expect(await page.title()).toBe("Menu · Bar da Tomazia");
    await expect(h1(page, "Menu"), "ao chegar, o foco vai para o <h1>").toBeFocused();
    await expect.poll(() => pedidos().ementa, "agora a ementa pede-se").toBeGreaterThan(0);
  });
});

test.describe("recuar devolve a mesma posição", () => {
  test("o recuar do browser devolve a mesma posição", async ({ page }) => {
    const pedidos = contarPedidos(page);
    await abrirAInicial(page);
    await colocarONoTopo(page, page.locator("#visita-nos"));
    const y = await scrollY(page);
    expect(y, "guarda: a página tem de ter deslizado bastante").toBeGreaterThan(300);

    const antes = pedidos();
    // Um clique que não desloca a página (o do rato levava o botão para a janela).
    await verAEmenta(page).evaluate((el) => {
      if (el instanceof HTMLElement) el.click();
    });
    await expect(page).toHaveURL(/\/menu$/);
    await expect(h1(page, "Menu")).toBeVisible();
    await expect(chips(page).first(), "guarda: a ementa tem de ter chegado").toBeVisible();
    await deslizarPara(page, 500);
    expect(await scrollY(page), "guarda: a ementa deslizou").toBeGreaterThan(300);

    await page.goBack();

    await expect(page).toHaveURL(/\/$/);
    await expect(verAEmenta(page), "o foco volta ao «Ver o menu»").toBeFocused();
    expect(await page.title()).toBe("Bar da Tomazia");
    await esperarQueAPaginaPare(page);
    expect(Math.abs((await scrollY(page)) - y), "a posição devolvida").toBeLessThanOrEqual(PIXEL);

    const depois = pedidos();
    expect(depois.eventos, "os eventos não se pedem outra vez").toBe(antes.eventos);
    expect(depois.galeria, "a galeria não se pede outra vez").toBe(antes.galeria);
    await expect(
      page.locator('main:not([hidden]) [aria-busy="true"]'),
      "nenhum esqueleto na inicial",
    ).toHaveCount(0);
  });

  test("o «Voltar» faz o mesmo, e não duplica a entrada", async ({ page }) => {
    const pedidos = contarPedidos(page);
    await abrirAInicial(page);
    await colocarONoTopo(page, page.locator("#visita-nos"));
    const y = await scrollY(page);
    expect(y, "guarda: a página tem de ter deslizado bastante").toBeGreaterThan(300);

    const antes = pedidos();
    await verAEmenta(page).evaluate((el) => {
      if (el instanceof HTMLElement) el.click();
    });
    await expect(page).toHaveURL(/\/menu$/);
    await expect(chips(page).first(), "guarda: a ementa tem de ter chegado").toBeVisible();
    await deslizarPara(page, 500);

    await expect(voltar(page), "guarda: o «Voltar» existe uma vez").toHaveCount(1);
    await voltar(page).click();

    await expect(page).toHaveURL(/\/$/);
    await expect(verAEmenta(page)).toBeFocused();
    expect(await page.title()).toBe("Bar da Tomazia");
    await esperarQueAPaginaPare(page);
    expect(Math.abs((await scrollY(page)) - y)).toBeLessThanOrEqual(PIXEL);
    expect(pedidos().eventos).toBe(antes.eventos);
    expect(pedidos().galeria).toBe(antes.galeria);
    await expect(page.locator('main:not([hidden]) [aria-busy="true"]')).toHaveCount(0);

    // Uma só entrada: o `goForward()` vai para `/menu` e não para uma cópia
    // de `/`, e daí o recuar volta a `/` (não a um `/menu` duplicado).
    await page.goForward();
    await expect(page).toHaveURL(/\/menu$/);
    await expect(h1(page, "Menu")).toBeVisible();
    await page.goBack();
    await expect(page).toHaveURL(/\/$/);
  });

  test("o «Voltar» com duplo toque não tira a pessoa do site", async ({ page }) => {
    await abrirAInicial(page);
    await verAEmenta(page).evaluate((el) => {
      if (el instanceof HTMLElement) el.click();
    });
    await expect(page).toHaveURL(/\/menu$/);
    await expect(chips(page).first(), "guarda: a ementa tem de ter chegado").toBeVisible();
    const origem = new URL(page.url()).origin;

    await expect(voltar(page), "guarda: o «Voltar» existe uma vez").toHaveCount(1);
    // Dois toques antes de o `popstate` chegar: dois `history.back()` saíam do site.
    await voltar(page).evaluate((el) => {
      if (el instanceof HTMLElement) {
        el.click();
        el.click();
      }
    });

    await expect(page).toHaveURL(/\/$/);
    // Dar tempo a um segundo recuo, se o houvesse, de acontecer.
    await page.waitForTimeout(1000);
    expect(new URL(page.url()).origin, "continua no site").toBe(origem);
    expect(new URL(page.url()).pathname).toBe("/");
    await expect(h1(page, "Bar da Tomazia")).toBeVisible();
  });

  test("entrar direto em `/menu` e tocar em «Voltar»", async ({ page }) => {
    const pedidos = contarPedidos(page);
    await abrirAEmentaDireto(page);
    expect(pedidos().eventos, "entrar em /menu não pede os eventos").toBe(0);

    await expect(voltar(page), "guarda: o «Voltar» existe uma vez").toHaveCount(1);
    await voltar(page).click();

    await expect(page).toHaveURL(/\/$/);
    await expect(h1(page, "Bar da Tomazia")).toBeVisible();
    await expect(tituloDosEventos(page)).toBeVisible();
    expect(await scrollY(page), "uma inicial que ainda não existia abre no topo").toBe(0);
    expect(pedidos().eventos, "agora os eventos pedem-se").toBeGreaterThan(0);
  });
});

test.describe("fechar o que ficou aberto", () => {
  test("recuar com o Visualizador aberto chega à ementa a deslizar", async ({ page }) => {
    await abrirAEmentaDireto(page);
    await voltar(page).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(seccaoDaGaleria(page)).toBeVisible();

    const foto = fotosDaGrelha(page).first().getByRole("button");
    await foto.scrollIntoViewIfNeeded();
    await foto.click();
    await expect(dialogoAberto(page), "guarda: o Visualizador abriu").toBeVisible();
    await expect(
      page.locator("body"),
      "guarda: com o Visualizador aberto o fundo não desliza",
    ).toHaveClass(/sem-deslizar/);

    await page.goBack();

    await expect(page).toHaveURL(/\/menu$/);
    await expect(h1(page, "Menu")).toBeVisible();
    await expect(dialogoAberto(page), "o diálogo da inicial fechou").toHaveCount(0);
    await expect(page.locator("body")).not.toHaveClass(/sem-deslizar/);
    await expect(page.locator("body")).toHaveCSS("overflow", "visible");

    await page.mouse.wheel(0, 400);
    await expect
      .poll(() => scrollY(page), { message: "a ementa tem de deslizar" })
      .toBeGreaterThan(0);
  });
});

test.describe("recuar entre chips e âncoras antigas", () => {
  test("recuar de um chip para a entrada sem fragmento repõe a posição", async ({ page }) => {
    // Os chips são `<a href="#...">` que o browser segue sozinho: o `App` grava a posição
    // da entrada de onde se sai (captura de cliques em ligações de fragmento), porque com
    // `scrollRestoration` manual nada a repunha e recuar levava ao topo.
    await abrirAEmentaDireto(page);
    await deslizarPara(page, 120);
    const y = await scrollY(page);
    expect(y, "guarda: a ementa deslizou").toBeGreaterThan(100);

    // Clique pelo rato, nas coordenadas do chip: o `click()` do Playwright faz
    // `scrollIntoViewIfNeeded` e, num elemento `fixed`, leva o documento ao topo
    // antes do clique, o que apagava a posição que este teste quer medir.
    const caixa = await chips(page).nth(2).boundingBox();
    expect(caixa, "guarda: o chip tem caixa").not.toBeNull();
    await page.mouse.click((caixa?.x ?? 0) + (caixa?.width ?? 0) / 2, (caixa?.y ?? 0) + 10);
    await esperarQueAPaginaPare(page);
    expect(page.url(), "guarda: o chip pôs um fragmento").toMatch(/#ementa-/);
    expect(await scrollY(page), "guarda: o chip deslizou a página").toBeGreaterThan(y + 50);

    await page.goBack();

    await expect(page).toHaveURL(/\/menu$/);
    await esperarQueAPaginaPare(page);
    expect(Math.abs((await scrollY(page)) - y), "a posição de antes do chip").toBeLessThanOrEqual(
      PIXEL,
    );
  });

  test("recuar entre chips põe a secção a `--ancora-ementa`", async ({ page }) => {
    await abrirAEmentaDireto(page);
    const ancora = await medirToken(page, "--ancora-ementa");
    expect(
      ancora.altura,
      `não consegui resolver --ancora-ementa («${ancora.bruto}»)`,
    ).toBeGreaterThan(0);
    const slug2 = EMENTA_DE_TESTE.categorias[1]?.slug;
    expect(slug2, "guarda: a fixtura tem uma 2.ª categoria").toBeDefined();
    const seccao2 = page.locator(`section[id="ementa-${slug2 ?? ""}"]`);

    await chips(page).nth(1).click();
    await esperarQueAPaginaPare(page);
    await chips(page).nth(3).click();
    await esperarQueAPaginaPare(page);
    const aoSegundo = await topoDe(seccao2);
    expect(aoSegundo, "guarda: o 4.º chip afastou a 2.ª secção do sítio").not.toBeCloseTo(
      ancora.altura,
      0,
    );

    await page.goBack();
    await esperarQueAPaginaPare(page);

    expect(page.url()).toMatch(new RegExp(`/menu#ementa-${slug2 ?? ""}$`));
    expect(Math.abs((await topoDe(seccao2)) - ancora.altura)).toBeLessThanOrEqual(2);
  });

  test("as âncoras antigas vão para `/menu`", async ({ page }) => {
    const slug2 = EMENTA_DE_TESTE.categorias[1]?.slug;
    expect(slug2, "guarda: a fixtura tem uma 2.ª categoria").toBeDefined();

    await page.goto(`/#ementa-${slug2 ?? ""}`);
    await expect(page).toHaveURL(new RegExp(`/menu#ementa-${slug2 ?? ""}$`));
    await expect(h1(page, "Menu")).toBeVisible();
    const seccao = page.locator(`section[id="ementa-${slug2 ?? ""}"]`);
    await expect(seccao, "quando a ementa chega").toBeVisible();
    await esperarQueAPaginaPare(page);

    const ancora = await medirToken(page, "--ancora-ementa");
    expect(
      ancora.altura,
      `não consegui resolver --ancora-ementa («${ancora.bruto}»)`,
    ).toBeGreaterThan(0);
    expect(Math.abs((await topoDe(seccao)) - ancora.altura)).toBeLessThanOrEqual(2);

    await page.goto("/#ementa");
    await expect(page).toHaveURL(/\/menu$/);
    await expect(h1(page, "Menu")).toBeVisible();
  });

  // P-01, Menu (Tomás 2026-11-30): o endereço `/ementa` passou a `/menu`, sem
  // deixar entrada no histórico (o recuar não volta a `/ementa`).
  test("o `/ementa` antigo vai para `/menu` com replaceState", async ({ page }) => {
    await page.goto("/");
    await expect(h1(page, "Bar da Tomazia")).toBeVisible();
    const resposta = await page.goto("/ementa");
    expect(resposta?.status(), "o fallback do SPA tem de servir /ementa").toBe(200);
    await expect(page).toHaveURL(/\/menu$/);
    await expect(h1(page, "Menu")).toBeVisible();
    expect(await page.title()).toBe("Menu · Bar da Tomazia");
    const entradas = await page.evaluate(() => history.length);
    await page.goBack();
    await expect(page, "o recuar volta à inicial, não a `/ementa`").toHaveURL(/\/$/);
    expect(entradas, "guarda: havia uma entrada antes").toBeGreaterThan(1);
  });

  test("um caminho desconhecido abre a inicial", async ({ page }) => {
    const resposta = await page.goto("/qualquer-coisa");
    expect(resposta?.status(), "não consegui abrir o caminho").toBe(200);
    await expect(h1(page, "Bar da Tomazia")).toBeVisible();
    expect(await page.title()).toBe("Bar da Tomazia");
  });
});

async function semViolacoesGraves(pagina: Page, ecra: string): Promise<void> {
  const resultado = await new AxeBuilder({ page: pagina }).analyze();
  const graves = resultado.violations.filter(
    (violacao) => violacao.impact === "serious" || violacao.impact === "critical",
  );
  expect(
    graves.map(
      (violacao) =>
        `[${ecra}] ${violacao.id} (${violacao.impact ?? "sem impacto"}): ${violacao.help} ` +
        `em ${violacao.nodes.map((no) => no.target.join(" ")).join(", ")}`,
    ),
  ).toEqual([]);
}

test.describe("Q-03 e Q-04", () => {
  test("Q-03: o axe nas duas páginas, e na inicial depois de ir e voltar", async ({ page }) => {
    await abrirAInicial(page);
    await semViolacoesGraves(page, "inicial");

    await abrirAEmentaDireto(page);
    await semViolacoesGraves(page, "ementa");

    // As duas páginas montadas, uma `hidden`.
    await voltar(page).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(tituloDosEventos(page)).toBeVisible();
    await expect(
      page.locator("main[hidden]"),
      "guarda: a ementa ficou montada e escondida",
    ).toHaveCount(1);
    await semViolacoesGraves(page, "inicial depois de ir e voltar");
  });

  test("Q-04: «Ver o menu» e «Voltar» têm 44 px, anel e contraste", async ({ page }) => {
    async function medirOControlo(alvo: Locator, nome: string): Promise<void> {
      await expect(alvo, `guarda: não encontrei ${nome}`).toHaveCount(1);
      await alvo.scrollIntoViewIfNeeded();
      await focarPorTeclado(page, alvo);
      const medida = await alvo.evaluate((el) => {
        const caixa = el.getBoundingClientRect();
        const estilo = getComputedStyle(el);
        const pintura = window.__pintura;
        if (pintura === undefined) throw new Error("os ajudantes de pintura não estão instalados");
        return {
          altura: caixa.height,
          largura: caixa.width,
          estilo: estilo.outlineStyle,
          espessura: Number.parseFloat(estilo.outlineWidth),
          cor: estilo.outlineColor,
          fundo: pintura.medir(el).fundo,
        };
      });
      expect(medida.altura, `${nome}: altura`).toBeGreaterThanOrEqual(44 - PIXEL);
      expect(medida.largura, `${nome}: largura`).toBeGreaterThanOrEqual(44 - PIXEL);
      expect(medida.estilo, `${nome}: sem anel`).not.toBe("none");
      expect(medida.espessura, `${nome}: espessura do anel`).toBeGreaterThan(0);
      expect(medida.fundo, `${nome}: não consegui ler o fundo do âmbito`).not.toBeNull();
      const razao = contraste(medida.cor, medida.fundo ?? "");
      expect(
        razao,
        `${nome}: o anel dá ${razao.toFixed(2)} contra o fundo (Q-04 pede 3)`,
      ).toBeGreaterThanOrEqual(3);
    }

    await abrirAInicial(page);
    await medirOControlo(verAEmenta(page), "«Ver o menu»");

    await abrirAEmentaDireto(page);
    await medirOControlo(voltar(page), "«Voltar»");
  });

  // P-01 (Task 15): o R-03 pôs o `:root` no creme e o `color-scheme` por âmbito.
  // O «Ver o menu» é dourado no destaque do cartão de cima: o texto contra o
  // dourado tem de dar 4,5 (1.4.3) e a borda contra o destaque 3 (1.4.11), lidos
  // do que está pintado depois da junção, não dos tokens.
  test("«Ver o menu»: o texto e a borda continuam a contrastar no destaque", async ({ page }) => {
    await abrirAInicial(page);
    const botao = verAEmenta(page);
    await expect(botao, "guarda: não encontrei o «Ver o menu»").toHaveCount(1);
    const cores = await botao.evaluate((el) => {
      const estilo = getComputedStyle(el);
      const pintura = window.__pintura;
      if (pintura === undefined) throw new Error("os ajudantes de pintura não estão instalados");
      return {
        variante: el.getAttribute("data-variante"),
        texto: estilo.color,
        preenchimento: estilo.backgroundColor,
        borda: estilo.borderTopColor,
        espessura: Number.parseFloat(estilo.borderTopWidth),
        destaque: pintura.medir(el).fundo,
        dentroDoDestaque: el.closest(".superficie-destaque") !== null,
      };
    });
    expect(cores.variante, "guarda: o «Ver o menu» é a variante dourada").toBe("dourado");
    expect(cores.dentroDoDestaque, "guarda: o botão está no destaque").toBe(true);
    expect(cores.destaque, "não consegui ler o fundo do destaque").not.toBeNull();
    expect(cores.espessura, "o dourado tem borda").toBeGreaterThan(0);
    const doTexto = contraste(cores.texto, cores.preenchimento);
    expect(doTexto, `texto × dourado dá ${doTexto.toFixed(2)}`).toBeGreaterThanOrEqual(4.5);
    const daBorda = contraste(cores.borda, cores.destaque ?? "");
    expect(daBorda, `borda × destaque dá ${daBorda.toFixed(2)}`).toBeGreaterThanOrEqual(3);
  });

  // P-01 (Task 15, ronda 1 da ui-ux): o texto do «Voltar» começa onde começa o
  // texto do `<h1>` (±2 px), e o anel de foco fica a ≥ 4 px da borda do ecrã.
  // Mede-se o **texto** dos dois com um `Range`, não as caixas: o `<h1>` tem
  // `px-4` dentro da caixa e o «Voltar» tem borda e padding.
  for (const largura of [360, 390]) {
    test(`«Voltar» alinhado com o título, e a ${String(largura)} px o anel cabe`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: largura, height: 800 });
      await abrirAEmentaDireto(page);
      const alturaDoBotao = await voltar(page).evaluate((el) => el.getBoundingClientRect().height);
      await focarPorTeclado(page, voltar(page));
      const medida = await voltar(page).evaluate((el) => {
        const inicioDoTexto = (elemento: Element | null): number | null => {
          if (elemento === null) return null;
          const intervalo = document.createRange();
          intervalo.selectNodeContents(elemento);
          const caixas = intervalo.getClientRects();
          return caixas.length === 0 ? null : (caixas[0]?.left ?? null);
        };
        const caixa = el.getBoundingClientRect();
        const estilo = getComputedStyle(el);
        const main = el.closest("main");
        return {
          foco: el.matches(":focus-visible"),
          estiloDoAnel: estilo.outlineStyle,
          esquerda: caixa.left,
          direita: caixa.right,
          largura: caixa.width,
          anel:
            Number.parseFloat(estilo.outlineWidth) + Number.parseFloat(estilo.outlineOffset || "0"),
          textoDoVoltar: inicioDoTexto(el),
          inicioDoTitulo: inicioDoTexto(main?.querySelector("h1") ?? null),
          larguraDoEcra: document.documentElement.clientWidth,
        };
      });
      expect(medida.foco, "guarda: o «Voltar» tem de ter o foco visível").toBe(true);
      expect(medida.estiloDoAnel, "guarda: sem anel não há nada a medir").not.toBe("none");
      expect(medida.anel, "guarda: não consegui ler o anel").toBeGreaterThan(0);
      expect(medida.textoDoVoltar, "guarda: não medi o texto do «Voltar»").not.toBeNull();
      expect(medida.inicioDoTitulo, "guarda: não medi o texto do `<h1>`").not.toBeNull();
      expect(
        Math.abs((medida.textoDoVoltar ?? 0) - (medida.inicioDoTitulo ?? 0)),
        `o texto do «Voltar» (${String(medida.textoDoVoltar)}) e o do <h1> ` +
          `(${String(medida.inicioDoTitulo)}) começam no mesmo sítio`,
      ).toBeLessThanOrEqual(2);
      expect(
        medida.esquerda - medida.anel,
        `o anel fica a menos de 4 px da borda (${String(medida.esquerda)} − ${String(medida.anel)})`,
      ).toBeGreaterThanOrEqual(4);
      expect(medida.direita + medida.anel, "o anel sai do ecrã à direita").toBeLessThanOrEqual(
        medida.larguraDoEcra,
      );
      expect(medida.largura, "o alvo tem 44 px de largura").toBeGreaterThanOrEqual(44 - PIXEL);
      expect(alturaDoBotao, "o alvo tem 44 px de altura").toBeGreaterThanOrEqual(44 - PIXEL);
    });
  }
});
