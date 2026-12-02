import { expect } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

/**
 * Os medidores do dourado pela cor computada (R-02; movidos de
 * `apoio/cabecalho.ts` e de `cabecalho.spec.ts` no R-03, sem mudança de
 * comportamento, para a gestão os usar também: R-03.md 6, "um só dourado
 * por ecrã").
 */

/** Onde é que há um retângulo dourado cheio, e qual deles se pode usar. */
export type RetanguloDourado = {
  descricao: string;
  /** O ponto central do retângulo pertence-lhe, ou está tapado por outra camada. */
  alcancavel: boolean;
  /** É uma variante dourada declarada (`data-variante="dourado"`), e não só uma cor que coincide. */
  dourado: boolean;
};

/** O que o medidor olhou e o que achou: `vistos` é o que impede um zero de ser um "não li". */
export type MedicaoDeDourados = {
  /** Elementos com caixa ≥ 8 × 8 que foram comparados. */
  vistos: number;
  dourados: RetanguloDourado[];
};

/**
 * Os retângulos dourados do ecrã, contados **pelo que está pintado**.
 *
 * Lê a cor computada de cada elemento e compara-a com o token do dourado,
 * em vez de procurar nomes de classes: uma regra que pinte dourado por outra
 * via aparece aqui na mesma, e um `bg-acao` que deixe de pintar deixa de
 * aparecer.
 *
 * **Desde o R-02 a página pública tem um dourado só, o «Ver o menu», na
 * inicial (P-01, ADR 0025).** O resto está no creme e no papel: o "WiFi" e o
 * chip ativo são bordo-noite, o foco é bordo-tomazia e as Folhas são papel
 * (R-02.md 3.2 e 3.10). O medidor continua a contar, para um dourado que
 * volte à página por outro caminho aparecer aqui, e o
 * `[]` que ele devolve tem de querer dizer "medi e não havia", nunca "não
 * consegui ler o token" (regra 10).
 *
 * **Alcançável** decide-se por `elementFromPoint`, que é a pergunta que
 * interessa em 7.5: um elemento que continua no DOM e pintado, mas por baixo
 * da cortina de uma Folha, fora do foco e fora do `aria-modal`, não é um
 * dourado concorrente, é um controlo que naquele momento não existe para
 * ninguém.
 *
 * **O chip ativo não conta, e não é uma exceção de conveniência.** Nos
 * âmbitos escuros o chip ativo é dourado, e não é uma ação a competir com a
 * principal: é a marca de onde a pessoa está, e diz-o com `aria-current` e
 * não só com a cor (F3-02; ver `Chip.tsx`). No creme do R-02 é bordo-noite e
 * o filtro não tem nada para tirar.
 *
 * O filtro é `aria-current` e não um nome de classe, pela mesma razão que a
 * cor se lê computada: o que se exclui é o que **se anuncia** como posição,
 * não o que por acaso se chama chip.
 */
export function medirDourados(pagina: Page): Promise<MedicaoDeDourados> {
  return pagina.evaluate(() => {
    const dourado = getComputedStyle(document.documentElement)
      .getPropertyValue("--cor-dourado-latao")
      .trim();

    // R-02: "não consegui ler" lança, e lança também quando o token está
    // vazio ou é inválido. Aí `style.color = cor` é ignorado e a cor
    // computada é a herdada: o alvo ficava errado sem erro nenhum e dava
    // `dourados: []` com `vistos > 0` (regra 10).
    const erroDeLeitura = "não consegui ler --cor-dourado-latao";
    if (dourado === "") throw new Error(erroDeLeitura);

    const corComputada = (cor: string | null): string => {
      const prova = document.createElement("span");
      if (cor !== null) prova.style.color = cor;
      document.body.append(prova);
      const lido = getComputedStyle(prova).color;
      prova.remove();
      return lido;
    };

    const alvo = corComputada(dourado);
    if (alvo === "" || alvo === corComputada(null)) throw new Error(erroDeLeitura);

    const encontrados: { descricao: string; alcancavel: boolean; dourado: boolean }[] = [];
    let vistos = 0;

    for (const elemento of document.querySelectorAll("*")) {
      const estilo = getComputedStyle(elemento);
      // As duas cores vêm do mesmo `getComputedStyle`, por isso a forma em
      // que o browser as escreve é a mesma e a comparação é segura.
      const caixa = elemento.getBoundingClientRect();
      if (caixa.width < 8 || caixa.height < 8) continue;
      vistos += 1;
      if (estilo.backgroundColor !== alvo) continue;
      if (estilo.visibility === "hidden" || estilo.display === "none") continue;
      // A marca de posição da barra de categorias, não uma ação concorrente.
      //
      // `=== "true"` e não `hasAttribute`: um `aria-current="false"` não
      // anuncia posição nenhuma, e com o `hasAttribute` saía da conta na
      // mesma. Hoje o `Chip.tsx` escreve `undefined` no inativo — e há teste
      // a prendê-lo —, mas este auxiliar não deve depender de um guarda que
      // vive noutro ficheiro para dizer a verdade.
      if (elemento.getAttribute("aria-current") === "true") continue;

      const centroX = caixa.x + caixa.width / 2;
      const centroY = caixa.y + caixa.height / 2;
      const noPonto = document.elementFromPoint(centroX, centroY);
      const alcancavel = noPonto !== null && (noPonto === elemento || elemento.contains(noPonto));

      const nome = (elemento.getAttribute("aria-label") ?? elemento.textContent ?? "")
        .trim()
        .slice(0, 40);
      encontrados.push({
        descricao: `${elemento.tagName.toLowerCase()} «${nome}» ${Math.round(caixa.width)}×${Math.round(caixa.height)}`,
        alcancavel,
        dourado: elemento.matches('[data-variante="dourado"]'),
      });
    }

    return { vistos, dourados: encontrados };
  });
}

