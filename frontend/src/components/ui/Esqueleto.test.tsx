/**
 * R-02 / ADR 0024 — Esqueleto e RegiaoEmCarga.
 *
 * O esqueleto é a forma do que vem a seguir, em fio interno, **estático**
 * (ESPECIFICACAO: o movimento é só resposta a ações) e fora da árvore de
 * acessibilidade. A região que carrega diz que está ocupada com `aria-busy` e
 * mais nada: sem `role="status"`, sem texto e sem nada focável.
 *
 * As classes de cada largura, altura e forma passam pelo Tailwind de verdade,
 * com a configuração do projeto: uma classe que não existe não dá erro,
 * desaparece (`src/styles/escala-de-espacamento.test.ts`), e um `w-5` aqui
 * saía em todos os esqueletos da página de uma vez.
 */
import { render } from "@testing-library/react";
import postcss from "postcss";
import tailwindcss from "tailwindcss";
import { describe, expect, it } from "vitest";

import configuracao from "../../../tailwind.config";
import { Esqueleto, RegiaoEmCarga } from "./Esqueleto";
import type { PropriedadesDoEsqueleto } from "./Esqueleto";

// R-02 / ADR 0024: sem o 1/5, que a primitiva deixou de usar (o preço da
// ementa leva-o no invólucro, não no esqueleto).
const LARGURAS = ["1/4", "1/3", "1/2", "3/4", "full"] as const;
// R-02 / ADR 0024: `etiqueta` é a altura da etiqueta do preço (`LinhaDeProduto`).
// R-03, D3.5: `titulo` é a barra do <h1> no esqueleto da abertura da gestão.
const ALTURAS = ["nota", "corpo", "seccao", "titulo", "etiqueta", "toque"] as const;
const FORMAS = ["barra", "bloco", "capsula"] as const;

/** Todas as combinações que o tipo deixa escrever. */
function combinacoes(): PropriedadesDoEsqueleto[] {
  const todas: PropriedadesDoEsqueleto[] = [];
  for (const largura of LARGURAS) {
    todas.push({ largura, forma: "foto" });
    todas.push({ largura });
    for (const altura of ALTURAS) {
      for (const forma of FORMAS) todas.push({ largura, altura, forma });
    }
  }
  return todas;
}

function elementoDe(propriedades: PropriedadesDoEsqueleto): HTMLElement {
  const { container } = render(<Esqueleto {...propriedades} />);
  const elemento = container.firstElementChild;
  if (!(elemento instanceof HTMLElement)) throw new Error("guarda: o esqueleto não desenhou nada");
  return elemento;
}

function classesDe(elemento: Element): string[] {
  return (elemento.getAttribute("class") ?? "").split(/\s+/).filter((c) => c.length > 0);
}

/** O seletor que o Tailwind escreve para uma classe (`w-1/4` → `.w-1\/4`). */
function seletor(classe: string): string {
  return `.${classe.replace(/[/[\]().:%]/g, (c) => `\\${c}`)}`;
}

