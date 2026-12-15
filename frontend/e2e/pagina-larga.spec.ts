import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import { TRES_EVENTOS } from "../src/testes/eventos";
import { SETE_FOTOS, TEXTOS_DA_GALERIA } from "../src/testes/galeria";
import { infoCom, infoCompleta } from "../src/testes/visita-nos";
import { cabecalho, cartaoDeCimaDaInicial, fingirInfoFixo } from "./apoio/cabecalho";
import {
  abrirAEmenta,
  barra,
  cartoes,
  chips,
  esperarQueAPaginaPare,
  fingirEmentaFixa,
} from "./apoio/ementa";
import {
  cartoesDeEvento,
  fingirEventosFixos,
  prenderORelogio,
  seccaoDosEventos,
} from "./apoio/eventos";
import { ROTA_DA_GALERIA, fingirAGaleria, fingirOMedia, seccaoDaGaleria } from "./apoio/galeria";
import { abrirInicio } from "./apoio/gestao-clientes";
import { seccaoDaVisita } from "./apoio/visita-nos";

/**
 * R-05, 4 — a página larga a partir de 1024 px (ADR 0032).
 *
 * **Prova:** a coluna pública mede 1140 px a 1440 e 640 a 390; os eventos e os
 * produtos do menu em grelha de 3, o Visita-nos em 2, o «Ver o menu» deixa de
 * ocupar a coluna toda, as setas da galeria ficam encostadas à faixa, e um chip
 * do menu continua a pôr o título da categoria logo abaixo da barra. R-06: a
 * galeria mostra 3 fotos de cada vez a 1440 e continua com uma a 390.
 *
 * **Deixa passar:** o aspeto (cores, sombras), que está nas capturas; e as
 * larguras entre 1024 e 1440, que usam as mesmas classes `lg:` mas com a
 * coluna a encolher até ao ecrã.
 */

const PIXEL = 2;

type Caixa = { x: number; y: number; width: number; height: number };

async function caixa(alvo: Locator): Promise<Caixa> {
  const medida = await alvo.boundingBox();
  if (medida === null) throw new Error("o elemento não tem caixa: não está a ser desenhado");
  return medida;
}

/** O vídeo e o véu não mudam as medidas, mas escondê-los poupa ruído. */
async function esconderOFundo(pagina: Page): Promise<void> {
  await pagina.addStyleTag({ content: ".fundo-video, .fundo-video-veu { display: none; }" });
}

async function abrirAInicial(
  pagina: Page,
  info = infoCompleta(),
  galeria = SETE_FOTOS,
): Promise<void> {
  await prenderORelogio(pagina);
  await fingirEmentaFixa(pagina);
  await fingirInfoFixo(pagina, info);
  await fingirEventosFixos(pagina, TRES_EVENTOS);
  await fingirAGaleria(pagina, galeria);
  await fingirOMedia(pagina);
  const resposta = await pagina.goto("/");
  expect(resposta?.status(), "Não consegui abrir «/».").toBe(200);
  await expect(cartoesDeEvento(pagina)).toHaveCount(3);
  await esconderOFundo(pagina);
}

async function tres(alvo: Locator): Promise<[Caixa, Caixa, Caixa]> {
  const [a, b, c] = await Promise.all([0, 1, 2].map((n) => caixa(alvo.nth(n))));
  if (a === undefined || b === undefined || c === undefined) throw new Error("faltam elementos");
  return [a, b, c];
}

