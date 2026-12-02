import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { TEXTOS as TEXTOS_DAS_DEFINICOES } from "../src/pages/gestao/definicoes/textos";
import { TEXTOS_DA_GESTAO as T } from "../src/testes/gestao";
import { fingirInfoFixo } from "./apoio/cabecalho";
import { guardar } from "./apoio/capturas";
import { medirDourados, provaDoMedidor } from "./apoio/dourados";
import { fingirEmentaFixa } from "./apoio/ementa";
import { fingirEventosFixos } from "./apoio/eventos";
import { RESPOSTA_400, fingirApiDeSessao, resposta429 } from "./apoio/gestao";
import { fingirApiDeEventos } from "./apoio/gestao-eventos";
import { fingirApiDasFotos } from "./apoio/gestao-fotos";
import { type Rgb, razaoDeContraste } from "./apoio/contraste-do-anel";
import { instalarLeitorDeCores } from "./apoio/ler-cor";
import { SEM_EVENTOS } from "../src/testes/eventos";

// P-01, Menu (Tomás 2026-11-30): o texto visível diz «menu» e o endereço é `/menu`; os nomes internos ficam.

/**
 * F4-01 — a gestão a sério no browser: o que o jsdom não vê (layout, 44 px, a
 * barra contra o token, o axe) e os fluxos inteiros (guarda, login, navegação,
 * «Sair»). A API é fingida por `page.route`.
 */

const ROTULOS = ["Início", "Menu", "Eventos", "Galeria", "Mais"];