describe("Esqueleto", () => {
  it("é aria-hidden, em bg-esqueleto, sem style, sem texto e sem animação", () => {
    for (const propriedades of combinacoes()) {
      const elemento = elementoDe(propriedades);
      const nome = JSON.stringify(propriedades);

      expect(elemento.getAttribute("aria-hidden"), nome).toBe("true");
      expect(elemento.hasAttribute("style"), nome).toBe(false);
      expect(elemento.textContent, nome).toBe("");
      expect(elemento.children, nome).toHaveLength(0);
      expect(elemento.hasAttribute("tabindex"), nome).toBe(false);
      const classes = classesDe(elemento);
      // R-02 / ADR 0024: o tom do esqueleto, mais leve que o fio interno.
      expect(classes, nome).toContain("bg-esqueleto");
      expect(
        classes.filter((c) => /^(animate-|transition|motion-)/.test(c)),
        `${nome}: o esqueleto é estático (ADR 0024)`,
      ).toEqual([]);
    }
  });

  it("cada largura dá a sua fração", () => {
    for (const largura of LARGURAS) {
      expect(classesDe(elementoDe({ largura }))).toContain(`w-${largura}`);
    }
  });

  it("cada altura dá uma altura diferente, e a foto leva a proporção e não altura", () => {
    const alturas = ALTURAS.map((altura) =>
      classesDe(elementoDe({ largura: "full", altura })).filter((c) => /^(min-)?h-/.test(c)),
    );
    for (const lista of alturas) expect(lista).toHaveLength(1);
    expect(new Set(alturas.flat()).size).toBe(ALTURAS.length);

    const foto = classesDe(elementoDe({ largura: "full", forma: "foto" }));
    expect(foto).toContain("aspect-foto");
    expect(foto.filter((c) => /^(min-)?h-/.test(c))).toEqual([]);
  });

  it("R-03, D3.5: a altura titulo é a letra do título", () => {
    expect(classesDe(elementoDe({ largura: "1/2", altura: "titulo" }))).toContain(
      "h-[var(--texto-titulo)]",
    );
  });

  it("a barra é rounded-pequeno e a cápsula rounded-cheio", () => {
    expect(classesDe(elementoDe({ largura: "full" }))).toContain("rounded-pequeno");
    expect(classesDe(elementoDe({ largura: "full", forma: "barra" }))).toContain("rounded-pequeno");
    expect(classesDe(elementoDe({ largura: "full", forma: "capsula" }))).toContain("rounded-cheio");
    expect(classesDe(elementoDe({ largura: "full", forma: "bloco" }))).toContain("rounded-botao");
  });

  it("todas as classes que o esqueleto escreve existem na configuração do Tailwind", async () => {
    const classes = new Set<string>();
    for (const propriedades of combinacoes()) {
      for (const classe of classesDe(elementoDe(propriedades))) classes.add(classe);
    }
    // R-02 / ADR 0024: a sentinela é a cor do esqueleto.
    const SENTINELA = "bg-esqueleto";

    const resultado = await postcss([
      tailwindcss({
        ...configuracao,
        content: [{ raw: [...classes].join(" "), extension: "html" }],
        corePlugins: { preflight: false },
      }),
    ]).process("@tailwind utilities;", { from: undefined });

    // Regra 10: «o Tailwind não gerou nada» e «a classe não existe» não podem
    // dar o mesmo resultado.
    expect(classes.has(SENTINELA), "guarda: o esqueleto não escreveu classe nenhuma").toBe(true);
    expect(
      resultado.css,
      "guarda: o Tailwind não gerou nada — falha da medição, não do esqueleto",
    ).toContain(seletor(SENTINELA));

    const emFalta = [...classes].filter((classe) => !resultado.css.includes(seletor(classe)));
    expect(emFalta, "classes que o Tailwind não gera e desaparecem sem erro").toEqual([]);
    // R-03, D3.5: a altura nova passa pelo Tailwind de verdade, como as outras.
    expect(classes.has("h-[var(--texto-titulo)]"), "guarda: a altura titulo não foi escrita").toBe(
      true,
    );
  });

  it("R-03, D3.2: o bg-esqueleto é o --cor-esqueleto, sem recurso ao fio interno", async () => {
    // Com o papel declarado em todos os âmbitos, um recurso só esconderia um
    // âmbito novo que se esquecesse dele.
    const resultado = await postcss([
      tailwindcss({
        ...configuracao,
        content: [{ raw: "bg-esqueleto", extension: "html" }],
        corePlugins: { preflight: false },
      }),
    ]).process("@tailwind utilities;", { from: undefined });
    const regra = /\.bg-esqueleto\s*\{([^}]*)\}/.exec(resultado.css);

    expect(regra, "guarda: o Tailwind não gerou o .bg-esqueleto").not.toBeNull();
    expect(regra?.[1]).toMatch(/background-color:\s*var\(--cor-esqueleto\)\s*;?\s*$/);
    expect(regra?.[1]).not.toContain("fio-interno");
  });
});

describe("RegiaoEmCarga", () => {
  it("ocupada: aria-busy=true, sem role, sem texto próprio, sem tabindex", () => {
    const { container } = render(
      <RegiaoEmCarga ocupada className="flex">
        <Esqueleto largura="full" />
      </RegiaoEmCarga>,
    );
    const regiao = container.firstElementChild as HTMLElement;

    expect(regiao.getAttribute("aria-busy")).toBe("true");
    expect(regiao.hasAttribute("role")).toBe(false);
    expect(regiao.hasAttribute("aria-live")).toBe(false);
    expect(regiao.hasAttribute("tabindex")).toBe(false);
    expect(regiao.textContent).toBe("");
    expect(regiao).toHaveClass("flex");
    expect(regiao.querySelector("a, button, [tabindex]")).toBeNull();
  });

  it("desocupada: sem aria-busy nenhum (nem «false»)", () => {
    const { container } = render(
      <RegiaoEmCarga ocupada={false}>
        <p>conteúdo</p>
      </RegiaoEmCarga>,
    );
    const regiao = container.firstElementChild as HTMLElement;

    expect(regiao.hasAttribute("aria-busy")).toBe(false);
    expect(regiao.textContent).toBe("conteúdo");
  });

  it("R-03, D3.5: como=main dá um <main aria-busy> sem role, para a abertura da gestão", () => {
    const { container } = render(
      <RegiaoEmCarga ocupada como="main" className="mx-auto">
        <Esqueleto largura="1/2" altura="titulo" />
      </RegiaoEmCarga>,
    );
    const regiao = container.firstElementChild as HTMLElement;

    expect(regiao.tagName).toBe("MAIN");
    expect(regiao.getAttribute("aria-busy")).toBe("true");
    expect(regiao.hasAttribute("role")).toBe(false);
    expect(regiao.hasAttribute("aria-live")).toBe(false);
    expect(regiao.textContent).toBe("");
    expect(regiao).toHaveClass("mx-auto");
  });

  it("como=ul dá uma lista, para a grelha da galeria", () => {
    const { container } = render(
      <RegiaoEmCarga ocupada como="ul">
        <li />
      </RegiaoEmCarga>,
    );

    expect(container.firstElementChild?.tagName).toBe("UL");
  });
});
