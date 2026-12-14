import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import { TEXTOS_DO_WIFI } from "../src/testes/cabecalho";
import { lerCor } from "../src/testes/contraste";
import type { Rgb } from "../src/testes/contraste";
import {
  COM_E_SEM_CARTAZ,
  DIAS_ESPERADOS,
  EVENTO_DE_AMANHA,
  EVENTO_DE_HOJE,
  EVENTO_DE_HOJE_JA_COMECADO,
  MESES_ESPERADOS,
  QUATRO_EVENTOS,
  SAMBA_A_TRES_DIAS,
  SEM_EVENTOS,
  TEXTOS_DOS_EVENTOS,
  TRES_EVENTOS,
  UM_EVENTO,
  aPartirDas,
  comMaiuscula,
  comecouAs,
  dataPorExtenso,
  diaEHora,
  resposta,
} from "../src/testes/eventos";
import { TEXTOS_DA_GALERIA } from "../src/testes/galeria";
import { cartaoDeCimaDaInicial, fingirInfoFixo } from "./apoio/cabecalho";
import { SELETOR_DOS_CARTOES, SELETOR_DOS_CHIPS, fingirEmentaFixa } from "./apoio/ementa";
import { fingirAGaleria } from "./apoio/galeria";
import {
  ROTA_DOS_EVENTOS,
  ROTA_DO_CARTAZ,
  abrirComEventos,
  botaoDeTentarOutraVez,
  caixasDoCartaz,
  cartoesDeEvento,
  fingirEventosFixos,
  fingirOCartaz,
  fingirOsEventos,
  prenderORelogio,
  seccaoDosEventos,
  tituloDosEventos,
} from "./apoio/eventos";

// P-01, Menu (Tomás 2026-11-30): o texto visível diz «menu» e o endereço é `/menu`; os nomes internos ficam.

/**
 * F3-04, 12.3 — o que só o browser prova.
 *
 * **O que este ficheiro prova:**
 *
 *  1. a secção está **depois** da ementa, medido em píxeis e não por ordem
 *     no DOM;
 *  2. a secção não acrescenta uma única paragem de `Tab` ao caminho normal,
 *     e acrescenta exactamente uma no erro;
 *  3. a caixa do cartaz tem lugar **antes** de a imagem chegar: o que está
 *     por baixo não se mexe quando ela chega (6.2);
 *  4. com `/media/` a devolver 404, a caixa sai do cartão e ele fica mais
 *     baixo do que o mesmo cartão com imagem (6.3);
 *  5. a meia-noite e a hora de início recontam-se no regresso à página
 *     (5.6), com relógio falso;
 *  6. a secção some sem eventos e **aparece** com o pedido falhado — a
 *     regra 10 no ecrã, e não só no DOM de um jsdom;
 *  7. o axe, nos dois ecrãs que esta tarefa acrescenta.
 *
 * **O que deixa passar:** a rede a sério — o `route` nunca toca no backend,
 * e quem prende a forma da resposta é o tipo da fixtura; os cartazes
 * verdadeiros do bar (a caixa 3:2 corta, e quanto corta decide-se numa
 * captura com um cartaz real à frente, 14); e as cadeias de caracteres da
 * data, que se provam em `src/lib/formato/data-do-evento.test.ts`. Aqui
 * compara-se **o que mudou**, não a palavra certa.
 */

/** 2 px de folga: é o que os arredondamentos de layout do Chromium pedem. */
const PIXEL = 2;

async function abrirComFixtura(pagina: Page, corpo = TRES_EVENTOS): Promise<void> {
  await prenderORelogio(pagina);
  await fingirInfoFixo(pagina);
  await fingirEmentaFixa(pagina);
  await fingirEventosFixos(pagina, corpo);
  await fingirOCartaz(pagina, { tipo: "chega" });
  await abrirComEventos(pagina, corpo);
}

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

/**
 * Onde é que o `Tab` pára, e quais dessas paragens caem dentro dos eventos.
 *
 * O guarda é a regra 10: um varrimento que não chega a controlo nenhum
 * responde "nenhuma paragem nos eventos" com a mesma cara de um que
 * percorreu a página toda. Por isso devolvem-se **os dois números**, e quem
 * chama afirma os dois.
 */
async function paragensDeTab(pagina: Page): Promise<{ todas: string[]; nosEventos: string[] }> {
  const todas: string[] = [];
  const nosEventos: string[] = [];

  await pagina.evaluate(() => {
    document.body.focus();
  });

  for (let passo = 0; passo < 40; passo += 1) {
    await pagina.keyboard.press("Tab");
    const onde = await pagina.evaluate(() => {
      const ativo = document.activeElement;
      if (ativo === null || ativo === document.body) return null;
      const texto = (ativo.textContent ?? "").trim().slice(0, 40);
      return {
        descricao: `${ativo.tagName.toLowerCase()}:${texto}`,
        nosEventos: ativo.closest("#eventos") !== null,
      };
    });

    if (onde === null) break;
    todas.push(onde.descricao);
    if (onde.nosEventos) nosEventos.push(onde.descricao);
  }

  return { todas, nosEventos };
}

/**
 * Medir, ou falhar a dizer que não mediu.
 *
 * `boundingBox()` devolve `null` para um elemento que não está lá, e um
 * `null` que se arrasta por três contas acaba numa mensagem sobre a conta e
 * não sobre o elemento em falta. É a regra 10 na forma mais barata que ela
 * tem neste ficheiro.
 */
async function caixaDe(alvo: Locator, nome: string): Promise<BoundingBox> {
  const medida = await alvo.boundingBox();

  expect(medida, `não consegui medir ${nome}. Sem a medida não verifiquei nada.`).not.toBeNull();
  if (medida === null) throw new Error(`não consegui medir ${nome}`);

  return medida;
}

type BoundingBox = { x: number; y: number; width: number; height: number };

/** O que o browser recebeu de `/media/`, por ordem de chegada. */
type RespostaDeMedia = { estado: number; tipo: string };

function observarOMedia(pagina: Page): RespostaDeMedia[] {
  const vistas: RespostaDeMedia[] = [];

  pagina.on("response", (resposta) => {
    if (!resposta.url().includes("/media/")) return;
    vistas.push({ estado: resposta.status(), tipo: resposta.headers()["content-type"] ?? "" });
  });

  return vistas;
}

/**
 * O guarda do `/media/`, e é o que me apanhou a mim a escrever isto.
 *
 * Em desenvolvimento quem serve `/media/` é um middleware do
 * `vite.config.ts`. Quando ele **recusa** um ficheiro, o Vite não devolve
 * 404: cai no `index.html` e devolve **200**. O estado não distingue
 * "serviu" de "recusou" — quem distingue é o tipo de conteúdo. E se o
 * padrão do `page.route` deixasse de condizer, era por aí que estes testes
 * passavam a correr: o caminho feliz ficava a medir uma caixa com HTML lá
 * dentro, e o caminho do 404 passava na mesma, porque o `<img>` dispara
 * `error` com uma página de HTML tal como dispara com um 404.
 */
function exigirCartazServido(vistas: RespostaDeMedia[]): void {
  expect(
    vistas.length,
    "guarda: o browser não pediu `/media/` nenhuma vez. O cartão ou não tem " +
      "cartaz, ou o endereço não é o do contrato (6).",
  ).toBeGreaterThan(0);

  expect(
    vistas.filter((vista) => vista.estado === 200 && vista.tipo.startsWith("image/")).length,
    `guarda: nenhuma resposta de /media/ foi uma imagem. Vieram ${JSON.stringify(vistas)} — ` +
      "um 200 em `text/html` é o `index.html` do Vite, e quer dizer que a rota " +
      "do teste não condiz com o endereço que o componente pediu.",
  ).toBeGreaterThan(0);
}

