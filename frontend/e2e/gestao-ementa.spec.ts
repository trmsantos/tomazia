import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import {
  TEXTOS_DA_EMENTA_GESTAO as T,
  type CategoriaGestao,
  produtoDeTeste,
} from "../src/testes/gestao";
import { fingirApiDeEmenta, pedidosDe, type ServidorDeEmenta } from "./apoio/gestao-ementa";
import { fingirApiDeSessao } from "./apoio/gestao";
import { medirDourados, medirNaFolha, provaDoMedidor } from "./apoio/dourados";

// P-01, Menu (Tomás 2026-11-30): o texto visível diz «menu» e o endereço é `/menu`; os nomes internos ficam.

/**
 * F4-02 — a ementa na gestão no browser, a 390 × 844 com toque (e a 1024 × 768
 * para o rato). API fingida em memória (`apoio/gestao-ementa.ts`).
 *
 * O critério de «feito» da tarefa: **mudar um preço custa no máximo dois toques**,
 * contados num `tap()` que passa por `tocar()` abaixo — escrever os algarismos
 * não é um toque (o teclado decimal abre sozinho).
 */

async function semViolacoesGraves(pagina: Page, ecra: string): Promise<void> {
  const resultado = await new AxeBuilder({ page: pagina }).analyze();
  const graves = resultado.violations.filter(
    (v) => v.impact === "serious" || v.impact === "critical",
  );
  expect(
    graves.map((v) => `[${ecra}] ${v.id}: ${v.help}`),
    "o axe achou violações sérias ou críticas (Q-03)",
  ).toEqual([]);
}

/** Conta os toques: tudo o que é «tocar» passa por aqui. */
function contadorDeToques() {
  const estado = { total: 0 };
  return {
    estado,
    async tocar(alvo: Locator): Promise<void> {
      estado.total += 1;
      await alvo.tap();
    },
  };
}

function nomeDoPreco(nome: string, preco: string): RegExp {
  const e = `Alterar o preço de ${nome}, agora ${preco}`
    .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    .replace(/ /g, "\\s");
  return new RegExp(`^${e}$`);
}

async function abrir(
  page: Page,
  caminho = "/gestao/ementa?categoria=garrafeira",
  opcoes: Parameters<typeof fingirApiDeEmenta>[1] & { esperarLista?: boolean } = {},
): Promise<ServidorDeEmenta> {
  const sessao = await fingirApiDeSessao(page, { sessaoAberta: true });
  const servidor = await fingirApiDeEmenta(page, { sessao, ...opcoes });
  await page.goto(caminho);
  await expect(page.getByRole("heading", { level: 1, name: "Menu" })).toBeVisible();
  if (opcoes.esperarLista !== false) {
    await expect(page.getByRole("heading", { level: 2 }).first()).toBeVisible();
  }
  return servidor;
}

function aviso(page: Page): Locator {
  return page.locator('[role="status"], [role="alert"]').filter({ hasText: /^(Feito|Erro)\./ });
}

const VINHO = "Vinho tinto da casa";

