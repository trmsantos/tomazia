import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import { TEXTOS as TD } from "../src/pages/gestao/definicoes/textos";
import { SETE_FOTOS } from "../src/testes/galeria";
import { AGORA, TRES_EVENTOS } from "../src/testes/eventos";
import { TEXTOS_DO_WIFI as TW } from "../src/testes/cabecalho";
import { TEXTOS_DA_GESTAO as TG } from "../src/testes/gestao";
import { INFO_COM_WIFI, fingirInfoFixo } from "./apoio/cabecalho";
import { chips, esperarQueAPaginaPare, fingirEmentaFixa } from "./apoio/ementa";
import { fingirEventosFixos, fingirOCartaz, tituloDosEventos } from "./apoio/eventos";
import { focarPorTeclado } from "./apoio/foco";
import { fingirAGaleria, seccaoDaGaleria } from "./apoio/galeria";
import { ecraChamado, esperarAnimacoes } from "./apoio/gestao-ecras";
import { instalarPintura } from "./apoio/pintura";

// P-01, Menu (Tomás 2026-11-30): o texto visível diz «menu» e o endereço é `/menu`; os nomes internos ficam.

/**
 * R-04 (ADR 0031): o logótipo volta ao início, no público e na gestão, num
 * browser a sério.
 *
 * **Prova:**
 * - no público, `/menu` → logótipo → `/` no topo, entrando direto e vindo da
 *   inicial a meio (decisão do Tomás, 2026-12-11: ao contrário do «Voltar»,
 *   não devolve a posição);
 *   na inicial, o logótipo leva ao topo sem entrada nova no histórico, e com
 *   movimento reduzido chega lá sem deslizar;
 * - na gestão, `/gestao/eventos` → logótipo → `/gestao`, a 390 (o logótipo do
 *   cabeçalho do telemóvel) e a 1024 (o da coluna); com alterações por guardar,
 *   pergunta antes de sair;
 * - em cada largura há **um** logótipo visível e focável, com 44 × 44, e o anel
 *   de foco desenha-se inteiro: nem a janela nem um antepassado com `overflow`
 *   o cortam;
 * - o axe continua sem violações sérias nem críticas.
 *
 * **Deixa passar:** o contraste do anel, que já é medido em cada paragem de
 * `Tab` pela `gestao-alvos-e-foco.spec.ts` (gestão) e pela varredura da
 * `ementa-acessibilidade.spec.ts` (público); e o Ctrl+clique, que abre outro
 * separador e se prova no jsdom (`CabecalhoLogotipo.test.tsx`,
 * `MolduraDaGestao.test.tsx`).
 *
 * **Sem backend.** Tudo o que a página pede é fingido por `page.route`, e uma
 * rede de segurança aborta qualquer outro `/api/` em vez de o deixar passar
 * pelo proxy do Vite para um uvicorn local (regra 3 do `CLAUDE.md`).
 */

type Anel = {
  estilo: string;
  espessura: number;
  /** Quanto o anel se desenha para fora da caixa: afastamento + espessura. */
  fora: number;
  largura: number;
  altura: number;
  /** O que corta o anel: a janela ou um antepassado com `overflow`. Vazio é bom. */
  cortes: string[];
};

