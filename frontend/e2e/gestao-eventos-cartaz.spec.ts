import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import { TEXTOS as T } from "../src/pages/gestao/eventos/textos";
import { AGORA, NOME_DE_CARTAZ_DA_APP } from "../src/testes/eventos";
import {
  TEXTOS_DA_GESTAO as G,
  eventoDeTeste,
  eventosDeGestaoDeTeste,
  type EventoGestao,
  type RespostaEventosGestao,
} from "../src/testes/gestao";
import { fingirInfoFixo } from "./apoio/cabecalho";
import { medirDourados, medirNaFolha, provaDoMedidor } from "./apoio/dourados";
import { fingirEmentaFixa } from "./apoio/ementa";
import { focarPorTeclado } from "./apoio/foco";
import { fingirApiDeSessao } from "./apoio/gestao";
import {
  achatar,
  fingirApiDeEventos,
  exigirPixelDoCartaz,
  fingirOSitePublicoDe,
  gerarPngNaPagina,
  nomeDoCartaz,
  pedidosDe,
  type CorpoMultipart,
  type Falha,
  type ServidorDeEventos,
} from "./apoio/gestao-eventos";
import { construirEServir, cspDeProducao, type ServidorComCsp } from "./apoio/servir-com-csp";

/**
 * F4-07 (ADR 0028) — o cartaz do evento de ponta a ponta, a 390 × 844 com toque (o axe também a
 * 1024 × 768). API fingida com **estado partilhado** entre a gestão, o `/api/eventos` público e o
 * `/media/cartaz-<32 hex>.webp` (`apoio/gestao-eventos.ts`): um `PUT …/cartaz` que corre bem muda
 * o que o site mostra a seguir, sem deploy, e um `DELETE` tira-o.
 *
 * O «Feito quando» da tarefa é o primeiro teste: entrar, abrir um evento publicado, escolher um
 * PNG, ver a pré-visualização, «Enviar cartaz» (um `PUT` multipart com `X-Tomazia`) e ver o
 * cartaz no cartão do evento em `/`, descodificado (`naturalWidth > 0`).
 *
 * **Criar com cartaz que falha (§13.11 do F4-07.md).** Os `400`/`413` descartam o cartaz
 * escolhido (o servidor já disse que aquela imagem não serve). O ramo «a pré-visualização fica e
 * "Enviar cartaz" com o servidor a aceitar põe-no no site» prova-se por isso com um `500`; o `400`
 * prova-se à parte: erro à vista, escolhido descartado, evento criado e no site sem cartaz.
 *
 * Para ver `/` **sem fechar a folha** (que levava o cartaz escolhido com ela), o site abre-se num
 * segundo separador do mesmo contexto com as rotas públicas do mesmo `servidor`
 * (`fingirOSitePublicoDe`).
 */

// ---------------------------------------------------------------------------
// Apoio
// ---------------------------------------------------------------------------

/** «Fado ao vivo» (11) com cartaz; os outros como em `eventosDeGestaoDeTeste()`. */
const CARTAZ_ATUAL = nomeDoCartaz(0x500);
function comCartazNoFado(): EventoGestao[] {
  return achatar(eventosDeGestaoDeTeste()).map((e) =>
    e.id === 11 ? { ...e, imagem: CARTAZ_ATUAL } : e,
  );
}

type Opcoes = {
  inicial?: RespostaEventosGestao | EventoGestao[];
  falhas?: Falha[];
  /** Começar sem sessão: o teste entra pelo formulário. */
  semSessao?: boolean;
};

async function abrir(page: Page, opcoes: Opcoes = {}): Promise<ServidorDeEventos> {
  const sessao = await fingirApiDeSessao(page, { sessaoAberta: opcoes.semSessao !== true });
  const servidor = await fingirApiDeEventos(page, { ...opcoes, sessao, agora: AGORA });
  await fingirInfoFixo(page);
  await fingirEmentaFixa(page);
  await page.clock.install({ time: AGORA });
  await page.goto("/gestao/eventos");
  if (opcoes.semSessao === true) {
    await expect(page.getByRole("heading", { level: 1, name: G.tituloDoLogin })).toBeVisible();
    await page.getByLabel(G.etiquetaUtilizador).fill("dono");
    await page.getByLabel(G.etiquetaPassword).fill("password-de-teste");
    await page.getByRole("button", { name: G.botaoEntrar }).tap();
  }
  await expect(page.getByRole("heading", { level: 1, name: T.titulo })).toBeVisible();
  await expect(page.getByRole("region", { name: T.proximos })).toBeVisible();
  return servidor;
}

function folha(page: Page, nome: string): Locator {
  return page.getByRole("dialog", { name: nome, exact: true });
}
function botao(alvo: Page | Locator, nome: string): Locator {
  return alvo.getByRole("button", { name: nome, exact: true });
}
function campo(page: Page, etiqueta: string): Locator {
  return page.getByLabel(etiqueta, { exact: true });
}
/** A `<section>` «Cartaz» da folha aberta. */
function seccao(page: Page): Locator {
  return page.getByRole("region", { name: T.cartazTitulo, exact: true });
}
/** O `<input type="file">`, pelo texto do `<label>` (3.4). */
function ficheiro(page: Page, rotulo: string): Locator {
  return seccao(page).getByLabel(rotulo, { exact: true });
}
function linhaDaLista(page: Page, titulo: string): Locator {
  // Com a folha aberta, a lista está por baixo da cortina; continua na árvore (o snapshot do
  // Playwright mostra-a), e é ela que diz que o evento ficou criado.
  return page
    .getByRole("region", { name: T.proximos })
    .getByRole("button", { name: titulo, exact: true });
}
function pedidosDoCartaz(servidor: ServidorDeEventos, metodo: "PUT" | "DELETE") {
  return pedidosDe(servidor, metodo, /^\/gestao\/eventos\/\d+\/cartaz$/);
}

async function escolherPng(page: Page, rotulo: string, nome = "cartaz.png"): Promise<void> {
  const png = await gerarPngNaPagina(page);
  await ficheiro(page, rotulo).setInputFiles({ name: nome, mimeType: "image/png", buffer: png });
}

