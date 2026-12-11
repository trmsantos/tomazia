import { expect, test } from "@playwright/test";
import type { Browser, Locator, Page } from "@playwright/test";

import { LARGURAS_DAS_VERSOES } from "../src/lib/imagens/versoes";
import { AGORA, SAMBA_A_TRES_DIAS, resposta as respostaDosEventos } from "../src/testes/eventos";
import type { FotoPublica } from "../src/testes/galeria";
import { fingirInfoFixo } from "./apoio/cabecalho";
import { fingirEmentaFixa } from "./apoio/ementa";
import { fingirEventosFixos, seccaoDosEventos, tituloDosEventos } from "./apoio/eventos";
import { fingirAGaleria, seccaoDaGaleria } from "./apoio/galeria";

/**
 * F3-12 (ADR 0030) — o cartaz e a galeria pedem a versão do tamanho do ecrã, e
 * voltam ao original quando a versão não existe.
 *
 * **Sem `@ci`:** cada bloco pede o seu `deviceScaleFactor`, e a escolha do
 * browser entre as versões é precisamente o que se mede. O jsdom não escolhe
 * nada; é por isso que isto vive aqui e não nos testes de componente.
 *
 * **As imagens geram-se no browser**, com um `<canvas>` a `toBlob("image/webp")`,
 * uma por largura, antes de os testes correrem. Três ficheiros binários no
 * repositório só para isto eram mais uma coisa a manter, e o `<canvas>` já é a
 * técnica do `gerarImagemNaPagina` (`apoio/galeria.ts`). O que interessa é que
 * cada resposta tenha mesmo a largura que o nome pede: é essa largura que se
 * compara com o `clientWidth` (ver `lerQuandoChegar`).
 *
 * **A API inteira é fingida**, com os mesmos `fingir*` do catálogo da qualidade
 * (`apoio/ecras-publicos.ts`). Antes deles, uma rota que aborta tudo o que começa
 * por `/api/`: o proxy do Vite manda `/api/` para a 8070, e um pedido esquecido
 * nunca pode ir parar a um backend de desenvolvimento que esteja a correr. Pelo
 * caminho e não pelo glob `**\/api/**`, que apanhava também os módulos de
 * `/src/lib/api/` servidos pelo Vite e a página nunca chegava a arrancar.
 */

test.use({ locale: "pt-PT", channel: "chromium", launchOptions: { args: ["--lang=pt-PT"] } });

/** 32 hexadecimais: o padrão da app (`uuid4().hex`). Os de `src/testes/galeria.ts` têm 40. */
const HEX = "0123456789abcdef0123456789abcdef";
const CARTAZ = `cartaz-${HEX}.webp`;
const FOTOS: FotoPublica[] = [1, 2, 3].map((n) => ({
  id: n,
  ficheiro: `${String(n).repeat(8)}${HEX.slice(8)}.webp`,
  descricao: null,
}));

/** A largura do original no seeder do CI (900 × 1200), maior do que todas as versões menos a última. */
const LARGURA_DO_ORIGINAL = 900;

const VERSAO = /-(\d+)\.webp$/;

type Imagens = Map<number, Buffer>;

/** Um WebP de `largura` × `largura·4/3`, desenhado num `<canvas>`. */
async function gerarWebp(pagina: Page, largura: number): Promise<Buffer> {
  const bytes = await pagina.evaluate(async (largura) => {
    const tela = document.createElement("canvas");
    tela.width = largura;
    tela.height = Math.round((largura * 4) / 3);
    const contexto = tela.getContext("2d");
    if (contexto === null) throw new Error("sem contexto 2d: não consegui gerar a fixtura");
    contexto.fillStyle = "#783050";
    contexto.fillRect(0, 0, tela.width, tela.height);
    const blob = await new Promise<Blob | null>((resolver) => {
      tela.toBlob(resolver, "image/webp", 0.8);
    });
    if (blob === null) throw new Error("toBlob devolveu null: não consegui gerar a fixtura");
    if (blob.type !== "image/webp") throw new Error(`o canvas deu ${blob.type}, não WebP`);
    return [...new Uint8Array(await blob.arrayBuffer())];
  }, largura);
  return Buffer.from(bytes);
}

async function gerarImagens(browser: Browser): Promise<Imagens> {
  const pagina = await browser.newPage();
  try {
    const imagens: Imagens = new Map();
    for (const largura of [...LARGURAS_DAS_VERSOES, LARGURA_DO_ORIGINAL]) {
      imagens.set(largura, await gerarWebp(pagina, largura));
    }
    return imagens;
  } finally {
    await pagina.close();
  }
}

/**
 * Finge a API e o `/media/**`. As versões respondem com um WebP da largura que
 * o nome pede, ou com 404 quando `versoesExistem` é falso (o script ainda não
 * correu); o original responde sempre, com a largura do seeder. Devolve os
 * caminhos pedidos a `/media/`, para um teste do 404 provar que a versão foi
 * mesmo pedida antes de voltar ao original.
 */