/**
 * Prova do medidor: planta um dourado e exige que ele o apanhe.
 *
 * Sem isto, uma página sem dourados e um medidor cego dão o mesmo
 * `dourados: []` (regra 10). O `<div>` de 20 × 20 pinta-se por CSSOM
 * (`style.background = ...`): a CSP só bloqueia o atributo `style` escrito
 * no HTML, não as propriedades. Fica no canto, por cima de tudo, para ser
 * alcançável; retira-se sempre, mesmo que a medição falhe.
 *
 * R-02, D2: com uma Folha aberta, o `<dialog>` está na camada de topo e tapa
 * o `<body>` inteiro, por isso um dourado plantado no `<body>` nunca seria
 * alcançável e a prova falhava sem o medidor ter culpa. Planta-se dentro do
 * `<dialog>` aberto, quando há um, que é onde o foco está.
 */
export async function provaDoMedidor(pagina: Page): Promise<void> {
  const antes = await medirDourados(pagina);
  await pagina.evaluate(() => {
    const prova = document.createElement("div");
    prova.id = "prova-do-medidor";
    prova.style.position = "fixed";
    prova.style.top = "0";
    prova.style.left = "0";
    prova.style.width = "20px";
    prova.style.height = "20px";
    prova.style.zIndex = "2147483647";
    prova.style.background = "var(--cor-dourado-latao)";
    // O último `dialog[open]` pela ordem do DOM, não pelo topo da camada de
    // topo: hoje só há um modal aberto de cada vez e os dois coincidem. Com
    // dois modais abertos ao mesmo tempo, isto teria de mudar para o que foi
    // aberto por último (o que está por cima), que o DOM não diz.
    const abertos = document.querySelectorAll("dialog[open]");
    (abertos.item(abertos.length - 1) ?? document.body).append(prova);
  });
  try {
    const depois = await medirDourados(pagina);
    const alcancaveis = (m: MedicaoDeDourados): number =>
      m.dourados.filter((um) => um.alcancavel).length;
    if (alcancaveis(depois) !== alcancaveis(antes) + 1) {
      throw new Error(
        `o medidor não apanhou o dourado plantado: ${alcancaveis(antes)} alcançáveis antes, ` +
          `${alcancaveis(depois)} depois (esperava +1)`,
      );
    }
  } finally {
    await pagina.evaluate(() => {
      document.getElementById("prova-do-medidor")?.remove();
    });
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
export async function medirNaFolha(
  page: Page,
  ecra: string,
  principal: Locator,
  medirAqui: (ecra: string) => Promise<void>,
  /**
   * O token do fundo que o principal deve ter, lido no âmbito da Folha. Por omissão o
   * bordo-noite; a Folha de eliminar passa `var(--cor-perigo)`.
   */
  principalEsperado = "var(--cor-bordo-noite)",
): Promise<void> {
  const pendentes = await page.evaluate(async () => {
    const finitas = document
      .getAnimations()
      .filter((animacao) => animacao.effect?.getComputedTiming().iterations !== Infinity);
    await Promise.all(finitas.map((animacao) => animacao.finished));
    return document.getAnimations().filter((animacao) => animacao.playState === "running").length;
  });
  expect(pendentes, `[${ecra}] guarda: ainda há animações a correr`).toBe(0);

  await principal.scrollIntoViewIfNeeded();
  await expect(principal, `[${ecra}] o principal tem de estar inteiro na janela`).toBeInViewport({
    ratio: 1,
  });

  await medirAqui(ecra);

  const cores = await principal.evaluate((botao, esperado) => {
    const ambito = botao.closest("dialog[open] > div");
    if (ambito === null) return null;
    const prova = document.createElement("span");
    prova.style.color = esperado;
    ambito.append(prova);
    // R-03, vaga final: `corEsperada` e não `bordoNoite`. O principal esperado é o bordo-noite
    // no "Guardar" mas o `--cor-perigo` no "Eliminar": a cor é a que a Folha pede.
    const corEsperada = getComputedStyle(prova).color;
    prova.remove();
    return { fundo: getComputedStyle(botao).backgroundColor, corEsperada };
  }, principalEsperado);
  expect(cores, `[${ecra}] guarda: o principal não está dentro do painel da Folha`).not.toBeNull();
  expect(
    cores?.fundo,
    `[${ecra}] o principal devia ser ${principalEsperado} cheio no papel (D2)`,
  ).toBe(cores?.corEsperada);
}
