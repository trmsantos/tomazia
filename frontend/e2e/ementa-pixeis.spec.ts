import { expect, test } from "@playwright/test";

import { comporPorCima } from "./apoio/contraste-do-anel";
import type { Rgb } from "./apoio/contraste-do-anel";
import { lerCorComputada } from "./apoio/cor-computada";
import { lerCor } from "../src/testes/contraste";
import { blocosDosTokens, resolver } from "../src/testes/tokens";
import {
  TEXTOS_DA_EMENTA,
  abrirAEmenta,
  campoDePesquisa,
  cartoes,
  fingirEmentaFixa,
  lupa,
} from "./apoio/ementa";

/**
 * F3-02, 12.6 e 12.9 — o que só se vê medindo píxeis.
 *
 * Dois testes que nenhum ambiente sem motor de pintura consegue fazer: a
 * **coluna** dos preços (que é o que a tabularidade existe para produzir) e
 * o varrimento à procura de dourado dentro do creme.
 */

/** Os dois preços da fixtura, escolhidos por terem algarismos diferentes. */
const PRECO_ESTREITO = "11,11\u00a0€";
const PRECO_LARGO = "20,00\u00a0€";

test.describe("12.6: a coluna dos preços alinha", () => {
  /**
   * **Prova:** com duas linhas a "11,11 €" e "20,00 €" — mesmos dígitos,
   * algarismos diferentes — as duas caixas do preço têm a mesma largura.
   *
   * **Deixa passar, se fosse a única asserção:** uma fonte que já seja
   * tabular por omissão (passa sem a classe) e o caso de as fontes não
   * terem carregado, em que se está a medir a fonte do sistema. Daí
   * **três** asserções com mensagens diferentes — esperar por
   * `document.fonts.ready`, confirmar a família usada, confirmar o
   * `font-variant-numeric` computado. Três causas, três mensagens: se a
   * coluna desalinhar, o teste diz **qual** das três.
   */
  test("duas larguras iguais, e as três causas separadas", async ({ page }) => {
    await fingirEmentaFixa(page);
    await abrirAEmenta(page);

    const fontesProntas = await page.evaluate(async () => {
      await document.fonts.ready;
      return document.fonts.status;
    });
    expect(
      fontesProntas,
      "as fontes não acabaram de carregar: tudo o que se medisse a seguir seria " +
        "a fonte do sistema, não a Bricolage Grotesque",
    ).toBe("loaded");

    const estreito = page.getByText(PRECO_ESTREITO, { exact: true });
    const largo = page.getByText(PRECO_LARGO, { exact: true });

    await expect(
      estreito,
      `não encontrei «${PRECO_ESTREITO}» na página — a fixtura perdeu o par de ` +
        "preços com que se mede a coluna. Isto não é um desalinhamento.",
    ).toBeVisible();
    await expect(largo).toBeVisible();

    // R-01 / ADR 0023: o preço passou para a Bricolage Grotesque (`font-preco`),
    // porque o DM Sans não tem algarismos tabulares (`tnum`) e o `tabular-nums`
    // não fazia nada nele. O nome do produto continua no DM Sans.
    const familia = await estreito.evaluate((elemento) => getComputedStyle(elemento).fontFamily);
    expect(
      familia,
      `o preço está a ser desenhado em «${familia}». A coluna só alinha com a ` +
        "Bricolage Grotesque; com a fonte do sistema esta medida não quer dizer nada.",
    ).toContain("Bricolage Grotesque");

    // E a Bricolage fica só no preço: o nome do produto é texto, no DM Sans.
    const nomeDoProduto = page
      .locator("section[id='ementa-sandes']")
      .getByText("Sandes de pernil com queijo da serra", { exact: true });
    await expect(nomeDoProduto, "guarda: não encontrei o nome do produto da fixtura").toBeVisible();
    const familiaDoNome = await nomeDoProduto.evaluate(
      (elemento) => getComputedStyle(elemento).fontFamily,
    );
    expect(
      familiaDoNome,
      `o nome do produto está em «${familiaDoNome}»: é texto corrido, e tem de ser o DM Sans`,
    ).toContain("DM Sans");

    const variante = await estreito.evaluate(
      (elemento) => getComputedStyle(elemento).fontVariantNumeric,
    );
    expect(
      variante,
      "falta `tabular-nums` no elemento do preço — é a declaração que alinha a coluna",
    ).toContain("tabular-nums");

    const caixaEstreita = await estreito.boundingBox();
    const caixaLarga = await largo.boundingBox();

    expect(caixaEstreita, "não consegui medir o preço estreito").not.toBeNull();
    expect(caixaLarga, "não consegui medir o preço largo").not.toBeNull();

    const diferenca = Math.abs((caixaEstreita?.width ?? 0) - (caixaLarga?.width ?? 0));
    expect(
      diferenca,
      `«${PRECO_ESTREITO}» e «${PRECO_LARGO}» têm larguras diferentes por ` +
        `${diferenca.toFixed(2)} px. A declaração «tabular-nums» está lá e não tem ` +
        "efeito — é o que acontece quando o subconjunto da fonte perdeu a função " +
        "«tnum», e só se nota quando um 1 e um 0 ficam na mesma coluna (6.1).",
    ).toBeLessThanOrEqual(0.5);
  });

  test("a etiqueta fica centrada ao lado de um nome que vai a duas linhas", async ({ page }) => {
    // R-02 (R-02.md 3.5): o cartão é `items-center`, e não `items-baseline`
    // como a linha com pontilhado. A etiqueta centra-se na coluna do texto;
    // o nome longo continua a ir a duas linhas e a etiqueta fica numa.
    await fingirEmentaFixa(page);
    await abrirAEmenta(page);

    // Dentro da categoria, e não na página: há outro produto a 6,50 € noutra
    // categoria, e um localizador ambíguo falhava por "strict mode
    // violation" — uma mensagem que não diz nada sobre alinhamento.
    const categoria = page.locator("section[id='ementa-sandes']");
    const nome = categoria.getByText("Sandes de pernil com queijo da serra", { exact: true });
    const preco = categoria.getByText("6,50 €", { exact: true });

    await expect(nome).toBeVisible();
    const caixaDoNome = await nome.boundingBox();
    const caixaDoPreco = await preco.boundingBox();
    const caixaDoTexto = await nome.locator("xpath=..").boundingBox();

    expect(caixaDoNome, "não consegui medir o nome longo").not.toBeNull();
    expect(caixaDoPreco, "não consegui medir a etiqueta").not.toBeNull();
    expect(caixaDoTexto, "não consegui medir a coluna do texto").not.toBeNull();

    const alturaDoNome = caixaDoNome?.height ?? 0;
    const alturaDoPreco = caixaDoPreco?.height ?? 0;

    expect(
      alturaDoNome,
      "guarda: a 390 px este nome devia ir a duas linhas. Se vai a uma, a fixtura " +
        "ou a largura da coluna mudaram, e este teste deixou de provar o que diz.",
    ).toBeGreaterThan(alturaDoPreco * 1.2);

    const centroDoTexto = (caixaDoTexto?.y ?? 0) + (caixaDoTexto?.height ?? 0) / 2;
    const centroDoPreco = (caixaDoPreco?.y ?? 0) + alturaDoPreco / 2;
    expect(
      Math.abs(centroDoPreco - centroDoTexto),
      "a etiqueta centra-se na coluna do texto (`items-center`, R-02.md 3.5)",
    ).toBeLessThanOrEqual(2);
  });

  test("a etiqueta nunca encolhe nem sai do cartão, mesmo com o nome mais longo", async ({
    page,
  }) => {
    // R-02: substitui "o fio nunca desaparece". Sem fio, o que um nome longo
    // pode estragar é a etiqueta: partida, cortada ou empurrada para fora.
    await fingirEmentaFixa(page);
    await abrirAEmenta(page);

    const cartao = page
      .locator("#lista-da-ementa li.superficie-papel")
      .filter({ hasText: "Sandes de pernil com queijo da serra" })
      .first();
    await expect(cartao, "guarda: não encontrei o cartão do nome longo").toBeVisible();
    const etiqueta = cartao.getByText("6,50 €", { exact: true });
    const nome = cartao.getByText("Sandes de pernil com queijo da serra", { exact: true });

    const caixaDoCartao = await cartao.boundingBox();
    const caixaDaEtiqueta = await etiqueta.boundingBox();
    const caixaDoNome = await nome.boundingBox();
    expect(caixaDoCartao, "não consegui medir o cartão").not.toBeNull();
    expect(caixaDaEtiqueta, "não consegui medir a etiqueta").not.toBeNull();
    expect(caixaDoNome, "não consegui medir o nome").not.toBeNull();

    const direitaDaEtiqueta = (caixaDaEtiqueta?.x ?? 0) + (caixaDaEtiqueta?.width ?? 0);
    const direitaDoCartao = (caixaDoCartao?.x ?? 0) + (caixaDoCartao?.width ?? 0);
    expect(direitaDaEtiqueta, "a etiqueta saiu do cartão").toBeLessThanOrEqual(direitaDoCartao);
    expect(
      (caixaDoNome?.x ?? 0) + (caixaDoNome?.width ?? 0),
      "o nome passou por baixo da etiqueta",
    ).toBeLessThanOrEqual(caixaDaEtiqueta?.x ?? 0);

    const cortada = await etiqueta.evaluate(
      (elemento) => elemento.scrollWidth > elemento.clientWidth + 0.5,
    );
    expect(cortada, "a etiqueta encolheu e cortou o preço").toBe(false);
  });
});