/** A pré-visualização do escolhido: `data:` (nunca `blob:`), descodificada, na caixa 3:2. */
async function exigirPreVisualizacao(page: Page): Promise<void> {
  const img = seccao(page).getByRole("img", { name: T.altCartazEscolhido, exact: true });
  await expect(img).toBeVisible();
  await expect(img).toHaveAttribute("src", /^data:image\//);
  await expect
    .poll(() => img.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0), {
      message: "a pré-visualização tem de descodificar",
    })
    .toBe(true);
  await expect(seccao(page).getByText(T.corteDoCartaz, { exact: true })).toBeVisible();
}

/** A caixa da imagem da secção: 3:2, `object-cover` (o corte do site, 3.2). */
async function exigirCorte3por2(page: Page, largura = 342): Promise<void> {
  const caixa = seccao(page).locator(".aspect-cartaz");
  await expect(caixa).toHaveCount(1);
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((a) => a.effect?.getComputedTiming().iterations !== Infinity)
        .map((a) => a.finished.catch(() => undefined)),
    ),
  );
  const medida = await caixa.boundingBox();
  expect(medida, "guarda: a caixa tem medida").not.toBeNull();
  expect(Math.abs((medida?.width ?? 0) - largura), "largura da caixa").toBeLessThanOrEqual(1);
  expect(Math.abs((medida?.height ?? 0) - (largura * 2) / 3), "altura 3:2").toBeLessThanOrEqual(1);
  const ajuste = await caixa.locator("img").evaluate((i) => getComputedStyle(i).objectFit);
  expect(ajuste).toBe("cover");
}

/** O cartão do evento em `/` com a `<img>` do cartaz, `alt` = título, descodificada. */
async function exigirCartazNoSite(site: Page, titulo: string): Promise<string> {
  await site.goto("/");
  const seccaoDoSite = site.locator("#eventos");
  await expect(seccaoDoSite).toBeVisible();
  const cartao = seccaoDoSite.getByRole("listitem").filter({ hasText: titulo });
  await expect(cartao).toHaveCount(1);
  const img = cartao.locator("img");
  await expect(img).toHaveCount(1);
  await expect(img).toHaveAttribute("alt", titulo);
  const src = (await img.getAttribute("src")) ?? "";
  expect(src, "o cartaz vem de /media/ com o nome que o servidor deu").toMatch(/^\/media\//);
  expect(src.replace(/^\/media\//, "")).toMatch(NOME_DE_CARTAZ_DA_APP);
  // O cartaz do primeiro evento não tem `lazy` (é o elemento LCP); os outros sim, e
  // `scrollIntoViewIfNeeded` serve para os dois.
  await img.scrollIntoViewIfNeeded();
  await expect
    .poll(() => img.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0), {
      message: "o cartaz do site tem de descodificar (não o ícone de imagem partida)",
    })
    .toBe(true);
  await exigirPixelDoCartaz(img);
  return src;
}

async function exigirSemCartazNoSite(site: Page, titulo: string): Promise<void> {
  await site.goto("/");
  const seccaoDoSite = site.locator("#eventos");
  await expect(seccaoDoSite).toBeVisible();
  const cartao = seccaoDoSite.getByRole("listitem").filter({ hasText: titulo });
  // Regra 10: «sem `<img>`» só vale se o cartão lá está.
  await expect(cartao, "o evento aparece no site").toHaveCount(1);
  await expect(cartao.locator("img")).toHaveCount(0);
  await expect(cartao.locator(".aspect-cartaz")).toHaveCount(0);
}

/** O site num segundo separador do mesmo contexto, com o estado deste `servidor`. */
async function abrirOSiteAoLado(page: Page, servidor: ServidorDeEventos): Promise<Page> {
  const site = await page.context().newPage();
  await fingirInfoFixo(site);
  await fingirEmentaFixa(site);
  await fingirOSitePublicoDe(site, servidor, { agora: AGORA });
  await site.clock.install({ time: AGORA });
  return site;
}

async function semAnimacoes(page: Page): Promise<void> {
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((a) => a.effect?.getComputedTiming().iterations !== Infinity)
        .map((a) => a.finished.catch(() => undefined)),
    ),
  );
}

async function semViolacoesGraves(page: Page, ecra: string): Promise<void> {
  await semAnimacoes(page);
  const resultado = await new AxeBuilder({ page }).analyze();
  const graves = resultado.violations.filter(
    (v) => v.impact === "serious" || v.impact === "critical",
  );
  expect(
    graves.map((v) => `[${ecra}] ${v.id}: ${v.help}`),
    "o axe achou violações sérias ou críticas (Q-03)",
  ).toEqual([]);
}

async function preencherNovo(
  page: Page,
  v: { titulo: string; data: string; hora: string },
): Promise<void> {
  await botao(page, T.novoEvento).tap();
  await expect(folha(page, T.tituloCriar)).toBeVisible();
  await campo(page, T.etiquetaTitulo).fill(v.titulo);
  await campo(page, T.etiquetaData).fill(v.data);
  await campo(page, T.etiquetaHora).fill(v.hora);
}

// 4/11 às 21:30: fica entre os três primeiros dos Próximos, por isso aparece em `/`.
const NOVO = { titulo: "Noite de teste com cartaz", data: "2026-11-04", hora: "21:30" };

const ERRO_400_INVALIDA: Falha["resposta"] = {
  estado: 400,
  corpo: { erro: "imagem_invalida", mensagem: "MENSAGEM-DO-BACKEND (nunca aparece no ecrã)" },
};
const ERRO_500: Falha["resposta"] = {
  estado: 500,
  corpo: { erro: "cartaz_nao_guardado", mensagem: "MENSAGEM-DO-BACKEND (nunca aparece no ecrã)" },
};

// ---------------------------------------------------------------------------
// O «Feito quando»
// ---------------------------------------------------------------------------

