/**
 * F3-02, secção 6 — a Linha de produto, na forma do R-02 (`docs/ecras/R-02.md` 3.5).
 *
 * R-02 / ADR 0023, decisão 6: o pontilhado sai. Cada produto é um cartão
 * papel, com o nome e a descrição à esquerda e o preço numa etiqueta
 * invertida à direita. **Nada nele é clicável** (F3-02, secção 1): 140
 * produtos clicáveis seriam 140 paragens de `Tab` antes da secção seguinte.
 *
 * Contrato (não muda com o R-02):
 *
 * ```tsx
 * export function LinhaDeProduto(propriedades: {
 *   nome: string;
 *   precoCent: number;
 *   descricao?: string | null;
 * }): ReactElement   // um <li>, que é o cartão
 * ```
 *
 * **O que este ficheiro prova:** a forma (o `<li>` papel, a descrição
 * opcional, a etiqueta do preço), os papéis de cor e o que acontece a um
 * preço que não é um inteiro ≥ 0 — o cartão fica só com o nome, nunca com
 * "NaN €" e nunca com uma etiqueta vazia.
 *
 * **O que deixa passar:** tudo o que precisa de layout. Em jsdom o
 * `min-width: 0` não encolhe nada e a coluna das etiquetas não existe. As
 * etiquetas alinhadas e com a mesma largura para 1,10 € e 1,00 € são 12.6,
 * no Playwright; que o papel resolva para as cores certas é
 * `papeis-por-ambito.test.ts` e o varrimento de píxeis de 12.9.
 */
