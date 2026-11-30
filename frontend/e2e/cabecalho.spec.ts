import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import { contraste } from "../src/testes/contraste";
import { semanaDeTeste } from "../src/testes/gestao";
import { TEXTOS_DA_GALERIA } from "../src/testes/galeria";
import { LINHAS_DO_MOMENTO, horarioPadrao } from "../src/testes/visita-nos";
import {
  ID_DA_PASSWORD,
  ID_DO_DESTINO_DO_SALTO,
  ID_DO_DESTINO_DO_SALTO_NA_INICIAL,
  INFO_COM_WIFI,
  INFO_SEM_REDE,
  PASSWORD_DE_TESTE,
  TEXTOS_DO_WIFI,
  abrirAFolha,
  abrirAPaginaPublica,
  botaoDeCopiar,
  botaoDoWifi,
  cabecalho,
  fingirOInfo,
  folhaDoWifi,
  ligacaoDeSalto,
  medirDourados,
  medirToken,
  provaDoMedidor,
  recusarACopia,
  tituloDaEmenta,
} from "./apoio/cabecalho";
import {
  SELETOR_DOS_CHIPS,
  barra,
  cartoes,
  chips,
  esperarQueAPaginaPare,
  noFimDaPagina,
} from "./apoio/ementa";
import { focarPorTeclado } from "./apoio/foco";
import { botaoDeEnviarFoto, botaoEnviarUmaFoto, fingirAGaleria } from "./apoio/galeria";
import { aMesmaCor, corDoToken } from "./apoio/visita-nos";

/**
 * F3-03, 13.4 — as duas camadas no topo, medidas num browser a sério.
 *
 * **Cada asserção é escrita pelo resultado**, nunca pela peça. Um mecanismo
 * presente não prova o resultado, e uma lista que se pode percorrer inteira
 * com o defeito lá dentro não é uma lista de verificação (14).
 *
 * **O que este ficheiro prova:** que a altura desenhada do cabeçalho é a do
 * token; que na primeira pintura de `/ementa`, sem deslizar nada, o `<h1> Ementa` se vê
 * inteiro (é a única prova do `pt-cabecalho` e tem de ser feita antes de
 * qualquer deslize, senão prova-se a si própria); que a aresta de cima da
 * barra de chips assenta na de baixo do cabeçalho; que depois de um salto o
 * título fica abaixo das duas camadas e o chip certo fica ativo; que há
 * sempre exactamente um chip ativo; que a primeira paragem de `Tab` é a
 * ligação de salto e que segui-la não leva a um chip; que **a abrir a Folha
 * nada no cabeçalho se mexe para o lado**; e que no ecrã há no máximo um
 * retângulo dourado utilizável.
 *
 * **O que deixa passar:** a rede a sério (o `route` nunca toca no backend); o
 * que um leitor de ecrã anuncia; e a plataforma. A asserção do
 * `scrollbar-gutter` é a mais importante das que **não** se consegue medir
 * aqui: no macOS as barras de deslocamento são sobrepostas e os quatro
 * cenários dão 0 px de deslocamento, por isso ela fica verde neste Mac sem
 * mentir e acusa no CI em Linux, onde o deslocamento existe (4.4).
 */

/** Tolerância em píxeis: o zoom do browser arredonda de um lado e do outro. */
const PIXEL = 1.1;

/**
 * A caixa de um elemento, com o guarda da regra 10 à frente: "não consegui
 * medir" e "mediu e está fora do sítio" não podem dar o mesmo resultado.
 */
async function caixa(alvo: Locator) {
  // Com prazo curto e de propósito: um elemento que não existe tem de dar
  // uma falha depressa e com o nome dele, não um teste pendurado 30 s a
  // acabar em «Test timeout exceeded».
  const medida = await alvo.boundingBox({ timeout: 5_000 });
  expect(medida, "não consegui medir — isto é falha de medição, não de desenho").not.toBeNull();
  return medida as NonNullable<typeof medida>;
}

/** A largura da janela, com o guarda que impede um zero a passar por medida. */
function larguraDaJanela(pagina: Page): number {
  const janela = pagina.viewportSize()?.width ?? 0;
  expect(janela, "guarda: sem viewport não meço nada").toBeGreaterThan(0);
  return janela;
}