test.describe("o «Feito quando», a 390 × 844 com toque", () => {
  test("entrar, abrir um evento publicado, escolher um PNG, «Enviar cartaz» (um PUT multipart com X-Tomazia) e ver o cartaz no cartão em /", async ({
    page,
  }) => {
    const servidor = await abrir(page, { semSessao: true });

    await page.getByRole("button", { name: "Fado ao vivo", exact: true }).tap();
    await expect(folha(page, T.tituloEditar)).toBeVisible();
    await expect(seccao(page).getByText(T.semCartaz, { exact: true })).toBeVisible();

    await escolherPng(page, T.escolherCartaz);
    await exigirPreVisualizacao(page);
    await exigirCorte3por2(page);
    expect(pedidosDoCartaz(servidor, "PUT"), "escolher não envia nada").toHaveLength(0);

    await botao(seccao(page), T.enviarCartaz).tap();

    await expect(seccao(page).getByText(T.cartazEnviado, { exact: true })).toBeVisible();
    const puts = pedidosDoCartaz(servidor, "PUT");
    expect(puts, "um PUT, e só um").toHaveLength(1);
    expect(puts[0]?.caminho).toBe("/gestao/eventos/11/cartaz");
    expect(puts[0]?.cabecalhos["x-tomazia"]).toBe("1");
    expect(puts[0]?.cabecalhos["content-type"]).toMatch(/^multipart\/form-data; boundary=/);
    const corpo = puts[0]?.corpo as CorpoMultipart;
    expect(corpo.campos, "o multipart leva só o campo `ficheiro`").toEqual(["ficheiro"]);
    expect(corpo.bytes).toBeGreaterThan(100);
    // A folha fica aberta, com o cartaz que o servidor guardou.
    const atual = seccao(page).getByRole("img", { name: T.altCartazAtual, exact: true });
    await expect(atual).toHaveAttribute("src", /^\/media\/cartaz-[0-9a-f]{32}\.webp$/);
    await expect(ficheiro(page, T.trocarCartaz)).toBeFocused();
    expect(pedidosDe(servidor, "PATCH"), "o cartaz não passa pelo PATCH").toHaveLength(0);

    const src = await exigirCartazNoSite(page, "Fado ao vivo");
    expect(src).toBe(`/media/${servidor.eventos.find((e) => e.id === 11)?.imagem ?? "?"}`);
  });
});

// ---------------------------------------------------------------------------
// Criar com cartaz (ADR 0028; F4-07.md 8)
// ---------------------------------------------------------------------------