test.describe("12.9: o dourado nunca dentro do creme", () => {
  /**
   * **Prova:** varrimento de píxeis dentro de cada `.superficie-creme` desta
   * página — nenhum píxel a menos de 24 por canal de `#d4af37`. É a
   * extensão a esta página do que já existe para a demonstração.
   *
   * O varrimento faz-se levando a captura de volta para dentro do browser e
   * lendo-a num `<canvas>`: sem dependência nenhuma, e olha para o que foi
   * **pintado** em vez de olhar para as classes. Um `border-dourado-latao`
   * escrito à mão é apanhado pelo `cores-so-nos-tokens.test.ts` antes disto;
   * o que isto apanha é o dourado que lá chegou por outro caminho.
   *
   * **Deixa passar:** dourado que só aparece depois de uma interação (nesta
   * página não há) e dourado fora dos cartões. Desde o R-02 a página pública
   * não tem dourado nenhum (a barra e o chip ativo são creme e bordo-noite);
   * fora dos cartões quem o prova é o medidor de dourados do cabeçalho.
   */
  test("nenhum píxel dourado dentro de um cartão", async ({ page }) => {
    test.setTimeout(90_000);

    const hex = resolver(blocosDosTokens(), ":root", "--cor-dourado-latao");
    const dourado = hex === null ? null : lerCor(hex);
    expect(
      dourado,
      "não consegui ler --cor-dourado-latao do tokens.css — falha de leitura, " +
        "não um dourado encontrado",
    ).not.toBeNull();

    await fingirEmentaFixa(page);
    await abrirAEmenta(page);
    await expect(cartoes(page)).not.toHaveCount(0);

    // R-02: os cartões da carta, e não toda a superfície creme. Com o
    // invólucro creme do `App`, o primeiro `.superficie-creme` passou a ser a
    // página inteira, e varrê-la de uma vez era uma captura de página
    // inteira. Desde a Tarefa 8 cada produto é um cartão papel, e é isso que
    // se varre.
    const CARTOES_PAPEL = "#lista-da-ementa .superficie-papel";
    const quantos = await page.locator(CARTOES_PAPEL).count();
    expect(
      quantos,
      "guarda: não há cartões papel na lista da ementa — não varri nada",
    ).toBeGreaterThan(0);

    let pixeisVarridos = 0;
    const achados: string[] = [];

    for (let indice = 0; indice < quantos; indice += 1) {
      const cartao = page.locator(CARTOES_PAPEL).nth(indice);
      await cartao.scrollIntoViewIfNeeded();
      const imagem = await cartao.screenshot();

      const resultado = await page.evaluate(
        async ({ base64, alvo }) => {
          const binario = atob(base64);
          const bytes = new Uint8Array(binario.length);
          for (let posicao = 0; posicao < binario.length; posicao += 1) {
            bytes[posicao] = binario.charCodeAt(posicao);
          }
          const mapa = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
          const tela = document.createElement("canvas");
          tela.width = mapa.width;
          tela.height = mapa.height;
          const pincel = tela.getContext("2d");
          if (pincel === null) return { total: 0, dourados: 0 };
          pincel.drawImage(mapa, 0, 0);
          const dados = pincel.getImageData(0, 0, tela.width, tela.height).data;

          let dourados = 0;
          for (let posicao = 0; posicao < dados.length; posicao += 4) {
            if (
              Math.abs((dados[posicao] ?? 0) - alvo.vermelho) < 24 &&
              Math.abs((dados[posicao + 1] ?? 0) - alvo.verde) < 24 &&
              Math.abs((dados[posicao + 2] ?? 0) - alvo.azul) < 24
            ) {
              dourados += 1;
            }
          }
          return { total: dados.length / 4, dourados };
        },
        {
          base64: imagem.toString("base64"),
          alvo: dourado ?? { vermelho: -99, verde: -99, azul: -99 },
        },
      );

      pixeisVarridos += resultado.total;
      if (resultado.dourados > 0) {
        achados.push(
          `cartão ${String(indice + 1)}: ${String(resultado.dourados)} píxeis a menos de ` +
            "24 por canal do dourado",
        );
      }
    }

    expect(
      pixeisVarridos,
      "guarda: as capturas dos cartões vieram vazias — não varri píxel nenhum",
    ).toBeGreaterThan(100_000);
    expect(
      achados,
      "dourado dentro de um cartão da ementa é bloqueante (F3-02, secção 7; R-02: " +
        "a etiqueta do preço é invertida e nunca dourada)",
    ).toEqual([]);
  });

  test("nenhum elemento dentro do creme escreve o dourado nas suas cores", async ({ page }) => {
    // A mesma pergunta pelo outro lado, e com outra mensagem: esta diz
    // **qual** é o elemento, o varrimento de píxeis diz que há um.
    const hex = resolver(blocosDosTokens(), ":root", "--cor-dourado-latao");
    const dourado = hex === null ? null : lerCor(hex);
    expect(dourado, "não consegui ler --cor-dourado-latao").not.toBeNull();

    await fingirEmentaFixa(page);
    await abrirAEmenta(page);

    const achados = await page.evaluate(
      ({ vermelho, verde, azul }) => {
        const igual = (cor: string): boolean => {
          const numeros = cor.match(/\d+(?:\.\d+)?/g);
          if (numeros === null || numeros.length < 3) return false;
          return (
            Math.round(Number(numeros[0])) === vermelho &&
            Math.round(Number(numeros[1])) === verde &&
            Math.round(Number(numeros[2])) === azul
          );
        };

        // R-02: `#lista-da-ementa *` e não `.superficie-creme *`. Com o
        // invólucro creme do `App`, este apanhava a página inteira, incluindo
        // a `FolhaEnviarFoto` fechada, cujo principal é dourado até à
        // Tarefa 13. O que a regra protege é a carta.
        const dentro = [...document.querySelectorAll("#lista-da-ementa *")];
        return {
          total: dentro.length,
          comDourado: dentro
            .filter((elemento) => {
              const estilo = getComputedStyle(elemento);
              return [
                estilo.color,
                estilo.backgroundColor,
                estilo.borderTopColor,
                estilo.borderBottomColor,
                estilo.borderLeftColor,
                estilo.borderRightColor,
                estilo.outlineColor,
              ].some(igual);
            })
            .map(
              (elemento) =>
                `${elemento.tagName.toLowerCase()} «${(elemento.textContent ?? "").trim().slice(0, 32)}»`,
            )
            .slice(0, 20),
        };
      },
      dourado ?? { vermelho: -99, verde: -99, azul: -99 },
    );

    expect(
      achados.total,
      "guarda: a lista da ementa está vazia, não verifiquei nada",
    ).toBeGreaterThan(20);
    expect(achados.comDourado).toEqual([]);
  });

  test("a aresta do cartão de produto é a do papel, e só em baixo", async ({ page }) => {
    // R-02 (R-02.md 3.5; `Cartao` papel, R-01 6.9): o cartão de produto tem a
    // aresta de baixo no lugar da sombra, com o `--cor-contorno-superficie`
    // do papel, e não uma moldura à volta.
    const tokens = blocosDosTokens();
    const aresta = resolver(tokens, ".superficie-papel", "--cor-contorno-superficie");
    const esperada = aresta === null ? null : lerCor(aresta);

    expect(esperada, "não consegui resolver --cor-contorno-superficie no papel").not.toBeNull();

    await fingirEmentaFixa(page);
    await abrirAEmenta(page);

    const primeiro = page.locator("#lista-da-ementa li.superficie-papel").first();
    await expect(primeiro, "guarda: não há nenhum cartão de produto").toBeVisible();

    const medida = await primeiro.evaluate((elemento) => {
      const estilo = getComputedStyle(elemento);
      return {
        cor: estilo.borderBottomColor,
        larguraDeBaixo: estilo.borderBottomWidth,
        larguraDeCima: estilo.borderTopWidth,
      };
    });

    const lida = lerCor(medida.cor);
    expect(lida, `não consegui ler a cor da aresta («${medida.cor}»)`).not.toBeNull();
    expect(lida?.vermelho).toBe(esperada?.vermelho);
    expect(lida?.verde).toBe(esperada?.verde);
    expect(lida?.azul).toBe(esperada?.azul);
    expect(medida.larguraDeBaixo, "a aresta de baixo existe").not.toBe("0px");
    expect(medida.larguraDeCima, "sem aresta em cima: não é uma moldura").toBe("0px");
  });
});