test.describe("as duas camadas, a 390", () => {
  /**
   * **Prova:** que a altura desenhada do cabeçalho é o valor computado de
   * `--altura-cabecalho`.
   *
   * Parece uma asserção tola e é a que tem melhor relação entre uma linha e
   * um defeito: se alguém lhe acrescentar folga, as onze âncoras das
   * categorias passam a parar fora do sítio e o sintoma aparece longe da
   * causa (14).
   */
  test("a altura medida do cabeçalho é a do token", async ({ page }) => {
    await abrirAPaginaPublica(page);

    const token = await medirToken(page, "--altura-cabecalho");
    expect(
      token.altura,
      `não consegui resolver --altura-cabecalho (veio «${token.bruto}»). Isto é uma ` +
        "falha de leitura do token, não um cabeçalho do tamanho errado.",
    ).toBeGreaterThan(0);

    const medida = await caixa(cabecalho(page));
    expect(medida.height).toBeCloseTo(token.altura, 0);
  });

  /**
   * **Prova:** o `pt-cabecalho` do `<main>`, e só esta asserção o prova.
   *
   * Um elemento fixo sai do fluxo e não ocupa lugar nenhum; sem a folga, o
   * `<h1> Ementa` nasce por baixo do cabeçalho. **Nenhum teste de âncoras
   * apanha isto**, porque todos eles deslizam a página antes de medir seja o
   * que for. O sintoma é a primeira pintura, e é só lá que se vê (2, 4.4).
   */
  test("na primeira pintura, sem deslizar nada, o `<h1> Ementa` vê-se inteiro", async ({
    page,
  }) => {
    // P-01 (ADR 0025): a ementa vive em `/ementa` e o título passou de `<h2>` a
    // `<h1>`; a prova (folga do `pt-cabecalho` na primeira pintura) é a mesma.
    await abrirAPaginaPublica(page);

    const posicao = await page.evaluate(() => window.scrollY);
    expect(posicao, "guarda: esta asserção só vale com a página por deslizar").toBe(0);

    const topo = await caixa(cabecalho(page));
    const titulo = await caixa(tituloDaEmenta(page));

    expect(
      titulo.y,
      "o `<h1> Ementa` nasceu por baixo do cabeçalho: falta o `pt-cabecalho` no " +
        "`<main>` (secção 2). Todos os testes de âncora deslizam antes de medir e " +
        "nenhum deles vê isto.",
    ).toBeGreaterThanOrEqual(topo.y + topo.height - PIXEL);
    await expect(tituloDaEmenta(page)).toBeInViewport({ ratio: 1 });
  });

  /**
   * P-01 (ADR 0025): critério 2 das restrições da P-01, o do R-02 (secção 6)
   * mudado de página. O cartão de cima já não está sobre a ementa, por isso a
   * conta é mais folgada; o que se exige é o mesmo: em `/ementa`, na primeira
   * pintura, sem deslizar, a barra de chips e o primeiro cartão de produto
   * estão inteiros na janela de 390 × 844.
   *
   * Guarda (regra 10): a barra, o produto e o "Voltar" existem antes de se
   * medir — sem eles, «cabe» não provava nada. O "Voltar" conta 1 (e a
   * cápsula do estado não existe aqui: não há cartão de cima).
   */
  test("P-01: em /ementa, a barra e o primeiro produto cabem nos 844 px", async ({ page }) => {
    await abrirAPaginaPublica(page, { ...INFO_COM_WIFI, horario: horarioPadrao() }, "/ementa");

    const produto = page.locator("#lista-da-ementa section li").first();
    await expect
      .poll(() => barra(page).count(), { message: "guarda: não encontrei a barra de chips" })
      .toBeGreaterThan(0);
    await expect
      .poll(() => page.locator("#lista-da-ementa section li").count(), {
        message: "guarda: não encontrei nenhum produto na ementa",
      })
      .toBeGreaterThan(0);
    await expect(
      page.getByRole("link", { name: "Voltar" }),
      "guarda: o «Voltar» tem de estar lá, senão a conta é a mais baixa",
    ).toHaveCount(1);

    expect(page.viewportSize(), "guarda: a janela é a de 390 × 844").toEqual({
      width: 390,
      height: 844,
    });
    const posicao = await page.evaluate(() => window.scrollY);
    expect(posicao, "guarda: esta asserção só vale com a página por deslizar").toBe(0);

    const fundoDaBarra = await barra(page).evaluate((el) => el.getBoundingClientRect().bottom);
    const fundoDoProduto = await produto.evaluate((el) => el.getBoundingClientRect().bottom);

    expect(
      fundoDaBarra,
      "a barra de chips inteira na janela (P-01, critério 2)",
    ).toBeLessThanOrEqual(844);
    expect(
      fundoDoProduto,
      "o primeiro produto inteiro na janela (P-01, critério 2)",
    ).toBeLessThanOrEqual(844);
  });

  /**
   * P-01 (ADR 0025): critério 1 das restrições da P-01. A regra «a ementa
   * aparece sem um toque» (F3-02) morreu; no lugar dela, o «Ver a ementa»
   * cabe na janela de 390 × 844 em `/`, mesmo com a cápsula do estado na
   * frase mais comprida.
   *
   * O relógio fica preso numa quinta às 21:00 de Lisboa, com o horário só à
   * quinta, das 17:00 às 20:00: «Fechado · Abre na próxima quinta às 17:00».
   * Guardas (regra 10): janela, `scrollY === 0`, o texto exacto da cápsula, e
   * o número de linhas dela é 1 ou 2 — fora disso, não consegui medir. Com
   * uma linha só, soma-se uma linha à conta: cabe também no caso de a frase
   * partir.
   */
  test("P-01: na inicial, o «Ver a ementa» cabe nos 844 px, mesmo com a cápsula em duas linhas", async ({
    page,
  }) => {
    // Quinta 5 de novembro de 2026, 21:00 em Lisboa (UTC+0 no inverno).
    await page.clock.setFixedTime(new Date("2026-11-05T21:00:00Z"));
    // Só a quinta tem horário, 17:00–20:00; os outros dias vazios (ADR 0011),
    // pelo mesmo caminho do `horarioPadrao()`.
    const dias = semanaDeTeste({ quinta: [["17:00", "20:00"]] });
    await abrirAPaginaPublica(page, { ...INFO_COM_WIFI, horario: dias }, "/");

    expect(page.viewportSize(), "guarda: a janela é a de 390 × 844").toEqual({
      width: 390,
      height: 844,
    });
    expect(await page.evaluate(() => window.scrollY), "guarda: scrollY === 0").toBe(0);

    const capsula = page.locator(".min-h-capsula > p");
    await expect(capsula, "guarda: a cápsula do estado tem de estar lá").toHaveCount(1);
    await expect(capsula).toHaveText(LINHAS_DO_MOMENTO.fechadoAbreNaProximaQuinta);

    const medida = await capsula.evaluate((el) => {
      const estilo = getComputedStyle(el);
      const lh = Number.parseFloat(estilo.lineHeight);
      const sem =
        el.getBoundingClientRect().height -
        Number.parseFloat(estilo.paddingTop) -
        Number.parseFloat(estilo.paddingBottom);
      return { lh, sem };
    });
    expect(
      Number.isFinite(medida.lh) && medida.lh > 0,
      "não consegui medir: o `line-height` da cápsula não é um número",
    ).toBe(true);
    const linhas = Math.round(medida.sem / medida.lh);
    expect(
      [1, 2],
      `não consegui medir: a cápsula tem ${linhas} linhas (esperava 1 ou 2)`,
    ).toContain(linhas);

    const botao = page.locator("#ver-a-ementa");
    await expect(botao, "guarda: não encontrei o «Ver a ementa»").toHaveCount(1);
    const fundo = await botao.evaluate((el) => el.getBoundingClientRect().bottom);
    expect(
      fundo + (linhas === 1 ? medida.lh : 0),
      "o «Ver a ementa» tem de caber na janela de 844 px (P-01, critério 1)",
    ).toBeLessThanOrEqual(844);
  });

  /**
   * **Prova:** que a barra de chips começa exactamente onde o cabeçalho
   * acaba — sem buraco e sem sobreposição.
   *
   * O sintoma de um `top-0` distraído na barra é os chips deslizarem por
   * baixo do cabeçalho e o chip ativo ficar invisível (4.4).
   */
  test("a aresta de cima da barra assenta na de baixo do cabeçalho", async ({ page }) => {
    await abrirAPaginaPublica(page);

    await page.evaluate(() => {
      window.scrollTo({ top: 600, behavior: "instant" });
    });
    await esperarQueAPaginaPare(page);

    const topo = await caixa(cabecalho(page));
    const chipsBarra = await caixa(barra(page));

    expect(
      chipsBarra.y - (topo.y + topo.height),
      "sem buraco e sem sobreposição: a barra cola-se em `var(--altura-cabecalho)`, " +
        "que é o mesmo sítio de onde sai a âncora das categorias (4.2)",
    ).toBeLessThanOrEqual(PIXEL);
    expect(chipsBarra.y - (topo.y + topo.height)).toBeGreaterThanOrEqual(-PIXEL);
  });

  /**
   * **Prova:** que o cabeçalho se distingue do que passa por baixo — e que
   * quem faz a separação é o **fio**, não o fundo.
   *
   * R-02: o cabeçalho e a página são os dois creme, e o fundo contra o fundo
   * dá 1,00; o fio creme-sombra dá 1,39 contra o creme (R-02.md 4). Um
   * critério que se contentasse com "o cabeçalho tem fundo próprio"
   * marcava-se de boa fé com a separação invisível (14).
   */
  test("o fio separa mais do que o fundo", async ({ page }) => {
    await abrirAPaginaPublica(page);

    // R-02: o fundo da página lê-se do invólucro creme do `App` (`#root > div`)
    // e não do `<body>`, que continua bordo-noite por ser partilhado com a
    // gestão. Sem invólucro lança, em vez de comparar com uma cor qualquer.
    const cores = await cabecalho(page).evaluate((elemento) => {
      const estilo = getComputedStyle(elemento);
      const pagina = document.querySelector("#root > div");
      if (pagina === null) throw new Error("não encontrei o invólucro da página (#root > div)");
      return {
        fio: estilo.borderBottomColor,
        espessura: Number.parseFloat(estilo.borderBottomWidth),
        fundoDoCabecalho: estilo.backgroundColor,
        fundoDaPagina: getComputedStyle(pagina).backgroundColor,
      };
    });

    expect(cores.espessura, "sem fio não há separação nenhuma").toBeGreaterThan(0);

    const doFio = contraste(cores.fio, cores.fundoDoCabecalho);
    const doFundo = contraste(cores.fundoDoCabecalho, cores.fundoDaPagina);

    expect(
      doFio,
      `o fio dá ${doFio.toFixed(2)} contra o cabeçalho e o fundo do cabeçalho dá ` +
        `${doFundo.toFixed(2)} contra a página. O fundo sozinho não chega — quem faz ` +
        "a separação é o fio (14).",
    ).toBeGreaterThan(doFundo);
  });

  /**
   * **Prova:** que depois de um salto o título da categoria fica **abaixo
   * das duas camadas**, e que é esse chip o ativo.
   *
   * Com a âncora a 138 px em vez de 77, um `scroll-padding-top` que tivesse
   * ficado para trás põe o título por baixo do cabeçalho — e o chip em que
   * se carregou deixa de ser o ativo.
   */
  test("depois de um salto, o título fica abaixo das duas camadas e o chip fica ativo", async ({
    page,
  }) => {
    test.setTimeout(90_000);
    await abrirAPaginaPublica(page);

    const quantos = await chips(page).count();
    expect(quantos, "guarda: a fixtura tem de dar barra que deslize").toBeGreaterThanOrEqual(11);

    const falhas: string[] = [];

    for (const indice of [0, Math.floor(quantos / 2), quantos - 1]) {
      const chip = chips(page).nth(indice);
      const href = (await chip.getAttribute("href")) ?? "";
      const nome = (await chip.textContent())?.trim() ?? `chip ${String(indice)}`;

      await chip.click();
      await esperarQueAPaginaPare(page);

      // P-01 (ADR 0025): com o `<h1> Ementa` na página, as categorias passam
      // de `<h3>` a `<h2>`.
      const titulo = page.locator(`section[id="${href.slice(1)}"]`).getByRole("heading", {
        level: 2,
      });
      const caixaDoTitulo = await titulo.boundingBox();
      const caixaDaBarra = await barra(page).boundingBox();
      const caixaDoTopo = await cabecalho(page).boundingBox();

      if (caixaDoTitulo === null || caixaDaBarra === null || caixaDoTopo === null) {
        falhas.push(`${nome}: não consegui medir — não verifiquei nada`);
        continue;
      }

      const fundoDasCamadas = Math.max(
        caixaDaBarra.y + caixaDaBarra.height,
        caixaDoTopo.y + caixaDoTopo.height,
      );
      if (caixaDoTitulo.y < fundoDasCamadas - PIXEL && !(await noFimDaPagina(page))) {
        falhas.push(
          `${nome}: o título ficou em y=${caixaDoTitulo.y.toFixed(1)}, tapado pelas duas ` +
            `camadas que acabam em ${fundoDasCamadas.toFixed(1)}, e a ementa ainda ` +
            "podia subir",
        );
      }

      const ativos = page.locator('[aria-current="true"]');
      if ((await ativos.count()) !== 1) {
        falhas.push(`${nome}: há ${String(await ativos.count())} chips ativos, e tem de haver um`);
        continue;
      }

      const ativo = await ativos.first().getAttribute("href");
      if (ativo === href) continue;
      const ultimo = await chips(page).last().getAttribute("href");
      if ((await noFimDaPagina(page)) && ativo === ultimo) continue;

      falhas.push(
        `${nome}: carreguei no chip «${href}» e o ativo ficou «${String(ativo)}». A linha ` +
          "de leitura passou de 78 para 139 px com o cabeçalho (4.3) — é o «mais um " +
          "píxel» a faltar, ou a âncora que não acompanhou.",
      );
    }

    expect(falhas).toEqual([]);
  });

  /**
   * **Prova:** os três guardas da F3-02, agora com a âncora a 138 px.
   *
   * O guarda do fundo passou a disparar **menos**: num ecrã de 390 × 844
   * precisa de 705 px de conteúdo abaixo do último título em vez de 766. Uma
   * âncora mais funda exige menos conteúdo, não mais (4.3) — e é a coisa que
   * se ia assumir ao contrário.
   */
  test("há sempre exactamente um chip ativo: no topo, no meio e no fim", async ({ page }) => {
    await abrirAPaginaPublica(page);

    const posicoes: { nome: string; ir: () => Promise<void> }[] = [
      {
        nome: "no topo",
        ir: () =>
          page.evaluate(() => {
            window.scrollTo({ top: 0, behavior: "instant" });
          }),
      },
      {
        nome: "no meio",
        ir: () =>
          page.evaluate(() => {
            window.scrollTo({
              top: document.documentElement.scrollHeight / 2,
              behavior: "instant",
            });
          }),
      },
      {
        nome: "no fim",
        ir: () =>
          page.evaluate(() => {
            window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" });
          }),
      },
    ];

    for (const posicao of posicoes) {
      await posicao.ir();
      await esperarQueAPaginaPare(page);
      await expect(
        page.locator('[aria-current="true"]'),
        `${posicao.nome}: um chip ativo, sempre (F3-02, 3.3)`,
      ).toHaveCount(1);
    }
  });

  /**
   * **Prova:** que o cabeçalho continua no topo depois de a página descer.
   *
   * `fixed` e não `sticky`: o `sticky` pára no fim do seu bloco contentor, e
   * é exactamente isso que o cabeçalho **não** pode fazer — ele tem de ficar
   * por cima dos eventos, da galeria e do rodapé (secção 2).
   */
  test("o cabeçalho continua no topo com a página no fim", async ({ page }) => {
    await abrirAPaginaPublica(page);

    await page.evaluate(() => {
      window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" });
    });
    await esperarQueAPaginaPare(page);

    const medida = await caixa(cabecalho(page));
    expect(
      Math.abs(medida.y),
      "`fixed` e não `sticky`: o `sticky` pára no fim do seu bloco contentor, e aí o " +
        "cabeçalho ia-se embora por cima (secção 2)",
    ).toBeLessThanOrEqual(PIXEL);
    await expect(botaoDoWifi(page), "o WiFi pede-se a qualquer momento (4.1)").toBeInViewport();
  });
});