test.describe("criar com cartaz", () => {
  test("«Novo evento», escolher um PNG, ver o corte 3:2, «Publicar» → um POST e um PUT → o cartão novo em / com o cartaz", async ({
    page,
  }) => {
    const servidor = await abrir(page);
    await preencherNovo(page, NOVO);

    await escolherPng(page, T.escolherCartaz);
    await exigirPreVisualizacao(page);
    await exigirCorte3por2(page);
    await expect(seccao(page).getByText(T.cartazVaiComOEvento, { exact: true })).toBeVisible();
    await expect(
      botao(seccao(page), T.enviarCartaz),
      "ao criar não há «Enviar cartaz»",
    ).toHaveCount(0);
    expect(
      servidor.pedidos.filter((p) => p.metodo !== "GET"),
      "nada sai antes de publicar",
    ).toEqual([]);

    await botao(page, T.publicar).tap();

    await expect(folha(page, T.tituloCriar)).toBeHidden();
    await expect(folha(page, T.tituloEditar)).toBeHidden();
    const posts = pedidosDe(servidor, "POST", /^\/gestao\/eventos$/);
    expect(posts, "um POST").toHaveLength(1);
    const criado = servidor.eventos.find((e) => e.titulo === NOVO.titulo);
    expect(criado, "o evento ficou criado").toBeDefined();
    const puts = pedidosDoCartaz(servidor, "PUT");
    expect(puts, "um PUT").toHaveLength(1);
    expect(puts[0]?.caminho).toBe(`/gestao/eventos/${String(criado?.id)}/cartaz`);
    expect(puts[0]?.cabecalhos["x-tomazia"]).toBe("1");
    await expect(
      page.getByRole("region", { name: T.proximos }).getByRole("button", {
        name: NOVO.titulo,
        exact: true,
      }),
    ).toHaveCount(1);

    await exigirCartazNoSite(page, NOVO.titulo);
  });

  test("o PUT falha com 500: o evento fica criado e no site sem cartaz, a folha passa a editar com o cartaz e o erro, e «Enviar cartaz» põe-no no site; um POST só", async ({
    page,
  }) => {
    const servidor = await abrir(page, {
      falhas: [{ metodo: "PUT", caminho: /\/cartaz$/, ordem: 1, resposta: ERRO_500 }],
    });
    await preencherNovo(page, NOVO);
    await escolherPng(page, T.escolherCartaz);
    await exigirPreVisualizacao(page);

    await botao(page, T.publicar).tap();

    // A folha não fecha: passa a «Editar evento» desse evento, com o erro e o cartaz.
    await expect(folha(page, T.tituloEditar)).toBeVisible();
    const erro = seccao(page).getByText(T.criadoCartazFalhou, { exact: true });
    await expect(erro).toBeVisible();
    await expect(
      seccao(page).locator("div[tabindex='-1']"),
      "o foco vai à linha de erro",
    ).toBeFocused();
    await exigirPreVisualizacao(page);
    await expect(botao(seccao(page), T.enviarCartaz)).toBeVisible();
    await expect(campo(page, T.etiquetaTitulo)).toHaveValue(NOVO.titulo);
    await expect(page.getByText("MENSAGEM-DO-BACKEND", { exact: false })).toHaveCount(0);

    const criado = servidor.eventos.find((e) => e.titulo === NOVO.titulo);
    expect(criado?.imagem, "o evento existe, sem cartaz").toBeNull();
    await expect(linhaDaLista(page, NOVO.titulo), "o evento está na lista").toHaveCount(1);

    // O site, ao lado (a folha continua aberta com o cartaz escolhido): o evento, sem cartaz.
    const site = await abrirOSiteAoLado(page, servidor);
    await exigirSemCartazNoSite(site, NOVO.titulo);

    // Com o servidor já a aceitar (a falha era só a do 1.º PUT): «Enviar cartaz».
    await page.bringToFront();
    await botao(seccao(page), T.enviarCartaz).tap();
    await expect(seccao(page).getByText(T.cartazEnviado, { exact: true })).toBeVisible();
    await expect(seccao(page).getByText(T.criadoCartazFalhou, { exact: true })).toHaveCount(0);

    expect(
      pedidosDe(servidor, "POST", /^\/gestao\/eventos$/),
      "um POST só, em todo o teste",
    ).toHaveLength(1);
    expect(pedidosDoCartaz(servidor, "PUT"), "dois PUT: o que falhou e o de agora").toHaveLength(2);
    expect(pedidosDoCartaz(servidor, "PUT").map((p) => p.caminho)).toEqual([
      `/gestao/eventos/${String(criado?.id)}/cartaz`,
      `/gestao/eventos/${String(criado?.id)}/cartaz`,
    ]);

    await exigirCartazNoSite(site, NOVO.titulo);
    await site.close();
  });

  test("o PUT é recusado (400 imagem_invalida): erro à vista, o cartaz escolhido descartado, o evento criado e no site sem cartaz; escolher outro e enviar põe-no no site", async ({
    page,
  }) => {
    const servidor = await abrir(page, {
      falhas: [{ metodo: "PUT", caminho: /\/cartaz$/, ordem: 1, resposta: ERRO_400_INVALIDA }],
    });
    await preencherNovo(page, NOVO);
    await escolherPng(page, T.escolherCartaz);
    await exigirPreVisualizacao(page);

    await botao(page, T.publicar).tap();

    await expect(folha(page, T.tituloEditar)).toBeVisible();
    await expect(seccao(page).getByText(T.criadoCartazInvalido, { exact: true })).toBeVisible();
    await expect(seccao(page).locator("div[tabindex='-1']")).toBeFocused();
    // §13.11: o servidor disse que aquela imagem não serve, por isso ela sai da caixa.
    await expect(seccao(page).getByRole("img")).toHaveCount(0);
    await expect(seccao(page).getByText(T.semCartaz, { exact: true })).toBeVisible();
    await expect(botao(seccao(page), T.enviarCartaz)).toHaveCount(0);
    await expect(ficheiro(page, T.escolherCartaz)).toHaveAttribute("aria-invalid", "true");
    await expect(page.getByText("MENSAGEM-DO-BACKEND", { exact: false })).toHaveCount(0);
    await expect(linhaDaLista(page, NOVO.titulo)).toHaveCount(1);

    const site = await abrirOSiteAoLado(page, servidor);
    await exigirSemCartazNoSite(site, NOVO.titulo);

    await page.bringToFront();
    await escolherPng(page, T.escolherCartaz, "outro.png");
    await exigirPreVisualizacao(page);
    await botao(seccao(page), T.enviarCartaz).tap();
    await expect(seccao(page).getByText(T.cartazEnviado, { exact: true })).toBeVisible();

    expect(pedidosDe(servidor, "POST", /^\/gestao\/eventos$/), "um POST só").toHaveLength(1);
    expect(pedidosDoCartaz(servidor, "PUT")).toHaveLength(2);
    await exigirCartazNoSite(site, NOVO.titulo);
    await site.close();
  });

  test("duplo toque em «Publicar» com o POST atrasado: um POST, um PUT, um evento na lista", async ({
    page,
  }) => {
    const servidor = await abrir(page);
    await preencherNovo(page, NOVO);
    await escolherPng(page, T.escolherCartaz);
    await exigirPreVisualizacao(page);

    // Prova de que o duplo toque chegou mesmo ao botão (dois `click`): sem ela, um `dblclick` que
    // só entregasse um clique dava «um POST» sem ter provado nada. A guarda no `ref` (dois cliques
    // no mesmo tique) é provada no Vitest (`EventosGestao.criar-com-cartaz.test.tsx`); aqui o React
    // desenha entre os dois e é o `aria-disabled` do «A guardar…» que trava o segundo.
    await botao(page, T.publicar).evaluate((el) => {
      const w = window as unknown as { __cliques: number };
      w.__cliques = 0;
      el.addEventListener("click", () => {
        w.__cliques += 1;
      });
    });
    servidor.atrasoMs = 1500;
    await botao(page, T.publicar).dblclick();
    expect(
      await page.evaluate(() => (window as unknown as { __cliques: number }).__cliques),
      "guarda: chegaram dois cliques",
    ).toBe(2);
    await expect(folha(page, T.tituloCriar)).toBeHidden({ timeout: 10_000 });
    servidor.atrasoMs = 0;

    expect(pedidosDe(servidor, "POST", /^\/gestao\/eventos$/), "um POST").toHaveLength(1);
    expect(pedidosDoCartaz(servidor, "PUT"), "um PUT").toHaveLength(1);
    expect(servidor.eventos.filter((e) => e.titulo === NOVO.titulo)).toHaveLength(1);
    await expect(
      page.getByRole("region", { name: T.proximos }).getByRole("button", {
        name: NOVO.titulo,
        exact: true,
      }),
    ).toHaveCount(1);
  });
});

// ---------------------------------------------------------------------------
// Erros e retirar
// ---------------------------------------------------------------------------