test.describe("4.1: um «×» na barra, e não dois", () => {
  /**
   * **Prova:** que o «×» nativo da caixa de pesquisa não é pintado.
   *
   * Mede-se contando píxeis e não lendo o DOM, porque o nativo é um
   * pseudo-elemento: não aparece como elemento, e
   * `getComputedStyle(campo, "::-webkit-search-cancel-button")` não devolve
   * o estilo dele — medido, devolve o do próprio campo (274 px de largura,
   * que é a do campo). Uma asserção sobre esse valor passava sempre, com e
   * sem a regra.
   *
   * O que se conta são os píxeis da zona do botão de limpar que se afastam
   * do fundo do campo (lido do `background-color` computado), no esquema de
   * produção, o claro (R-03, D2). Antes do R-03 contavam-se os píxeis
   * brancos, porque o nativo saía branco no escuro; no claro sai escuro sobre
   * o creme, e o que se mede passou a ser o afastamento ao fundo, que apanha
   * o «×» de qualquer cor. Com a regra, zero; sem ela, medidos 675.
   *
   * E o controlo positivo é a metade que faz isto valer alguma coisa: no
   * fim, a regra é desfeita por cima e o mesmo varrimento tem de **passar a
   * encontrar** o botão. Sem ele, um varrimento partido — uma captura
   * vazia, um limiar impossível — dizia "está limpo" com a mesma cara.
   */
  // R-03, vaga final: o nome dizia "nenhum píxel branco" e já não se mede o branco (D2).
  test("nenhum píxel afastado do fundo na zona do «×» da pesquisa, e a medição sabe vê-lo", async ({
    page,
  }) => {
    await fingirEmentaFixa(page);
    await abrirAEmenta(page);
    await lupa(page).click();

    const campo = campoDePesquisa(page);
    await campo.fill("gin");
    await expect(
      page.getByRole("button", { name: TEXTOS_DA_EMENTA.fecharPesquisa }),
      "o nosso «×» é um só, e é ele que fica: `×` é o glifo de fechar deste projeto",
    ).toHaveCount(1);

    // R-05: o campo é transparente e a barra é translúcida sobre o vídeo. Esconde-se o
    // vídeo e o véu para o fundo ser o `body` (bordo-noite), e o fundo esperado é o da
    // barra composto sobre ele.
    await page.addStyleTag({ content: ".fundo-video, .fundo-video-veu { display: none; }" });
    const cores = await campo.evaluate((no) => {
      const barra = no.closest("#barra-da-ementa");
      if (barra === null) throw new Error("não encontrei a barra da ementa");
      return {
        barra: getComputedStyle(barra).backgroundColor,
        corpo: getComputedStyle(document.body).backgroundColor,
      };
    });
    const [vermelho, verde, azul] = comporPorCima(
      lerCorComputada(cores.barra),
      lerCorComputada(cores.corpo).slice(0, 3) as unknown as Rgb,
    );
    const fundo = `rgb(${Math.round(vermelho)}, ${Math.round(verde)}, ${Math.round(azul)})`;
    const comARegra = await contarDesvios(page, await campo.screenshot(), fundo);

    expect(
      comARegra.total,
      "guarda: a captura do campo veio vazia — não varri píxel nenhum",
    ).toBeGreaterThan(10_000);
    expect(
      comARegra.desvios,
      "com texto escrito, a barra mostrava dois «×» a 52 px um do outro a fazer " +
        "coisas diferentes: o de dentro limpa e fica, o de fora limpa e fecha. Na zona " +
        "do botão de limpar não pode haver um único píxel que se afaste do fundo do " +
        "campo (4.1).",
    ).toBe(0);

    // Controlo positivo: desfazer só a regra, no esquema de produção (claro), e ver se o
    // varrimento o apanha. R-03, D2: com `color-scheme: light` o «×» nativo sai escuro sobre
    // o creme, por isso mede-se o afastamento ao fundo do campo, com a mesma função.
    await page.addStyleTag({
      content:
        'input[type="search"]::-webkit-search-cancel-button { appearance: auto; display: inline-block; }',
    });
    const semARegra = await contarDesvios(page, await campo.screenshot(), fundo);

    expect(
      semARegra.desvios,
      "não vi o «×» nativo nem depois de o voltar a ligar. Isto é uma falha de " +
        "medição — o varrimento não sabe ver o que devia ver —, e não a prova de " +
        "que ele não lá está.",
    ).toBeGreaterThan(LIMIAR_DO_CONTROLO);
  });
});