/** O mesmo guarda, do outro lado: o 404 tem de ser um 404 nosso. */
function exigirCartazRecusado(vistas: RespostaDeMedia[]): void {
  expect(
    vistas.length,
    "guarda: o browser não pediu `/media/` nenhuma vez — não houve 404 nenhum a provar.",
  ).toBeGreaterThan(0);

  expect(
    vistas.filter((vista) => vista.estado !== 404),
    "alguma resposta de /media/ não foi 404. Se for um 200 em `text/html`, é o " +
      "`index.html` do Vite a fazer de cartaz: o teste estaria a ver a caixa sair " +
      "do cartão pela razão errada.",
  ).toEqual([]);
}

type LinhaLida = { texto: string; tamanho: number; familia: string };

/**
 * As peças do `<h3>` de um cartão, com o tamanho e a família de cada.
 *
 * R-02 (`docs/ecras/R-02.md` 3.6): o `<h3>` tem o bloco da data (`aria-hidden`,
 * com o dia e o mês) e a coluna do texto (o nome e a linha `grande · pequena`).
 * Devolve `null` quando falta alguma peça, e quem chama diz qual guarda caiu.
 */
function lerOCabecalhoDoCartao(
  cartao: Locator,
): Promise<{ dia: LinhaLida; mes: LinhaLida; nome: LinhaLida; data: LinhaLida } | null> {
  return cartao.evaluate((elemento) => {
    const titulo = elemento.querySelector("h3");
    const bloco = titulo?.children[0];
    const coluna = titulo?.children[1];
    const pecas = [
      bloco?.children[0],
      bloco?.children[1],
      coluna?.children[0],
      coluna?.children[1],
    ];
    if (bloco?.getAttribute("aria-hidden") !== "true") return null;
    const lidas = pecas.map((peca) => {
      if (peca === undefined) return null;
      const estilo = getComputedStyle(peca);
      return {
        texto: (peca.textContent ?? "").trim(),
        tamanho: Number.parseFloat(estilo.fontSize),
        familia: estilo.fontFamily,
      };
    });
    const [dia, mes, nome, data] = lidas;
    if (!dia || !mes || !nome || !data) return null;
    return { dia, mes, nome, data };
  });
}

/** O texto de cada cartão, numa linha só, para comparar frases inteiras. */
function lerOsCartoes(pagina: Page): Promise<string[]> {
  return cartoesDeEvento(pagina).evaluateAll((cartoes) =>
    cartoes.map((cartao) => (cartao.textContent ?? "").replace(/\s+/g, " ").trim()),
  );
}

/** Duas cores são a mesma? «Não consegui ler» nunca pode valer «sim». */
function aMesmaCor(bruta: string, alvo: Rgb): boolean {
  const lida = lerCor(bruta);
  if (lida === null) return false;
  return lida.vermelho === alvo.vermelho && lida.verde === alvo.verde && lida.azul === alvo.azul;
}

/**
 * Um token de cor, já lido e com o guarda de «não existe». Lê-se da raiz, ou
 * da secção dos eventos com `{ naSeccao: true }`: os papéis (`--cor-erro`,
 * `--cor-acao`…) mudam de valor com o âmbito, e desde o R-02 a secção vive
 * no invólucro creme do `App`, não no escuro do `:root`.
 */
async function corDoToken(
  pagina: Page,
  nome: string,
  { naSeccao = false }: { naSeccao?: boolean } = {},
): Promise<Rgb> {
  const bruto = naSeccao
    ? await seccaoDosEventos(pagina).evaluate(
        (seccao, chave) => getComputedStyle(seccao).getPropertyValue(chave).trim(),
        nome,
      )
    : await pagina.evaluate(
        (chave) => getComputedStyle(document.documentElement).getPropertyValue(chave).trim(),
        nome,
      );

  expect(
    bruto,
    `guarda: o token «${nome}» não existe. Um token em falta lê-se como uma string vazia, que não é uma cor.`,
  ).not.toBe("");

  const lida = lerCor(bruto);
  expect(lida, `guarda: não soube ler «${bruto}» como cor do token «${nome}»`).not.toBeNull();
  if (lida === null) throw new Error(`não soube ler o token «${nome}»`);

  return lida;
}

/**
 * R-02: a sonda do dourado. Planta dentro da secção dos eventos um `<span>`
 * com o fundo a `--cor-dourado-latao` e exige que a varredura `ler` o
 * reconheça; retira-o sempre, mesmo que a leitura falhe.
 *
 * Substitui o guarda que era o "WiFi" dourado, que no R-02 passou a
 * bordo-noite. Sem guarda, uma comparação de cores que deixasse de condizer
 * devolvia zero dourados e dava a secção por limpa: "não consegui comparar"
 * não pode valer "não encontrei" (regra 10). O `<span>` pinta-se por CSSOM,
 * que a CSP não bloqueia.
 */
async function provarQueReconheceODourado(
  pagina: Page,
  dourado: Rgb,
  ler: () => Promise<string[]>,
): Promise<void> {
  await seccaoDosEventos(pagina).evaluate((seccao) => {
    const sonda = document.createElement("span");
    sonda.id = "sonda-do-dourado";
    sonda.style.display = "block";
    sonda.style.width = "8px";
    sonda.style.height = "8px";
    sonda.style.background = "var(--cor-dourado-latao)";
    seccao.append(sonda);
  });
  try {
    const lidas = await ler();
    expect(
      lidas.some((cor) => aMesmaCor(cor, dourado)),
      "guarda: plantei um dourado na secção e a varredura não o reconheceu. Se não " +
        "reconheço o dourado onde ele está, não posso afirmar que não está nos eventos.",
    ).toBe(true);
  } finally {
    await pagina.evaluate(() => {
      document.getElementById("sonda-do-dourado")?.remove();
    });
  }
}

test.describe("onde a secção vive (2.1)", () => {
  test("o título dos eventos está abaixo do cartão de cima", async ({ page }) => {
    // P-01 (ADR 0025): a ementa saiu da inicial; o que está por cima dos
    // eventos é o cartão de cima (`.superficie-destaque`), e é com o fundo dele
    // que se mede, no mesmo sítio e com a mesma tolerância.
    //
    // Medido, e não pela ordem no DOM: um `order` do flexbox ou um
    // `position: absolute` punham a secção no sítio certo do HTML e no
    // sítio errado do ecrã.
    //
    // Deixa passar: os 64 px exactos entre as duas secções. Isso é a
    // captura `390-cartao-para-eventos.png`.
    await abrirComFixtura(page);

    const cartaoDeCima = cartaoDeCimaDaInicial(page);
    await expect(cartaoDeCima, "guarda: não encontrei o cartão de cima").toHaveCount(1);
    await cartaoDeCima.scrollIntoViewIfNeeded();
    const caixaDoCartao = await cartaoDeCima.boundingBox();
    const caixaDoTitulo = await tituloDosEventos(page).boundingBox();

    expect(caixaDoCartao, "não consegui medir o cartão de cima").not.toBeNull();
    expect(caixaDoTitulo, "não consegui medir o título dos eventos").not.toBeNull();
    if (caixaDoCartao === null || caixaDoTitulo === null) return;

    expect(caixaDoTitulo.y).toBeGreaterThanOrEqual(caixaDoCartao.y + caixaDoCartao.height - PIXEL);
  });

  test("a chegada dos eventos não mexe no cartão de cima (13)", async ({ page }) => {
    // P-01 (ADR 0025): o que está por cima dos eventos na inicial é o cartão de
    // cima, com o «Ver o menu»; a ementa só existe em `/menu`.
    //
    // Os eventos chegam **depois** do cartão, e a secção nasce abaixo dele.
    // Se nascesse acima, ou se empurrasse seja o que for, a página saltava
    // por baixo do polegar de quem está a ler — e o sintoma só existe com
    // as duas respostas a chegarem em tempos diferentes.
    await prenderORelogio(page);
    await fingirInfoFixo(page);
    await fingirEmentaFixa(page);
    await fingirOsEventos(page, () => ({ tipo: "eventos", corpo: TRES_EVENTOS, atrasoMs: 3000 }));
    await fingirOCartaz(page, { tipo: "chega" });
    await page.goto("/");

    const botao = page.locator("#ver-a-ementa");
    await expect(botao, "guarda: não encontrei o «Ver o menu»").toBeVisible();
    await page.mouse.wheel(0, 100);
    await page.waitForTimeout(300);

    const antes = await botao.boundingBox();
    const posicaoAntes = await page.evaluate(() => Math.round(window.scrollY));
    expect(
      posicaoAntes,
      "guarda: a página não deslizou, e «scrollY igual» seria 0 = 0",
    ).toBeGreaterThan(0);

    await expect(tituloDosEventos(page)).toBeAttached({ timeout: 10_000 });

    const depois = await botao.boundingBox();
    const posicaoDepois = await page.evaluate(() => Math.round(window.scrollY));

    expect(
      antes,
      "guarda: não consegui medir o «Ver o menu» antes de os eventos chegarem",
    ).not.toBeNull();
    expect(depois).not.toBeNull();
    if (antes === null || depois === null) return;

    expect(Math.abs(depois.y - antes.y), "o «Ver o menu» mexeu-se").toBeLessThanOrEqual(PIXEL);
    expect(posicaoDepois).toBe(posicaoAntes);
  });
});