test.describe("erros e retirar, ao editar", () => {
  test("um ficheiro de texto com nome .jpg: erro na secção, zero pedidos ao …/cartaz", async ({
    page,
  }) => {
    const servidor = await abrir(page);
    await page.getByRole("button", { name: "Fado ao vivo", exact: true }).tap();
    await ficheiro(page, T.escolherCartaz).setInputFiles({
      name: "cartaz.jpg",
      mimeType: "image/jpeg",
      buffer: Buffer.from("isto é texto, não é uma imagem\n"),
    });

    await expect(seccao(page).getByText(T.cartazNaoAbre, { exact: true })).toBeVisible();
    await expect(ficheiro(page, T.escolherCartaz)).toHaveAttribute("aria-invalid", "true");
    await expect(ficheiro(page, T.escolherCartaz)).toBeFocused();
    await expect(botao(seccao(page), T.enviarCartaz)).toHaveCount(0);
    expect(
      servidor.pedidos.filter((p) => /\/cartaz$/.test(p.caminho)),
      "nenhum pedido ao …/cartaz",
    ).toEqual([]);

    // E ao criar: publicar sem cartaz depois de o telemóvel o recusar não leva PUT.
    await botao(page, T.cancelar).tap();
    await preencherNovo(page, NOVO);
    await ficheiro(page, T.escolherCartaz).setInputFiles({
      name: "foto.jpg",
      mimeType: "image/jpeg",
      buffer: Buffer.from("também não"),
    });
    await expect(seccao(page).getByText(T.cartazNaoAbre, { exact: true })).toBeVisible();
    await botao(page, T.publicar).tap();
    await expect(folha(page, T.tituloCriar)).toBeHidden();
    expect(pedidosDe(servidor, "POST", /^\/gestao\/eventos$/)).toHaveLength(1);
    expect(servidor.pedidos.filter((p) => /\/cartaz$/.test(p.caminho))).toEqual([]);
  });

  test("o servidor responde 400 imagem_invalida ao PUT: a frase da Task 1, nunca a mensagem do backend, e o escolhido descartado", async ({
    page,
  }) => {
    const servidor = await abrir(page, {
      falhas: [{ metodo: "PUT", caminho: /\/cartaz$/, resposta: ERRO_400_INVALIDA }],
    });
    await page.getByRole("button", { name: "Fado ao vivo", exact: true }).tap();
    await escolherPng(page, T.escolherCartaz);
    await exigirPreVisualizacao(page);

    await botao(seccao(page), T.enviarCartaz).tap();

    await expect(seccao(page).getByText(T.cartazInvalido, { exact: true })).toBeVisible();
    await expect(page.getByText("MENSAGEM-DO-BACKEND", { exact: false })).toHaveCount(0);
    await expect(seccao(page).getByRole("img")).toHaveCount(0);
    await expect(ficheiro(page, T.escolherCartaz)).toBeFocused();
    await expect(ficheiro(page, T.escolherCartaz)).toHaveAttribute("aria-invalid", "true");
    expect(pedidosDoCartaz(servidor, "PUT")).toHaveLength(1);
    expect(servidor.eventos.find((e) => e.id === 11)?.imagem).toBeNull();
  });

  test("retirar: «Retirar cartaz» → «Tem a certeza?» → confirmar → um DELETE → / sem <img> no cartão", async ({
    page,
  }) => {
    const servidor = await abrir(page, { inicial: comCartazNoFado() });
    // Antes: o site mostra o cartaz (senão «sem <img>» no fim não provava nada).
    const site = await abrirOSiteAoLado(page, servidor);
    await exigirCartazNoSite(site, "Fado ao vivo");

    await page.bringToFront();
    await page.getByRole("button", { name: "Fado ao vivo", exact: true }).tap();
    const atual = seccao(page).getByRole("img", { name: T.altCartazAtual, exact: true });
    await expect(atual).toHaveAttribute("src", `/media/${CARTAZ_ATUAL}`);
    await expect
      .poll(() => atual.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0))
      .toBe(true);
    await exigirPixelDoCartaz(atual);

    await botao(seccao(page), T.retirarCartaz).tap();
    const confirmar = folha(page, T.retirarTitulo);
    await expect(confirmar).toBeVisible();
    await expect(confirmar).toContainText(T.vaisRetirar("Fado ao vivo"));
    await expect(botao(confirmar, T.cancelar), "o foco começa em «Cancelar»").toBeFocused();
    expect(pedidosDoCartaz(servidor, "DELETE"), "abrir a folha não pede nada").toHaveLength(0);

    await botao(confirmar, T.retirarCartaz).tap();

    await expect(confirmar).toBeHidden();
    await expect(folha(page, T.tituloEditar), "a folha do evento fica aberta").toBeVisible();
    await expect(seccao(page).getByText(T.cartazRetirado, { exact: true })).toBeVisible();
    await expect(seccao(page).getByText(T.semCartaz, { exact: true })).toBeVisible();
    await expect(ficheiro(page, T.escolherCartaz)).toBeFocused();
    const deletes = pedidosDoCartaz(servidor, "DELETE");
    expect(deletes, "um DELETE").toHaveLength(1);
    expect(deletes[0]?.caminho).toBe("/gestao/eventos/11/cartaz");
    expect(deletes[0]?.cabecalhos["x-tomazia"]).toBe("1");

    await exigirSemCartazNoSite(site, "Fado ao vivo");
    await site.close();
  });
});

// ---------------------------------------------------------------------------
// Q-03 (axe), Q-04 (alvos e foco) e R-03 (nenhum dourado com a folha aberta)
// ---------------------------------------------------------------------------

