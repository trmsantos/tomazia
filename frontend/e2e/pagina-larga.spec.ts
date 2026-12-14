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
import { fingirAGaleria, fingirOMedia, seccaoDaGaleria } from "./apoio/galeria";
import { abrirInicio } from "./apoio/gestao-clientes";
import { seccaoDaVisita } from "./apoio/visita-nos";

/**
 * R-05, 4 — a página larga a partir de 1024 px (ADR 0032).
 *
 * **Prova:** a coluna pública mede 1140 px a 1440 e 640 a 390; os eventos e os
 * produtos do menu em grelha de 3, o Visita-nos em 2, o «Ver o menu» deixa de
 * ocupar a coluna toda, as setas da galeria ficam encostadas à foto, e um chip
 * do menu continua a pôr o título da categoria logo abaixo da barra.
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

async function abrirAInicial(pagina: Page, info = infoCompleta()): Promise<void> {
  await prenderORelogio(pagina);
  await fingirEmentaFixa(pagina);
  await fingirInfoFixo(pagina, info);
  await fingirEventosFixos(pagina, TRES_EVENTOS);
  await fingirAGaleria(pagina, SETE_FOTOS);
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

  test("as setas da galeria ficam a ≤ 24 px da foto", async ({ page }) => {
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
});
