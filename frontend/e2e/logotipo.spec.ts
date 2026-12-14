import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import { NOME_DO_BAR } from "../src/testes/marca";
import {
  INFO_COM_WIFI,
  TEXTOS_DO_WIFI,
  abrirAPaginaPublica,
  botaoDoWifi,
  cabecalho,
  medirToken,
} from "./apoio/cabecalho";
import { chips, esperarQueAPaginaPare } from "./apoio/ementa";

// P-01, Menu (Tomás 2026-11-30): o texto visível diz «menu» e o endereço é `/menu`; os nomes internos ficam.

/**
 * F3-08, secção 8 ("Testes de componente e e2e"): o logótipo no cabeçalho,
 * medido no browser a 360, 390 e 1024 px.
 *
 * Os que **já passam hoje** são guardas de regressão pedidos pela
 * especificação ("o cabeçalho continua com 61 px", "--ancora-ementa vale o
 * mesmo", "o botão WiFi continua"): estão assinalados com «GUARDA». Todos os
 * outros falham hoje porque não há `<img>` no `<h1>`, e dizem-no por essa
 * razão (o guarda `logotipo()` espera o elemento e falha com mensagem sobre
 * ele, não com um timeout genérico).
 *
 * Assume: o `<img>` está dentro do `<header>`; o dev server (porta 8075 do
 * `playwright.config.ts`) serve `public/` na raiz.
 *
 * R-02, D4: substitui a F3-08 «o logótipo substitui o texto». O `<h1>` é o
 * texto «Bar da Tomazia» do cartão de cima e a imagem do logótipo é
 * decorativa (`alt=""`), fora de qualquer `<h1>`.
 *
 * R-04 (ADR 0031): substitui a parte «não é uma ligação» da D4. O logótipo
 * fica dentro de um `<a href="/">` chamado «Bar da Tomazia, página inicial», e é a segunda
 * paragem de `Tab`. O resto do comportamento está em
 * `e2e/logotipo-inicio.spec.ts`.
 */

const PIXEL = 1.1;

/** O logótipo: o único `<img>` do cabeçalho (R-02, D4: já não está no `<h1>`). */
function logotipo(pagina: Page): Locator {
  return pagina.locator("header img");
}

async function caixa(alvo: Locator, quem: string) {
  await expect(
    alvo,
    `não encontrei ${quem}: falta o elemento, não é um tamanho errado`,
  ).toHaveCount(1, {
    timeout: 5_000,
  });
  const medida = await alvo.boundingBox({ timeout: 5_000 });
  expect(medida, `não consegui medir ${quem}`).not.toBeNull();
  return medida as NonNullable<typeof medida>;
}

/** O `<img>` carregou de verdade (não é o `alt` a fazer de texto). */
async function carregado(alvo: Locator): Promise<{ atual: string; natural: number }> {
  await expect(
    alvo,
    "não encontrei o <img> do logótipo: falta o elemento, não é um ficheiro",
  ).toHaveCount(1, {
    timeout: 5_000,
  });
  await expect
    .poll(() => alvo.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0), {
      message: "o logótipo não carregou (404 ou ficheiro inválido): era o `alt` que aparecia",
      timeout: 10_000,
    })
    .toBe(true);
  return alvo.evaluate((img: HTMLImageElement) => ({
    atual: img.currentSrc,
    natural: img.naturalWidth,
  }));
}