/** Mede o anel do controlo focado e o que o corta. Só serve com o foco lá. */
async function medirAnel(alvo: Locator): Promise<Anel> {
  return alvo.evaluate((elemento) => {
    if (elemento !== document.activeElement) throw new Error("o controlo a medir não tem foco");
    const estilo = getComputedStyle(elemento);
    const espessura = Number.parseFloat(estilo.outlineWidth);
    const fora = Number.parseFloat(estilo.outlineOffset) + espessura;
    const caixa = elemento.getBoundingClientRect();
    const anel = {
      esquerda: caixa.left - fora,
      topo: caixa.top - fora,
      direita: caixa.right + fora,
      fundo: caixa.bottom + fora,
    };
    const cortes: string[] = [];
    if (
      anel.esquerda < 0 ||
      anel.topo < 0 ||
      anel.direita > window.innerWidth ||
      anel.fundo > window.innerHeight
    ) {
      cortes.push("a janela");
    }
    for (let pai = elemento.parentElement; pai !== null; pai = pai.parentElement) {
      const doPai = getComputedStyle(pai);
      if (doPai.overflowX === "visible" && doPai.overflowY === "visible") continue;
      const corte = pai.getBoundingClientRect();
      if (
        anel.esquerda < corte.left ||
        anel.topo < corte.top ||
        anel.direita > corte.right ||
        anel.fundo > corte.bottom
      ) {
        // Etiqueta e classes separadas por pontos, como num seletor: um `class="…"` escrito
        // aqui passava por lista de classes na varredura de `escala-de-espacamento.test.ts`.
        cortes.push(`${pai.tagName.toLowerCase()}.${pai.className.trim().split(/\s+/).join(".")}`);
      }
    }
    return {
      estilo: estilo.outlineStyle,
      espessura,
      fora,
      largura: caixa.width,
      altura: caixa.height,
      cortes,
    };
  });
}

/** Foca por teclado (para acender o `:focus-visible`) e exige o anel inteiro e o alvo de 44. */
async function exigirAnelInteiro(pagina: Page, alvo: Locator, onde: string): Promise<void> {
  await focarPorTeclado(pagina, alvo);
  const anel = await medirAnel(alvo);
  expect(anel.estilo, `${onde}: sem anel`).not.toBe("none");
  expect(anel.espessura, `${onde}: anel sem espessura`).toBeGreaterThan(0);
  expect(anel.fora, `${onde}: o anel desenha-se para fora`).toBeGreaterThan(0);
  expect(anel.cortes, `${onde}: o anel fica cortado`).toEqual([]);
  expect(anel.largura, `${onde}: largura do alvo`).toBeGreaterThanOrEqual(44);
  expect(anel.altura, `${onde}: altura do alvo`).toBeGreaterThanOrEqual(44);
}

async function semViolacoesGraves(pagina: Page, ecra: string): Promise<void> {
  const resultado = await new AxeBuilder({ page: pagina }).analyze();
  const graves = resultado.violations.filter(
    (violacao) => violacao.impact === "serious" || violacao.impact === "critical",
  );
  expect(
    graves.map((violacao) => `[${ecra}] ${violacao.id}: ${violacao.help}`),
    "o axe achou violações sérias ou críticas (Q-03)",
  ).toEqual([]);
}

/** Qualquer `/api/` que nenhum fingimento apanhe é abortado e registado. Regista-se primeiro. */
async function redeDeSeguranca(pagina: Page): Promise<string[]> {
  const fugidos: string[] = [];
  // Pelo caminho e não por glob: o `**/api/**` apanhava os módulos do Vite em `/src/lib/api/`.
  await pagina.route(
    (url) => url.pathname.startsWith("/api/"),
    async (rota) => {
      fugidos.push(new URL(rota.request().url()).pathname);
      await rota.abort("blockedbyclient");
    },
  );
  return fugidos;
}

// ---------------------------------------------------------------------------
// O público
// ---------------------------------------------------------------------------