test.describe("mudar um preço: no máximo dois toques", () => {
  test("um toque no preço, escrever, um toque em «Guardar»: um PATCH com o corpo exato", async ({
    page,
  }) => {
    const servidor = await abrir(page);
    const { estado, tocar } = contadorDeToques();

    await tocar(page.getByRole("button", { name: nomeDoPreco(VINHO, "6,50 €") }));
    const campo = page.getByLabel("Preço, em euros");
    await expect(campo).toBeFocused();
    await expect(campo).toHaveAttribute("inputmode", "decimal");
    await campo.fill("7,50");
    await tocar(page.getByRole("button", { name: T.guardar }));

    await expect(aviso(page)).toContainText("Preço atualizado para 7,50 €.");
    await expect(page.getByRole("button", { name: nomeDoPreco(VINHO, "7,50 €") })).toBeVisible();
    expect(estado.total).toBeLessThanOrEqual(2);

    const patches = pedidosDe(servidor, "PATCH");
    expect(patches).toHaveLength(1);
    expect(patches[0]?.caminho).toBe("/gestao/produtos/201");
    expect(patches[0]?.corpo).toEqual({ preco_cent: 750 });
    expect(patches[0]?.cabecalhos["x-tomazia"]).toBe("1");
  });

  test("variante: abrir com um toque, escrever e Enter (um toque só)", async ({ page }) => {
    const servidor = await abrir(page);
    const { estado, tocar } = contadorDeToques();

    await tocar(page.getByRole("button", { name: nomeDoPreco(VINHO, "6,50 €") }));
    await page.getByLabel("Preço, em euros").fill("7,50");
    await page.keyboard.press("Enter");

    await expect(aviso(page)).toContainText("Preço atualizado para 7,50 €.");
    expect(estado.total).toBeLessThanOrEqual(1);
    expect(pedidosDe(servidor, "PATCH").map((p) => p.corpo)).toEqual([{ preco_cent: 750 }]);
  });

  test("o PATCH leva o cookie da sessão (credentials: include)", async ({ page }) => {
    const servidor = await abrir(page);
    await page.getByRole("button", { name: nomeDoPreco(VINHO, "6,50 €") }).tap();
    await page.getByLabel("Preço, em euros").fill("7");
    await page.getByRole("button", { name: T.guardar }).tap();
    await expect(aviso(page)).toBeVisible();
    expect(pedidosDe(servidor, "PATCH")).toHaveLength(1);
  });

  test("preço 0: aviso de oferta com «Desfazer»; tocar manda {preco_cent: 650}", async ({
    page,
  }) => {
    const servidor = await abrir(page);
    await page.getByRole("button", { name: nomeDoPreco(VINHO, "6,50 €") }).tap();
    await page.getByLabel("Preço, em euros").fill("0");
    await page.getByRole("button", { name: T.guardar }).tap();

    await expect(aviso(page)).toContainText(T.avisoOferta);
    await aviso(page).getByRole("button", { name: T.desfazer }).tap();

    await expect(page.getByRole("button", { name: nomeDoPreco(VINHO, "6,50 €") })).toBeVisible();
    expect(pedidosDe(servidor, "PATCH").map((p) => p.corpo)).toEqual([
      { preco_cent: 0 },
      { preco_cent: 650 },
    ]);
  });

  test("6,50 → 65,00 tem «Desfazer»; 6,50 → 7,00 não", async ({ page }) => {
    await abrir(page);
    await page.getByRole("button", { name: nomeDoPreco(VINHO, "6,50 €") }).tap();
    await page.getByLabel("Preço, em euros").fill("65");
    await page.getByRole("button", { name: T.guardar }).tap();
    await expect(aviso(page)).toContainText("Preço atualizado para 65,00 €.");
    await expect(aviso(page).getByRole("button", { name: T.desfazer })).toBeVisible();

    await page.getByRole("button", { name: nomeDoPreco(VINHO, "65,00 €") }).tap();
    await page.getByLabel("Preço, em euros").fill("7");
    await page.getByRole("button", { name: T.guardar }).tap();
    await expect(aviso(page)).toContainText("Preço atualizado para 7,00 €.");
    await expect(aviso(page).getByRole("button", { name: T.desfazer })).toHaveCount(0);
  });

  test("um preço inválido não faz pedido e mostra o erro", async ({ page }) => {
    const servidor = await abrir(page);
    await page.getByRole("button", { name: nomeDoPreco(VINHO, "6,50 €") }).tap();
    await page.getByLabel("Preço, em euros").fill("6,505");
    await page.getByRole("button", { name: T.guardar }).tap();

    await expect(page.getByText(T.erroPrecoDecimais)).toBeVisible();
    expect(pedidosDe(servidor, "PATCH")).toHaveLength(0);
    await semViolacoesGraves(page, "erro de preço");
  });
});

test.describe("interruptor «Disponível»", () => {
  test("desligar e «Desfazer»: dois PATCH absolutos", async ({ page }) => {
    const servidor = await abrir(page, "/gestao/ementa");
    const interruptor = page
      .locator("li", { has: page.getByRole("button", { name: "Café", exact: true }) })
      .getByRole("switch", { name: T.etiquetaDisponivel });

    await interruptor.tap();
    await expect(aviso(page)).toContainText("Café deixou de estar disponível.");
    await aviso(page).getByRole("button", { name: T.desfazer }).tap();

    await expect(interruptor).toBeChecked();
    expect(pedidosDe(servidor, "PATCH").map((p) => p.corpo)).toEqual([
      { disponivel: false },
      { disponivel: true },
    ]);
  });

  test("o «Desfazer» a falhar (500 no 2.º PATCH): o interruptor fica desligado e o aviso diz que não desfez", async ({
    page,
  }) => {
    await abrir(page, "/gestao/ementa", {
      falhas: [
        {
          metodo: "PATCH",
          caminho: /\/gestao\/produtos\/101$/,
          ordem: 2,
          resposta: { estado: 500, corpo: { erro: "interno", mensagem: "x" } },
        },
      ],
    });
    const interruptor = page
      .locator("li", { has: page.getByRole("button", { name: "Café", exact: true }) })
      .getByRole("switch", { name: T.etiquetaDisponivel });

    await interruptor.tap();
    await aviso(page).getByRole("button", { name: T.desfazer }).tap();

    await expect(aviso(page)).toContainText(/Não consegui desfazer\./);
    await expect(interruptor).not.toBeChecked();
  });
});