test.describe("a ligação de salto, com teclado", () => {
  /**
   * **Prova:** que a primeira paragem de `Tab` é a ligação de salto e que
   * ela **se vê** quando tem foco — com o alvo de toque inteiro.
   *
   * Sem foco não ocupa lugar nenhum e não se pinta; `display: none` e
   * `hidden` estão os dois fora de questão, porque tiram-na da ordem de
   * tabulação e tornam-na inútil (5.3).
   */
  test("a primeira paragem de `Tab` é a ligação de salto, e vê-se", async ({ page }) => {
    await abrirAPaginaPublica(page);

    await page.locator("body").press("Tab");

    const primeiro = await page.evaluate(() => {
      const elemento = document.activeElement;
      if (elemento === null) return null;
      return {
        etiqueta: elemento.tagName.toLowerCase(),
        texto: (elemento.textContent ?? "").trim().slice(0, 40),
      };
    });

    expect(primeiro, "o `Tab` não parou em lado nenhum — não verifiquei nada").not.toBeNull();
    expect(
      primeiro?.texto,
      "treze controlos à frente de zero controlos é o retrato de uma página que " +
        "precisa de uma ligação de salto (5.1)",
    ).toBe(TEXTOS_DO_WIFI.saltar);

    await expect(ligacaoDeSalto(page)).toBeFocused();
    await expect(ligacaoDeSalto(page)).toBeInViewport({ ratio: 1 });

    const medida = await caixa(ligacaoDeSalto(page));
    expect(medida.height, "44 px de alvo, como todos os controlos (Q-04)").toBeGreaterThanOrEqual(
      44 - PIXEL,
    );

    const anel = await ligacaoDeSalto(page).evaluate((elemento) => {
      const estilo = getComputedStyle(elemento);
      const cabecalhoDaPagina = document.querySelector("header");
      if (cabecalhoDaPagina === null) throw new Error("não encontrei o `<header>`");
      return {
        estilo: estilo.outlineStyle,
        espessura: Number.parseFloat(estilo.outlineWidth),
        cor: estilo.outlineColor,
        fundoDoCabecalho: getComputedStyle(cabecalhoDaPagina).backgroundColor,
      };
    });
    expect(anel.estilo, "com foco, o anel da camada base").not.toBe("none");
    expect(anel.espessura).toBeGreaterThan(0);
    // R-02: com o afastamento, o anel desenha-se por cima do cabeçalho, que
    // passou a creme. Era dourado (painel) e dava 1,72; no papel é
    // bordo-tomazia e dá 9,95 (R-02.md, 3.2). Q-04 pede pelo menos 3.
    const doAnel = contraste(anel.cor, anel.fundoDoCabecalho);
    expect(
      doAnel,
      `o anel da ligação de salto dá ${doAnel.toFixed(2)} contra o cabeçalho (Q-04 pede 3)`,
    ).toBeGreaterThanOrEqual(3);
  });

  /**
   * P-01 (ADR 0025): na inicial o salto vai para o `<main id="conteudo">`; na
   * ementa continua a ir para `#lista-da-ementa` (os testes acima, em
   * `/ementa`, não mudam de asserção).
   */
  test("P-01: na inicial o salto vai para o `<main>`", async ({ page }) => {
    await abrirAPaginaPublica(page, INFO_COM_WIFI, "/");

    const destino = page.locator(`#${ID_DO_DESTINO_DO_SALTO_NA_INICIAL}`);
    await expect(destino, "guarda: `#conteudo` existe uma vez só").toHaveCount(1);
    expect(await destino.evaluate((el) => el.tagName.toLowerCase())).toBe("main");
    await expect(destino, "o `<main>` da inicial não está escondido").not.toHaveAttribute(
      "hidden",
      /.*/,
    );
    await expect(ligacaoDeSalto(page)).toHaveCount(1);
    await expect(ligacaoDeSalto(page)).toHaveAttribute(
      "href",
      `#${ID_DO_DESTINO_DO_SALTO_NA_INICIAL}`,
    );
  });

  /**
   * **Prova:** que o destino existe e que segui-lo **não** leva a um chip.
   *
   * P-01 (ADR 0025): em `/ementa` o salto é para a leitura da ementa
   * (`#lista-da-ementa`), não para um controlo: a lista não tem nenhum, por
   * decisão da F3-02. A paragem seguinte é o
   * primeiro controlo *depois* dela — hoje, o próprio browser (5.4).
   */
  test("seguir a ligação põe a leitura na ementa, e o `Tab` seguinte não é um chip", async ({
    page,
  }) => {
    await abrirAPaginaPublica(page);

    await expect(
      page.locator(`#${ID_DO_DESTINO_DO_SALTO}`),
      "um fragmento que não existe não faz nada, em silêncio (5.2)",
    ).toHaveCount(1);

    await page.locator("body").press("Tab");
    await expect(ligacaoDeSalto(page)).toBeFocused();
    await ligacaoDeSalto(page).press("Enter");
    await esperarQueAPaginaPare(page);

    expect(await page.evaluate(() => window.location.hash)).toBe(`#${ID_DO_DESTINO_DO_SALTO}`);

    await page.keyboard.press("Tab");
    const seguinte = await page.evaluate((seletor) => {
      const elemento = document.activeElement;
      if (elemento === null || elemento === document.body) return "(o Tab saiu da página)";
      return elemento.matches(seletor)
        ? `um chip: ${(elemento.textContent ?? "").trim()}`
        : `${elemento.tagName.toLowerCase()} «${(elemento.textContent ?? "").trim().slice(0, 30)}»`;
    }, SELETOR_DOS_CHIPS);

    expect(
      seguinte,
      "uma ligação de salto que salta por cima de uma paragem é decoração: o destino " +
        "tem de estar **depois** da barra de chips (5.2)",
    ).not.toContain("um chip:");
  });

  /**
   * **Prova:** que nada tapa a ligação quando ela aparece.
   *
   * Ela tapa o logótipo, e é o custo certo — é lá que o olho está. O que não
   * pode é o contrário (5.3).
   */
  test("com foco, a ligação fica por cima do cabeçalho", async ({ page }) => {
    await abrirAPaginaPublica(page);
    await page.locator("body").press("Tab");

    const medida = await caixa(ligacaoDeSalto(page));
    const noPonto = await page.evaluate(
      ({ x, y }) => {
        const elemento = document.elementFromPoint(x, y);
        return elemento === null ? null : elemento.tagName.toLowerCase();
      },
      { x: medida.x + medida.width / 2, y: medida.y + medida.height / 2 },
    );

    expect(noPonto, "a ligação tem de estar por cima, não por baixo").toBe("a");
  });

  /**
   * **Prova:** que sem foco a ligação não se pinta — nem uma tira dela.
   *
   * Parece óbvio e não é: ela esconde-se com `-translate-y-full`, que sobe
   * **a altura dela** e mais nada. A partir de `top-0` a conta fecha (vai de
   * −44 a 0); a partir de um `top-2`, que é onde ela assenta com foco,
   * sobrariam 8 px dentro da janela — uma tira de painel pintada por cima do
   * cabeçalho, em `z-30`, sem ninguém lhe ter tocado. É por isso que o desvio
   * dos 8 px é feito no `translate` e não no `top`, e é isto que o prende.
   *
   * **Deixa passar:** uma ligação escondida com `display: none`, que não
   * pintaria nada e seria pior — essa é `Cabecalho.test.tsx`.
   */
  test("sem foco não se pinta: nem uma tira dela entra na janela", async ({ page }) => {
    await abrirAPaginaPublica(page);

    const medida = await ligacaoDeSalto(page).boundingBox();
    expect(medida, "não consegui medir a ligação — falha de medição").not.toBeNull();
    if (medida === null) return;

    expect(
      medida.y + medida.height,
      "a aresta de baixo da ligação tem de ficar em cima do topo da janela",
    ).toBeLessThanOrEqual(PIXEL);
  });

  /**
   * **Prova:** que o anel de foco aparece **inteiro, pelos quatro lados**.
   *
   * Não é a mesma asserção do teste de cima, nem a do "mostra anel" da F3-02,
   * e é essa a razão de existir: o `outline` desenha-se **para fora** da caixa
   * — a espessura mais o afastamento — e no canto a 0,0 esses píxeis caem fora
   * da janela. O anel fica de dois lados, o teste do `outlineStyle` continua
   * verde, e o controlo é a **primeira paragem de `Tab` do site**.
   *
   * Não chumba nenhum critério de AA. É exactamente por isso que precisa de
   * teste: uma lista de verificação percorre-se inteira, de boa fé, com este
   * defeito lá dentro.
   *
   * **Deixa passar:** o contraste do anel e a sua cor. Isso é `tokens.css` e
   * o `papeis-por-ambito.test.ts`.
   */
  test("o anel de foco aparece inteiro, pelos quatro lados", async ({ page }) => {
    await abrirAPaginaPublica(page);
    await page.locator("body").press("Tab");
    await expect(ligacaoDeSalto(page)).toBeFocused();

    const medido = await ligacaoDeSalto(page).evaluate((elemento) => {
      const estilo = getComputedStyle(elemento);
      const caixa = elemento.getBoundingClientRect();
      return {
        espessura: Number.parseFloat(estilo.outlineWidth),
        afastamento: Number.parseFloat(estilo.outlineOffset),
        esquerda: caixa.left,
        topo: caixa.top,
        direita: caixa.right,
        fundo: caixa.bottom,
      };
    });

    expect(
      medido.espessura,
      "não li espessura nenhuma de anel — isto é falha de medição, não um anel " +
        "cortado. Sem anel, o resto deste teste não quer dizer nada.",
    ).toBeGreaterThan(0);

    // O anel vive a esta distância para fora da caixa, dos quatro lados.
    const paraFora = medido.espessura + Math.max(medido.afastamento, 0);
    const janela = page.viewportSize();
    expect(janela, "guarda: sem viewport não meço nada").not.toBeNull();
    if (janela === null) return;

    const cortados = [
      { lado: "esquerdo", folga: medido.esquerda - paraFora },
      { lado: "de cima", folga: medido.topo - paraFora },
      { lado: "direito", folga: janela.width - (medido.direita + paraFora) },
      { lado: "de baixo", folga: janela.height - (medido.fundo + paraFora) },
    ].filter((aresta) => aresta.folga < -PIXEL);

    expect(
      cortados.map((aresta) => `${aresta.lado}: falta ${(-aresta.folga).toFixed(1)}px`),
      `o anel sai ${paraFora.toFixed(1)}px para fora da caixa e não cabe na janela. ` +
        "É a primeira paragem de `Tab` do site, e um anel de dois lados passa em " +
        "tudo o que mede «mostra anel» (5.3)",
    ).toEqual([]);
  });

  /**
   * **Prova:** que a ligação com foco assenta onde o nome do bar começa, e
   * que o tapa por inteiro.
   *
   * São as duas razões do `left-4` e do `px-6`, e as duas são visíveis: uma
   * ligação desalinhada da coluna lê-se como coisa colada por cima, e uma
   * ligação mais estreita do que o nome deixa a cauda dele a espreitar por
   * trás.
   */
  /*
   * R-02, D4: o `<h1>` saiu do cabeçalho para o cartão de cima. O que a
   * ligação tapa no cabeçalho é o logótipo, e é com ele que se mede.
   */
  test("com foco, alinha com o logótipo e tapa-o todo", async ({ page }) => {
    await abrirAPaginaPublica(page);
    await page.locator("body").press("Tab");

    const logotipo = cabecalho(page).locator("img");
    await expect(logotipo, "guarda: não encontrei o logótipo no cabeçalho").toHaveCount(1);

    const ligacao = await caixa(ligacaoDeSalto(page));
    const nome = await caixa(logotipo);

    expect(ligacao.x, "alinha com o logótipo, que é o `px-4` da coluna (5.3)").toBeCloseTo(
      nome.x,
      0,
    );
    expect(
      ligacao.x + ligacao.width,
      "a ligação tapa o logótipo todo (5.3)",
    ).toBeGreaterThanOrEqual(nome.x + nome.width - PIXEL);
  });
});