import { render, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { describe, expect, it } from "vitest";

import { LinhaDeProduto } from "./LinhaDeProduto";

/** O `<li>` precisa de uma `<ul>` à volta, senão o React avisa e com razão. */
function desenhar(elemento: ReactElement) {
  return render(<ul>{elemento}</ul>);
}

/**
 * Procurar texto **sem colapsar o espaço branco**.
 *
 * O normalizador por omissão da Testing Library troca o U+00A0 por um
 * espaço normal antes de comparar — e com ele `getByText("1,40\u00a0€")`
 * nunca encontra nada, e `getByText("1,40 €")` encontraria tanto o preço
 * certo como um preço com espaço normal. Os dois modos de falha são
 * exactamente o que 6.1 proíbe, por isso a procura é feita com um
 * normalizador que só apara as pontas: assim encontrar o elemento **é** a
 * prova de que o espaço inquebrável chegou ao DOM.
 */
const SEM_COLAPSAR = { normalizer: (texto: string) => texto.trim() };

/** As classes de um elemento, uma a uma, para não confundir `bg-texto` com `bg-texto-x`. */
function classesDe(elemento: Element | null): string[] {
  return (elemento?.getAttribute("class") ?? "").split(/\s+/).filter(Boolean);
}

/** A etiqueta do preço: o único elemento com o fundo invertido. */
function etiquetaDe(raiz: HTMLElement): Element | null {
  return raiz.querySelector(".bg-texto");
}

describe("a forma do cartão", () => {
  it("R-02: a raiz é um `<li>` papel com o raio do cartão", () => {
    const { container } = desenhar(<LinhaDeProduto nome="Galão" precoCent={140} />);
    const raiz = container.querySelector("ul > li");

    expect(raiz, "o cartão é o próprio item de lista").not.toBeNull();
    expect(classesDe(raiz)).toEqual(expect.arrayContaining(["superficie-papel", "rounded-cartao"]));
  });

  it("R-02 / ADR 0023, decisão 6: o pontilhado sai", () => {
    const { container } = desenhar(<LinhaDeProduto nome="Galão" precoCent={140} />);

    expect(
      container.querySelectorAll(".border-dotted, .min-w-fio, .border-pontilhado"),
      "nenhum descendente desenha o fio pontilhado",
    ).toHaveLength(0);
    expect(
      container.querySelectorAll('li [aria-hidden="true"]'),
      "sem fio, não sobra nenhum elemento decorativo dentro do cartão",
    ).toHaveLength(0);
  });

  it("nada é focável: não é um botão nem uma ligação", () => {
    const { container } = desenhar(
      <LinhaDeProduto nome="Galão" precoCent={140} descricao="Com leite." />,
    );

    expect(
      container.querySelectorAll("a, button, input, select, textarea, [tabindex]"),
      "nada na ementa é clicável (F3-02, secção 1): cada controlo aqui seria " +
        "mais uma paragem de Tab, vezes 140",
    ).toHaveLength(0);
  });

  it("mostra o nome e o preço", () => {
    desenhar(<LinhaDeProduto nome="Galão" precoCent={140} />);

    expect(screen.getByText("Galão")).toBeInTheDocument();
    expect(screen.getByText("1,40\u00a0€", SEM_COLAPSAR)).toBeInTheDocument();
  });

  it("a descrição aparece quando existe", () => {
    desenhar(
      <LinhaDeProduto nome="Galão" precoCent={140} descricao="Com leite acabado de tirar." />,
    );

    expect(screen.getByText("Com leite acabado de tirar.")).toBeInTheDocument();
  });

  it.each<[string, string | null | undefined]>([
    ["ausente", undefined],
    ["nula", null],
    ["vazia", ""],
  ])("sem descrição (%s) não fica um parágrafo vazio", (_caso, descricao) => {
    // R-02: o nome passou a ser um `<p>`; é o único parágrafo que fica.
    const { container } = desenhar(
      <LinhaDeProduto nome="Galão" precoCent={140} descricao={descricao} />,
    );

    const paragrafos = [...container.querySelectorAll("p")];
    expect(paragrafos.map((paragrafo) => paragrafo.textContent)).toEqual(["Galão"]);
  });
});

describe("o preço numa etiqueta", () => {
  it("usa o formato de 6.1, com o espaço inquebrável", () => {
    desenhar(<LinhaDeProduto nome="Garrafa de reserva" precoCent={125000} />);

    expect(screen.getByText("1.250,00\u00a0€", SEM_COLAPSAR)).toBeInTheDocument();
  });

  it("R-02: a etiqueta é invertida, com o raio das etiquetas, e não é a cor de ação", () => {
    // R-02.md 3.5: `bg-acao` num âmbito escuro seria dourado, e cada preço
    // um dourado concorrente. A etiqueta não é uma ação.
    desenhar(<LinhaDeProduto nome="Imperial" precoCent={110} />);
    const classes = classesDe(screen.getByText("1,10\u00a0€", SEM_COLAPSAR));

    expect(classes).toEqual(
      expect.arrayContaining(["font-preco", "bg-texto", "text-fundo", "rounded-pequeno"]),
    );
    expect(classes).not.toContain("bg-acao");
  });

  it("é Bricolage pelo `font-preco`, que já traz o `tnum`, e não se junta a `font-forte`", () => {
    // R-01 6.8. O `font-preco` traz a família, o peso e os algarismos
    // tabulares (`global.css`, preso em `fontes.test.ts`); um `font-forte`
    // ao lado pedia outro peso à Bricolage, que só existe entre 700 e 800.
    // Que os algarismos fiquem mesmo com a mesma largura é 12.6.
    desenhar(<LinhaDeProduto nome="Imperial" precoCent={110} />);

    const classes = classesDe(screen.getByText("1,10\u00a0€", SEM_COLAPSAR));
    expect(classes).toContain("font-preco");
    expect(classes.filter((classe) => /^font-(normal|medio|forte)$/.test(classe))).toEqual([]);
  });

  it("um preço de 0 mostra «Oferta», na mesma etiqueta", () => {
    const { container } = desenhar(<LinhaDeProduto nome="Água da casa" precoCent={0} />);

    const oferta = screen.getByText("Oferta");
    expect(oferta, "a oferta fica na etiqueta do preço, com o mesmo peso e a mesma cor (6.2)").toBe(
      etiquetaDe(container),
    );
    expect(classesDe(oferta)).toContain("font-preco");
  });

  it("a etiqueta nunca encolhe nem parte", () => {
    desenhar(<LinhaDeProduto nome="Sandes de pernil com queijo da serra" precoCent={650} />);

    expect(classesDe(screen.getByText("6,50\u00a0€", SEM_COLAPSAR))).toEqual(
      expect.arrayContaining(["flex-none", "whitespace-nowrap"]),
    );
  });
});

describe("um preço que não é um inteiro ≥ 0", () => {
  /**
   * **Prova:** "NaN €" numa ementa é pior do que um cartão sem preço, e o
   * cartão sem preço pelo menos diz ao dono que há ali alguma coisa para
   * arranjar (6.1). Sem preço **e sem etiqueta**: uma cápsula escura vazia
   * é um defeito visível.
   *
   * **Deixa passar:** que a API alguma vez envie isto. O `CHECK
   * preco_cent >= 0` do backend diz que não — mas o tipo gerado é `number`
   * e um dia haverá gestão a escrever preços (F4-02).
   */
  it.each<[string, number]>([
    ["negativo", -1],
    ["não inteiro", 12.5],
    ["NaN", Number.NaN],
    ["infinito", Number.POSITIVE_INFINITY],
  ])("%s: fica só o nome, sem preço e sem etiqueta", (_caso, precoCent) => {
    const { container } = desenhar(<LinhaDeProduto nome="Imperial" precoCent={precoCent} />);

    expect(screen.getByText("Imperial")).toBeInTheDocument();
    expect(container.textContent, "nunca «NaN»").not.toContain("NaN");
    expect(container.textContent, "nunca «Infinity»").not.toContain("Infinity");
    expect(container.textContent, "nunca um € sozinho").not.toContain("€");
    expect(etiquetaDe(container), "sem preço, não há etiqueta vazia").toBeNull();
    expect(container.querySelectorAll(".font-preco")).toHaveLength(0);
  });
});

describe("os papéis de cor", () => {
  /**
   * **Prova:** que o componente escreve **papéis** e não cores. É isso que
   * deixa o `.superficie-papel` dar o significado às palavras.
   *
   * **Deixa passar:** uma classe escrita noutro sítio a sobrepor-se. Foi
   * exactamente assim que o `EstadoVazio` da F3-01 saiu igual nos dois
   * tons: a classe de fora estava sobreposta e morta. Daí 12.9.
   */
  it("nenhuma classe do cartão nomeia uma cor da paleta", () => {
    const { container } = desenhar(
      <LinhaDeProduto nome="Imperial" precoCent={110} descricao="Fresca." />,
    );

    expect(container.innerHTML).not.toMatch(/dourado|bordo|creme-|noite/);
  });

  it("a descrição não usa `text-texto-suave`", () => {
    // No creme e no papel esse papel resolve para a cor da marca: o texto
    // menos importante do cartão ficaria com a cor mais carregada. A
    // descrição recua por tamanho (secção 6; R-02.md 3.5).
    desenhar(<LinhaDeProduto nome="Galão" precoCent={140} descricao="Com leite." />);
    const classes = classesDe(screen.getByText("Com leite."));

    expect(classes).not.toContain("text-texto-suave");
    expect(classes).toContain("text-texto");
    expect(classes, "recua por tamanho").toContain("text-nota");
  });

  it("o nome pode encolher: sem `min-w-0` um nome longo empurra a etiqueta para fora", () => {
    // R-02: o `min-w-0` passou do nome para a coluna do texto, que é agora
    // o item de flex; o nome parte por dentro dela (`break-words`).
    desenhar(<LinhaDeProduto nome="Sandes de pernil com queijo da serra" precoCent={650} />);
    const nome = screen.getByText("Sandes de pernil com queijo da serra");

    expect(classesDe(nome)).toEqual(
      expect.arrayContaining(["break-words", "text-corpo", "font-forte", "text-texto"]),
    );
    expect(
      classesDe(nome.parentElement),
      "um item de flex recusa-se a encolher abaixo do seu conteúdo sem `min-width: 0` (6.3)",
    ).toEqual(expect.arrayContaining(["min-w-0", "flex-1"]));
  });

  it("não traz style inline", () => {
    const { container } = desenhar(<LinhaDeProduto nome="Galão" precoCent={140} />);

    expect(container.querySelectorAll("[style]")).toHaveLength(0);
  });
});