test.describe("teclado (2.2)", () => {
  test("com cartões o `Tab` não pára na secção, e com erro pára uma vez", async ({ page }) => {
    // O critério da F3-03 continua de pé: seguir "Saltar para o conteúdo" e
    // tabular não põe ninguém dentro de um cartão de evento.
    //
    // Os dois lados medem-se na mesma corrida porque zero é o resultado de
    // "não acrescenta paragens" **e** de "o varrimento não andou".
    await abrirComFixtura(page, QUATRO_EVENTOS);

    const normal = await paragensDeTab(page);

    expect(
      normal.todas.length,
      "guarda: o Tab não chegou a controlo nenhum — não verifiquei nada",
    ).toBeGreaterThan(2);
    expect(
      normal.todas.some((paragem) => paragem.includes(TEXTOS_DO_WIFI.saltar)),
      `guarda: o varrimento devia passar por «${TEXTOS_DO_WIFI.saltar}». Parou em ` +
        `${JSON.stringify(normal.todas)}`,
    ).toBe(true);
    expect(normal.nosEventos, "a secção não acrescenta paragens ao caminho normal").toEqual([]);

    await fingirOsEventos(page, () => ({ tipo: "falha" }));
    await page.goto("/");
    await expect(botaoDeTentarOutraVez(page)).toBeVisible();

    const comErro = await paragensDeTab(page);

    expect(comErro.nosEventos, "no erro há exatamente uma paragem, e é o botão").toHaveLength(1);
    expect(comErro.nosEventos[0]).toContain(TEXTOS_DOS_EVENTOS.tentarOutraVez);
  });
});

test.describe("o cartaz, no browser (6.2, 6.3)", () => {
  test("a caixa tem lugar antes de a imagem chegar, e nada se mexe quando ela chega", async ({
    page,
  }) => {
    // É isto que a proporção fixa compra, e é invisível num teste de
    // unidade: sem caixa reservada, a página salta por baixo de quem está a
    // ler quando o primeiro byte do cartaz chega.
    //
    // Mede-se o **fundo do cartão** e não a caixa: uma caixa que exista com
    // zero de altura passa uma asserção sobre a sua presença e falha esta.
    await prenderORelogio(page);
    await fingirInfoFixo(page);
    await fingirEmentaFixa(page);
    await fingirEventosFixos(page, UM_EVENTO);
    await fingirOCartaz(page, { tipo: "chega", atrasoMs: 3000 });
    await page.goto("/");

    const cartao = cartoesDeEvento(page).first();
    await expect(cartao).toBeVisible();
    await cartao.scrollIntoViewIfNeeded();

    await expect(caixasDoCartaz(page), "a caixa tem de estar lá antes da imagem").toHaveCount(1);
    const antes = await cartao.boundingBox();

    const imagem = cartao.getByRole("img");
    await expect(imagem).toHaveJSProperty("complete", true, { timeout: 10_000 });

    const depois = await cartao.boundingBox();

    expect(antes, "não consegui medir o cartão antes de a imagem chegar").not.toBeNull();
    expect(depois).not.toBeNull();
    if (antes === null || depois === null) return;

    expect(
      Math.abs(depois.height - antes.height),
      "o cartão mudou de altura quando a imagem chegou: a caixa não tinha lugar reservado",
    ).toBeLessThanOrEqual(PIXEL);
  });

  test("a caixa é 3:2, medida", async ({ page }) => {
    // A proporção é um token (`--cartaz-proporcao`) e uma classe
    // (`aspect-cartaz`). Nenhuma das duas coisas prova que o browser a
    // aplicou: um `aspect-ratio` dentro de um contentor com altura fixa é
    // ignorado em silêncio.
    await abrirComFixtura(page);

    const caixa = await caixasDoCartaz(page).first().boundingBox();
    expect(caixa, "não consegui medir a caixa do cartaz").not.toBeNull();
    if (caixa === null) return;

    expect(
      caixa.width / caixa.height,
      `a caixa mediu ${caixa.width} × ${caixa.height}`,
    ).toBeCloseTo(3 / 2, 1);
  });

  test("com 404 em `/media/`, a caixa sai do cartão e ele fica mais baixo", async ({ page }) => {
    // Um 404 é um caso normal: a F2-08 importou nomes de ficheiro da base
    // de dados antiga e esses ficheiros podem nunca ter chegado ao
    // servidor. O 404 encaminha-se pela rota do Playwright — um teste que
    // dependesse de um ficheiro em falta a sério passava no dia em que
    // alguém o criasse.
    //
    // As duas asserções são precisas as duas: "a caixa desapareceu" sozinha
    // passaria num componente que nunca desenha caixa nenhuma.
    const servidas = observarOMedia(page);

    await prenderORelogio(page);
    await fingirInfoFixo(page);
    await fingirEmentaFixa(page);
    await fingirEventosFixos(page, UM_EVENTO);
    await fingirOCartaz(page, { tipo: "chega" });
    await abrirComEventos(page, UM_EVENTO);
    await expect(seccaoDosEventos(page).getByRole("img")).toHaveJSProperty("complete", true, {
      timeout: 10_000,
    });
    exigirCartazServido(servidas);

    const comImagem = await cartoesDeEvento(page).first().boundingBox();
    expect(comImagem, "guarda: não consegui medir o cartão com cartaz").not.toBeNull();

    // `unroute` e não uma segunda rota por cima: a ordem por que o
    // Playwright resolve duas rotas com o mesmo padrão é um detalhe dele, e
    // um teste que dependa dela falha no dia em que ele mude de ideias.
    servidas.length = 0;
    await page.unroute(ROTA_DO_CARTAZ);
    await fingirOCartaz(page, { tipo: "nao-existe" });
    await page.goto("/");
    await expect(cartoesDeEvento(page)).toHaveCount(1);
    // A caixa só sai do cartão depois de o `error` da imagem disparar, e isso
    // acontece de forma assíncrona, depois de o cartão já existir.
    // Sem esta espera o guarda corre antes do pedido e falha de forma
    // intermitente — passava na corrida completa e falhava isolado.
    await expect(caixasDoCartaz(page)).toHaveCount(0);
    exigirCartazRecusado(servidas);

    const semImagem = await cartoesDeEvento(page).first().boundingBox();
    expect(semImagem).not.toBeNull();
    if (comImagem === null || semImagem === null) return;

    await expect(
      caixasDoCartaz(page),
      "a caixa vazia era um buraco permanente no cartão (6.3)",
    ).toHaveCount(0);
    expect(
      semImagem.height,
      `com cartaz o cartão mediu ${comImagem.height} e sem cartaz ${semImagem.height}`,
    ).toBeLessThan(comImagem.height);
  });

  test("um cartão com cartaz e um sem, um por baixo do outro, não têm buracos", async ({
    page,
  }) => {
    // O par de 6.1. No browser porque o que se mede é a **altura**: em
    // jsdom os dois cartões medem zero e um buraco de 216 px passa.
    await abrirComFixtura(page, COM_E_SEM_CARTAZ);

    const comCartaz = await cartoesDeEvento(page).nth(0).boundingBox();
    const semCartaz = await cartoesDeEvento(page).nth(1).boundingBox();
    expect(comCartaz).not.toBeNull();
    expect(semCartaz).not.toBeNull();
    if (comCartaz === null || semCartaz === null) return;

    await expect(caixasDoCartaz(page), "só um dos dois tem caixa").toHaveCount(1);
    expect(
      semCartaz.y,
      "o segundo cartão tem de começar onde o primeiro acaba, sem espaço morto",
    ).toBeGreaterThan(comCartaz.y);
  });
});