test.describe("a Folha do WiFi", () => {
  /**
   * **A asserção mais difícil deste ficheiro, e a razão está em 4.4.**
   *
   * **Prova:** que a abrir a Folha nada no cabeçalho se mexe para o lado. O
   * travão do fundo é `.sem-deslizar { overflow: hidden }` no `<body>`, e
   * numa plataforma com barras de deslocamento clássicas esconder o
   * transbordo alarga a janela de layout pela largura da barra — **tudo o
   * que é `position: fixed` salta para a direita** nesse instante. Até hoje
   * o defeito existia e não se via: nada estava fixo no topo.
   *
   * **Escrita sobre a aresta e não sobre a declaração de propósito:** o
   * `scrollbar-gutter: stable` pode lá estar e o cabeçalho saltar na mesma
   * (basta alguém pôr o travão noutro elemento), e pode não lá estar e o
   * teste passar — que é precisamente o que acontece no macOS, onde as
   * barras são sobrepostas e o deslocamento medido foi 0 px nos quatro
   * cenários. Assim é verde no Mac sem mentir, e acusa no CI em Linux.
   */
  test("a abrir a Folha, a aresta direita do cabeçalho não se mexe", async ({ page }) => {
    await abrirAPaginaPublica(page);

    const fechada = await caixa(cabecalho(page));
    await abrirAFolha(page);
    const aberta = await caixa(cabecalho(page));

    expect(
      aberta.x + aberta.width,
      `a aresta direita do cabeçalho passou de ${(fechada.x + fechada.width).toFixed(1)} ` +
        `para ${(aberta.x + aberta.width).toFixed(1)} ao abrir a Folha. É o travão do ` +
        "fundo a alargar a janela de layout: falta `html { scrollbar-gutter: stable }` " +
        "(4.4). No macOS este número é 0 de qualquer maneira.",
    ).toBeCloseTo(fechada.x + fechada.width, 0);
    expect(aberta.x).toBeCloseTo(fechada.x, 0);
  });

  /**
   * **Prova:** que não há **nenhum** retângulo dourado utilizável — na
   * página, com a Folha do WiFi aberta e com a Folha de enviar foto aberta —
   * contando píxeis pintados, não classes.
   *
   * A palavra que carrega a regra é *utilizável*: um dourado por baixo da
   * cortina da Folha está fora do alcance do foco e não conta (7.5).
   *
   * R-02, D2: as duas Folhas públicas passaram ao papel e a página pública
   * não tinha botão dourado nenhum.
   *
   * P-01 (ADR 0025): a inicial tem **exatamente um**, o «Ver a ementa»
   * (variante dourada declarada), e é o único dourado da página pública. As
   * duas Folhas e a ementa continuam com zero (a cortina tapa o «Ver a
   * ementa»). O medidor continua a exigir a prova e `vistos > 20` em cada
   * ecrã: um é mais fraco que zero só se o medidor puder estar cego, e não pode.
   */
  test("P-01: um dourado na inicial, nenhum na ementa nem nas Folhas", async ({ page }) => {
    // R-02, D2: a galeria fingida, para o «Enviar uma foto» existir.
    await fingirAGaleria(page);
    await abrirAPaginaPublica(page, INFO_COM_WIFI, "/");

    async function medirAqui(ecra: string, esperados = 0): Promise<void> {
      // Regra 10: "não li" e "não há" não podem dar o mesmo resultado. O
      // medidor tem de acusar um dourado plantado e de ter olhado para mais
      // de 20 elementos, em cada ecrã.
      await provaDoMedidor(page);
      const medicao = await medirDourados(page);
      expect(
        medicao.vistos,
        `[${ecra}] guarda: o medidor comparou 20 elementos ou menos — não mediu o ecrã`,
      ).toBeGreaterThan(20);
      const utilizaveis = medicao.dourados.filter((um) => um.alcancavel);
      const descritos = utilizaveis.map((um) => um.descricao).join("; ");
      // P-01 (ADR 0025): zero na ementa e nas Folhas; na inicial, um só, e é
      // o «Ver a ementa», com `data-variante="dourado"` (o medidor compara
      // a cor pintada; a variante declarada é a segunda prova).
      expect(utilizaveis, `[${ecra}] dourados utilizáveis: ${descritos}`).toHaveLength(esperados);
      if (esperados === 1) {
        expect(utilizaveis[0]?.dourado, `[${ecra}] o dourado devia ser da variante dourada`).toBe(
          true,
        );
        expect(
          utilizaveis[0]?.descricao,
          `[${ecra}] o único dourado devia ser o «Ver a ementa»`,
        ).toContain("Ver a ementa");
      }
    }

    /**
     * R-02, D2 (regra 10): numa Folha, só se mede com ela parada e com o
     * principal inteiro na janela. A meio do `folha-sobe` (`translateY`) ou
     * com o botão abaixo da dobra, um dourado dava "não alcançável" e o teste
     * passava sem razão. O `toBeVisible` não chega: mede a caixa, não a
     * janela. Depois da medição, o controlo positivo: o fundo do principal é
     * o bordo-noite lido no âmbito da Folha, o que prova que o botão estava lá
     * para ser medido e que não é dourado.
     */
    async function medirNaFolha(ecra: string, principal: Locator): Promise<void> {
      const pendentes = await page.evaluate(async () => {
        const finitas = document
          .getAnimations()
          .filter((animacao) => animacao.effect?.getComputedTiming().iterations !== Infinity);
        await Promise.all(finitas.map((animacao) => animacao.finished));
        return document.getAnimations().filter((animacao) => animacao.playState === "running")
          .length;
      });
      expect(pendentes, `[${ecra}] guarda: ainda há animações a correr`).toBe(0);

      await principal.scrollIntoViewIfNeeded();
      await expect(
        principal,
        `[${ecra}] o principal tem de estar inteiro na janela`,
      ).toBeInViewport({ ratio: 1 });

      await medirAqui(ecra);

      const cores = await principal.evaluate((botao) => {
        const ambito = botao.closest("dialog[open] > div");
        if (ambito === null) return null;
        const prova = document.createElement("span");
        prova.style.color = "var(--cor-bordo-noite)";
        ambito.append(prova);
        const bordoNoite = getComputedStyle(prova).color;
        prova.remove();
        return { fundo: getComputedStyle(botao).backgroundColor, bordoNoite };
      });
      expect(
        cores,
        `[${ecra}] guarda: o principal não está dentro do painel da Folha`,
      ).not.toBeNull();
      expect(cores?.fundo, `[${ecra}] o principal devia ser bordo-noite cheio no papel (D2)`).toBe(
        cores?.bordoNoite,
      );
    }

    await medirAqui("inicial", 1);

    await abrirAFolha(page);
    await medirNaFolha("Folha do WiFi", botaoDeCopiar(page));
    await page.keyboard.press("Escape");
    await expect(page.locator("dialog[open]")).toHaveCount(0);

    await expect(
      botaoEnviarUmaFoto(page),
      "não encontrei o «Enviar uma foto»: isto é a ausência do botão, não uma Folha que não abriu",
    ).toBeVisible({ timeout: 5_000 });
    await botaoEnviarUmaFoto(page).click();
    await expect(
      page.getByRole("dialog").getByRole("heading", { name: TEXTOS_DA_GALERIA.folhaTitulo }),
    ).toBeVisible();
    await medirNaFolha("Folha de enviar foto", botaoDeEnviarFoto(page));

    // P-01 (ADR 0025): a ementa, carregada de novo, sem nenhum dourado.
    await page.goto("/ementa");
    await expect(page.getByRole("heading", { name: "Ementa", level: 1 })).toBeVisible();
    // Só com os produtos desenhados: o `<h1>` já existe durante o esqueleto, e
    // um «zero» medido aí não diria nada sobre a ementa.
    await expect(cartoes(page).first(), "guarda: a ementa tem de ter chegado").toBeVisible();
    await medirAqui("ementa");
  });

  // R-02 (Task 11): no papel o `--cor-foco` é o bordo-tomazia, não o dourado
  // da raiz. O "Copiar password" vive na Folha papel, e o anel compara-se com
  // o bordo-tomazia, no padrão de `visita-nos.spec.ts`.
  test("R-02: na Folha papel, o anel de foco do «Copiar password» é bordo-tomazia", async ({
    page,
  }) => {
    await abrirAPaginaPublica(page);
    await abrirAFolha(page);
    await expect(botaoDeCopiar(page)).toBeVisible();
    const foco = await corDoToken(page, "--cor-bordo-tomazia");

    await focarPorTeclado(page, botaoDeCopiar(page));
    const anel = await botaoDeCopiar(page).evaluate((el) => {
      const estilo = getComputedStyle(el);
      return {
        estilo: estilo.outlineStyle,
        espessura: Number.parseFloat(estilo.outlineWidth),
        cor: estilo.outlineColor,
      };
    });

    expect(anel.estilo, "«Copiar password»: sem anel").not.toBe("none");
    expect(anel.espessura, "«Copiar password»: espessura do anel").toBeGreaterThanOrEqual(2);
    expect(
      aMesmaCor(anel.cor, foco),
      `«Copiar password»: o anel devia ser o bordo-tomazia do papel, é ${anel.cor}`,
    ).toBe(true);
  });

  // R-02: o caminho de erro do medidor. Um token vazio ou inválido tem de
  // rejeitar, e não dar `dourados: []` (regra 10).
  for (const [nome, valor] of [
    ["vazio", " "],
    ["inválido", "isto-nao-e-uma-cor"],
  ] as const) {
    test(`o medidor de dourados rejeita com o token ${nome}`, async ({ page }) => {
      await abrirAPaginaPublica(page);
      await page.addStyleTag({ content: `:root { --cor-dourado-latao: ${valor}; }` });

      await expect(medirDourados(page)).rejects.toThrow("não consegui ler --cor-dourado-latao");
    });
  }

  /**
   * **Prova:** que a password se lê à distância de um braço, que se
   * seleciona inteira com um toque e que parte onde calha.
   *
   * Uma password não tem fronteiras de palavra: sem `overflow-wrap:
   * anywhere`, uma password de 24 caracteres empurra o painel para fora do
   * ecrã. E o caminho manual tem de ser fácil, porque é o caminho que existe
   * quando copiar falha (7.2).
   */
  test("a password é grande, selecionável e parte onde calha", async ({ page }) => {
    await abrirAPaginaPublica(page);
    await abrirAFolha(page);

    const password = page.locator(`#${ID_DA_PASSWORD}`);
    await expect(password).toBeVisible();

    const estilo = await password.evaluate((elemento) => {
      const lido = getComputedStyle(elemento);
      return {
        tamanho: Number.parseFloat(lido.fontSize),
        selecao: lido.userSelect,
        quebra: lido.overflowWrap,
        texto: elemento.textContent ?? "",
      };
    });

    expect(estilo.tamanho, "`--texto-destaque`, 34 px (7.1)").toBeGreaterThanOrEqual(33);
    expect(estilo.selecao, "um toque longo apanha-a inteira, sem pegas para acertar").toBe("all");
    expect(estilo.quebra).toBe("anywhere");
    expect(estilo.texto, "sai da API tal como está guardada, sem aparar (S-09)").toBe(
      PASSWORD_DE_TESTE,
    );

    const caixaDaPassword = await caixa(password);
    expect(
      caixaDaPassword.x + caixaDaPassword.width,
      "uma password de 24 caracteres sem `overflow-wrap: anywhere` empurra o painel " +
        "para fora do ecrã (7.2)",
    ).toBeLessThanOrEqual(larguraDaJanela(page) + PIXEL);
  });

  /**
   * **Prova:** que o lugar da linha viva está **reservado** — a mensagem que
   * chega não empurra o botão para cima do polegar que ainda lá está.
   *
   * É a mesma lição, com o mesmo token, que a F3-02 aprendeu a medir na
   * contagem da pesquisa: 31,6 px de salto, medidos (8.2).
   *
   * E prova, de caminho, o segundo caminho de 8.1 num browser a sério: a API
   * existe, recusa, e o que a pessoa fica a saber é onde está a password.
   */
  test("a mensagem de falha não empurra o botão", async ({ page }) => {
    await recusarACopia(page);
    await abrirAPaginaPublica(page);
    await abrirAFolha(page);

    const antes = await caixa(botaoDeCopiar(page));
    await botaoDeCopiar(page).click();
    await expect(folhaDoWifi(page).getByText(TEXTOS_DO_WIFI.naoCopiou)).toBeVisible();
    const depois = await caixa(botaoDeCopiar(page));

    expect(
      depois.y,
      "a confirmação não pode empurrar o botão para cima do polegar que ainda lá " +
        "está: o lugar reserva-se com `min-h-contagem` à abertura (8.2)",
    ).toBeCloseTo(antes.y, 0);

    await expect(
      folhaDoWifi(page).getByText(TEXTOS_DO_WIFI.naoCopiou),
      "e a frase tem de se ver por cima da cortina, que é o que 13.3 deixa passar",
    ).toBeInViewport({ ratio: 1 });
    await expect(botaoDeCopiar(page), "pronto para outra tentativa").toBeEnabled();
  });

  /**
   * **Prova:** que com o WiFi por configurar — que é o estado de hoje em
   * desenvolvimento — tocar em "WiFi" dá uma resposta.
   *
   * O cabeçalho é o mesmo de sempre; o que muda é o que a Folha diz (6.2).
   */
  test("com o WiFi por configurar, a Folha responde «Pergunta no balcão.»", async ({ page }) => {
    await abrirAPaginaPublica(page, INFO_SEM_REDE);
    await abrirAFolha(page);

    await expect(folhaDoWifi(page).getByText(TEXTOS_DO_WIFI.perguntaNoBalcao)).toBeVisible();
    await expect(botaoDeCopiar(page)).toHaveCount(0);
  });

  /**
   * **Prova:** que o `/info` é pedido **uma vez** por visita.
   *
   * É uma entrega escrita (15) que até aqui não tinha asserção nenhuma — e o
   * `fingirOInfo` já devolvia o contador para isto, sem ninguém o ler. Um
   * contador sem leitor é aparato, não rede.
   *
   * A razão de importar: o `/info` é servido com `no-store` de propósito (a
   * password do WiFi muda, e um minuto de cache é um minuto a mostrar o que
   * já não é verdade), por isso **cada consumidor é uma ida à rede a sério**.
   * A F3-06 vai precisar do mesmo payload para o horário e a morada; se o
   * cabeçalho pedisse por dentro em vez de o receber por propriedade, seriam
   * dois pedidos para o mesmo objeto numa rede de dados móveis dentro de um
   * bar.
   *
   * **Mede o consumidor, não a ida à rede**, e a diferença é o
   * `React.StrictMode`: em desenvolvimento ele corre cada efeito duas vezes,
   * o primeiro pedido é cancelado pelo `AbortController` mas sai à mesma, e
   * um `toBe(1)` aqui chumbava por uma razão que nada tem a ver com o
   * desenho (medido: dá 2). O que a entrega promete não é "uma chamada de
   * rede" — é que **abrir a Folha não acrescenta nenhuma**.
   *
   * **Deixa passar:** o número absoluto de pedidos no arranque. Esse é do
   * `main.tsx` e do modo de compilação, não desta tarefa.
   */
  test("abrir a Folha não pede o `/info` outra vez", async ({ page }) => {
    // `fingirOInfo` e **não** `abrirAPaginaPublica`: o segundo instala o seu
    // próprio interceptor, que no Playwright ganha ao registado antes — o
    // contador ficava a zero e o teste comparava nada com nada. Foi o guarda
    // abaixo que o apanhou, e é por isso que ele existe.
    const contador = await fingirOInfo(page, () => ({
      tipo: "info" as const,
      corpo: INFO_COM_WIFI,
    }));
    await page.goto("/");
    await expect(botaoDoWifi(page)).toBeVisible();
    const noArranque = contador.total;

    expect(noArranque, "guarda: se ninguém pediu o `/info`, não há nada a medir").toBeGreaterThan(
      0,
    );

    await abrirAFolha(page);

    expect(
      contador.total,
      "o `/info` é `no-store`: cada pedido é uma ida à rede a sério. O `App.tsx` " +
        "pede-o ao montar e desce-o por propriedade — se a Folha acrescentar um " +
        "pedido, alguém a pôs a pedir por dentro, e a F3-06 vai duplicar o erro " +
        "para o horário e a morada (15)",
    ).toBe(noArranque);
  });

  /**
   * **Prova:** que o corpo cru de um `/info` recusado não chega ao ecrã.
   *
   * O `App.tsx` deita o erro inteiro fora (`catch { setInfo({ estado:
   * "falhou" }) }`), por isso hoje isto é impossível de violar — e é por
   * isso que o teste existe: a invariante só se mantém enquanto ninguém
   * decidir que "seria útil mostrar o detalhe". A ementa já tem a mesma
   * asserção (`e2e/ementa-estados.spec.ts`); o cabeçalho não tinha, e foi
   * a revisão de segurança que notou a assimetria.
   *
   * O `{ tipo: "estado" }` do apoio devolve de propósito um envelope com
   * `mensagem: "detalhe cru do servidor"` — texto escrito para quem chama
   * a API, nunca para quem está sentado à mesa (F3-02, 5.3).
   *
   * **Deixa passar:** o detalhe a sair por um caminho que não seja o texto
   * visível da Folha — um atributo, um `title`, a consola. A varredura de
   * `src/` e a revisão de segurança cobrem esse lado.
   */
  test("o detalhe cru de um erro do servidor não aparece na Folha", async ({ page }) => {
    await fingirOInfo(page, () => ({ tipo: "estado", estado: 500 }));
    await page.goto("/");
    await abrirAFolha(page);

    await expect(
      folhaDoWifi(page).getByText(TEXTOS_DO_WIFI.perguntaNoBalcao),
      "falhar o pedido e nunca ter sido configurado dão a mesma Folha de " +
        "propósito: o passo seguinte da pessoa é o mesmo nos dois (6.5)",
    ).toBeVisible();

    await expect(
      folhaDoWifi(page),
      "o corpo do erro é escrito para quem chama a API, não para quem está " +
        "sentado à mesa — e o `App.tsx` deita-o fora antes de alguém o poder mostrar",
    ).not.toContainText("detalhe cru do servidor");
  });

  /**
   * **Prova:** que os três alvos desta tarefa têm 44 px (Q-04).
   *
   * O que cede a 360 px com o tamanho de letra do sistema no dobro é o nome
   * do bar, nunca a ação nem o alvo de toque (11).
   */
  test("o botão «WiFi» e o «Copiar password» têm 44 px", async ({ page }) => {
    await abrirAPaginaPublica(page);

    const wifi = await caixa(botaoDoWifi(page));
    expect(wifi.height).toBeGreaterThanOrEqual(44 - PIXEL);

    await abrirAFolha(page);
    const copiar = await caixa(botaoDeCopiar(page));
    expect(copiar.height).toBeGreaterThanOrEqual(44 - PIXEL);

    expect(
      copiar.width,
      "«Copiar password» é de largura total dentro da Folha: um alvo de 312 × 44 onde " +
        "o polegar já está (11)",
    ).toBeGreaterThan(larguraDaJanela(page) * 0.6);
  });
});