test.describe("a 1440×900", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("a coluna e os eventos medem 1140 px, e os 3 cartões estão numa linha", async ({ page }) => {
    await abrirAInicial(page);

    const colunaDoCabecalho = await caixa(cabecalho(page).locator("div.max-w-coluna").first());
    expect(colunaDoCabecalho.width).toBeCloseTo(1140, 0);

    const lista = await caixa(seccaoDosEventos(page).locator("xpath=./ul"));
    expect(lista.width).toBeCloseTo(1140, 0);

    const [a, b, c] = await tres(cartoesDeEvento(page));
    expect(Math.abs(a.y - b.y)).toBeLessThanOrEqual(PIXEL);
    expect(Math.abs(b.y - c.y)).toBeLessThanOrEqual(PIXEL);
    expect(b.x).toBeGreaterThan(a.x + PIXEL);
    expect(c.x).toBeGreaterThan(b.x + PIXEL);
  });

  test("os dois cartões do Visita-nos estão lado a lado", async ({ page }) => {
    await abrirAInicial(page);
    const cartoesDaVisita = seccaoDaVisita(page).locator("xpath=./div/*");
    await expect(cartoesDaVisita).toHaveCount(2);
    const a = await caixa(cartoesDaVisita.nth(0));
    const b = await caixa(cartoesDaVisita.nth(1));
    expect(Math.abs(a.y - b.y)).toBeLessThanOrEqual(PIXEL);
    expect(b.x).toBeGreaterThan(a.x + PIXEL);
  });

  test("os dois cartões do Visita-nos têm a mesma altura (R-06)", async ({ page }) => {
    await abrirAInicial(page);
    const cartoesDaVisita = seccaoDaVisita(page).locator("xpath=./div/*");
    await expect(cartoesDaVisita).toHaveCount(2);
    const a = await caixa(cartoesDaVisita.nth(0));
    const b = await caixa(cartoesDaVisita.nth(1));
    expect(Math.abs(a.height - b.height)).toBeLessThanOrEqual(PIXEL);
  });

  test("um só cartão do Visita-nos ocupa a coluna inteira", async ({ page }) => {
    await abrirAInicial(page, infoCom({ telefone: "+351 234 000 000" }));
    const cartoesDaVisita = seccaoDaVisita(page).locator("xpath=./div/*");
    await expect(cartoesDaVisita).toHaveCount(1);
    const unico = await caixa(cartoesDaVisita.nth(0));
    expect(unico.width).toBeCloseTo(1140 - 32, -1);
  });

  test("o «Ver o menu» é mais estreito do que metade da coluna", async ({ page }) => {
    await abrirAInicial(page);
    const botao = await caixa(cartaoDeCimaDaInicial(page).getByRole("link", { name: /menu/i }));
    expect(botao.width).toBeLessThan(1140 / 2);
  });

  test("as setas da galeria ficam encostadas à faixa", async ({ page }) => {
    await abrirAInicial(page);
    const seccao = seccaoDaGaleria(page);
    const faixa = seccao.locator("ul.snap-x");
    await faixa.scrollIntoViewIfNeeded();

    const f = await caixa(faixa);
    const esquerda = await caixa(
      seccao.getByRole("button", { name: TEXTOS_DA_GALERIA.fotoAnterior }),
    );
    const direita = await caixa(
      seccao.getByRole("button", { name: TEXTOS_DA_GALERIA.fotoSeguinte }),
    );
    const folgaEsquerda = f.x - (esquerda.x + esquerda.width);
    const folgaDireita = direita.x - (f.x + f.width);
    expect(folgaEsquerda).toBeLessThanOrEqual(24);
    expect(folgaEsquerda).toBeGreaterThanOrEqual(-PIXEL);
    expect(folgaDireita).toBeLessThanOrEqual(24);
    expect(folgaDireita).toBeGreaterThanOrEqual(-PIXEL);
  });

  test("a galeria mostra 3 fotos de cada vez e a faixa ocupa a coluna menos as setas (R-06)", async ({
    page,
  }) => {
    await abrirAInicial(page);
    const seccao = seccaoDaGaleria(page);
    const faixa = seccao.locator("ul.snap-x");
    await faixa.scrollIntoViewIfNeeded();

    const coluna = await caixa(seccao.getByRole("group", { name: "Fotos do bar" }));
    const anterior = seccao.getByRole("button", { name: TEXTOS_DA_GALERIA.fotoAnterior });
    const seguinte = seccao.getByRole("button", { name: TEXTOS_DA_GALERIA.fotoSeguinte });
    const seta = await caixa(anterior);
    const f = await caixa(faixa);
    const espaco = f.x - (seta.x + seta.width);
    // A coluna da galeria mede 1140 com as margens de 16 px; a faixa é o que sobra das setas.
    expect(f.width).toBeGreaterThanOrEqual(coluna.width - 32 - 2 * (seta.width + espaco) - PIXEL);

    // Visíveis = dentro da faixa: as 3 primeiras estão, a 4.ª não.
    const itens = faixa.locator("xpath=./li");
    const [a, b, c] = await tres(itens);
    expect(Math.abs(a.y - b.y)).toBeLessThanOrEqual(1);
    expect(Math.abs(b.y - c.y)).toBeLessThanOrEqual(1);
    expect(Math.abs(a.width - b.width)).toBeLessThanOrEqual(1);
    expect(Math.abs(b.width - c.width)).toBeLessThanOrEqual(1);
    expect(c.x + c.width).toBeLessThanOrEqual(f.x + f.width + PIXEL);
    expect((await caixa(itens.nth(3))).x).toBeGreaterThanOrEqual(f.x + f.width - PIXEL);

    const posicao = seccao.getByRole("group", { name: "Fotos do bar" }).locator("[aria-live]");
    await expect(posicao).toHaveText("Fotos 1 a 3 de 7.");
    await seguinte.click();
    await expect(posicao).toHaveText("Fotos 2 a 4 de 7.");
    for (let n = 0; n < 3; n += 1) await seguinte.click();
    await expect(posicao).toHaveText("Fotos 5 a 7 de 7.");
    await expect(seguinte).toHaveAttribute("aria-disabled", "true");
    await expect(anterior).not.toHaveAttribute("aria-disabled");

    // A 7.ª foto acaba à vista, encostada ao fim da faixa.
    await expect
      .poll(async () => {
        const ultima = await caixa(itens.nth(6));
        return Math.abs(ultima.x + ultima.width - (f.x + f.width));
      })
      .toBeLessThanOrEqual(PIXEL);
  });

  test("o esqueleto da galeria tem 3 quadrados da altura de uma foto (R-06)", async ({ page }) => {
    await fingirAGaleria(page, SETE_FOTOS);
    await fingirOMedia(page);
    // A resposta da galeria fica presa até o teste medir o esqueleto; depois
    // segue para a rota do `fingirAGaleria`, registada antes.
    let soltar: () => void = () => undefined;
    const solta = new Promise<void>((cumprir) => {
      soltar = cumprir;
    });
    await page.route(ROTA_DA_GALERIA, async (rota) => {
      await solta;
      await rota.fallback();
    });
    await page.goto("/");
    await esconderOFundo(page);

    const seccao = seccaoDaGaleria(page);
    const quadrados = seccao.locator("[aria-busy='true'] .aspect-foto");
    await expect(quadrados).toHaveCount(3);
    await quadrados.first().scrollIntoViewIfNeeded();
    const [a, b, c] = await tres(quadrados);
    expect(Math.abs(a.y - b.y)).toBeLessThanOrEqual(1);
    expect(Math.abs(b.y - c.y)).toBeLessThanOrEqual(1);

    soltar();
    const foto = seccao.locator("ul.snap-x > li").first().getByRole("img");
    await expect(foto).toBeVisible();
    const medida = await caixa(foto);
    for (const quadrado of [a, b, c]) {
      expect(Math.abs(quadrado.height - medida.height)).toBeLessThanOrEqual(PIXEL);
      expect(Math.abs(quadrado.width - medida.width)).toBeLessThanOrEqual(PIXEL);
    }
  });

  test("com 2 fotos: «Fotos 1 a 2 de 2.» e as duas setas desativadas (R-06)", async ({ page }) => {
    await abrirAInicial(page, infoCompleta(), {
      ...SETE_FOTOS,
      fotos: SETE_FOTOS.fotos.slice(0, 2),
    });
    const seccao = seccaoDaGaleria(page);
    await expect(seccao.locator("ul.snap-x > li")).toHaveCount(2);

    const grupo = seccao.getByRole("group", { name: "Fotos do bar" });
    await expect(grupo.locator("[aria-live]")).toHaveText("Fotos 1 a 2 de 2.");
    for (const nome of [TEXTOS_DA_GALERIA.fotoAnterior, TEXTOS_DA_GALERIA.fotoSeguinte]) {
      await expect(seccao.getByRole("button", { name: nome })).toHaveAttribute(
        "aria-disabled",
        "true",
      );
    }
  });

  test("no menu, os 3 primeiros produtos de uma categoria têm o mesmo y", async ({ page }) => {
    await fingirEmentaFixa(page);
    await abrirAEmenta(page, "/menu");
    await esconderOFundo(page);

    // «Bebidas quentes» tem 3 produtos (fixtura de `src/testes/ementa.ts`).
    const linhas = cartoes(page).nth(1).locator("ul > li");
    expect(await linhas.count()).toBeGreaterThanOrEqual(3);
    const [a, b, c] = await tres(linhas);
    expect(Math.abs(a.y - b.y)).toBeLessThanOrEqual(PIXEL);
    expect(Math.abs(b.y - c.y)).toBeLessThanOrEqual(PIXEL);
    expect(b.x).toBeGreaterThan(a.x + PIXEL);
  });

  test("um chip põe o título da categoria logo abaixo da barra", async ({ page }) => {
    await fingirEmentaFixa(page);
    await abrirAEmenta(page, "/menu");
    await esconderOFundo(page);

    await chips(page).nth(2).click();
    await esperarQueAPaginaPare(page);

    const caixaDaBarra = await caixa(barra(page));
    const fundoDaBarra = caixaDaBarra.y + caixaDaBarra.height;
    const titulo = await caixa(cartoes(page).nth(2).getByRole("heading", { level: 2 }));
    expect(titulo.y).toBeGreaterThanOrEqual(fundoDaBarra - PIXEL);
    expect(titulo.y).toBeLessThanOrEqual(fundoDaBarra + 48);
  });
});