/**
 * A zona do botão de limpar, em píxeis da captura (a 3x): as colunas de `w - 90` a `w - 24` e as
 * linhas de 24 a `h - 24`. A margem de 24 deixa de fora a borda e os cantos arredondados do
 * campo, que também se afastam do fundo e não são o botão.
 */
const ZONA_DO_BOTAO = 90;
const MARGEM = 24;
/** Afastamento mínimo ao fundo (soma dos três canais) para um píxel contar como «desvio». */
const AFASTAMENTO_MINIMO = 120;
/**
 * Medido: sem a regra, 675 píxeis na zona (a 3x, esquema claro); com a regra, 0. O limiar de 50
 * fica a mais de 13 vezes abaixo do que o nativo desenha e sem folga para ruído (a medida
 * limpa é 0).
 */
const LIMIAR_DO_CONTROLO = 50;

/** Quantos píxeis da zona do botão se afastam do fundo do campo, e quantos foram vistos. */
async function contarDesvios(
  pagina: import("@playwright/test").Page,
  imagem: Buffer,
  fundo: string,
): Promise<{ total: number; desvios: number }> {
  return pagina.evaluate(
    async ({
      base64,
      corDeFundo,
      zona,
      minimo,
      margem,
    }: {
      base64: string;
      corDeFundo: string;
      zona: number;
      minimo: number;
      margem: number;
    }) => {
      const binario = atob(base64);
      const bytes = new Uint8Array(binario.length);
      for (let posicao = 0; posicao < binario.length; posicao += 1) {
        bytes[posicao] = binario.charCodeAt(posicao);
      }
      const mapa = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
      const tela = document.createElement("canvas");
      tela.width = mapa.width;
      tela.height = mapa.height;
      const pincel = tela.getContext("2d");
      if (pincel === null) return { total: 0, desvios: 0 };
      // A cor de fundo, lida do `background-color` computado, passa pelo mesmo canvas.
      pincel.fillStyle = corDeFundo;
      pincel.fillRect(0, 0, 1, 1);
      const referencia = pincel.getImageData(0, 0, 1, 1).data;
      pincel.clearRect(0, 0, 1, 1);
      pincel.drawImage(mapa, 0, 0);
      const dados = pincel.getImageData(0, 0, tela.width, tela.height).data;

      let desvios = 0;
      for (let linha = margem; linha < tela.height - margem; linha += 1) {
        for (
          let coluna = Math.max(0, tela.width - zona);
          coluna < tela.width - margem;
          coluna += 1
        ) {
          const posicao = (linha * tela.width + coluna) * 4;
          const afastamento =
            Math.abs((dados[posicao] ?? 0) - (referencia[0] ?? 0)) +
            Math.abs((dados[posicao + 1] ?? 0) - (referencia[1] ?? 0)) +
            Math.abs((dados[posicao + 2] ?? 0) - (referencia[2] ?? 0));
          if (afastamento >= minimo) desvios += 1;
        }
      }
      return { total: dados.length / 4, desvios };
    },
    {
      base64: imagem.toString("base64"),
      corDeFundo: fundo,
      zona: ZONA_DO_BOTAO,
      minimo: AFASTAMENTO_MINIMO,
      margem: MARGEM,
    },
  );
}