test.describe("ordenar", () => {
  async function entrarNoModo(page: Page): Promise<ServidorDeEmenta> {
    const servidor = await abrir(page, "/gestao/ementa");
    await page.getByRole("button", { name: T.ordenar }).tap();
    await expect(page.getByText("A ordenar Cafetaria.")).toBeVisible();
    return servidor;
  }
  async function ordem(page: Page): Promise<string[]> {
    const nomes = await page
      .getByRole("button", { name: /^Subir / })
      .evaluateAll((bs) =>
        bs.map((b) => (b.getAttribute("aria-label") ?? "").replace(/^Subir /, "")),
      );
    return nomes;
  }

  test("Subir, Descer, Para o início, Para o fim e «Guardar ordem»: UM PUT completo", async ({
    page,
  }) => {
    const servidor = await entrarNoModo(page);

    await page.getByRole("button", { name: "Subir Galão" }).tap();
    await page.getByRole("button", { name: "Descer Galão" }).tap();
    await page.getByRole("button", { name: "Mover Café duplo para o início" }).tap();
    await page.getByRole("button", { name: "Mover Café para o fim" }).tap();
    expect(await ordem(page)).toEqual(["Café duplo", "Galão", "Cappuccino", "Café"]);
    expect(pedidosDe(servidor, "PUT")).toHaveLength(0);

    await page.getByRole("button", { name: T.guardarOrdem }).tap();

    await expect(aviso(page)).toContainText(T.ordemGuardada);
    const puts = pedidosDe(servidor, "PUT");
    expect(puts).toHaveLength(1);
    expect(puts[0]?.caminho).toBe("/gestao/categorias/1/produtos/ordem");
    expect(puts[0]?.corpo).toEqual({ ids: [104, 102, 103, 101] });
  });

  test("«Cancelar» não faz pedido e repõe a ordem", async ({ page }) => {
    const servidor = await entrarNoModo(page);
    await page.getByRole("button", { name: "Mover Café para o fim" }).tap();
    await page.getByRole("button", { name: T.cancelar }).tap();

    expect(pedidosDe(servidor, "PUT")).toHaveLength(0);
    await expect(page.getByRole("button", { name: "Café", exact: true })).toBeVisible();
  });

  test("409 no PUT: a lista do servidor e o aviso de erro", async ({ page }) => {
    await abrir(page, "/gestao/ementa", {
      falhas: [
        {
          metodo: "PUT",
          caminho: /ordem$/,
          resposta: { estado: 409, corpo: { erro: "lista_desatualizada", mensagem: "x" } },
        },
      ],
    });
    await page.getByRole("button", { name: T.ordenar }).tap();
    await page.getByRole("button", { name: "Mover Café para o fim" }).tap();
    await page.getByRole("button", { name: T.guardarOrdem }).tap();

    await expect(aviso(page)).toContainText(T.erro409);
    await expect(page.getByText("A ordenar Cafetaria.")).toHaveCount(0);
  });

  test("«Desfazer» da ordem com 409 no segundo PUT: lista do servidor, aviso de erro, nunca «Alteração desfeita»", async ({
    page,
  }) => {
    const servidor = await abrir(page, "/gestao/ementa", {
      falhas: [
        {
          metodo: "PUT",
          caminho: /ordem$/,
          ordem: 2,
          resposta: { estado: 409, corpo: { erro: "lista_desatualizada", mensagem: "x" } },
        },
      ],
    });
    await page.getByRole("button", { name: T.ordenar }).tap();
    await page.getByRole("button", { name: "Mover Café para o fim" }).tap();
    await page.getByRole("button", { name: T.guardarOrdem }).tap();
    await aviso(page).getByRole("button", { name: T.desfazer }).tap();

    await expect(aviso(page)).toContainText(T.erroDesfazerOrdem409);
    await expect(page.getByText(T.alteracaoDesfeita)).toHaveCount(0);
    expect(pedidosDe(servidor, "PUT")).toHaveLength(2);
  });
});