for (const [largura, altura] of [
  [390, 844],
  [1024, 768],
] as const) {
  test.describe(`o axe em cada estado do cartaz, a ${String(largura)} × ${String(altura)}`, () => {
    test.use({ viewport: { width: largura, height: altura } });
    const tocar = (l: Locator) => (largura === 390 ? l.tap() : l.click());

    test("criar: sem cartaz, com cartaz escolhido; criado com o cartaz a falhar", async ({
      page,
    }) => {
      await abrir(page, {
        falhas: [{ metodo: "PUT", caminho: /\/cartaz$/, ordem: 1, resposta: ERRO_500 }],
      });
      await tocar(botao(page, T.novoEvento));
      await campo(page, T.etiquetaTitulo).fill(NOVO.titulo);
      await campo(page, T.etiquetaData).fill(NOVO.data);
      await campo(page, T.etiquetaHora).fill(NOVO.hora);
      await expect(seccao(page).getByText(T.semCartaz, { exact: true })).toBeVisible();
      await semViolacoesGraves(page, "criar, sem cartaz");
      await escolherPng(page, T.escolherCartaz);
      await exigirPreVisualizacao(page);
      await semViolacoesGraves(page, "criar, com cartaz escolhido");
      await tocar(botao(page, T.publicar));
      await expect(seccao(page).getByText(T.criadoCartazFalhou, { exact: true })).toBeVisible();
      await semViolacoesGraves(page, "criado, cartaz falhou");
    });

    test("editar: sem cartaz, por enviar, a enviar, com cartaz, com erro, cartaz que não se mostra, e a folha de retirar", async ({
      page,
    }) => {
      const servidor = await abrir(page, {
        inicial: [
          ...comCartazNoFado(),
          eventoDeTeste({
            id: 15,
            titulo: "Cartaz perdido",
            inicio: "2026-11-25T22:00:00Z",
            imagem: nomeDoCartaz(0x404),
          }),
        ],
        falhas: [
          {
            metodo: "PUT",
            caminho: /\/gestao\/eventos\/12\/cartaz$/,
            ordem: 2,
            resposta: ERRO_400_INVALIDA,
          },
        ],
      });
      servidor.ficheiros.delete(nomeDoCartaz(0x404));

      await tocar(page.getByRole("button", { name: "Karaoke de teste", exact: true }));
      await expect(seccao(page).getByText(T.semCartaz, { exact: true })).toBeVisible();
      await semViolacoesGraves(page, "editar, sem cartaz");
      await escolherPng(page, T.escolherCartaz);
      await exigirPreVisualizacao(page);
      await semViolacoesGraves(page, "editar, por enviar");
      servidor.atrasoMs = 2500;
      await tocar(botao(seccao(page), T.enviarCartaz));
      await expect(botao(seccao(page), T.aEnviarCartaz)).toBeVisible();
      await semViolacoesGraves(page, "editar, a enviar");
      await expect(seccao(page).getByText(T.cartazEnviado, { exact: true })).toBeVisible({
        timeout: 10_000,
      });
      servidor.atrasoMs = 0;
      await semViolacoesGraves(page, "editar, com cartaz (acabado de enviar)");
      // O 2.º PUT deste evento é recusado: o estado de erro.
      await escolherPng(page, T.trocarCartaz);
      await exigirPreVisualizacao(page);
      await tocar(botao(seccao(page), T.enviarCartaz));
      await expect(seccao(page).getByText(T.cartazInvalido, { exact: true })).toBeVisible();
      await semViolacoesGraves(page, "editar, com erro");
      await tocar(botao(page, T.cancelar));
      await expect(folha(page, T.tituloEditar)).toBeHidden();

      await tocar(page.getByRole("button", { name: "Fado ao vivo", exact: true }));
      await expect(
        seccao(page).getByRole("img", { name: T.altCartazAtual, exact: true }),
      ).toBeVisible();
      await semViolacoesGraves(page, "editar, com cartaz");
      await tocar(botao(seccao(page), T.retirarCartaz));
      await expect(folha(page, T.retirarTitulo)).toBeVisible();
      await semViolacoesGraves(page, "folha de retirar");
      await tocar(botao(folha(page, T.retirarTitulo), T.cancelar));
      await tocar(botao(page, T.cancelar));

      await tocar(page.getByRole("button", { name: "Cartaz perdido", exact: true }));
      await expect(seccao(page).getByText(T.cartazNaoSeMostra, { exact: true })).toBeVisible();
      await semViolacoesGraves(page, "cartaz que não se mostra");
    });
  });
}

/**
 * Ronda 1 da Task 12 (ui-ux, B1): com o foco no `<input type="file">` (`sr-only`, absoluto), o
 * `<dialog>` fazia scroll de ≈ 64 px e a Folha subia, deixando a barra da gestão à vista por
 * baixo da cortina. O `<label>` não era `relative`, por isso o `<input>` ficava referido ao
 * `<dialog>` fixo (o painel com `overflow-y-auto` não está posicionado) e não ao `<label>`.
 */
// Ronda 1 da Task 12 (ui-ux, B2): a linha `temCartaz` da pré-visualização só com um cartaz que se
// mostra (ou um escolhido); com o `/media` a dar 404, a secção diz que o site não o mostra e a
// linha não pode dizer o contrário.
test("a linha «No site, o cartaz aparece…» com a imagem a carregar, e não com o /media a dar 404 (B2)", async ({
  page,
}) => {
  const perdido = nomeDoCartaz(0x404);
  const servidor = await abrir(page, {
    inicial: [
      ...comCartazNoFado(),
      eventoDeTeste({
        id: 15,
        titulo: "Cartaz perdido",
        inicio: "2026-11-25T22:00:00Z",
        imagem: perdido,
      }),
    ],
  });
  servidor.ficheiros.delete(perdido);
  const folhaAberta = folha(page, T.tituloEditar);

  await page.getByRole("button", { name: "Fado ao vivo", exact: true }).tap();
  await exigirPixelDoCartaz(seccao(page).getByRole("img", { name: T.altCartazAtual }));
  await expect(folhaAberta.getByText(T.temCartaz, { exact: true })).toBeVisible();
  await botao(page, T.cancelar).tap();
  await expect(folhaAberta).toBeHidden();

  await page.getByRole("button", { name: "Cartaz perdido", exact: true }).tap();
  await expect(seccao(page).getByText(T.cartazNaoSeMostra, { exact: true })).toBeVisible();
  expect(servidor.media, "guarda: o browser pediu o cartaz e levou 404").toContain(perdido);
  await expect(folhaAberta.getByText(T.temCartaz, { exact: true })).toHaveCount(0);
});

test.describe("a Folha não sobe com o foco no campo do ficheiro (B1), a 390 × 844", () => {
  async function exigirFolhaAssente(page: Page, ecra: string): Promise<void> {
    await semAnimacoes(page);
    const medida = await page.evaluate(() => {
      const dialogo = [...document.querySelectorAll("dialog[open]")].at(-1);
      const painel = dialogo?.firstElementChild;
      if (!(dialogo instanceof HTMLElement) || !(painel instanceof HTMLElement)) return null;
      return { scrollTop: dialogo.scrollTop, fundo: painel.getBoundingClientRect().bottom };
    });
    expect(medida, `[${ecra}] guarda: há uma Folha aberta`).not.toBeNull();
    expect(medida?.scrollTop, `[${ecra}] o <dialog> não faz scroll`).toBe(0);
    expect(
      Math.abs((medida?.fundo ?? 0) - 844),
      `[${ecra}] a Folha assenta no fundo`,
    ).toBeLessThanOrEqual(1);
  }

  test("depois de escolher, de enviar e de um erro que devolve o foco ao campo", async ({
    page,
  }) => {
    const servidor = await abrir(page, {
      falhas: [
        {
          metodo: "PUT",
          caminho: /\/gestao\/eventos\/11\/cartaz$/,
          ordem: 2,
          resposta: ERRO_400_INVALIDA,
        },
      ],
    });
    await page.getByRole("button", { name: "Fado ao vivo", exact: true }).tap();
    await exigirFolhaAssente(page, "aberta");

    await ficheiro(page, T.escolherCartaz).focus();
    await escolherPng(page, T.escolherCartaz);
    await exigirPreVisualizacao(page);
    await exigirFolhaAssente(page, "depois de escolher");

    await botao(seccao(page), T.enviarCartaz).tap();
    await expect(seccao(page).getByText(T.cartazEnviado, { exact: true })).toBeVisible();
    await expect(ficheiro(page, T.trocarCartaz)).toBeFocused();
    await exigirFolhaAssente(page, "depois de enviar (foco em «Trocar cartaz»)");

    await escolherPng(page, T.trocarCartaz);
    await botao(seccao(page), T.enviarCartaz).tap();
    await expect(seccao(page).getByText(T.cartazInvalido, { exact: true })).toBeVisible();
    await expect(ficheiro(page, T.trocarCartaz)).toBeFocused();
    await exigirFolhaAssente(page, "depois de um 400 (foco no campo)");
    expect(pedidosDoCartaz(servidor, "PUT")).toHaveLength(2);
  });
});