test.describe("o público (390 × 844)", () => {
  let fugidos: string[] = [];

  test.beforeEach(async ({ page }) => {
    fugidos = await redeDeSeguranca(page);
    await instalarPintura(page);
    await page.clock.setFixedTime(AGORA);
    await fingirInfoFixo(page, INFO_COM_WIFI);
    await fingirEmentaFixa(page);
    await fingirEventosFixos(page, TRES_EVENTOS);
    await fingirOCartaz(page, { tipo: "chega" });
    await fingirAGaleria(page, SETE_FOTOS);
  });

  test.afterEach(() => {
    expect(fugidos, "pedidos à API sem fingimento").toEqual([]);
  });

  function logotipo(pagina: Page): Locator {
    return pagina.locator("header").getByRole("link", { name: TW.paginaInicial, exact: true });
  }

  function h1(pagina: Page, nome: string): Locator {
    return pagina.getByRole("heading", { name: nome, level: 1, exact: true });
  }

  async function abrirAInicial(pagina: Page): Promise<void> {
    const resposta = await pagina.goto("/");
    expect(resposta?.status(), "não consegui abrir «/»").toBe(200);
    await expect(tituloDosEventos(pagina)).toBeVisible();
    await expect(seccaoDaGaleria(pagina)).toBeVisible();
    await expect(logotipo(pagina), "guarda: não encontrei o logótipo").toBeVisible();
  }

  async function abrirAEmentaDireto(pagina: Page): Promise<void> {
    const resposta = await pagina.goto("/menu");
    expect(resposta?.status(), "não consegui abrir «/menu»").toBe(200);
    await expect(h1(pagina, "Menu")).toBeVisible();
    await expect(chips(pagina).first(), "guarda: a ementa tem de ter chegado").toBeVisible();
  }

  test("entrando direto em /menu, o logótipo leva a `/`", async ({ page }) => {
    await abrirAEmentaDireto(page);

    await logotipo(page).tap();

    await expect(page).toHaveURL(/\/$/);
    await expect(h1(page, "Bar da Tomazia")).toBeVisible();
    await expect(page).toHaveTitle("Bar da Tomazia");
    await expect(h1(page, "Menu")).toBeHidden();
  });

  test("vindo da inicial a meio, o logótipo na ementa abre a inicial no topo", async ({ page }) => {
    await abrirAInicial(page);
    await page.evaluate(() => {
      window.scrollTo({ top: 1200, behavior: "instant" });
    });
    await esperarQueAPaginaPare(page);
    expect(
      await page.evaluate(() => window.scrollY),
      "guarda: a página não desceu",
    ).toBeGreaterThan(600);
    const entradas = await page.evaluate(() => history.length);
    // `click()` no nó e não um toque: o toque deslizava até ao «Ver o menu» e perdia a posição.
    await page.locator("#ver-a-ementa").evaluate((ligacao) => {
      (ligacao as HTMLAnchorElement).click();
    });
    await expect(h1(page, "Menu")).toBeVisible();

    await logotipo(page).tap();

    await expect(page).toHaveURL(/\/$/);
    await expect(h1(page, "Bar da Tomazia")).toBeVisible();
    expect(await page.evaluate(() => window.scrollY), "o topo, não a posição guardada").toBe(0);
    // Empurrou uma entrada nova em vez de recuar: inicial, menu e inicial.
    expect(await page.evaluate(() => history.length)).toBe(entradas + 2);
    // O foco de qualquer mudança de página pelo `navegar` (P-01).
    await expect(page.locator("#ver-a-ementa")).toBeFocused();
  });

  test("na inicial, o logótipo leva ao topo sem entrada nova no histórico", async ({ page }) => {
    await abrirAInicial(page);
    await page.evaluate(() => {
      window.scrollTo({ top: 1200, behavior: "instant" });
    });
    await esperarQueAPaginaPare(page);
    expect(
      await page.evaluate(() => window.scrollY),
      "guarda: a página não desceu",
    ).toBeGreaterThan(600);
    const entradas = await page.evaluate(() => history.length);

    await logotipo(page).tap();

    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
    expect(await page.evaluate(() => history.length)).toBe(entradas);
    expect(new URL(page.url()).pathname).toBe("/");
  });

  test.describe("com movimento reduzido", () => {
    test.use({ reducedMotion: "reduce" });

    test("o logótipo leva ao topo sem deslizar", async ({ page }) => {
      await abrirAInicial(page);
      await page.evaluate(() => {
        window.scrollTo({ top: 1200, behavior: "instant" });
      });
      await esperarQueAPaginaPare(page);

      // O clique e a leitura no mesmo passo: um deslize suave ainda ia a meio.
      const depois = await logotipo(page).evaluate((ligacao) => {
        (ligacao as HTMLAnchorElement).click();
        return window.scrollY;
      });

      expect(depois).toBe(0);
    });
  });

  test("é um só, com 44 × 44, e o anel de foco não fica cortado", async ({ page }) => {
    await abrirAInicial(page);
    await expect(page.getByRole("link", { name: TW.paginaInicial, exact: true })).toHaveCount(1);
    await exigirAnelInteiro(page, logotipo(page), "inicial");

    await abrirAEmentaDireto(page);
    await exigirAnelInteiro(page, logotipo(page), "menu");
  });

  test("o axe continua limpo, na inicial e no menu", async ({ page }) => {
    await abrirAInicial(page);
    await semViolacoesGraves(page, "inicial");
    await abrirAEmentaDireto(page);
    await semViolacoesGraves(page, "menu");
  });
});