test.describe("a gestão fica como está (design 4)", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("a 1440×900 o conteúdo da gestão continua nos 640 px", async ({ page }) => {
    await abrirInicio(page);
    const conteudo = page.locator(".folga-da-barra-da-gestao");
    await expect(conteudo, "guarda: o conteúdo da gestão tem de existir").toHaveCount(1);
    expect((await caixa(conteudo)).width).toBeLessThanOrEqual(640 + PIXEL);
  });
});

test.describe("a 390×844", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("os eventos empilham-se e a lista mede 390 px", async ({ page }) => {
    await abrirAInicial(page);

    const lista = await caixa(seccaoDosEventos(page).locator("xpath=./ul"));
    expect(lista.width).toBeCloseTo(390, 0);

    const [a, b, c] = await tres(cartoesDeEvento(page));
    expect(b.y).toBeGreaterThan(a.y + a.height - PIXEL);
    expect(c.y).toBeGreaterThan(b.y + b.height - PIXEL);
    expect(Math.abs(a.x - b.x)).toBeLessThanOrEqual(PIXEL);
    expect(Math.abs(b.x - c.x)).toBeLessThanOrEqual(PIXEL);
    expect(a.x).toBeCloseTo(16, 0);
    expect(a.width).toBeCloseTo(390 - 32, 0);
  });

  test("a galeria continua com uma foto de cada vez: «Foto 1 de 7.» (R-06)", async ({ page }) => {
    await abrirAInicial(page);
    const seccao = seccaoDaGaleria(page);
    const faixa = seccao.locator("ul.snap-x");
    await faixa.scrollIntoViewIfNeeded();

    await expect(
      seccao.getByRole("group", { name: "Fotos do bar" }).locator("[aria-live]"),
    ).toHaveText("Foto 1 de 7.");
    const f = await caixa(faixa);
    const segunda = await caixa(faixa.locator("xpath=./li").nth(1));
    expect(segunda.x).toBeGreaterThanOrEqual(f.x + f.width - PIXEL);
  });
});