test.describe("alvos de 44 px (Q-04), tabulação e foco visível, a 390 × 844", () => {
  async function exigir44(nome: string, alvo: Locator): Promise<void> {
    await semAnimacoes(alvo.page());
    const caixa = await alvo.boundingBox();
    expect(caixa, `${nome}: não encontrei o elemento`).not.toBeNull();
    expect(caixa?.height ?? 0, `${nome}: altura`).toBeGreaterThanOrEqual(44);
    expect(caixa?.width ?? 0, `${nome}: largura`).toBeGreaterThanOrEqual(44);
  }
  /** O `<label>` que faz de botão (o `<input>` é `sr-only`, 1 × 1). */
  function rotuloDe(page: Page, texto: string): Locator {
    return seccao(page).locator("label").filter({ hasText: texto });
  }
  /** O anel desenha-se no `<label>` quando o `<input>` tem `:focus-visible` (3.4). */
  async function anelVisivel(alvo: Locator): Promise<boolean> {
    return alvo.evaluate((el) => {
      const dono = el instanceof HTMLInputElement && el.type === "file" ? el.closest("label") : el;
      if (dono === null) return false;
      const e = getComputedStyle(dono);
      return (
        (e.outlineStyle !== "none" && parseFloat(e.outlineWidth) > 0) || e.boxShadow !== "none"
      );
    });
  }
  /** O nome de quem tem o foco: o texto do `<label>` para o `<input>` do ficheiro. */
  function focado(page: Page): Promise<string> {
    return page.evaluate(() => {
      const a = document.activeElement;
      if (a instanceof HTMLInputElement && a.labels !== null && a.labels.length > 0)
        return (a.labels[0]?.textContent ?? "").trim();
      return (a?.getAttribute("aria-label") ?? a?.textContent ?? "").trim();
    });
  }
  async function tabsDepoisDaHora(page: Page, n: number): Promise<string[]> {
    // O `<input type="time">` do Chromium tem segmentos (horas, minutos) e o `Tab` passa por
    // eles antes de sair: avança-se até o foco deixar a Hora, e conta-se a partir daí.
    const hora = campo(page, T.etiquetaHora);
    await focarPorTeclado(page, hora);
    let saiu = false;
    for (let i = 0; i < 5 && !saiu; i += 1) {
      await page.keyboard.press("Tab");
      saiu = !(await hora.evaluate((el) => el === document.activeElement));
    }
    expect(saiu, "guarda: o Tab saiu do campo da Hora").toBe(true);
    const vistos: string[] = [await focado(page)];
    for (let i = 1; i < n; i += 1) {
      await page.keyboard.press("Tab");
      vistos.push(await focado(page));
    }
    return vistos;
  }

  test("por enviar: Hora → «Enviar cartaz» → «Escolher outro» → «Deixar sem cartaz», todos com anel e ≥ 44 px", async ({
    page,
  }) => {
    await abrir(page);
    await page.getByRole("button", { name: "Fado ao vivo", exact: true }).tap();
    await exigir44("Escolher cartaz", rotuloDe(page, T.escolherCartaz));
    expect(await tabsDepoisDaHora(page, 1)).toEqual([T.escolherCartaz]);
    expect(await anelVisivel(ficheiro(page, T.escolherCartaz)), "anel no «Escolher cartaz»").toBe(
      true,
    );

    await escolherPng(page, T.escolherCartaz);
    await exigirPreVisualizacao(page);
    expect(await tabsDepoisDaHora(page, 3)).toEqual([
      T.enviarCartaz,
      T.escolherOutro,
      T.deixarSemCartaz,
    ]);
    for (const [nome, alvo] of [
      [T.enviarCartaz, botao(seccao(page), T.enviarCartaz)],
      [T.escolherOutro, ficheiro(page, T.escolherOutro)],
      [T.deixarSemCartaz, botao(seccao(page), T.deixarSemCartaz)],
    ] as const) {
      await focarPorTeclado(page, alvo);
      expect(await anelVisivel(alvo), `anel em «${nome}»`).toBe(true);
    }
    await exigir44("Enviar cartaz", botao(seccao(page), T.enviarCartaz));
    await exigir44("Escolher outro", rotuloDe(page, T.escolherOutro));
    await exigir44("Deixar sem cartaz", botao(seccao(page), T.deixarSemCartaz));
  });

  test("com cartaz: Hora → «Trocar cartaz» → «Retirar cartaz»; a folha de retirar começa em «Cancelar», com «Retirar cartaz» antes; todos com anel e ≥ 44 px", async ({
    page,
  }) => {
    await abrir(page, { inicial: comCartazNoFado() });
    await page.getByRole("button", { name: "Fado ao vivo", exact: true }).tap();
    await expect(seccao(page).getByRole("img", { name: T.altCartazAtual })).toBeVisible();
    expect(await tabsDepoisDaHora(page, 2)).toEqual([T.trocarCartaz, T.retirarCartaz]);
    for (const [nome, alvo] of [
      [T.trocarCartaz, ficheiro(page, T.trocarCartaz)],
      [T.retirarCartaz, botao(seccao(page), T.retirarCartaz)],
    ] as const) {
      await focarPorTeclado(page, alvo);
      expect(await anelVisivel(alvo), `anel em «${nome}»`).toBe(true);
    }
    await exigir44("Trocar cartaz", rotuloDe(page, T.trocarCartaz));
    await exigir44("Retirar cartaz", botao(seccao(page), T.retirarCartaz));

    await botao(seccao(page), T.retirarCartaz).tap();
    const confirmar = folha(page, T.retirarTitulo);
    await expect(botao(confirmar, T.cancelar)).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    expect(await focado(page)).toBe(T.retirarCartaz);
    for (const nome of [T.retirarCartaz, T.cancelar]) {
      const alvo = botao(confirmar, nome);
      await focarPorTeclado(page, alvo);
      expect(await anelVisivel(alvo), `anel em «${nome}» da confirmação`).toBe(true);
      await exigir44(`${nome} (confirmação)`, alvo);
    }
  });

  test("nenhum dourado com a folha do evento aberta (com cartaz e por enviar) nem com a de retirar", async ({
    page,
  }) => {
    await abrir(page, { inicial: comCartazNoFado() });
    const medir = async (ecra: string): Promise<void> => {
      await provaDoMedidor(page);
      const medicao = await medirDourados(page);
      expect(medicao.vistos, `[${ecra}] o medidor leu a Folha`).toBeGreaterThan(20);
      expect(
        medicao.dourados.filter((d) => d.alcancavel).map((d) => d.descricao),
        `[${ecra}] nenhum dourado com a Folha aberta (R-03, D1)`,
      ).toEqual([]);
    };

    await page.getByRole("button", { name: "Fado ao vivo", exact: true }).tap();
    await expect(seccao(page).getByRole("img", { name: T.altCartazAtual })).toBeVisible();
    await seccao(page).scrollIntoViewIfNeeded();
    await medir("editar, com cartaz (a secção à vista)");
    await medirNaFolha(
      page,
      "editar, com cartaz",
      botao(folha(page, T.tituloEditar), T.guardarAlteracoes),
      medir,
    );

    await escolherPng(page, T.trocarCartaz);
    await exigirPreVisualizacao(page);
    await seccao(page).scrollIntoViewIfNeeded();
    await medir("editar, por enviar (a secção à vista)");

    await botao(seccao(page), T.manterOAtual).tap();
    await botao(seccao(page), T.retirarCartaz).tap();
    const confirmar = folha(page, T.retirarTitulo);
    await expect(confirmar).toBeVisible();
    await medirNaFolha(
      page,
      "folha de retirar",
      botao(confirmar, T.retirarCartaz),
      medir,
      "var(--cor-perigo)",
    );
  });
});