// ---------------------------------------------------------------------------
// A gestão
// ---------------------------------------------------------------------------

function logotiposDaGestao(pagina: Page): Locator {
  return pagina.getByRole("link", { name: TG.inicioDaGestao, exact: true });
}

/** Em cada largura há um logótipo à vista; o outro é `display: none`, fora da árvore. */
async function oLogotipoVisivel(pagina: Page): Promise<Locator> {
  await expect(logotiposDaGestao(pagina).filter({ visible: true })).toHaveCount(1);
  return logotiposDaGestao(pagina).filter({ visible: true });
}

async function abrirEventos(pagina: Page): Promise<void> {
  await ecraChamado("Eventos").abrir(pagina);
}

for (const [largura, altura, dentroDaNav] of [
  [390, 844, false],
  [1024, 768, true],
] as const) {
  test.describe(`a gestão (${String(largura)} × ${String(altura)})`, () => {
    if (largura === 1024) {
      test.use({ viewport: { width: 1024, height: 768 }, isMobile: false, hasTouch: false });
    }

    let fugidos: string[] = [];
    test.beforeEach(async ({ page }) => {
      fugidos = await redeDeSeguranca(page);
    });
    test.afterEach(() => {
      expect(fugidos, "pedidos à API sem fingimento").toEqual([]);
    });

    test("/gestao/eventos → logótipo → /gestao", async ({ page }) => {
      await abrirEventos(page);
      const logotipo = await oLogotipoVisivel(page);
      const nav = page.getByRole("navigation", { name: TG.navegacao });
      await expect(
        nav.getByRole("link", { name: TG.inicioDaGestao, exact: true }),
        dentroDaNav ? "a 1024 o logótipo é o da coluna" : "a 390 é o do cabeçalho",
      ).toHaveCount(dentroDaNav ? 1 : 0);
      // O texto «Bar da Tomazia» saiu da coluna.
      await expect(page.getByText(TG.nomeDoBar, { exact: true })).toHaveCount(0);

      await logotipo.click();

      await expect(page).toHaveURL(/\/gestao$/);
      await expect(page.getByRole("heading", { level: 1, name: "Início" })).toBeVisible();
      await expect(
        nav.getByRole("link", { name: "Início", exact: true }),
        "a barra diz onde se está",
      ).toHaveAttribute("aria-current", "page");
    });

    test("no Início, o logótipo não faz nada", async ({ page }) => {
      await abrirEventos(page);
      await (await oLogotipoVisivel(page)).click();
      await expect(page.getByRole("heading", { level: 1, name: "Início" })).toBeVisible();
      const entradas = await page.evaluate(() => history.length);

      await (await oLogotipoVisivel(page)).click();

      expect(await page.evaluate(() => history.length)).toBe(entradas);
      expect(new URL(page.url()).pathname).toBe("/gestao");
    });

    test("com alterações por guardar, pergunta antes de sair", async ({ page }) => {
      await ecraChamado("Definições").abrir(page);
      await page.getByLabel(TD.etiquetaRede, { exact: true }).fill("rede-alterada");

      await (await oLogotipoVisivel(page)).click();

      await expect(page.getByRole("dialog", { name: TD.saidaTitulo })).toBeVisible();
      expect(new URL(page.url()).pathname).toBe("/gestao/mais/definicoes");
    });

    test("tem 44 × 44 e o anel de foco não fica cortado", async ({ page }) => {
      await abrirEventos(page);
      await esperarAnimacoes(page);
      await exigirAnelInteiro(page, await oLogotipoVisivel(page), `gestão a ${String(largura)}`);
    });

    test("o axe continua limpo", async ({ page }) => {
      await abrirEventos(page);
      await semViolacoesGraves(page, `eventos a ${String(largura)}`);
    });
  });
}