test.describe("Q-03: o axe nas camadas novas", () => {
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

  test("a página pública com o cabeçalho", async ({ page }) => {
    await abrirAPaginaPublica(page);
    await semViolacoesGraves(page, "cabecalho");
  });

  test("a Folha do WiFi aberta", async ({ page }) => {
    await abrirAPaginaPublica(page);
    await abrirAFolha(page);
    await semViolacoesGraves(page, "folha do wifi");
  });

  test("a Folha sem rede configurada", async ({ page }) => {
    await abrirAPaginaPublica(page, INFO_SEM_REDE);
    await abrirAFolha(page);
    await semViolacoesGraves(page, "folha sem rede");
  });

  /**
   * **Prova:** um `h1` só, e continua a ser o nome do bar (14).
   *
   * Em jsdom isto já se prova (`App.test.tsx`); aqui prova-se no documento
   * que o browser montou.
   *
   * **Atualizado no R-02 (D4), de propósito.** Na F3-08 o `<h1>` era o
   * logótipo, sem texto, com o nome no `alt`. Desde o R-02 o `<h1>` é o texto
   * «Bar da Tomazia» do cartão de cima, fora do cabeçalho, e o logótipo é
   * decorativo (`alt=""`).
   */
  test("um `h1` só, e é o nome do bar", async ({ page }) => {
    // P-01 (ADR 0025): o nome do bar é o `<h1>` da inicial; em `/ementa` o
    // `<h1>` é «Ementa» (um só, também).
    await abrirAPaginaPublica(page, INFO_COM_WIFI, "/");

    const titulos = await page.evaluate(() =>
      [...document.querySelectorAll("h1")].map((titulo) => ({
        texto: (titulo.textContent ?? "").trim(),
        imagens: titulo.querySelectorAll("img").length,
        noCabecalho: titulo.closest("header") !== null,
      })),
    );

    expect(titulos).toEqual([{ texto: "Bar da Tomazia", imagens: 0, noCabecalho: false }]);
    await expect(
      page.getByRole("heading", { level: 1, name: "Bar da Tomazia", exact: true }),
    ).toHaveCount(1);
  });
});