async function abrir(pagina: Page, imagens: Imagens, versoesExistem: boolean): Promise<string[]> {
  const pedidos: string[] = [];
  await pagina.route(
    (url) => url.pathname.startsWith("/api/"),
    (rota) => rota.abort("failed"),
  );
  await pagina.clock.setFixedTime(AGORA);
  await fingirEmentaFixa(pagina);
  await fingirEventosFixos(pagina, respostaDosEventos([{ ...SAMBA_A_TRES_DIAS, imagem: CARTAZ }]));
  await fingirAGaleria(pagina, { fotos: FOTOS });
  await fingirInfoFixo(pagina);
  // Por último: no Playwright ganha a rota registada mais tarde, e esta tapa o
  // `fingirOMedia` que o `fingirAGaleria` já pôs.
  await pagina.route("**/media/**", async (rota) => {
    const caminho = new URL(rota.request().url()).pathname;
    pedidos.push(caminho);
    const versao = VERSAO.exec(caminho);
    if (versao !== null && !versoesExistem) {
      await rota.fulfill({ status: 404, contentType: "text/plain", body: "não existe" });
      return;
    }
    const largura = versao === null ? LARGURA_DO_ORIGINAL : Number(versao[1]);
    const corpo = imagens.get(largura);
    if (corpo === undefined) {
      await rota.fulfill({ status: 404, contentType: "text/plain", body: "largura desconhecida" });
      return;
    }
    await rota.fulfill({ status: 200, contentType: "image/webp", body: corpo });
  });

  const respostaDaPagina = await pagina.goto("/");
  expect(respostaDaPagina?.status(), "não consegui abrir «/»").toBe(200);
  await expect(tituloDosEventos(pagina), "a secção dos eventos não apareceu").toBeVisible();
  return pedidos;
}

function cartaz(pagina: Page): Locator {
  return seccaoDosEventos(pagina).getByRole("img");
}

function primeiraFoto(pagina: Page): Locator {
  return seccaoDaGaleria(pagina).getByRole("listitem").first().getByRole("img");
}

type Leitura = {
  currentSrc: string;
  /** A largura real dos bytes que o browser escolheu, descodificados à parte. */
  larguraDoFicheiro: number;
  clientWidth: number;
};

/**
 * Espera que a imagem tenha chegado (com bytes) e devolve o que o browser
 * escolheu.
 *
 * A largura do ficheiro **não** é o `naturalWidth`: com descritores `w`, o
 * Chromium divide-o pela densidade do candidato (uma de 480 num `sizes` de
 * 324 px dá 324), e depois de tirar o `srcset` ficou com a densidade antiga
 * (o original de 900 deu 607). Por isso o `currentSrc` volta a carregar-se num
 * `Image()` sem `srcset`, onde o `naturalWidth` é a largura dos bytes. Passa
 * pela mesma rota e, na maior parte das vezes, vem da cache.
 */
async function lerQuandoChegar(imagem: Locator): Promise<Leitura> {
  await imagem.scrollIntoViewIfNeeded();
  await expect
    .poll(() => imagem.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0), {
      message: "a imagem não chegou a ser pintada",
    })
    .toBe(true);
  return imagem.evaluate(async (img: HTMLImageElement) => {
    const copia = new Image();
    copia.src = img.currentSrc;
    await copia.decode();
    return {
      currentSrc: img.currentSrc,
      larguraDoFicheiro: copia.naturalWidth,
      clientWidth: img.clientWidth,
    };
  });
}

let imagens: Imagens;

test.beforeAll(async ({ browser }) => {
  imagens = await gerarImagens(browser);
});

test.describe("390 × 844, DPR 1", () => {
  test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });

  test("o cartaz pede a versão de 480, que não passa do dobro da largura mostrada", async ({
    page,
  }) => {
    await abrir(page, imagens, true);

    const lido = await lerQuandoChegar(cartaz(page));
    expect(lido.currentSrc).toMatch(/-480\.webp$/);
    expect(lido.larguraDoFicheiro, "guarda: a resposta tem a largura que o nome pede").toBe(480);
    expect(lido.clientWidth, "guarda: o cartaz tem de estar desenhado").toBeGreaterThan(0);
    expect(lido.larguraDoFicheiro).toBeLessThanOrEqual(2 * lido.clientWidth);
  });

  test("a primeira foto da galeria também pede a de 480", async ({ page }) => {
    await abrir(page, imagens, true);

    const lido = await lerQuandoChegar(primeiraFoto(page));
    expect(lido.currentSrc).toMatch(/-480\.webp$/);
    expect(lido.larguraDoFicheiro).toBeLessThanOrEqual(2 * lido.clientWidth);
  });
});

test.describe("412 × 823, DPR 1,75 (o telemóvel do Lighthouse)", () => {
  test.use({ viewport: { width: 412, height: 823 }, deviceScaleFactor: 1.75 });

  test("o cartaz pede a versão de 640", async ({ page }) => {
    await abrir(page, imagens, true);

    const lido = await lerQuandoChegar(cartaz(page));
    expect(lido.currentSrc).toMatch(/-640\.webp$/);
  });
});

test.describe("as versões não existem (o script ainda não correu)", () => {
  test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });

  test("o cartaz e a primeira foto voltam ao original e ficam visíveis", async ({ page }) => {
    const pedidos = await abrir(page, imagens, false);

    for (const [nome, imagem, original] of [
      ["o cartaz", cartaz(page), CARTAZ],
      ["a primeira foto", primeiraFoto(page), FOTOS[0]?.ficheiro ?? ""],
    ] as const) {
      await expect(imagem, `${nome} devia continuar visível`).toBeVisible();
      const lido = await lerQuandoChegar(imagem);
      expect(
        await imagem.evaluate((img: HTMLImageElement) => img.naturalWidth),
        `${nome} devia ter bytes`,
      ).toBeGreaterThan(0);
      expect(lido.larguraDoFicheiro, `${nome} devia ser o original`).toBe(LARGURA_DO_ORIGINAL);
      expect(lido.currentSrc, `${nome} devia estar no original`).toMatch(
        new RegExp(`/media/${original.replace(".", "\\.")}$`),
      );
      await expect(imagem).not.toHaveAttribute("srcset");
      expect(
        pedidos.filter((caminho) => caminho.startsWith(`/media/${original.replace(".webp", "-")}`)),
        `guarda: ${nome} tinha de ter pedido uma versão primeiro, senão o original não é uma volta`,
      ).not.toEqual([]);
    }
  });
});