test.describe("o <h1> e o logótipo (R-02, D4)", () => {
  // P-01 (ADR 0025): o `<h1>` «Bar da Tomazia» e o cartão de cima são da
  // inicial; o logótipo está no cabeçalho, comum às duas páginas, e estes
  // testes abrem `/` para medirem tudo com o cartão de cima presente.
  test("um só <h1>, com texto «Bar da Tomazia», no cartão de cima", async ({ page }) => {
    await abrirAPaginaPublica(page, INFO_COM_WIFI, "/");

    await expect(page.locator("h1")).toHaveCount(1);
    const titulo = page.getByRole("heading", {
      level: 1,
      name: NOME_DO_BAR,
      exact: true,
    });
    await expect(titulo).toHaveCount(1);
    await expect(titulo).toHaveText(NOME_DO_BAR);
    await expect(page.locator(".superficie-destaque h1")).toHaveCount(1);
    await expect(page.locator("header h1")).toHaveCount(0);
  });

  test("o logótipo é decorativo", async ({ page }) => {
    await abrirAPaginaPublica(page, INFO_COM_WIFI, "/");
    const img = logotipo(page);
    await caixa(img, "o <img> do logótipo");

    expect(await img.getAttribute("alt"), "alt vazio: o nome está no <h1>").toBe("");
    expect(await img.evaluate((el) => el.closest("h1") === null), "fora de qualquer <h1>").toBe(
      true,
    );
  });

  test("o <img> tem alt vazio, 44×44, srcset 1x/2x/3x, sem lazy e sem style inline", async ({
    page,
  }) => {
    await abrirAPaginaPublica(page, INFO_COM_WIFI, "/");
    const img = logotipo(page);
    await caixa(img, "o <img> do logótipo");

    expect(await img.getAttribute("alt")).toBe("");
    expect(await img.getAttribute("width")).toBe("44");
    expect(await img.getAttribute("height")).toBe("44");
    expect(await img.getAttribute("src")).toBe("/marca/logo-88.webp");
    expect(await img.getAttribute("loading"), "acima da dobra: nunca lazy").not.toBe("lazy");
    expect(await img.getAttribute("fetchpriority")).toBeNull();
    expect(await img.getAttribute("style"), "CSP e ADR 0008: sem style inline").toBeNull();

    const srcset = ((await img.getAttribute("srcset")) ?? "").split(",").map((p) => p.trim());
    expect(srcset).toEqual([
      "/marca/logo-44.webp 1x",
      "/marca/logo-88.webp 2x",
      "/marca/logo-132.webp 3x",
    ]);
  });

  // R-04 (ADR 0031): era «não é uma ligação nem um botão, e não é focável» (R-02, D4).
  test("está dentro de uma ligação para `/`, «Bar da Tomazia, página inicial», do mesmo tamanho", async ({
    page,
  }) => {
    await abrirAPaginaPublica(page, INFO_COM_WIFI, "/");
    const img = logotipo(page);
    const daImagem = await caixa(img, "o <img> do logótipo");

    const estado = await img.evaluate((el) => {
      const ligacao = el.closest("a");
      return {
        href: ligacao?.getAttribute("href") ?? null,
        nome: ligacao?.getAttribute("aria-label") ?? null,
        tabindexDaImagem: el.getAttribute("tabindex"),
      };
    });
    expect(estado.href).toBe("/");
    expect(estado.nome).toBe(TEXTOS_DO_WIFI.paginaInicial);
    expect(estado.tabindexDaImagem, "a paragem é a ligação, não a imagem").toBeNull();
    const daLigacao = await caixa(
      cabecalho(page).getByRole("link", { name: TEXTOS_DO_WIFI.paginaInicial, exact: true }),
      "a ligação do logótipo",
    );
    expect(daLigacao.width).toBeCloseTo(daImagem.width, 0);
    expect(daLigacao.height).toBeCloseTo(daImagem.height, 0);
  });

  test("a ordem de tabulação: Saltar para o conteúdo, logótipo, Pausar o vídeo, WiFi, Voltar, chips (Q-04)", async ({
    page,
  }) => {
    // P-01 (ADR 0025): em `/menu` são 4 paragens: o salto, o «WiFi», o
    // «Voltar» (novo, no topo do `<main>`, não no cabeçalho) e o primeiro chip; o texto do salto passou
    // a «Saltar para o conteúdo». R-04 (ADR 0031): o logótipo passa a ser a segunda paragem.
    await abrirAPaginaPublica(page);
    await caixa(
      logotipo(page),
      "o <img> do logótipo (sem ele a ordem não mudou, mas nada foi provado)",
    );

    const nomes: string[] = [];
    await page.locator("body").press("Tab");
    for (let i = 0; i < 6; i += 1) {
      nomes.push(
        await page.evaluate(() => {
          const ativo = document.activeElement;
          if (ativo === null || ativo === document.body) return "(corpo)";
          const dentroDaBarra = ativo.closest("[id*=barra], nav") !== null;
          const nome = ativo.getAttribute("aria-label") ?? (ativo.textContent ?? "").trim();
          return `${ativo.tagName.toLowerCase()}|${nome}|${String(dentroDaBarra)}`;
        }),
      );
      // Só avança entre leituras: o `Tab` depois da última deixava o foco na 6.ª paragem.
      if (i < 5) await page.keyboard.press("Tab");
    }
    expect(nomes[0]).toBe(`a|${TEXTOS_DO_WIFI.saltar}|false`);
    expect(nomes[1]).toBe(`a|${TEXTOS_DO_WIFI.paginaInicial}|false`);
    // R-05: o botão de pausar o vídeo está à esquerda do «WiFi» e é uma paragem.
    expect(nomes[2]).toBe("button|Pausar o vídeo de fundo|false");
    expect(nomes[3]).toBe(`button|${TEXTOS_DO_WIFI.wifi}|false`);
    expect(nomes[4]).toBe("a|Voltar|false");
    expect(nomes[5], "a sexta paragem é um chip, não a imagem").not.toMatch(/^img\|/);
    await expect(chips(page).first()).toBeFocused();
  });

  test("o botão «WiFi» continua no cabeçalho, à direita do logótipo (GUARDA)", async ({ page }) => {
    await abrirAPaginaPublica(page);
    await expect(botaoDoWifi(page)).toBeVisible();
    await expect(cabecalho(page).getByRole("button", { name: "WiFi", exact: true })).toHaveCount(1);
  });
});