test.describe("a 360 × 740", () => {
  test.use({ viewport: { width: 360, height: 740 } });

  /**
   * R-02, 3.3 e critério 4: «Bar da Tomazia» cabe numa linha a 360 px (é por
   * isso que o cartão destaque leva `px-4` e não `p-6`, R-01.md 6.9). Uma
   * linha é altura ≤ 1,5 × a `line-height` computada; duas dariam 2 ×.
   */
  test("R-02: o `<h1>` do cartão de cima fica numa linha", async ({ page }) => {
    // P-01 (ADR 0025): o cartão de cima é da inicial.
    await abrirAPaginaPublica(page, INFO_COM_WIFI, "/");
    const titulo = page.getByRole("heading", { level: 1, name: "Bar da Tomazia", exact: true });
    await expect(titulo, "guarda: não encontrei o <h1>").toHaveCount(1);

    const medida = await titulo.evaluate((el) => ({
      altura: el.getBoundingClientRect().height,
      entrelinha: Number.parseFloat(getComputedStyle(el).lineHeight),
    }));
    expect(
      medida.entrelinha,
      "guarda: não consegui ler a line-height em píxeis (veio NaN ou 0)",
    ).toBeGreaterThan(0);
    expect(medida.altura, "guarda: o <h1> tem altura").toBeGreaterThan(0);
    expect(medida.altura, "o nome partiu em duas linhas").toBeLessThanOrEqual(
      1.5 * medida.entrelinha,
    );
  });
});