test.describe("ordenar com o rato, a 1024 × 768", () => {
  test.use({ viewport: { width: 1024, height: 768 }, isMobile: false, hasTouch: false });

  test("arrastar pela pega muda a ordem local sem pedido; só «Guardar ordem» grava; nenhum style no DOM", async ({
    page,
  }) => {
    const servidor = await abrir(page, "/gestao/ementa");
    await page.getByRole("button", { name: T.ordenar }).click();

    const pega = page.locator("li [data-pega]").first();
    const caixa = await pega.boundingBox();
    expect(caixa).not.toBeNull();
    const x = (caixa?.x ?? 0) + (caixa?.width ?? 0) / 2;
    const y = (caixa?.y ?? 0) + (caixa?.height ?? 0) / 2;
    // A linha de um produto, e não o primeiro `<li>` da página (que é um item da navegação).
    const alturaDaLinha = await page
      .locator("li", { has: page.locator("[data-pega]") })
      .first()
      .evaluate((li) => li.getBoundingClientRect().height);

    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, y + alturaDaLinha * 0.75, { steps: 6 });
    expect(await page.locator("[style]").count(), "nenhum atributo style durante o arrasto").toBe(
      0,
    );
    await page.mouse.move(x, y + alturaDaLinha * 1.2, { steps: 6 });
    expect(await page.locator("[style]").count()).toBe(0);
    await page.mouse.up();

    const nomes = await page
      .getByRole("button", { name: /^Subir / })
      .evaluateAll((bs) =>
        bs.map((b) => (b.getAttribute("aria-label") ?? "").replace(/^Subir /, "")),
      );
    expect(nomes.slice(0, 2)).toEqual(["Galão", "Café"]);
    expect(pedidosDe(servidor, "PUT")).toHaveLength(0);

    await page.getByRole("button", { name: T.guardarOrdem }).click();
    await expect(aviso(page)).toContainText(T.ordemGuardada);
    expect(pedidosDe(servidor, "PUT")).toHaveLength(1);
    expect((pedidosDe(servidor, "PUT")[0]?.corpo as { ids: number[] }).ids.slice(0, 2)).toEqual([
      102, 101,
    ]);
  });

  test("Esc a meio do arrasto cancela-o", async ({ page }) => {
    await abrir(page, "/gestao/ementa");
    await page.getByRole("button", { name: T.ordenar }).click();
    const pega = page.locator("li [data-pega]").first();
    const caixa = await pega.boundingBox();
    const x = (caixa?.x ?? 0) + 10;
    const y = (caixa?.y ?? 0) + 10;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, y + 200, { steps: 8 });

    // Antes do Esc a ordem já mudou: sem isto o teste passava com um arrasto que
    // nunca começou.
    const subir = page.getByRole("button", { name: /^Subir / });
    const ordemAntes = await subir.evaluateAll((nos) =>
      nos.map((n) => n.getAttribute("aria-label")),
    );
    expect(ordemAntes[0]).not.toBe("Subir Café");

    await page.keyboard.press("Escape");
    await page.mouse.up();

    const primeiro = await subir.first().getAttribute("aria-label");
    expect(primeiro).toBe("Subir Café");
  });
});

test.describe("adicionar e editar produto", () => {
  test("adicionar: o produto entra no fim da categoria", async ({ page }) => {
    const servidor = await abrir(page);
    await page.getByRole("button", { name: T.adicionarProduto }).tap();
    const folha = page.getByRole("dialog", { name: T.tituloAdicionar });
    await folha.getByLabel(T.etiquetaNome).fill("Água tónica");
    await folha.getByLabel(T.etiquetaPrecoDaFolha).fill("1,5");
    await folha.getByRole("button", { name: T.guardarProduto }).tap();

    await expect(aviso(page)).toContainText(T.produtoAdicionado);
    await expect(page.getByRole("button", { name: "Água tónica", exact: true })).toBeVisible();
    expect(pedidosDe(servidor, "POST").map((p) => p.corpo)).toEqual([
      { categoria_id: 2, nome: "Água tónica", preco_cent: 150, disponivel: true },
    ]);
  });

  test("editar o nome: o PATCH só tem essa chave; a linha muda", async ({ page }) => {
    const servidor = await abrir(page);
    await page.getByRole("button", { name: VINHO, exact: true }).tap();
    const folha = page.getByRole("dialog", { name: T.tituloEditar });
    await folha.getByLabel(T.etiquetaNome).fill("Tinto da casa");
    await folha.getByRole("button", { name: T.guardarAlteracoes }).tap();

    await expect(page.getByRole("button", { name: "Tinto da casa", exact: true })).toBeVisible();
    expect(pedidosDe(servidor, "PATCH").map((p) => p.corpo)).toEqual([{ nome: "Tinto da casa" }]);
  });

  // R-03, Tarefa 8: a seta do <select> da Folha do produto desenha-se escura sobre o papel; o
  // `color-scheme` é o que a decide (o browser não expõe a cor da seta).
  test("o <select> da Folha do produto tem color-scheme light", async ({ page }) => {
    await abrir(page);
    await page.getByRole("button", { name: VINHO, exact: true }).tap();
    const folha = page.getByRole("dialog", { name: T.tituloEditar });
    const esquema = await folha
      .getByLabel(T.etiquetaCategoria)
      .evaluate((el) => ({ tag: el.tagName, esquema: getComputedStyle(el).colorScheme }));
    expect(esquema).toEqual({ tag: "SELECT", esquema: "light" });
  });

  test("editar a categoria: aparece no fim da outra", async ({ page }) => {
    const servidor = await abrir(page);
    await page.getByRole("button", { name: VINHO, exact: true }).tap();
    const folha = page.getByRole("dialog", { name: T.tituloEditar });
    await folha.getByLabel(T.etiquetaCategoria).selectOption({ label: "Cafetaria" });
    await folha.getByRole("button", { name: T.guardarAlteracoes }).tap();

    await expect(aviso(page)).toContainText("Produto movido para Cafetaria.");
    expect(pedidosDe(servidor, "PATCH").map((p) => p.corpo)).toEqual([{ categoria_id: 1 }]);
    await page.getByRole("link", { name: "Cafetaria" }).tap();
    const ultimo = page
      .getByRole("button", { name: /^(Café|Galão|Cappuccino|Café duplo|Vinho tinto da casa)$/ })
      .last();
    await expect(ultimo).toHaveText(VINHO);
  });
});