// ---------------------------------------------------------------------------
// A CSP de produção (img-src 'self' data:; sem blob:)
// ---------------------------------------------------------------------------

test.describe("com a CSP de produção (o build, servido com o cabeçalho do htaccess.exemplo)", () => {
  test.describe.configure({ mode: "serial" });
  let servidorCsp: ServidorComCsp | undefined;

  test.beforeAll(async () => {
    test.setTimeout(240_000);
    servidorCsp = await construirEServir();
  });
  test.afterAll(async () => {
    await servidorCsp?.fechar();
  });

  type Violacao = { diretiva: string; bloqueado: string };
  function violacoes(page: Page): Promise<Violacao[]> {
    return page.evaluate(() =>
      (window as unknown as { __violacoes: Violacao[] }).__violacoes.slice(),
    );
  }

  test("escolher e pré-visualizar, ao criar e ao editar, e o cartaz atual de /media/: zero violações (e um blob: posto de propósito é bloqueado)", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      const lista: Array<{ diretiva: string; bloqueado: string }> = [];
      (window as unknown as { __violacoes: typeof lista }).__violacoes = lista;
      document.addEventListener("securitypolicyviolation", (evento) => {
        lista.push({ diretiva: evento.violatedDirective, bloqueado: evento.blockedURI });
      });
    });
    const sessao = await fingirApiDeSessao(page, { sessaoAberta: true });
    await fingirApiDeEventos(page, { inicial: comCartazNoFado(), sessao, agora: AGORA });
    await page.clock.install({ time: AGORA });
    if (servidorCsp === undefined) throw new Error("o servidor com a CSP de produção não arrancou");
    const resposta = await page.goto(`${servidorCsp.origem}/gestao/eventos`);
    expect(resposta?.headers()["content-security-policy"]).toBe(cspDeProducao());
    await expect(page.getByRole("heading", { level: 1, name: T.titulo })).toBeVisible();

    // Autoteste: a CSP está mesmo a ser aplicada nesta página (senão o zero não provava nada).
    const blob = await page.evaluate(
      () =>
        new Promise<string>((r) => {
          const img = new Image();
          img.onload = () => {
            r("carregou");
          };
          img.onerror = () => {
            r("bloqueada");
          };
          img.src = URL.createObjectURL(
            new Blob([new Uint8Array([1, 2, 3])], { type: "image/png" }),
          );
        }),
    );
    expect(blob).toBe("bloqueada");
    await expect.poll(() => violacoes(page).then((v) => v.length)).toBeGreaterThan(0);
    await page.evaluate(() => {
      (window as unknown as { __violacoes: unknown[] }).__violacoes.length = 0;
    });

    // Criar: escolher e ver a pré-visualização.
    await botao(page, T.novoEvento).tap();
    await escolherPng(page, T.escolherCartaz);
    await exigirPreVisualizacao(page);
    await botao(page, T.cancelar).tap();
    await botao(page, T.saidaSair).tap();
    await expect(folha(page, T.tituloCriar)).toBeHidden();

    // Editar: o cartaz atual de /media/ e a troca pré-visualizada.
    await page.getByRole("button", { name: "Fado ao vivo", exact: true }).tap();
    const atual = seccao(page).getByRole("img", { name: T.altCartazAtual, exact: true });
    await expect
      .poll(() => atual.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0))
      .toBe(true);
    await escolherPng(page, T.trocarCartaz);
    await exigirPreVisualizacao(page);

    expect(await violacoes(page), "nenhuma violação da CSP").toEqual([]);
  });
});