test.describe("o relógio, no regresso à página (5.6)", () => {
  test("atravessar a meia-noite troca «Amanhã» por «Hoje»", async ({ page }) => {
    // O telemóvel vai para o bolso às 23:50 e volta às 00:10. Sem a
    // recontagem, a página aberta continua a dizer "Amanhã" sobre um
    // evento que é hoje — e esta é a metade do defeito do cache de 60 s
    // que vive do nosso lado.
    //
    // Deixa passar: o `setInterval` que 5.6 recusa. Um relógio a bater
    // passava este teste e gastava bateria a noite toda; quem o apanha é a
    // revisão de código.
    await prenderORelogio(page);
    await fingirInfoFixo(page);
    await fingirEmentaFixa(page);
    await fingirEventosFixos(page, resposta([EVENTO_DE_AMANHA]));
    await fingirOCartaz(page, { tipo: "chega" });
    await abrirComEventos(page, resposta([EVENTO_DE_AMANHA]));

    const cartao = cartoesDeEvento(page).first();
    await expect(cartao).toContainText(TEXTOS_DOS_EVENTOS.amanha);

    // 3 de novembro, 01:00 em Lisboa: o evento das 00:30 é de hoje e já
    // começou. O relógio anda **com a página escondida**, que é o caso
    // real — e é também o que prova que a recontagem é no regresso.
    await page.evaluate(() => {
      Object.defineProperty(document, "visibilityState", {
        configurable: true,
        get: () => "hidden",
      });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await page.clock.setSystemTime(new Date("2026-11-03T01:00:00Z"));
    await page.evaluate(() => {
      Object.defineProperty(document, "visibilityState", {
        configurable: true,
        get: () => "visible",
      });
      document.dispatchEvent(new Event("visibilitychange"));
    });

    await expect(cartao).toContainText(TEXTOS_DOS_EVENTOS.hoje);
    await expect(cartao, "e já começou, por isso não é «A partir das»").toContainText("Começou às");
    await expect(cartao).not.toContainText(TEXTOS_DOS_EVENTOS.amanha);
  });
});

test.describe("os estados, no ecrã (8, 13)", () => {
  /*
   * Até à F3-05 este teste dizia-se "sem eventos não há nada entre a
   * ementa e o fim da página", e media até ao fim do documento. Isso
   * deixou de ser verdade de propósito (correção do Tomás, 6 de novembro
   * de 2026): a galeria entrou a seguir aos eventos e **nunca** desaparece
   * (F3-05, secção 2.1), mesmo vazia — ao contrário da secção de eventos,
   * que some de vez quando não há nada marcado. Sem eventos, o que se
   * segue à ementa deixou de ser "nada" e passou a ser a galeria; o que
   * continua a valer, e é o que importa medir, é que a secção de eventos
   * não deixa um respiro a mais onde esteve — a galeria herda a mesma
   * folga de 64 px que já separava a ementa dos eventos.
   */
  test("sem eventos, a galeria segue-se ao cartão de cima sem um respiro a mais", async ({
    page,
  }) => {
    // P-01 (ADR 0025): a ementa saiu da inicial; o que precede a secção de
    // eventos (e, sem ela, a galeria) é o cartão de cima. Mesma medida e mesmo
    // limite de 96 px, contra o fundo dele.
    await prenderORelogio(page);
    await fingirInfoFixo(page);
    await fingirEmentaFixa(page);
    await fingirEventosFixos(page, SEM_EVENTOS);
    await fingirAGaleria(page);
    await page.goto("/");

    const ultimoCartao = cartaoDeCimaDaInicial(page);
    await expect(ultimoCartao, "guarda: não encontrei o cartão de cima").toBeVisible();
    await ultimoCartao.scrollIntoViewIfNeeded();

    await expect(seccaoDosEventos(page)).toHaveCount(0);
    await expect(tituloDosEventos(page)).toHaveCount(0);

    const tituloDaGaleria = page.getByRole("heading", { name: TEXTOS_DA_GALERIA.titulo });
    await expect(
      tituloDaGaleria,
      "sem a secção de eventos, a galeria é o que se segue ao cartão de cima — e nunca desaparece",
    ).toBeVisible();

    const caixaDoCartao = await ultimoCartao.boundingBox();
    const caixaDaGaleria = await tituloDaGaleria.boundingBox();
    expect(caixaDoCartao, "guarda: não consegui medir o cartão de cima").not.toBeNull();
    expect(caixaDaGaleria, "guarda: não consegui medir o título da galeria").not.toBeNull();
    if (caixaDoCartao === null || caixaDaGaleria === null) return;

    expect(
      caixaDaGaleria.y - (caixaDoCartao.y + caixaDoCartao.height),
      "sobrou altura entre o cartão de cima e a galeria: a secção de eventos sumiu mas deixou um " +
        "respiro a mais onde esteve",
    ).toBeLessThan(96);
  });

  test("com o pedido falhado a secção aparece, com título e com saída", async ({ page }) => {
    // A prova visual da regra 10, e a mesma afirmação que o teste de
    // unidade faz — repetida aqui porque o que a revisão vai ver é isto:
    // o ecrã, com as duas coisas visíveis ao mesmo tempo.
    await prenderORelogio(page);
    await fingirInfoFixo(page);
    await fingirEmentaFixa(page);
    await fingirOsEventos(page, () => ({ tipo: "falha" }));
    await page.goto("/");

    await expect(tituloDosEventos(page)).toBeVisible();
    await expect(page.getByText(TEXTOS_DOS_EVENTOS.erroTitulo)).toBeVisible();
    await expect(page.getByText(TEXTOS_DOS_EVENTOS.erroSemResposta)).toBeVisible();
    await expect(botaoDeTentarOutraVez(page)).toBeVisible();
  });

  test("«Tentar outra vez» pede outra vez, e os cartões aparecem", async ({ page }) => {
    // O caminho inteiro, de ponta a ponta: falha, botão, resposta boa,
    // cartões. Nenhum teste de unidade vê esta ligação.
    await prenderORelogio(page);
    await fingirInfoFixo(page);
    await fingirEmentaFixa(page);
    await fingirOCartaz(page, { tipo: "chega" });

    let aFalhar = true;
    const contador = await fingirOsEventos(page, () =>
      aFalhar ? { tipo: "falha" } : { tipo: "eventos", corpo: TRES_EVENTOS },
    );

    await page.goto("/");
    await expect(botaoDeTentarOutraVez(page)).toBeVisible();

    const pedidosAteAqui = contador.total;
    aFalhar = false;
    await botaoDeTentarOutraVez(page).click();

    await expect(cartoesDeEvento(page)).toHaveCount(3);
    expect(
      contador.total,
      "o botão tem de fazer um pedido novo. O total não se compara com um número " +
        "escrito à mão: em desenvolvimento o `StrictMode` monta duas vezes",
    ).toBeGreaterThan(pedidosAteAqui);
  });

  test("o botão tem 44 px de alvo (13)", async ({ page }) => {
    await prenderORelogio(page);
    await fingirInfoFixo(page);
    await fingirEmentaFixa(page);
    await fingirOsEventos(page, () => ({ tipo: "falha" }));
    await page.goto("/");

    const caixa = await botaoDeTentarOutraVez(page).boundingBox();
    expect(caixa, "não consegui medir o botão").not.toBeNull();
    if (caixa === null) return;

    expect(caixa.height).toBeGreaterThanOrEqual(44 - PIXEL);
    expect(caixa.width).toBeGreaterThanOrEqual(44 - PIXEL);
  });
});

test.describe("calma (13)", () => {
  test("nada se mexe ao passar o rato por cima de um cartão", async ({ page }) => {
    // Um cartão que reage ao rato promete que há alguma coisa para
    // carregar lá dentro, e não há. Compara-se a imagem do cartão antes e
    // depois: uma mudança de fundo, um contorno novo ou uma subida de
    // 2 px dão buffers diferentes, e nenhuma delas se apanha medindo a
    // caixa.
    await abrirComFixtura(page);
    // R-05: os cantos redondos do cartão e a margem da captura deixam ver o vídeo, que
    // se mexe sozinho. Para comparar só o efeito do rato, fixa-se o fundo.
    await page.addStyleTag({ content: ".fundo-video, .fundo-video-veu { display: none; }" });

    const cartao = cartoesDeEvento(page).first();
    await cartao.scrollIntoViewIfNeeded();
    await page.mouse.move(0, 0);
    await page.waitForTimeout(200);
    const antes = await cartao.screenshot();

    await cartao.hover();
    await page.waitForTimeout(300);
    const depois = await cartao.screenshot();

    expect(
      Buffer.compare(antes, depois),
      "o cartão mudou de aspeto com o rato por cima (13: nada se mexe ao passar o rato)",
    ).toBe(0);
  });

  test("na inicial não há barra de chips, nem no fundo da página", async ({ page }) => {
    // P-01 (ADR 0025): este teste fixava a premissa da F3-02 sobre o `noFundo`
    // (2.3): com os eventos por baixo da ementa, o fim da página deixava de ser
    // o fim da ementa e a barra, `sticky` dentro da secção dela, já não estava
    // no ecrã. A ementa e os eventos já nunca estão na mesma página; o facto
    // que o substitui é mais forte: na inicial **não há** barra de chips
    // (a ementa só existe em `/menu`). Guarda (regra 10): os eventos
    // desenharam-se, por isso «zero chips» é «a ementa não está aqui» e não
    // «a página não carregou».
    await abrirComFixtura(page, QUATRO_EVENTOS);
    await expect(
      cartoesDeEvento(page),
      "guarda: os eventos tinham de estar desenhados",
    ).not.toHaveCount(0);

    await page.evaluate(() => {
      // `behavior: "instant"`: ver o `apoio/ementa.ts` (o relógio preso congela o suave).
      window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" });
    });
    await page.waitForTimeout(400);

    await expect(page.locator(SELETOR_DOS_CHIPS), "na inicial não há chips").toHaveCount(0);
    await expect(
      page.locator(SELETOR_DOS_CARTOES),
      "na inicial não há cartões da ementa",
    ).toHaveCount(0);
  });
});

test.describe("1024 px (10)", () => {
  test.use({ viewport: { width: 1024, height: 768 }, isMobile: false, hasTouch: false });

  test("a coluna continua nos 640, centrada, e os cartões não vão a duas", async ({ page }) => {
    // São no máximo três e a leitura é de cima para baixo, pela data. Duas
    // colunas partiam a ordem — e com três cartões sobrava sempre um
    // sozinho na segunda linha.
    await abrirComFixtura(page);

    const caixas = await cartoesDeEvento(page).evaluateAll((cartoes) =>
      cartoes
        .map((cartao) => cartao.getBoundingClientRect())
        .map((caixa) => ({
          x: caixa.x,
          y: caixa.y,
          largura: caixa.width,
        })),
    );

    expect(caixas.length, "guarda: tem de haver três cartões para se olhar para eles").toBe(3);
    expect(new Set(caixas.map((caixa) => Math.round(caixa.x))).size, "todos na mesma coluna").toBe(
      1,
    );
    expect(new Set(caixas.map((caixa) => Math.round(caixa.y))).size, "e um por linha").toBe(3);

    // A coluna mede-se contra o **token** e não contra um 640 escrito à
    // mão: a ementa e os eventos têm de assentar na mesma coluna, e se
    // `--coluna-publica` mudar tem de mudar num sítio só (3).
    const coluna = await page.evaluate(() => {
      const bruto = getComputedStyle(document.documentElement)
        .getPropertyValue("--coluna-publica")
        .trim();
      if (bruto === "") return null;
      const regua = document.createElement("div");
      regua.style.width = bruto;
      regua.style.position = "absolute";
      document.body.append(regua);
      const largura = regua.getBoundingClientRect().width;
      regua.remove();
      return largura;
    });
    expect(coluna, "guarda: o token `--coluna-publica` não existe").not.toBeNull();

    const lista = await caixaDe(seccaoDosEventos(page).getByRole("list"), "a lista dos eventos");
    expect(
      Math.abs(lista.width - (coluna ?? 0)),
      `a lista mediu ${String(Math.round(lista.width))} px e a coluna pública ` +
        `${String(coluna)} px`,
    ).toBeLessThanOrEqual(PIXEL);

    // E a caixa do cartaz passa a 576 × 384 (10): 640 menos os dois `px-4` da
    // lista e os dois `p-4` do cartão. R-02: o cartão papel (`Cartao`) só tem a
    // aresta de baixo, por isso já não há o fio de 1 px de cada lado (era 574).
    const cartaz = await caixaDe(caixasDoCartaz(page).first(), "a caixa do cartaz a 1024 px");
    expect(Math.round(cartaz.width), "a 1024 px o interior do cartão são 576 (10)").toBe(576);
    expect(Math.round(cartaz.height), "576 a 3:2 são 384 (10)").toBe(384);
  });
});

test.describe("Q-03: o axe nos ecrãs desta tarefa", () => {
  test("a secção pronta, com três cartões", async ({ page }) => {
    await abrirComFixtura(page);
    await semViolacoesGraves(page, "eventos prontos");
  });

  test("a secção em erro", async ({ page }) => {
    // O axe deixa passar quase tudo o que esta tarefa decide — mas o
    // contraste do título a `--cor-erro` e o nome acessível do botão são
    // dele, e são os dois que mudam neste ecrã.
    await prenderORelogio(page);
    await fingirInfoFixo(page);
    await fingirEmentaFixa(page);
    await fingirOsEventos(page, () => ({ tipo: "falha" }));
    await page.goto("/");
    await expect(botaoDeTentarOutraVez(page)).toBeVisible();

    await semViolacoesGraves(page, "eventos em erro");
  });
});

test.describe("as cinco formas da data, desenhadas (5.2)", () => {
  /**
   * Hoje por começar, hoje já começado e amanhã, no mesmo ecrã.
   *
   * **Prova:** que as formas de 5.2 chegam ao ecrã, e não só ao valor de
   * retorno da função pura. O que se compara constrói-se com os ajudantes
   * da tabela de 9 (`comecouAs`, `aPartirDas`) — nenhuma destas frases está
   * escrita à mão aqui, porque uma frase escrita à mão neste ficheiro é uma
   * terceira cópia a divergir das outras duas.
   *
   * **O que deixa passar:** as fronteiras. O segundo exacto em que
   * "A partir das" vira "Começou às", os dois lados do `d = 7` e os dois
   * dias de mudança de hora provam-se em
   * `src/lib/formato/data-do-evento.test.ts`, com relógio fixo e sem
   * browser. Aqui prova-se que o resultado foi **desenhado**, e desenhado
   * na linha certa do cartão.
   */
  test("«Hoje», «Começou às 00:30» e «Amanhã»", async ({ page }) => {
    const hojeEAmanha = resposta([EVENTO_DE_HOJE_JA_COMECADO, EVENTO_DE_HOJE, EVENTO_DE_AMANHA]);
    await abrirComFixtura(page, hojeEAmanha);

    const cartoes = await lerOsCartoes(page);
    expect(cartoes, "guarda: a fixtura tem três eventos e nenhum deles é cortado").toHaveLength(3);

    expect(cartoes[0]).toContain(TEXTOS_DOS_EVENTOS.hoje);
    expect(
      cartoes[0],
      "um evento que já começou não se lê como coisa por acontecer (5.3)",
    ).toContain(comecouAs("00:30"));

    expect(cartoes[1]).toContain(TEXTOS_DOS_EVENTOS.hoje);
    expect(cartoes[1]).toContain(aPartirDas("22:00"));
    expect(cartoes[1], "o que ainda não começou não pode dizer que começou").not.toContain(
      comecouAs("22:00"),
    );

    expect(cartoes[2]).toContain(TEXTOS_DOS_EVENTOS.amanha);
    expect(cartoes[2]).toContain(aPartirDas("00:30"));
  });

  /**
   * O nome do dia, a data por extenso e o dia da semana recuperado em baixo.
   *
   * **Prova:** as três formas distantes, e a regra que as atravessa — a
   * linha de baixo recupera o dia da semana **exactamente** quando a de
   * cima o perde (5.2). Daí as duas asserções negativas: o cartão a três
   * dias não pode trazer a data por extenso, e não pode trazer o dia da
   * semana duas vezes.
   *
   * **O que deixa passar:** o ano. A sexta forma (`1 de janeiro de 2027`)
   * é a do quarto evento da fixtura, que é precisamente o que o corte dos
   * três deixa de fora — está em 12.1 e em 12.2, onde se consegue mostrar
   * sozinha.
   */
  test("«Quinta-feira», «19 de novembro» e «Quinta-feira, a partir das 22:00»", async ({
    page,
  }) => {
    await abrirComFixtura(page, TRES_EVENTOS);

    const cartoes = await lerOsCartoes(page);
    expect(cartoes, "guarda: três cartões").toHaveLength(3);

    const quinta = comMaiuscula(DIAS_ESPERADOS[4]);

    expect(cartoes[0], "a 3 dias, o nome do dia sozinho").toContain(quinta);
    expect(cartoes[0]).toContain(aPartirDas("22:00"));
    expect(
      cartoes[0],
      "dentro dos 7 dias o nome do dia chega: a data por extenso é ruído",
    ).not.toContain(` de ${MESES_ESPERADOS[10]}`);

    expect(cartoes[1], "a 17 dias, a data por extenso e sem ano").toContain(
      dataPorExtenso(19, MESES_ESPERADOS[10]),
    );
    expect(cartoes[1], "e a linha de baixo recupera o dia da semana (5.2)").toContain(
      diaEHora(DIAS_ESPERADOS[4], "22:00"),
    );

    expect(cartoes[2]).toContain(dataPorExtenso(17, MESES_ESPERADOS[11]));
    expect(cartoes[2]).toContain(diaEHora(DIAS_ESPERADOS[4], "22:00"));
  });

  /**
   * **Prova:** dois cartões nunca mostram a mesma data grande (13).
   *
   * A fixtura é o caso real do bar: a mesma noite de samba em três datas,
   * com o **mesmo título** nos três cartões (7.3). Se a data grande se
   * repetisse, os três cartões passavam a ser indistinguíveis — e o olho
   * procura a diferença exactamente onde ela deixou de estar.
   *
   * **O que deixa passar:** se a data está **certa**. Três datas erradas e
   * diferentes passam aqui; quem as lê palavra a palavra é o teste de
   * cima.
   */
  test("três cartões com o mesmo nome trazem três datas grandes diferentes", async ({ page }) => {
    await abrirComFixtura(page, TRES_EVENTOS);

    const quantos = await cartoesDeEvento(page).count();
    expect(quantos, "guarda: sem cartões não há datas para comparar").toBe(3);

    // R-02: a data grande é o início da linha `grande · pequena` da coluna do
    // texto, e já não o primeiro filho do `<h3>` (que é o bloco da data).
    const grandes: string[] = [];
    for (let indice = 0; indice < quantos; indice += 1) {
      const pecas = await lerOCabecalhoDoCartao(cartoesDeEvento(page).nth(indice));
      expect(
        pecas,
        `guarda: o <h3> do cartão ${String(indice)} não tem o bloco e a coluna (3.6)`,
      ).not.toBeNull();
      const grande = pecas?.data.texto.split(" · ")[0];
      expect(grande, `guarda: a linha da data do cartão ${String(indice)} está vazia`).toBeTruthy();
      grandes.push(grande ?? "");
    }

    expect(
      new Set(grandes).size,
      `as datas grandes foram ${JSON.stringify(grandes)} — duas iguais tornam dois ` +
        "cartões da mesma noite indistinguíveis (7.3)",
    ).toBe(grandes.length);
  });

  /**
   * **Prova:** a escada tipográfica do cartão, no browser e em píxeis.
   *
   * R-02 (`docs/ecras/R-02.md` 3.6): a coisa grande do cartão passa a ser o
   * dia, no bloco da data, em Bricolage (`font-preco text-seccao`); o nome é
   * texto em DM Sans, maior do que a linha `grande · pequena`. O nome **não**
   * é Bricolage: dois títulos na mesma letra lado a lado competem (4.2).
   *
   * E o nome acessível do `<h3>` é "nome, data, hora", sem o bloco nem o
   * separador, que são `aria-hidden`: quem salta de cabeçalho em cabeçalho
   * ouve o nome primeiro, como na maqueta, e a data por extenso a seguir.
   *
   * **O que deixa passar:** os números exactos da escala (21, 16 e 14 px),
   * que têm o seu teste, e os contrastes, que se medem nas capturas.
   */
  test("o dia do bloco é Bricolage, o nome é DM Sans, e o `<h3>` diz nome, data e hora", async ({
    page,
  }) => {
    await abrirComFixtura(page, TRES_EVENTOS);

    const primeiro = cartoesDeEvento(page).first();
    const pecas = await lerOCabecalhoDoCartao(primeiro);
    expect(
      pecas,
      "guarda: o <h3> do primeiro cartão não tem o bloco e a coluna (3.6)",
    ).not.toBeNull();
    if (pecas === null) return;
    const { dia, mes, nome, data } = pecas;

    const quinta = comMaiuscula(DIAS_ESPERADOS[4]);
    expect(dia.texto, "o samba é a 5 de novembro, sem zero à esquerda").toBe("5");
    expect(mes.texto).toBe("nov");
    expect(nome.texto).toBe(SAMBA_A_TRES_DIAS.titulo);
    expect(data.texto).toBe(`${quinta} · ${aPartirDas("22:00")}`);

    await expect(primeiro.getByRole("heading", { level: 3 })).toHaveAccessibleName(
      `${SAMBA_A_TRES_DIAS.titulo} ${quinta} ${aPartirDas("22:00")}`,
    );

    expect(
      dia.familia,
      `o dia do bloco saiu em «${dia.familia}»: é número de destaque e tem de ser a Bricolage Grotesque`,
    ).toMatch(/bricolage/i);
    expect(
      nome.familia,
      `o nome saiu em «${nome.familia}»: é texto e tem de ser a DM Sans, não uma letra de sistema`,
    ).toMatch(/DM Sans/i);
    expect(nome.familia, "duas Bricolages no mesmo cabeçalho competem (4.2)").not.toMatch(
      /bricolage/i,
    );

    expect(
      dia.tamanho,
      `o dia mediu ${String(dia.tamanho)} px e o nome ${String(nome.tamanho)} px: o dia é a ` +
        "coisa maior do cartão",
    ).toBeGreaterThan(nome.tamanho);
    expect(nome.tamanho, "o nome é maior do que a linha da data e da hora").toBeGreaterThan(
      data.tamanho,
    );
  });
});

test.describe("o cartaz: o que se serve e o que se lê (6.2, 6.4)", () => {
  /**
   * **Prova:** a caixa de 326 × 217, a imagem a preenchê-la, e o `alt`.
   *
   * R-02: era 324 × 216. O cartão papel (`Cartao`) só tem a aresta de baixo,
   * e os dois fios laterais de 1 px do painel antigo voltaram ao interior.
   *
   * O `alt` é o **título do evento** e não "Cartaz de …": "cartaz" nomeia o
   * objeto em vez de nomear a coisa, e quem o ouve fica a saber que há uma
   * imagem e continua sem saber de quê (6.4).
   *
   * Os números medem-se com o guarda do `/media/` ligado. Em
   * desenvolvimento quem serve essa pasta é um middleware do
   * `vite.config.ts`, e quando ele recusa um ficheiro o Vite **não**
   * devolve 404: devolve o `index.html` com 200. Sem olhar para o tipo de
   * conteúdo, este teste media uma caixa com uma página de HTML lá dentro e
   * dava-a por boa.
   *
   * **O que deixa passar:** o que o `cover` corta de um cartaz a sério. A
   * caixa é 3:2 porque os cartazes do bar são **horizontais** — o Tomás
   * respondeu-o a 2026-11-02 e é o que `--cartaz-proporcao` cita —, por
   * isso o corte é de margem e pouco mais; quanto exactamente, mede-se numa
   * captura com um cartaz do bar à frente, e não aqui.
   */
  test("o `alt` é o título do evento, e a caixa mede 326 × 217 a 390 px", async ({ page }) => {
    const servidas = observarOMedia(page);
    await abrirComFixtura(page, UM_EVENTO);

    const imagem = seccaoDosEventos(page).getByRole("img");
    await expect(imagem, "o evento da fixtura tem cartaz").toHaveCount(1);
    await expect(imagem).toHaveJSProperty("complete", true, { timeout: 10_000 });
    exigirCartazServido(servidas);

    await expect(
      imagem,
      "o `alt` nomeia a coisa e não o objeto: é o título do evento (6.4)",
    ).toHaveAttribute("alt", SAMBA_A_TRES_DIAS.titulo);
    // Mudado na F3-07 (Q-01), decisão do Tomás de 2026-12-09: o cartaz do
    // primeiro evento é o LCP da inicial, e carrega logo e à frente. Os dos
    // outros eventos continuam `lazy` (`Eventos.test.tsx`).
    await expect(imagem, "o cartaz do 1.º evento não espera pelo scroll").not.toHaveAttribute(
      "loading",
      "lazy",
    );
    await expect(imagem).toHaveAttribute("fetchpriority", "high");

    const caixa = await caixaDe(caixasDoCartaz(page).first(), "a caixa do cartaz");
    // R-02: 390 menos os dois `px-4` da lista e os dois `p-4` do cartão papel.
    expect(Math.round(caixa.width), "a 390 px o interior do cartão são 326 (10)").toBe(326);
    expect(Math.round(caixa.height), "326 px a 3:2 são 217 (6.2)").toBe(217);

    /*
     * **A imagem mede dois píxeis menos do que a caixa, em cada eixo** — e
     * isso é a medida certa, não uma folga.
     *
     * Os 326 × 217 são a **caixa**, que é o que a `aspect-ratio` mede
     * (`border-box`). A caixa tem o fio de 1 px de cada lado, por isso o
     * `<img>` lá dentro fica em 324 × 215 e a proporção dele não é exatamente
     * 1,5. Escrito com a subtração à vista para a próxima correção não ser
     * outra vez de dois píxeis: quem mudar a espessura do fio vê aqui o
     * número que tem de mudar.
     */
    const FIO = 1;
    const dentro = await caixaDe(imagem, "a imagem dentro da caixa");
    expect(
      Math.abs(dentro.width - (caixa.width - 2 * FIO)),
      `a imagem mediu ${String(Math.round(dentro.width))} px dentro de uma caixa de ` +
        `${String(Math.round(caixa.width))}: tem de preencher o interior todo (\`cover\`, 6.2)`,
    ).toBeLessThanOrEqual(PIXEL);
    expect(
      Math.abs(dentro.height - (caixa.height - 2 * FIO)),
      `a imagem mediu ${String(Math.round(dentro.height))} px de altura dentro de uma ` +
        `caixa de ${String(Math.round(caixa.height))}`,
    ).toBeLessThanOrEqual(PIXEL);
  });
});

test.describe("a linha dos excedentes (7.2)", () => {
  /**
   * **Prova:** a linha aparece **só** quando a resposta traz mais de três.
   *
   * As duas metades na mesma corrida, e é essa a razão de ser do teste: uma
   * linha que apareça sempre passa na metade de cima e mente com exactamente
   * três cartões; uma linha que nunca apareça passa na de baixo e esconde
   * que o site cortou alguma coisa que acabou de receber.
   *
   * Afirma-se também que a frase **não é uma ligação nem um botão**: não há
   * ecrã público de eventos neste projeto e não há para onde mandar
   * ninguém (7.2). É a mesma asserção que mantém a secção com zero paragens
   * de `Tab` no caminho normal (2.2).
   *
   * **O que deixa passar:** quantos eventos ficaram de fora. A frase não
   * conta — de propósito — e por isso não há aqui número nenhum para
   * comparar.
   */
  test("com três não aparece; com quatro aparece, por baixo da lista", async ({ page }) => {
    await abrirComFixtura(page, TRES_EVENTOS);

    await expect(cartoesDeEvento(page), "guarda: exactamente três cartões").toHaveCount(3);
    await expect(
      seccaoDosEventos(page).getByText(TEXTOS_DOS_EVENTOS.maisEventos),
      "com exactamente três não há nada a mais para anunciar (7.2)",
    ).toHaveCount(0);

    await page.unroute(ROTA_DOS_EVENTOS);
    await fingirEventosFixos(page, QUATRO_EVENTOS);
    await page.goto("/");

    await expect(cartoesDeEvento(page), "o corte é nos três mais próximos (7.1)").toHaveCount(3);

    const linha = seccaoDosEventos(page).getByText(TEXTOS_DOS_EVENTOS.maisEventos);
    await expect(linha, "com quatro, quem lê fica a saber que há mais (13)").toBeVisible();

    const medidaDaLinha = await caixaDe(linha, "a linha dos excedentes");
    const ultimoCartao = await caixaDe(cartoesDeEvento(page).last(), "o último cartão");
    expect(
      medidaDaLinha.y,
      "a linha vem por baixo da lista, não no meio dela (3)",
    ).toBeGreaterThanOrEqual(ultimoCartao.y + ultimoCartao.height - PIXEL);

    await expect(
      seccaoDosEventos(page).getByRole("link"),
      "não é uma ligação: não há ecrã público de eventos para onde mandar ninguém (7.2)",
    ).toHaveCount(0);
    await expect(
      seccaoDosEventos(page).getByRole("button"),
      "e não é um botão. Nada nesta secção é tocável no caminho normal (1, ponto 4)",
    ).toHaveCount(0);
  });
});

test.describe("o tom do erro e o dourado (8.2, 13)", () => {
  /**
   * **Prova:** o erro está pintado com `--cor-erro`, e **nenhuma** cor
   * desta secção é o dourado.
   *
   * São as duas metades de uma decisão só. O `EstadoVazio` em `tom="erro"`
   * distingue-se do neutro por uma coisa: o título a `--cor-erro`. E o
   * "Tentar outra vez" é **secundário** porque esta não é a ação principal
   * de ecrã nenhum (F3-03, 6.1). R-02: o "WiFi" já não é dourado, mas a
   * regra fica — um principal aqui punha dois primeiros lugares à vista.
   *
   * O guarda vem antes, e sem ele o segundo bloco não prova nada: se a
   * comparação deixasse de reconhecer o dourado, "não há dourado nos
   * eventos" era verdade por uma razão que não tem nada a ver com esta
   * secção. R-02: o guarda era o "WiFi" dourado; passou a bordo-noite, e o
   * guarda é agora uma sonda plantada na secção.
   *
   * **O que deixa passar:** o anel de foco, que é dourado e é o único que
   * aqui pode ser (13) — não entra na varredura porque esta não lê
   * `outline`, e porque nada está focado quando ela corre.
   */
  test("o erro é `--cor-erro` e não há dourado nos eventos", async ({ page }) => {
    await prenderORelogio(page);
    await fingirInfoFixo(page);
    await fingirEmentaFixa(page);
    await fingirOsEventos(page, () => ({ tipo: "falha" }));
    await page.goto("/");
    await expect(botaoDeTentarOutraVez(page)).toBeVisible();

    // R-02: o papel lê-se no âmbito da secção, que é o creme do invólucro; o
    // `--cor-erro` da raiz é o do escuro e já não é o que pinta aqui.
    const corDeErro = await corDoToken(page, "--cor-erro", { naSeccao: true });
    // R-02: o dourado lê-se do seu próprio token. O `--cor-acao` só é dourado
    // nos âmbitos escuros; dentro do invólucro creme é bordo-noite.
    const dourado = await corDoToken(page, "--cor-dourado-latao");

    const noTitulo = await seccaoDosEventos(page)
      .getByText(TEXTOS_DOS_EVENTOS.erroTitulo)
      .evaluate((elemento) => getComputedStyle(elemento).color);
    expect(
      aMesmaCor(noTitulo, corDeErro),
      `o título do erro ficou pintado a «${noTitulo}», e não a «--cor-erro». Sem o ` +
        "tom de erro, «não há eventos» e «não consegui perguntar» voltam a " +
        "desenhar-se igual (8.2).",
    ).toBe(true);

    const lerAsCores = () =>
      seccaoDosEventos(page)
        .locator("*")
        .evaluateAll((elementos) =>
          elementos.flatMap((elemento) => {
            const estilo = getComputedStyle(elemento);
            const lidas = [estilo.color, estilo.backgroundColor];
            for (const lado of ["top", "right", "bottom", "left"]) {
              const largura = Number.parseFloat(estilo.getPropertyValue(`border-${lado}-width`));
              // Só as arestas que existem: um `border-style: none` continua a
              // ter uma cor computada, e contá-la era acusar uma peça que
              // ninguém vê.
              if (Number.isFinite(largura) && largura > 0) {
                lidas.push(estilo.getPropertyValue(`border-${lado}-color`));
              }
            }
            return lidas;
          }),
        );

    await provarQueReconheceODourado(page, dourado, lerAsCores);
    const cores = await lerAsCores();

    expect(
      cores.length,
      "guarda: não li cor nenhuma dentro da secção dos eventos — a varredura não " +
        "andou, e «não encontrei dourado» não pode querer dizer «não procurei»",
    ).toBeGreaterThan(0);
    expect(
      cores.filter((cor) => aMesmaCor(cor, dourado)),
      "nos eventos o único dourado que pode haver é o anel de foco (13)",
    ).toEqual([]);
  });
});

/**
 * Os dias e os meses em inglês, que é o que um ICU reduzido escreve.
 *
 * Escritos aqui e não derivados do `Intl`: derivá-los do `Intl` do Node era
 * pedir a lista a quem a tem completa, e o defeito que isto procura é
 * precisamente o de um aparelho que a tem a meio.
 */
const EM_INGLES = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

test.describe("a tabela dos dias e dos meses é nossa (5.4)", () => {
  test("nenhuma data aparece em inglês, e a secção foi mesmo lida", async ({ page }) => {
    // **O defeito que nem o CI nem o `textos-pt-pt.test.ts` apanham**: um
    // aparelho com ICU reduzido devolve "Thursday" no meio de uma página em
    // português, e a palavra inglesa não está escrita em ficheiro nenhum
    // nosso (5.4). O Node e o Chromium do CI têm ICU completo, por isso o
    // que este teste prende é o **mecanismo**: a tabela tem de ser nossa.
    //
    // O guarda é a outra metade: se a secção estivesse vazia, "não há
    // inglês" era verdade e não queria dizer nada.
    await abrirComFixtura(page, TRES_EVENTOS);

    const texto = (await seccaoDosEventos(page).textContent()) ?? "";

    const portuguesas = [...DIAS_ESPERADOS, ...MESES_ESPERADOS].filter((palavra) =>
      texto.toLowerCase().includes(palavra),
    );
    expect(
      portuguesas.length,
      "guarda: não encontrei um único nome de dia ou de mês em português na secção. " +
        "Sem isso, «não encontrei inglês» é uma frase sobre um ecrã vazio.",
    ).toBeGreaterThan(0);

    expect(
      EM_INGLES.filter((palavra) => texto.includes(palavra)),
      "há nomes de dia ou de mês em inglês no ecrã: a tabela de 5.4 não está a ser " +
        "usada, e o browser está a formatar a data por conta própria",
    ).toEqual([]);
  });
});

test.describe("cor: o cartão não é creme e o dourado está gasto (4.1, 13)", () => {
  test("nada na secção é dourado nem creme, e a medição sabe reconhecer os dois", async ({
    page,
  }) => {
    // Dois critérios de 13 numa corrida, porque partilham a medição:
    //
    //  - "a ementa continua a ser o objeto mais forte da página": os
    //    cartões de evento não são creme, senão competem com a carta (4.1);
    //  - "o único dourado desta secção é o anel de foco" (13).
    //
    // **O guarda é uma sonda dourada plantada na secção** (R-02: era o botão
    // do WiFi, que deixou de ser dourado). Sem ele, uma comparação de cores
    // que deixasse de condizer — um `rgb()` que virasse `color(srgb …)`, um
    // token renomeado — devolvia zero ocorrências de dourado e passava a
    // dizer que a secção está limpa. "Não consegui comparar" não pode valer
    // "não encontrei".
    await abrirComFixtura(page, TRES_EVENTOS);

    // R-02: o dourado lê-se do seu próprio token; o `--cor-acao` dentro do
    // invólucro creme é bordo-noite.
    const dourado = await corDoToken(page, "--cor-dourado-latao");
    const creme = await corDoToken(page, "--cor-creme-papel");

    const lerAsPintadas = () =>
      seccaoDosEventos(page).evaluate((seccao) =>
        [seccao, ...seccao.querySelectorAll("*")].map((elemento) => {
          const estilo = getComputedStyle(elemento);
          return {
            marca: `${elemento.tagName.toLowerCase()}.${elemento.getAttribute("class") ?? ""}`,
            fundo: estilo.backgroundColor,
            texto: estilo.color,
            fio: estilo.borderTopColor,
          };
        }),
      );

    await provarQueReconheceODourado(page, dourado, async () =>
      (await lerAsPintadas()).flatMap((pintado) => [pintado.fundo, pintado.texto, pintado.fio]),
    );
    const pintados = await lerAsPintadas();

    expect(pintados.length, "guarda: a secção não tinha elementos para medir").toBeGreaterThan(3);

    expect(
      pintados
        .filter(
          (pintado) =>
            aMesmaCor(pintado.fundo, dourado) ||
            aMesmaCor(pintado.texto, dourado) ||
            aMesmaCor(pintado.fio, dourado),
        )
        .map((pintado) => pintado.marca),
      "o dourado desta secção é só o anel de foco, que é `outline` e não entra aqui. " +
        "Um fio dourado, uma data dourada ou um botão principal são a ação principal " +
        "de um ecrã a ser prometida onde não há ação nenhuma (13)",
    ).toEqual([]);

    expect(
      pintados.filter((pintado) => aMesmaCor(pintado.fundo, creme)).map((pintado) => pintado.marca),
      "nenhum cartão de evento é creme: o creme é da carta, e dois objetos creme na " +
        "mesma página são dois objetos a disputar a mesma atenção (4.1)",
    ).toEqual([]);
  });
});