test.describe("pesquisa e estados", () => {
  test("«cafe» encontra «Café» e «Café duplo»; sem resultados mostra o estado próprio", async ({
    page,
  }) => {
    await abrir(page, "/gestao/ementa");
    await page.getByLabel(T.pesquisa).fill("cafe");
    await expect(page.getByRole("button", { name: "Café", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Café duplo", exact: true })).toBeVisible();
    await page.getByLabel(T.pesquisa).fill("zzzz");
    await expect(page.getByText(T.semResultados)).toBeVisible();
  });

  // R-03, Tarefa 12 (decisão 6 do Tomás, 2026-11-30): a lupa da ementa pública dentro do campo,
  // decorativa. O nome do campo não muda, a lupa fica dentro da caixa, à esquerda, centrada na
  // altura, e o texto escrito começa depois dela (não a tapa nem é tapado). O axe continua limpo.
  test("a lupa no campo de pesquisa: dentro da caixa, à esquerda, antes do texto; o nome não muda", async ({
    page,
  }) => {
    await abrir(page, "/gestao/ementa");
    const campo = page.getByRole("textbox", { name: T.pesquisa, exact: true });
    await expect(campo).toBeVisible();
    const lupa = page.locator("main svg").filter({ has: page.locator('circle[r="6"]') });
    await expect(lupa, "uma lupa só na ementa da gestão").toHaveCount(1);
    await expect(lupa).toHaveAttribute("aria-hidden", "true");

    await campo.fill("Café");
    const c = await campo.boundingBox();
    const l = await lupa.boundingBox();
    const inicioDoTexto = await campo.evaluate(
      (no) =>
        parseFloat(getComputedStyle(no).paddingLeft) +
        parseFloat(getComputedStyle(no).borderLeftWidth),
    );
    expect(c, "guarda: o campo tem caixa").not.toBeNull();
    expect(l, "guarda: a lupa tem caixa").not.toBeNull();
    if (c === null || l === null) return;
    expect(l.width, "a lupa tem 24 px").toBeCloseTo(24, 0);
    expect(l.x, "dentro do campo, à esquerda").toBeGreaterThan(c.x);
    expect(l.y).toBeGreaterThanOrEqual(c.y);
    expect(l.y + l.height).toBeLessThanOrEqual(c.y + c.height);
    expect(Math.abs(l.y + l.height / 2 - (c.y + c.height / 2)), "centrada na altura").toBeLessThan(
      1.5,
    );
    expect(l.x + l.width, "o texto começa depois da lupa").toBeLessThanOrEqual(c.x + inicioDoTexto);
    // Tocar na lupa leva ao campo (não apanha o toque).
    await campo.blur();
    await page.mouse.click(l.x + l.width / 2, l.y + l.height / 2);
    await expect(campo).toBeFocused();
    await semViolacoesGraves(page, "ementa com a lupa");
  });

  test("regra 10 no GET: abortar é erro (nunca vazio); [] é vazio (nunca erro)", async ({
    page,
  }) => {
    await abrir(page, "/gestao/ementa", {
      falhas: [{ metodo: "GET", caminho: /categorias$/, resposta: "abortar" }],
      esperarLista: false,
    });
    await expect(page.getByText(T.erroDeCarregarTitulo)).toBeVisible();
    await expect(page.getByText(T.vazioTitulo)).toHaveCount(0);
  });

  test("lista vazia: «O menu ainda está vazio.», sem botões", async ({ page }) => {
    await abrir(page, "/gestao/ementa", { categorias: [], esperarLista: false });
    await expect(page.getByText(T.vazioTitulo)).toBeVisible();
    await expect(page.getByText(T.erroDeCarregarTitulo)).toHaveCount(0);
    await expect(page.getByRole("main").getByRole("button")).toHaveCount(0);
    await semViolacoesGraves(page, "vazio");
  });

  test("nem controlos de categorias nem de eliminar em lado nenhum", async ({ page }) => {
    await abrir(page, "/gestao/ementa");
    const corpo = (await page.locator("body").innerText()).toLowerCase();
    for (const proibido of ["nova categoria", "renomear", "eliminar", "esconder"]) {
      expect(corpo).not.toContain(proibido);
    }
  });
});

test.describe("acessibilidade (Q-03) e alvos (Q-04), a 390 × 844", () => {
  test("axe: lista, preço em edição, modo ordenar, folhas, aviso com «Desfazer»", async ({
    page,
  }) => {
    await abrir(page);
    await semViolacoesGraves(page, "lista");

    await page.getByRole("button", { name: nomeDoPreco(VINHO, "6,50 €") }).tap();
    await semViolacoesGraves(page, "preço em edição");
    await page.getByLabel("Preço, em euros").fill("0");
    await page.getByRole("button", { name: T.guardar }).tap();
    await expect(aviso(page).getByRole("button", { name: T.desfazer })).toBeVisible();
    await semViolacoesGraves(page, "aviso com desfazer");

    await page.getByRole("button", { name: T.ordenar }).tap();
    await semViolacoesGraves(page, "modo ordenar");
    await page.getByRole("button", { name: T.cancelar }).tap();

    await page.getByRole("button", { name: T.adicionarProduto }).tap();
    await semViolacoesGraves(page, "folha de adicionar");
    await page.getByRole("button", { name: T.cancelar }).tap();

    await page.getByRole("button", { name: VINHO, exact: true }).tap();
    await semViolacoesGraves(page, "folha de editar");
  });

  test("alvos de 44 × 44: preço, interruptor, nome, Ordenar, os quatro botões, Guardar ordem, Cancelar, Adicionar", async ({
    page,
  }) => {
    await abrir(page);
    const alvos: Array<[string, Locator]> = [
      ["preço", page.getByRole("button", { name: nomeDoPreco(VINHO, "6,50 €") })],
      ["nome", page.getByRole("button", { name: VINHO, exact: true })],
      // O alvo do interruptor é a linha inteira (`<label>`), não o carril de 28 px (F3-01, 7.6).
      [
        "interruptor",
        page
          .locator("label")
          .filter({ has: page.getByRole("switch", { name: T.etiquetaDisponivel }) })
          .first(),
      ],
      ["Ordenar", page.getByRole("button", { name: T.ordenar })],
      ["Adicionar", page.getByRole("button", { name: T.adicionarProduto })],
    ];
    for (const [nome, alvo] of alvos) {
      const caixa = await alvo.boundingBox();
      expect(caixa?.height ?? 0, `${nome}: altura`).toBeGreaterThanOrEqual(44);
      expect(caixa?.width ?? 0, `${nome}: largura`).toBeGreaterThanOrEqual(44);
    }

    await page.getByRole("button", { name: T.ordenar }).tap();
    for (const nome of [
      "Subir Espumante",
      "Descer Espumante",
      "Mover Espumante para o início",
      "Mover Espumante para o fim",
      T.guardarOrdem,
      T.cancelar,
    ]) {
      const caixa = await page.getByRole("button", { name: nome }).boundingBox();
      expect(caixa?.height ?? 0, `${nome}: altura`).toBeGreaterThanOrEqual(44);
      expect(caixa?.width ?? 0, `${nome}: largura`).toBeGreaterThanOrEqual(44);
    }
    const pega = await page.locator("li [data-pega]").first().boundingBox();
    expect(pega?.width ?? 0).toBeGreaterThanOrEqual(44);
    expect(pega?.height ?? 0).toBeGreaterThanOrEqual(44);
  });

  test("o aviso assenta por cima da barra inferior", async ({ page }) => {
    await abrir(page);
    await page.getByRole("switch", { name: T.etiquetaDisponivel }).first().tap();
    const el = aviso(page);
    await expect(el).toBeVisible();
    const caixa = await el.boundingBox();
    const barra = await page.getByRole("navigation", { name: "Gestão" }).boundingBox();
    expect(caixa).not.toBeNull();
    expect(barra).not.toBeNull();
    expect((caixa?.y ?? 0) + (caixa?.height ?? 0)).toBeLessThanOrEqual(barra?.y ?? 0);
  });

  test("o pior caso (nome de 120, descrição de 280, 1.250,00 €) não corta nem faz rolar na horizontal, nem no modo ordenar", async ({
    page,
  }) => {
    const categorias: CategoriaGestao[] = [
      {
        id: 1,
        nome: "Garrafeira",
        slug: "garrafeira",
        visivel: true,
        produtos: [
          produtoDeTeste({
            id: 1,
            categoria_id: 1,
            nome: "N".repeat(120),
            descricao: "d".repeat(280),
            preco_cent: 125_000,
          }),
          produtoDeTeste({ id: 2, categoria_id: 1, nome: "Outro", preco_cent: 100 }),
        ],
      },
    ];
    await abrir(page, "/gestao/ementa", { categorias });
    const semRolagem = (): Promise<boolean> =>
      page.evaluate(
        () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
      );
    expect(await semRolagem()).toBe(true);
    await page.getByRole("button", { name: T.ordenar }).tap();
    expect(await semRolagem()).toBe(true);
  });

  test("ordem de tabulação numa linha: nome, preço, interruptor", async ({ page }) => {
    await abrir(page);
    await page.getByRole("button", { name: VINHO, exact: true }).focus();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: nomeDoPreco(VINHO, "6,50 €") })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(
      page.locator("li", { hasText: VINHO }).getByRole("switch", { name: T.etiquetaDisponivel }),
    ).toBeFocused();
  });
});

/**
 * R-03, 3.6 — a ementa no estilo B, medida pelo que está pintado. Os controlos da
 * F4-02 (D4) não mudam e têm os testes acima.
 */
test.describe("estilo B (R-03)", () => {
  async function semDourado(page: Page, ecra: string): Promise<void> {
    await provaDoMedidor(page);
    const medicao = await medirDourados(page);
    expect(medicao.vistos, `[${ecra}] o medidor leu algo`).toBeGreaterThan(0);
    expect(
      medicao.dourados.filter((d) => d.alcancavel).map((d) => d.descricao),
      `[${ecra}] a ementa não tem dourado (R-03.md 3.6)`,
    ).toEqual([]);
  }

  test("nenhum dourado: lista, edição do preço, modo ordenar e Folha", async ({ page }) => {
    await abrir(page);
    await semDourado(page, "lista");
    await page.getByRole("button", { name: nomeDoPreco(VINHO, "6,50 €") }).tap();
    await semDourado(page, "preço em edição");
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: T.ordenar }).tap();
    await semDourado(page, "ordenar");
    await page.getByRole("button", { name: T.cancelar }).tap();
    await page.getByRole("button", { name: T.adicionarProduto }).tap();
    const folha = page.getByRole("dialog");
    await expect(folha).toBeVisible();
    await medirNaFolha(
      page,
      "Folha",
      folha.getByRole("button", { name: T.guardarProduto, exact: true }),
      (ecra) => semDourado(page, ecra),
    );
  });

  test("o chip ativo é uma cápsula bordo-noite, o inativo uma cápsula com borda, e a categoria não é um cartão", async ({
    page,
  }) => {
    await abrir(page);
    const nav = page.getByRole("navigation", { name: T.navegacaoDeCategorias });
    const lidos = await nav.getByRole("link").evaluateAll((ligacoes) => {
      const bordo = (() => {
        const p = document.createElement("span");
        p.style.color = "var(--cor-bordo-noite)";
        document.body.append(p);
        const c = getComputedStyle(p).color;
        p.remove();
        return c;
      })();
      return {
        bordo,
        chips: ligacoes.map((l) => {
          const e = getComputedStyle(l);
          return {
            ativo: l.getAttribute("aria-current") === "true",
            raio: Number.parseFloat(e.borderTopLeftRadius),
            borda: Number.parseFloat(e.borderTopWidth),
            fundo: e.backgroundColor,
          };
        }),
      };
    });
    expect(lidos.chips.length).toBeGreaterThan(1);
    for (const chip of lidos.chips) {
      expect(chip.raio, "cápsula").toBeGreaterThan(20);
      expect(chip.borda, "borda nos dois estados").toBeGreaterThan(0);
    }
    const ativos = lidos.chips.filter((c) => c.ativo);
    expect(ativos).toHaveLength(1);
    expect(ativos[0]?.fundo).toBe(lidos.bordo);

    const categoria = page.locator("section[aria-labelledby]").first();
    const fundo = await categoria.evaluate((no) => getComputedStyle(no).backgroundColor);
    expect(fundo, "a categoria não é um cartão").toBe("rgba(0, 0, 0, 0)");
    const produto = page.locator("li", { hasText: VINHO }).first();
    const fundoDoProduto = await produto.evaluate((no) => getComputedStyle(no).backgroundColor);
    expect(fundoDoProduto, "o produto é um cartão de papel").not.toBe("rgba(0, 0, 0, 0)");
  });

  test("a barra de ordenar fica colada ao topo e inteira acima da barra flutuante, a 390 e a 360", async ({
    page,
  }) => {
    for (const largura of [390, 360]) {
      await page.setViewportSize({ width: largura, height: 844 });
      // Doze produtos: a lista tem de passar a janela, para a barra ter onde colar.
      const longa: CategoriaGestao[] = [
        {
          id: 1,
          nome: "Garrafeira",
          slug: "garrafeira",
          visivel: true,
          produtos: Array.from({ length: 12 }, (_, n) =>
            produtoDeTeste({
              id: n + 1,
              categoria_id: 1,
              nome: `Vinho ${String(n + 1)}`,
              preco_cent: 500 + n,
            }),
          ),
        },
      ];
      await abrir(page, "/gestao/ementa?categoria=garrafeira", { categorias: longa });
      await page.getByRole("button", { name: T.ordenar }).tap();
      // A página tem de rolar mesmo: sem isso a barra nunca chega a colar e o teste não prova nada.
      const rolagem = await page.evaluate(() => ({
        total: document.documentElement.scrollHeight,
        janela: window.innerHeight,
      }));
      expect(rolagem.total, `${largura}: a lista é mais alta do que a janela`).toBeGreaterThan(
        rolagem.janela + 200,
      );
      await expect
        .poll(
          () =>
            page.evaluate(() => {
              window.scrollTo(0, document.documentElement.scrollHeight);
              return (
                window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 1
              );
            }),
          { message: "a página rolou até ao fim" },
        )
        .toBe(true);
      expect(await page.evaluate(() => window.scrollY), `${largura}: rolou`).toBeGreaterThan(0);
      // Um frame estável: dois requestAnimationFrame antes de medir.
      await page.evaluate(
        () =>
          new Promise<void>((resolver) => {
            requestAnimationFrame(() => {
              requestAnimationFrame(() => {
                resolver();
              });
            });
          }),
      );
      const barraDeOrdenar = page
        .locator("section[aria-labelledby]")
        .first()
        .locator(".sticky")
        .first();
      const topoDoSticky = await barraDeOrdenar.evaluate((no) =>
        Number.parseFloat(getComputedStyle(no).top),
      );
      const barra = await barraDeOrdenar.boundingBox();
      const flutuante = await page.getByRole("navigation", { name: "Gestão" }).boundingBox();
      expect(barra, `${largura}: a barra de ordenar`).not.toBeNull();
      expect(flutuante, `${largura}: a barra flutuante`).not.toBeNull();
      expect(barra?.y ?? -1, `${largura}: colada ao topo (top do sticky)`).toBeCloseTo(
        topoDoSticky,
        0,
      );
      expect(
        (barra?.y ?? 0) + (barra?.height ?? 0),
        `${largura}: acima da barra flutuante`,
      ).toBeLessThanOrEqual(flutuante?.y ?? 0);
      // E o fim da lista não fica tapado pela barra flutuante.
      const ultimo = await page
        .getByRole("button", { name: /^Mover .* para o fim$/ })
        .last()
        .boundingBox();
      expect(
        (ultimo?.y ?? 0) + (ultimo?.height ?? 0),
        `${largura}: fim da lista`,
      ).toBeLessThanOrEqual(flutuante?.y ?? 0);
    }
  });

  test("a carregar: o esqueleto é feito pela primitiva, sem texto, com a região ocupada", async ({
    page,
  }) => {
    await abrir(page, "/gestao/ementa", { atrasoMs: 1500, esperarLista: false });
    const regiao = page.locator('main [aria-busy="true"]');
    await expect(regiao).toBeVisible();
    expect((await regiao.innerText()).trim()).toBe("");
    await expect(regiao.locator(".bg-esqueleto")).not.toHaveCount(0);
    await expect(regiao.locator(".bg-fio-interno")).toHaveCount(0);
    await expect(regiao.locator(".min-w-preco-gestao")).toHaveCount(3);
    await expect(page.getByRole("heading", { level: 2 }).first()).toBeVisible({ timeout: 10_000 });
    await expect(page.locator('main [aria-busy="true"]')).toHaveCount(0);
  });

  test.describe("a 1024 × 768", () => {
    test.use({ viewport: { width: 1024, height: 768 }, isMobile: false, hasTouch: false });

    test("os alvos continuam de 44 px e a página não rola na horizontal", async ({ page }) => {
      await abrir(page);
      for (const alvo of [
        page.getByRole("button", { name: nomeDoPreco(VINHO, "6,50 €") }),
        page.getByRole("button", { name: VINHO, exact: true }),
        page.getByRole("button", { name: T.ordenar }),
        page.getByRole("button", { name: T.adicionarProduto }),
      ]) {
        const caixa = await alvo.boundingBox();
        expect(caixa?.height ?? 0).toBeGreaterThanOrEqual(44);
      }
      const rola = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      );
      expect(rola).toBe(false);
    });
  });
});