test.describe("o srcset serve o ficheiro certo para cada densidade", () => {
  for (const [densidade, ficheiro, lado] of [
    [1, "logo-44.webp", 44],
    [2, "logo-88.webp", 88],
    [3, "logo-132.webp", 132],
  ] as const) {
    test.describe(`${String(densidade)}x`, () => {
      test.use({ deviceScaleFactor: densidade });

      test(`escolhe ${ficheiro} (${String(lado)} px naturais)`, async ({ page }) => {
        await abrirAPaginaPublica(page);
        const lido = await carregado(logotipo(page));
        expect(lido.atual.endsWith(`/marca/${ficheiro}`)).toBe(true);
        // Com descritor de densidade, `naturalWidth` é a largura real a dividir
        // pela densidade (88 px a 2x dá 44): o que se verifica é o produto.
        expect(lido.natural * densidade).toBe(lado);
      });
    });
  }
});

for (const largura of [360, 390]) {
  test.describe(`${String(largura)} px`, () => {
    test.use({ viewport: { width: largura, height: largura === 360 ? 800 : 844 } });

    test("nada transborda, o logótipo mede 44×44 e o WiFi fica a 16 px do bordo", async ({
      page,
    }) => {
      await abrirAPaginaPublica(page);
      const logo = await caixa(logotipo(page), "o logótipo");
      const wifi = await caixa(botaoDoWifi(page), "o botão WiFi");

      const doc = await page.evaluate(() => ({
        scroll: document.documentElement.scrollWidth,
        cliente: document.documentElement.clientWidth,
      }));
      expect(doc.scroll, "scrollWidth == clientWidth: sem deslize para o lado").toBe(doc.cliente);

      expect(logo.width).toBeCloseTo(44, 0);
      expect(logo.height).toBeCloseTo(44, 0);
      expect(logo.x, "o logótipo começa na margem da coluna").toBeCloseTo(16, 0);

      expect(wifi.width).toBeGreaterThanOrEqual(79 - PIXEL);
      expect(wifi.height).toBeGreaterThanOrEqual(44 - PIXEL);
      expect(largura - (wifi.x + wifi.width), "aresta direita a 16 px").toBeCloseTo(16, 0);

      expect(logo.x + logo.width, "não se sobrepõem").toBeLessThanOrEqual(wifi.x - PIXEL);
      expect(logo.y, "dentro do cabeçalho").toBeGreaterThanOrEqual(0);
      expect(logo.y + logo.height).toBeLessThanOrEqual(61 + PIXEL);
    });

    test("GUARDA: o cabeçalho tem 61 px e --ancora-ementa vale 138 px", async ({ page }) => {
      await abrirAPaginaPublica(page);
      const cab = await caixa(cabecalho(page), "o cabeçalho");
      expect(cab.height).toBeCloseTo(61, 0);

      const ancora = await medirToken(page, "--ancora-ementa");
      expect(
        ancora.altura,
        `não consegui resolver --ancora-ementa («${ancora.bruto}»)`,
      ).toBeGreaterThan(0);
      expect(ancora.altura).toBeCloseTo(138, 0);
      const altura = await medirToken(page, "--altura-cabecalho");
      expect(altura.altura).toBeCloseTo(61, 0);
    });

    test("o círculo vê-se inteiro: o <img> não é esmagado nem cortado", async ({ page }) => {
      await abrirAPaginaPublica(page);
      await carregado(logotipo(page));
      const logo = await caixa(logotipo(page), "o logótipo");
      expect(logo.width).toBeCloseTo(logo.height, 0);
      const estilo = await logotipo(page).evaluate((el) => {
        const e = getComputedStyle(el);
        return { display: e.display, flexShrink: e.flexShrink };
      });
      expect(estilo.display, "`block` (secção 2)").toBe("block");
      expect(estilo.flexShrink, "`shrink-0` (secção 2)").toBe("0");
    });
  });
}