test.describe("a 1024 px", () => {
  test.use({ viewport: { width: 1024, height: 768 }, isMobile: false, hasTouch: false });

  /**
   * **Prova:** que o cabeçalho é superfície de ponta a ponta com conteúdo
   * contido — o fundo e o fio atravessam a janela, o `<h1>` e o botão vivem
   * nos mesmos 640 px da coluna dos cartões.
   *
   * É esse alinhamento que faz as duas camadas lerem como uma peça só em vez
   * de duas barras empilhadas (11).
   */
  test("o cabeçalho atravessa a janela e o conteúdo fica na coluna", async ({ page }) => {
    await abrirAPaginaPublica(page);

    const janela = larguraDaJanela(page);

    const medida = await caixa(cabecalho(page));
    expect(medida.width, "o fundo e o fio vão de ponta a ponta").toBeCloseTo(janela, 0);

    // R-02, D4: o `<h1>` saiu do cabeçalho; o que alinha lá é o logótipo.
    const nome = await caixa(cabecalho(page).locator("img"));
    const cartao = await caixa(page.locator('section[id^="ementa-"]').first());

    expect(nome.x, "o logótipo, os chips e os cartões alinham na mesma coluna (11)").toBeCloseTo(
      cartao.x,
      0,
    );

    const wifi = await caixa(botaoDoWifi(page));
    expect(wifi.x + wifi.width).toBeCloseTo(cartao.x + cartao.width, 0);
  });

  test("o cabeçalho continua fixo no topo a 1024", async ({ page }) => {
    await abrirAPaginaPublica(page);

    await page.evaluate(() => {
      window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" });
    });
    await esperarQueAPaginaPare(page);

    const medida = await caixa(cabecalho(page));
    expect(Math.abs(medida.y), "continua no topo, com a página no fim").toBeLessThanOrEqual(PIXEL);
  });

  test("a abrir a Folha, a aresta direita do cabeçalho não se mexe", async ({ page }) => {
    await abrirAPaginaPublica(page);

    const fechada = await caixa(cabecalho(page));
    await abrirAFolha(page);
    const aberta = await caixa(cabecalho(page));

    expect(aberta.x + aberta.width).toBeCloseTo(fechada.x + fechada.width, 0);
  });
});