// R-03 (ui-ux, ronda 1 da Task 15): a 390 px havia ~40 px vazios entre a
// pesquisa e o «Adicionar produto». Era o `min-h-contagem` da linha da contagem,
// uma reserva que no público evita o salto da contagem que chega 500 ms depois;
// na gestão a contagem chega no mesmo render que o filtro, e a reserva só
// deixava um buraco. A linha continua no DOM (o `role="status"` tem de existir
// antes do texto, para ser anunciado), só sem altura quando está vazia.
test.describe("o espaço entre a pesquisa e o «Adicionar produto»", () => {
  test("sem texto na contagem, o botão vem logo a seguir; com texto, a contagem diz-se", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await abrir(page);
    const campo = page
      .getByRole("searchbox", { name: "Pesquisar produto" })
      .or(page.getByRole("textbox", { name: "Pesquisar produto" }));
    await expect(campo, "guarda: não encontrei a pesquisa").toHaveCount(1);
    const adicionar = page.getByRole("button", { name: "Adicionar produto" });
    const contagem = page.locator('p[role="status"]').filter({ hasText: /^$|encontrad/ });
    await expect(contagem, "guarda: a linha da contagem existe desde o início").toHaveCount(1);

    const fundoDoCampo = await campo.evaluate((el) => el.getBoundingClientRect().bottom);
    const topoDoBotao = await adicionar.evaluate((el) => el.getBoundingClientRect().top);
    // gap-1 (4) + gap-4 (16): o que sobra do ritmo da página, e nada mais.
    expect(
      topoDoBotao - fundoDoCampo,
      "o espaço entre a pesquisa e o «Adicionar produto»",
    ).toBeLessThanOrEqual(20 + 1);

    await campo.fill("vinho");
    await expect(contagem).toHaveText(/1 produto encontrado\./);
    await expect(contagem).toBeVisible();
  });
});