test.describe("1024 px", () => {
  test.use({ viewport: { width: 1024, height: 768 }, isMobile: false, hasTouch: false });

  test("o logótipo não cresce e alinha com a coluna", async ({ page }) => {
    await abrirAPaginaPublica(page);
    const logo = await caixa(logotipo(page), "o logótipo");
    const cartao = await caixa(page.locator('section[id^="ementa-"]').first(), "o primeiro cartão");

    expect(logo.width).toBeCloseTo(44, 0);
    expect(logo.height).toBeCloseTo(44, 0);
    expect(logo.x, "alinha com a coluna dos cartões").toBeCloseTo(cartao.x, 0);

    const doc = await page.evaluate(() => [
      document.documentElement.scrollWidth,
      document.documentElement.clientWidth,
    ]);
    expect(doc[0]).toBe(doc[1]);
  });

  test("GUARDA: o cabeçalho continua a 61 px", async ({ page }) => {
    await abrirAPaginaPublica(page);
    expect((await caixa(cabecalho(page), "o cabeçalho")).height).toBeCloseTo(61, 0);
  });
});

test.describe("scroll, Q-03", () => {
  test("ao deslizar até ao rodapé o logótipo fica visível e no mesmo sítio", async ({ page }) => {
    await abrirAPaginaPublica(page);
    const antes = await caixa(logotipo(page), "o logótipo");

    await page.evaluate(() => {
      window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" });
    });
    await esperarQueAPaginaPare(page);

    expect(await page.evaluate(() => window.scrollY), "guarda: a página deslizou").toBeGreaterThan(
      500,
    );
    await expect(logotipo(page)).toBeInViewport({ ratio: 1 });
    const depois = await caixa(logotipo(page), "o logótipo depois do scroll");
    expect(depois).toEqual(antes);
  });

  test("axe sem violações graves na página com o logótipo", async ({ page }) => {
    await abrirAPaginaPublica(page);
    await carregado(logotipo(page));

    const resultado = await new AxeBuilder({ page }).analyze();
    const graves = resultado.violations.filter(
      (v) => v.impact === "serious" || v.impact === "critical",
    );
    expect(graves.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
    expect(
      resultado.violations.filter((v) => v.id === "image-alt" || v.id === "page-has-heading-one"),
    ).toEqual([]);
  });
});
