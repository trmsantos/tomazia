/**
 * R-03, D5 — o título de cada destino da gestão.
 *
 * O `<h1 tabIndex={-1}>` estava copiado em sete sítios (o Mais, o Início, a
 * Ementa, os Eventos, a Galeria, as Definições e os Clientes). Passa a um
 * componente, com as classes do R-03 D5. O `tabIndex={-1}` é o que deixa o
 * `AppGestao` levar o foco para o título ao mudar de destino, sem o pôr na
 * ordem de tabulação.
 */
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { TituloDoDestino } from "./TituloDoDestino";

// P-01, Menu (Tomás 2026-11-30): o texto visível diz «menu» e o endereço é `/menu`; os nomes internos ficam.

describe("TituloDoDestino", () => {
  it("é um heading de nível 1 com o texto que recebe", () => {
    render(<TituloDoDestino>Ementa</TituloDoDestino>);

    const titulo = screen.getByRole("heading", { level: 1, name: "Menu" });
    expect(titulo.tagName).toBe("H1");
  });

  it("recebe o foco por programa e não entra na ordem de tabulação", () => {
    render(<TituloDoDestino>Ementa</TituloDoDestino>);

    expect(screen.getByRole("heading", { level: 1 })).toHaveAttribute("tabindex", "-1");
  });

  it("tem exatamente as classes do R-03 D5", () => {
    render(<TituloDoDestino>Ementa</TituloDoDestino>);

    // `font-titulo` traz o peso: nunca com `font-normal|medio|forte` (R-01, 3).
    expect(screen.getByRole("heading", { level: 1 }).getAttribute("class")).toBe(
      "pb-3 pt-4 font-titulo text-titulo text-texto lg:pt-8",
    );
  });

  it("não traz style inline", () => {
    render(<TituloDoDestino>Ementa</TituloDoDestino>);

    expect(screen.getByRole("heading", { level: 1 })).not.toHaveAttribute("style");
  });
});