function navegacao(pagina: Page) {
  return pagina.getByRole("navigation", { name: T.navegacao });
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

/**
 * Os quatro cantos computados da `<nav>` e o `--raio-barra` resolvido numa sonda
 * (R-03, 3.1). Mede-se o CSS que chegou ao browser e não a string da classe: uma
 * classe fora da escala do tema (`lg:rounded-none`, que o `borderRadius`
 * substituído não gera) passava no teste de unidade e deixava os cantos redondos.
 */
async function cantosDaBarra(pagina: Page): Promise<{ cantos: string[]; raioDaBarra: string }> {
  return pagina.evaluate(() => {
    const nav = document.querySelector("nav");
    if (nav === null) throw new Error("não há <nav> para medir");
    const estilo = getComputedStyle(nav);
    const sonda = document.createElement("div");
    sonda.style.borderTopLeftRadius = "var(--raio-barra)";
    document.body.appendChild(sonda);
    const raioDaBarra = getComputedStyle(sonda).borderTopLeftRadius;
    sonda.remove();
    return {
      cantos: [
        estilo.borderTopLeftRadius,
        estilo.borderTopRightRadius,
        estilo.borderBottomRightRadius,
        estilo.borderBottomLeftRadius,
      ],
      raioDaBarra,
    };
  });
}

async function entrarNaGestao(pagina: Page): Promise<void> {
  await pagina.goto("/gestao/entrar");
  await pagina.getByLabel(T.etiquetaUtilizador).fill("dono");
  await pagina.getByLabel(T.etiquetaPassword).fill("password-de-teste");
  await pagina.getByRole("button", { name: T.botaoEntrar }).click();
  await expect(pagina.getByRole("heading", { level: 1, name: "Início" })).toBeVisible();
}

test.describe("o login e a guarda, a 390 × 844", () => {
  test("sem sessão, /gestao/ementa leva ao login, a substituir", async ({ page }) => {
    await fingirApiDeSessao(page);
    await page.goto("/gestao/ementa");

    await expect(page.getByRole("heading", { level: 1, name: T.tituloDoLogin })).toBeVisible();
    expect(new URL(page.url()).pathname).toBe("/gestao/entrar");
    await semViolacoesGraves(page, "login");
  });

  // R-03, Tarefa 12, ronda 1 (ui-ux): «Gestão do Bar da Tomazia» nunca se corta. Medido: a 27 px
  // o título ocupa 325 px; a 360 cabe numa linha (a coluna tem 328), e a 320 (288 px) parte em
  // duas. Nas duas larguras nenhuma letra sai da caixa do <h1> nem da coluna, e a página não rola
  // na horizontal. Sem a linha «Bar da Tomazia» por cima.
  for (const [largura, linhasEsperadas] of [
    [360, 1],
    [320, 2],
  ] as const) {
    test.describe(`o Entrar a ${String(largura)} × 780`, () => {
      test.use({ viewport: { width: largura, height: 780 } });
      test(`o título fica inteiro dentro da caixa (${String(linhasEsperadas)} linha(s))`, async ({
        page,
      }) => {
        await fingirApiDeSessao(page);
        await page.goto("/gestao/entrar");
        const titulo = page.getByRole("heading", { level: 1, name: T.tituloDoLogin });
        await expect(titulo).toBeVisible();
        await page.evaluate(() => document.fonts.ready);
        await expect(page.getByText(T.nomeDoBar, { exact: true })).toHaveCount(0);
        const medida = await titulo.evaluate((no) => {
          const linha = parseFloat(getComputedStyle(no).lineHeight);
          const caixa = no.getBoundingClientRect();
          const pai = (no.parentElement as HTMLElement).getBoundingClientRect();
          const intervalo = document.createRange();
          intervalo.selectNodeContents(no);
          const rects = [...intervalo.getClientRects()];
          return {
            linha,
            linhas: new Set(rects.map((r) => Math.round(r.top))).size,
            caixa: { cima: caixa.top, baixo: caixa.bottom },
            texto: {
              esquerda: Math.min(...rects.map((r) => r.left)),
              direita: Math.max(...rects.map((r) => r.right)),
              cima: Math.min(...rects.map((r) => r.top)),
              baixo: Math.max(...rects.map((r) => r.bottom)),
            },
            pai: { esquerda: pai.left, direita: pai.right },
            scrollWidth: no.scrollWidth,
            clientWidth: no.clientWidth,
            rolaNaHorizontal: document.documentElement.scrollWidth > window.innerWidth,
          };
        });
        expect(Number.isFinite(medida.linha), "guarda: li a entrelinha").toBe(true);
        expect(medida.linhas, `linhas a ${String(largura)}`).toBe(linhasEsperadas);
        expect(medida.scrollWidth, "nada transborda o <h1>").toBeLessThanOrEqual(
          medida.clientWidth,
        );
        expect(medida.texto.esquerda).toBeGreaterThanOrEqual(medida.pai.esquerda - 0.5);
        expect(medida.texto.direita, "o texto fica dentro da coluna").toBeLessThanOrEqual(
          medida.pai.direita + 0.5,
        );
        expect(medida.texto.cima).toBeGreaterThanOrEqual(medida.caixa.cima - 0.5);
        expect(medida.texto.baixo, "nenhuma linha sai por baixo da caixa").toBeLessThanOrEqual(
          medida.caixa.baixo + 0.5,
        );
        expect(medida.rolaNaHorizontal, "a página não rola na horizontal").toBe(false);
      });
    });
  }

  // R-03, 3.3: o Entrar no estilo B. Foco, alvo de 44 px, axe e um só dourado,
  // este medido pela cor computada e pelo data-variante (regra 10: a prova do
  // medidor corre antes, para um zero não poder ser um "não li").
  test("o Entrar: anel de foco, alvos de 44 px, axe e um só dourado", async ({ page }) => {
    await fingirApiDeSessao(page);
    await page.goto("/gestao/entrar");
    await expect(page.getByRole("heading", { level: 1, name: T.tituloDoLogin })).toBeVisible();

    for (const nome of [T.etiquetaUtilizador, T.etiquetaPassword]) {
      const campo = page.getByLabel(nome);
      await campo.focus();
      const anel = await campo.evaluate((el) => {
        const estilo = getComputedStyle(el);
        return {
          estilo: estilo.outlineStyle,
          espessura: Number.parseFloat(estilo.outlineWidth),
        };
      });
      expect(anel.estilo, `${nome}: anel de foco`).not.toBe("none");
      expect(anel.espessura, `${nome}: espessura do anel`).toBeGreaterThan(0);
      expect((await campo.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    }
    const botao = page.getByRole("button", { name: T.botaoEntrar });
    await botao.focus();
    const anelDoBotao = await botao.evaluate((el) => getComputedStyle(el).outlineStyle);
    expect(anelDoBotao, "Entrar: anel de foco").not.toBe("none");
    expect((await botao.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);

    await provaDoMedidor(page);
    const medicao = await medirDourados(page);
    // R-03, vaga final (M2): > 20 como no `gestao-dourados.spec.ts`; um ecrã lido pela metade não é um ecrã sem dourados.
    // R-03, Tarefa 12, ronda 1: sem a linha «Bar da Tomazia» o Entrar tem 20 caixas, o ecrã mais
    // pequeno da gestão; o chão passa de «> 20» a «≥ 20». Aqui a leitura também se prova pelo
    // dourado que o medidor acha (o «Entrar», mais abaixo).
    expect(medicao.vistos, "guarda: o medidor leu o ecrã").toBeGreaterThanOrEqual(20);
    expect(medicao.dourados.map((d) => d.descricao)).toHaveLength(1);
    expect(medicao.dourados[0]?.dourado).toBe(true);
    expect(medicao.dourados[0]?.alcancavel).toBe(true);
    await expect(botao).toHaveAttribute("data-variante", "dourado");

    await semViolacoesGraves(page, "login estilo B");
  });

  test("duas falhas 400 e um 429 com o tempo, e nunca a password no endereço", async ({ page }) => {
    await fingirApiDeSessao(page, {
      respostasDoLogin: [RESPOSTA_400, RESPOSTA_400, resposta429(125)],
    });
    await page.goto("/gestao/entrar");
    const entrar = page.getByRole("button", { name: T.botaoEntrar });
    await page.getByLabel(T.etiquetaUtilizador).fill("dono");
    await page.getByLabel(T.etiquetaPassword).fill("errada");

    await entrar.click();
    await expect(page.locator("#login-mensagem")).toContainText(
      "Utilizador ou password inválidos.",
    );
    await expect(page.getByLabel(T.etiquetaPassword)).toHaveAttribute("aria-invalid", "true");
    await expect(page.locator("#login-mensagem")).toBeFocused();
    await semViolacoesGraves(page, "login 400");

    await entrar.click();
    await expect(page.locator("#login-mensagem")).toContainText(
      "Utilizador ou password inválidos.",
    );

    await entrar.click();
    await expect(page.locator("#login-mensagem")).toContainText(
      "A conta está bloqueada por causa de várias tentativas falhadas.",
    );
    await expect(page.locator("#login-mensagem")).toContainText("daqui a 3 minutos");
    await expect(entrar).toHaveAttribute("aria-disabled", "true");
    await expect(page.getByLabel(T.etiquetaPassword)).not.toHaveAttribute("aria-invalid", "true");
    await semViolacoesGraves(page, "login 429");

    expect(page.url()).not.toContain("password");
    expect(page.url()).not.toContain("errada");
  });

  test("com credenciais certas vai ao Início com a barra inferior", async ({ page }) => {
    await fingirApiDeSessao(page);
    await entrarNaGestao(page);

    expect(new URL(page.url()).pathname).toBe("/gestao");
    await expect(navegacao(page)).toBeVisible();
    await expect(navegacao(page).getByRole("link", { name: "Início" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await semViolacoesGraves(page, "início");
  });

  test("a rede a falhar no /auth/eu não leva ao login", async ({ page }) => {
    await page.route("**/api/auth/eu", (rota) => rota.abort("failed"));
    await page.goto("/gestao/ementa");

    await expect(page.getByText(T.erroDaGuardaTitulo)).toBeVisible();
    await expect(page.getByRole("button", { name: T.tentarOutraVez })).toBeVisible();
    expect(new URL(page.url()).pathname).toBe("/gestao/ementa");
    await semViolacoesGraves(page, "erro da guarda");
  });
});

test.describe("a moldura, a 390 × 844", () => {
  test.beforeEach(async ({ page }) => {
    await fingirApiDeSessao(page, { sessaoAberta: true });
  });

  test("a barra: cinco alvos de 44 px, rótulos inteiros e a altura do token", async ({ page }) => {
    await page.goto("/gestao");
    await expect(navegacao(page)).toBeVisible();

    const ligacoes = navegacao(page).getByRole("link");
    await expect(ligacoes).toHaveCount(5);
    for (const rotulo of ROTULOS) {
      const ligacao = navegacao(page).getByRole("link", { name: rotulo });
      const caixa = await ligacao.boundingBox();
      expect(caixa?.height ?? 0, `${rotulo}: altura`).toBeGreaterThanOrEqual(44);
      expect(caixa?.width ?? 0, `${rotulo}: largura`).toBeGreaterThanOrEqual(44);
      const cortado = await ligacao.evaluate((no) => no.scrollWidth > no.clientWidth);
      expect(cortado, `${rotulo} cortado`).toBe(false);
    }

    const medida = await page.evaluate(() => {
      const barra = document.querySelector("nav")?.getBoundingClientRect().height ?? 0;
      const sonda = document.createElement("div");
      sonda.style.height = "var(--altura-barra-gestao)";
      document.body.appendChild(sonda);
      const token = sonda.getBoundingClientRect().height;
      sonda.remove();
      return { barra, token };
    });
    expect(medida.barra).toBeCloseTo(medida.token, 1);
  });

  test("a barra flutua e o <main> desconta a ocupação (R-03, 3.1)", async ({ page }) => {
    await page.goto("/gestao");
    await expect(navegacao(page)).toBeVisible();

    const medidas = await page.evaluate(() => {
      const sonda = (valor: string): number => {
        const no = document.createElement("div");
        no.style.height = valor;
        document.body.appendChild(no);
        const altura = no.getBoundingClientRect().height;
        no.remove();
        return altura;
      };
      const nav = document.querySelector("nav");
      const principal = document.querySelector("main");
      const caixa = nav?.getBoundingClientRect();
      return {
        ocupacao: sonda("var(--ocupacao-barra-gestao)"),
        folga: sonda("var(--folga-barra-gestao)"),
        paddingDoMain: Number.parseFloat(
          principal === null ? "0" : getComputedStyle(principal).paddingBottom,
        ),
        baseDaBarra: window.innerHeight - (caixa?.bottom ?? 0),
        margemEsquerda: caixa?.left ?? 0,
        fundoDaBarra: nav === null ? "" : getComputedStyle(nav).backgroundColor,
        fundoDoAtivo:
          document.querySelector("nav a[aria-current]") === null
            ? ""
            : getComputedStyle(document.querySelector("nav a[aria-current]") as Element)
                .backgroundColor,
      };
    });
    // A barra assenta a folga do fundo e a folga dos lados; o <main> desconta a
    // ocupação (barra + folga) e ainda os 16 px de respiro.
    expect(medidas.baseDaBarra).toBeCloseTo(medidas.folga, 0);
    expect(medidas.margemEsquerda).toBeCloseTo(medidas.folga, 0);
    expect(medidas.paddingDoMain).toBeGreaterThanOrEqual(medidas.ocupacao);
    // A cápsula do ativo distingue-se da barra pelo preenchimento.
    expect(medidas.fundoDoAtivo).not.toBe(medidas.fundoDaBarra);

    // R-03, 3.1: a barra flutuante tem os quatro cantos do `--raio-barra`.
    const { cantos, raioDaBarra } = await cantosDaBarra(page);
    expect(raioDaBarra, "a sonda não resolveu o --raio-barra").not.toBe("0px");
    expect(cantos).toEqual([raioDaBarra, raioDaBarra, raioDaBarra, raioDaBarra]);

    // R-03, Tarefa 9: o anel de foco do separador ativo saiu daqui. Comparava o
    // `outline-color` com o `--cor-foco` do próprio nó e passava com qualquer cor.
    // O contraste a sério (≥ 3:1 contra o fundo efetivo, em todas as paragens do
    // `Tab`, a barra incluída) está em `gestao-alvos-e-foco.spec.ts`.
  });

  // R-03, vaga final (M1): o teste do anel da ligação de salto saiu daqui. Comparava o
  // `outline-color` com o `--cor-foco` do próprio nó e passava com qualquer cor. O salto e o
  // destino atual da barra são agora paragens obrigatórias do `Tab`, com contraste ≥ 3 contra
  // o fundo efetivo, em `gestao-alvos-e-foco.spec.ts` (`exigirSaltoEDestinoAtual`).

  test("tocar em Eventos muda o endereço e o aria-current; o Recuar volta", async ({ page }) => {
    // Eventos pede a sua API: fingida, para não depender de um backend real na 8070.
    await fingirApiDeEventos(page);
    await page.goto("/gestao");
    await navegacao(page).getByRole("link", { name: "Eventos" }).click();

    await expect(page.getByRole("heading", { level: 1, name: "Eventos" })).toBeFocused();
    expect(new URL(page.url()).pathname).toBe("/gestao/eventos");
    await expect(navegacao(page).getByRole("link", { name: "Eventos" })).toHaveAttribute(
      "aria-current",
      "page",
    );

    await page.goBack();
    await expect(page.getByRole("heading", { level: 1, name: "Início" })).toBeVisible();
    expect(new URL(page.url()).pathname).toBe("/gestao");
  });

  test("os cinco destinos sem violações sérias do axe", async ({ page }) => {
    // F4-04: a Galeria pede a fila de moderação; a API das fotos fica fingida (com fotos: o
    // destino «Galeria» é o ecrã de moderação e não o vazio de lançamento).
    await fingirApiDasFotos(page);
    for (const caminho of [
      "/gestao",
      "/gestao/ementa",
      "/gestao/eventos",
      "/gestao/galeria",
      "/gestao/mais",
    ]) {
      await page.goto(caminho);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await semViolacoesGraves(page, caminho);
    }
  });

  test("«Mais» é uma lista com «Definições» (para /gestao/mais/definicoes) e, por baixo, «Sair» (F4-05a)", async ({
    page,
  }) => {
    await page.goto("/gestao/mais");
    const ligacao = page.getByRole("link", {
      name: new RegExp(`^${TEXTOS_DAS_DEFINICOES.ligacaoNoMais}`),
    });
    await expect(ligacao).toBeVisible();
    await expect(ligacao).toHaveAttribute("href", "/gestao/mais/definicoes");
    const a = await ligacao.boundingBox();
    const b = await page.getByRole("button", { name: T.sair }).boundingBox();
    expect((a?.y ?? 0) + (a?.height ?? 0)).toBeLessThanOrEqual(b?.y ?? 0);
    await semViolacoesGraves(page, "mais com definições");
  });

  // R-03, Tarefa 12 (decisão 4 do Tomás, 2026-11-30): Clientes antes de Definições, e «Sair» em
  // texto `perigo`, sem fundo, com 44 px. A cor mede-se computada, contra o fundo opaco que está
  // por trás (o botão é transparente), e não pela classe: ≥ 4,5 (texto, 1.4.3).
  test("«Mais»: Clientes, Definições e «Sair» em texto perigo, sem fundo, 44 px e ≥ 4,5", async ({
    page,
  }) => {
    await instalarLeitorDeCores(page);
    await page.goto("/gestao/mais");
    await expect(page.locator("main ul a")).toHaveCount(2);
    const ligacoes = await page
      .locator("main ul a")
      .evaluateAll((nos) => nos.map((n) => n.getAttribute("href")));
    expect(ligacoes).toEqual(["/gestao/mais/clientes", "/gestao/mais/definicoes"]);

    const sair = page.getByRole("button", { name: T.sair, exact: true });
    await expect(sair).toHaveAttribute("data-variante", "perigo-discreto");
    const caixa = await sair.boundingBox();
    expect(caixa, "guarda: o «Sair» tem caixa").not.toBeNull();
    expect(caixa?.height ?? 0, "«Sair»: altura").toBeGreaterThanOrEqual(44);
    expect(caixa?.width ?? 0, "«Sair»: largura").toBeGreaterThanOrEqual(44);
    // Ronda 1 (ui-ux): centrado debaixo do cartão, como na maqueta, e com a largura do texto.
    const lista = await page.locator("main ul").boundingBox();
    expect(lista, "guarda: a lista tem caixa").not.toBeNull();
    if (caixa !== null && lista !== null) {
      expect(
        Math.abs(caixa.x + caixa.width / 2 - (lista.x + lista.width / 2)),
        "o «Sair» está centrado com o cartão",
      ).toBeLessThan(1);
      expect(caixa.width, "o «Sair» não ocupa a largura toda").toBeLessThan(lista.width / 2);
    }

    const lido = await sair.evaluate((no) => {
      // O primeiro antepassado com fundo opaco é o que está por trás do texto.
      let fundo: [number, number, number, number] | null = null;
      for (let p = no.parentElement; p !== null; p = p.parentElement) {
        const cor = window.__lerCor(getComputedStyle(p).backgroundColor);
        if (cor[3] === 1) {
          fundo = cor;
          break;
        }
      }
      if (fundo === null) {
        const raiz = window.__lerCor(getComputedStyle(document.documentElement).backgroundColor);
        fundo = raiz[3] === 1 ? raiz : null;
      }
      const sonda = document.createElement("span");
      sonda.style.color = "var(--cor-perigo)";
      no.appendChild(sonda);
      const perigo = window.__lerCor(getComputedStyle(sonda).color);
      sonda.remove();
      return {
        texto: window.__lerCor(getComputedStyle(no).color),
        proprio: window.__lerCor(getComputedStyle(no).backgroundColor),
        perigo,
        fundo,
      };
    });
    expect(lido.fundo, "guarda: há um fundo opaco por trás do «Sair»").not.toBeNull();
    expect(lido.proprio[3], "o «Sair» não tem fundo").toBe(0);
    expect(lido.texto, "a cor do texto é a do perigo").toEqual(lido.perigo);
    const rgb = (c: readonly number[]): Rgb => [c[0] ?? 0, c[1] ?? 0, c[2] ?? 0];
    const razao = razaoDeContraste(rgb(lido.texto), rgb(lido.fundo ?? [0, 0, 0, 0]));
    expect(
      razao,
      "«Sair» em perigo contra o fundo: ≥ 4,5 (erro-creme no creme: 5,16)",
    ).toBeGreaterThanOrEqual(4.5);
    expect(razao).toBeCloseTo(5.16, 1);
  });

  test("«Sair» leva ao login e o Voltar não mostra a gestão", async ({ page }) => {
    await page.goto("/gestao");
    await navegacao(page).getByRole("link", { name: "Mais" }).click();
    await page.getByRole("button", { name: T.sair }).click();

    await expect(page.getByRole("heading", { level: 1, name: T.tituloDoLogin })).toBeVisible();
    expect(new URL(page.url()).pathname).toBe("/gestao/entrar");

    await page.goBack();
    await expect(page.getByRole("heading", { level: 1, name: T.tituloDoLogin })).toBeVisible();
    await expect(navegacao(page)).toHaveCount(0);
  });

  test("abrir o público não pede nada da gestão", async ({ page }) => {
    const servidor = await fingirApiDeSessao(page, { sessaoAberta: true });
    await fingirInfoFixo(page);
    await fingirEmentaFixa(page);
    await fingirEventosFixos(page, SEM_EVENTOS);
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.waitForLoadState("networkidle");

    expect(servidor.pedidosAoChunkDaGestao).toEqual([]);

    // Controlo positivo (regra 10): com o mesmo padrão, uma visita à gestão
    // TEM de registar pedidos. Sem isto, a lista vazia acima também era o que
    // se veria se o padrão deixasse de corresponder ao URL real.
    await page.goto("/gestao");
    await expect(page.getByRole("heading", { level: 1, name: "Início" })).toBeVisible();
    expect(
      servidor.pedidosAoChunkDaGestao.length,
      "o padrão não apanha o ficheiro da gestão: o teste de cima não prova nada",
    ).toBeGreaterThan(0);
  });
});

test.describe("a 1024 × 768", () => {
  test.use({ viewport: { width: 1024, height: 768 }, isMobile: false, hasTouch: false });

  test("coluna lateral de 240 px, sem barra inferior", async ({ page }) => {
    await fingirApiDeSessao(page, { sessaoAberta: true });
    await page.goto("/gestao/ementa");

    const nav = navegacao(page);
    await expect(nav).toBeVisible();
    const caixa = await nav.boundingBox();
    expect(caixa?.width).toBeCloseTo(240, 0);
    expect(caixa?.x).toBe(0);
    expect(caixa?.y).toBe(0);
    await expect(navegacao(page).getByRole("link", { name: "Menu" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await semViolacoesGraves(page, "coluna lateral");
  });

  // R-03, 3.1 (C1 da vaga final): a coluna lateral não tem cantos. Medido no CSS
  // computado: o teste de unidade só via a classe, e `lg:rounded-none` não gerava CSS.
  test("a coluna lateral tem os quatro cantos a 0 px", async ({ page }) => {
    await fingirApiDeSessao(page, { sessaoAberta: true });
    await page.goto("/gestao");
    await expect(navegacao(page)).toBeVisible();

    const { cantos, raioDaBarra } = await cantosDaBarra(page);
    // Controlo: a mesma sonda lê o raio da barra a 1024, para "0px" não ser um "não li".
    expect(raioDaBarra).not.toBe("0px");
    expect(cantos).toEqual(["0px", "0px", "0px", "0px"]);
  });
});

/**
 * Q-03 (secção 12): o axe em todos os estados, nas duas larguras — login
 * inicial, 400 e 429, «a abrir», erro da guarda e os cinco destinos.
 */
for (const [largura, altura] of [
  [390, 844],
  [1024, 768],
] as const) {
  test.describe(`o axe em todos os estados, a ${String(largura)} × ${String(altura)}`, () => {
    test.use({
      viewport: { width: largura, height: altura },
      isMobile: largura < 1024,
      hasTouch: largura < 1024,
    });

    test("login inicial, 400 e 429", async ({ page }) => {
      await fingirApiDeSessao(page, {
        respostasDoLogin: [RESPOSTA_400, resposta429(125)],
      });
      await page.goto("/gestao/entrar");
      await expect(page.getByRole("heading", { level: 1, name: T.tituloDoLogin })).toBeVisible();
      await semViolacoesGraves(page, `login inicial ${String(largura)}`);

      await page.getByLabel(T.etiquetaUtilizador).fill("dono");
      await page.getByLabel(T.etiquetaPassword).fill("errada");
      await page.getByRole("button", { name: T.botaoEntrar }).click();
      await expect(page.locator("#login-mensagem")).toContainText("inválidos");
      await semViolacoesGraves(page, `login 400 ${String(largura)}`);

      await page.getByRole("button", { name: T.botaoEntrar }).click();
      await expect(page.locator("#login-mensagem")).toContainText("daqui a 3 minutos");
      await semViolacoesGraves(page, `login 429 ${String(largura)}`);
    });

    test("a abrir", async ({ page }) => {
      await page.route("**/api/auth/eu", () => undefined);
      await page.goto("/gestao");
      // R-03, D3.5: a espera é o esqueleto da moldura, sem texto.
      await expect(page.locator("main[aria-busy='true']")).toBeVisible();
      await semViolacoesGraves(page, `a abrir ${String(largura)}`);
    });

    test("erro da guarda", async ({ page }) => {
      await page.route("**/api/auth/eu", (rota) => rota.abort("failed"));
      await page.goto("/gestao");
      await expect(page.getByText(T.erroDaGuardaTitulo)).toBeVisible();
      await semViolacoesGraves(page, `erro da guarda ${String(largura)}`);
    });

    test("os cinco destinos", async ({ page }) => {
      await fingirApiDeSessao(page, { sessaoAberta: true });
      await fingirApiDasFotos(page);
      for (const caminho of [
        "/gestao",
        "/gestao/ementa",
        "/gestao/eventos",
        "/gestao/galeria",
        "/gestao/mais",
      ]) {
        await page.goto(caminho);
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        await semViolacoesGraves(page, `${caminho} ${String(largura)}`);
      }
    });
  });
}

/**
 * As capturas que a revisão ui-ux abre (`frontend/test-results/capturas/`, fora
 * do git): login inicial, 400, 429, a abrir, o erro da guarda, Início, Ementa e
 * Mais, a 390 e a 1024.
 */
async function capturar(pagina: Page, nome: string): Promise<void> {
  await guardar(nome, (caminho) => pagina.screenshot({ path: caminho }));
}

async function capturarTudo(pagina: Page, largura: string): Promise<void> {
  const servidor = await fingirApiDeSessao(pagina, {
    respostasDoLogin: [RESPOSTA_400, resposta429(125)],
  });
  await pagina.goto("/gestao/entrar");
  await capturar(pagina, `${largura}-gestao-entrar`);

  await pagina.getByLabel(T.etiquetaUtilizador).fill("dono");
  await pagina.getByLabel(T.etiquetaPassword).fill("errada");
  await pagina.getByRole("button", { name: T.botaoEntrar }).click();
  await expect(pagina.locator("#login-mensagem")).toBeVisible();
  await capturar(pagina, `${largura}-gestao-entrar-400`);

  await pagina.getByRole("button", { name: T.botaoEntrar }).click();
  await expect(pagina.locator("#login-mensagem")).toContainText("daqui a 3 minutos");
  await capturar(pagina, `${largura}-gestao-entrar-429`);

  servidor.sessaoAberta = true;
  for (const [caminho, nome] of [
    ["/gestao", "inicio"],
    ["/gestao/ementa", "ementa"],
    ["/gestao/mais", "mais"],
  ] as const) {
    await pagina.goto(caminho);
    await expect(pagina.getByRole("heading", { level: 1 })).toBeVisible();
    await capturar(pagina, `${largura}-gestao-${nome}`);
  }
}

test.describe("capturas a 390 × 844", () => {
  test("login, 400, 429, Início, Ementa e Mais", async ({ page }) => {
    await capturarTudo(page, "390");
  });

  test("a abrir e o erro da guarda", async ({ page }) => {
    // O `/auth/eu` fica por responder: é o esqueleto da abertura (R-03: sem texto).
    await page.route("**/api/auth/eu", () => undefined);
    await page.goto("/gestao");
    await expect(page.locator("main[aria-busy='true']")).toBeVisible();
    await semViolacoesGraves(page, "a abrir");
    await capturar(page, "390-gestao-a-abrir");
  });

  test("o erro da guarda", async ({ page }) => {
    await page.route("**/api/auth/eu", (rota) => rota.abort("failed"));
    await page.goto("/gestao");
    await expect(page.getByText(T.erroDaGuardaTitulo)).toBeVisible();
    await capturar(page, "390-gestao-erro");
  });
});

test.describe("capturas a 1024 × 768", () => {
  test.use({ viewport: { width: 1024, height: 768 }, isMobile: false, hasTouch: false });

  test("login, 400, 429, Início, Ementa e Mais", async ({ page }) => {
    await capturarTudo(page, "1024");
  });
});
