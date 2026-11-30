/**
 * R-01 — Cartão (secção 6.9 de `docs/ecras/R-01.md`).
 *
 * Duas pastas de classes e um elemento à escolha. O círculo do destaque é um
 * `::after` em `global.css` e não se vê no jsdom: o que se prende aqui é a
 * classe que o liga (`cartao-destaque`) e a ausência de `style`, que a CSP
 * bloqueia em produção. O CSS está em `src/styles/forma.test.ts`.
 */
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { Cartao, classesDeCartao } from "./Cartao";

function classesDe(elemento: HTMLElement): string[] {
  return elemento.className.split(/\s+/).filter((classe) => classe.length > 0);
}

describe("Cartao", () => {
  it("por omissão é de papel, com o raio do cartão e a aresta de baixo", () => {
    render(<Cartao>x</Cartao>);

    const classes = classesDe(screen.getByText("x"));
    for (const esperada of [
      "superficie-papel",
      "rounded-cartao",
      "border-b",
      "border-contorno-superficie",
      "p-4",
    ]) {
      expect(classes).toContain(esperada);
    }
    expect(classes).not.toContain("cartao-destaque");
  });

  it("o destaque leva o círculo, o raio grande e px-4 py-6 (não p-6)", () => {
    render(<Cartao tom="destaque">x</Cartao>);

    const classes = classesDe(screen.getByText("x"));
    for (const esperada of [
      "superficie-destaque",
      "cartao-destaque",
      "relative",
      "overflow-hidden",
      "rounded-grande",
      "px-4",
      "py-6",
    ]) {
      expect(classes).toContain(esperada);
    }
    // Com `p-6` o nome do bar parte em duas linhas a 360 px.
    expect(classes).not.toContain("p-6");
    expect(classes).not.toContain("superficie-papel");
  });

  it.each(["div", "section", "article", "li"] as const)("como=%s dá um <%s>", (como) => {
    render(<Cartao como={como}>x</Cartao>);

    expect(screen.getByText("x").tagName).toBe(como.toUpperCase());
  });

  it("por omissão é uma <div>", () => {
    render(<Cartao>x</Cartao>);

    expect(screen.getByText("x").tagName).toBe("DIV");
  });

  it("nenhum dos tons tem atributo style", () => {
    const { container } = render(
      <>
        <Cartao>a</Cartao>
        <Cartao tom="destaque">b</Cartao>
      </>,
    );

    expect(container.querySelectorAll("[style]")).toHaveLength(0);
  });

  it("escondido: o cartão do esqueleto sai da árvore de acessibilidade", () => {
    // R-02 / ADR 0024: o esqueleto de um cartão é o próprio cartão com
    // `aria-hidden`, sem um <div> à volta só para o levar.
    const { container } = render(
      <>
        <Cartao escondido>a</Cartao>
        <Cartao>b</Cartao>
      </>,
    );
    const [escondido, visivel] = [...container.children];

    expect(escondido?.getAttribute("aria-hidden")).toBe("true");
    expect(visivel?.hasAttribute("aria-hidden")).toBe(false);
  });

  // R-03, D5: as classes do cartão sem o espaçamento, para os sítios onde o
  // cartão é uma <section aria-labelledby>, um <ul> ou um <div> com lg:w-3/5,
  // que o `Cartao` não aceita. Exatamente estas, sem mais nem menos.
  it("R-03, D5: classesDeCartao devolve as classes de cada tom, sem o espaçamento", () => {
    expect(classesDeCartao("papel")).toBe(
      "superficie-papel rounded-cartao border-b border-contorno-superficie",
    );
    expect(classesDeCartao("destaque")).toBe(
      "superficie-destaque cartao-destaque relative overflow-hidden rounded-grande",
    );
  });

  it("R-03, D5: o Cartao é classesDeCartao mais o espaçamento, sem mudança de resultado", () => {
    const { container } = render(
      <>
        <Cartao>a</Cartao>
        <Cartao tom="destaque">b</Cartao>
      </>,
    );
    const [papel, destaque] = [...container.children];

    expect(papel?.getAttribute("class")).toBe(
      "superficie-papel rounded-cartao border-b border-contorno-superficie p-4",
    );
    expect(destaque?.getAttribute("class")).toBe(
      "superficie-destaque cartao-destaque relative overflow-hidden rounded-grande px-4 py-6",
    );
  });
});
