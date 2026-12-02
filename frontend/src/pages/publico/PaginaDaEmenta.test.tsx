/**
 * P-01 (ADR 0025): a página da ementa é um `<main>` com o "Voltar" por cima do
 * `<h1>`. O "Voltar" é uma ligação a sério (`href="/"`); só o clique simples é
 * do `App`, o resto (Ctrl, botão do meio) é do browser.
 */
import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { obterEmenta } from "../../lib/api/publico";
import { EMENTA_DE_TESTE } from "../../testes/ementa";
import { instalarDeslocamento, instalarMatchMedia } from "../../testes/jsdom-da-ementa";
import { TEXTOS_DA_ROTA } from "../../testes/rota";
import { PaginaDaEmenta } from "./PaginaDaEmenta";

// P-01, Menu (Tomás 2026-11-30): o texto visível diz «menu» e o endereço é `/menu`; os nomes internos ficam.

vi.mock("../../lib/api/publico", () => ({ obterEmenta: vi.fn() }));

let restaurar: Array<() => void> = [];

beforeEach(() => {
  restaurar = [instalarDeslocamento().restaurar, instalarMatchMedia().restaurar];
  vi.mocked(obterEmenta).mockResolvedValue(EMENTA_DE_TESTE);
});

afterEach(() => {
  for (const desfazer of restaurar) desfazer();
});

describe("a página da ementa", () => {
  it('o "Voltar" é uma ligação para `/` e vem antes do <h1> "Menu"', async () => {
    render(<PaginaDaEmenta escondida={false} aoVoltar={vi.fn()} />);

    const voltar = screen.getByRole("link", { name: TEXTOS_DA_ROTA.voltar });
    expect(voltar).toHaveAttribute("href", "/");
    const titulo = await screen.findByRole("heading", { level: 1, name: "Menu" });
    expect(voltar.compareDocumentPosition(titulo) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("um clique simples chama `aoVoltar` uma vez e impede o browser", () => {
    const aoVoltar = vi.fn();
    render(<PaginaDaEmenta escondida={false} aoVoltar={aoVoltar} />);
    const voltar = screen.getByRole("link", { name: TEXTOS_DA_ROTA.voltar });

    const evento = new MouseEvent("click", { bubbles: true, cancelable: true, button: 0 });
    voltar.dispatchEvent(evento);

    expect(aoVoltar).toHaveBeenCalledTimes(1);
    expect(evento.defaultPrevented).toBe(true);
  });

  it("com Ctrl não chama `aoVoltar` e deixa o browser (o clique segue por omissão)", () => {
    const aoVoltar = vi.fn();
    render(<PaginaDaEmenta escondida={false} aoVoltar={aoVoltar} />);
    const voltar = screen.getByRole("link", { name: TEXTOS_DA_ROTA.voltar });

    // Um ouvinte em `document` (depois do React) guarda o que ele deixou e cancela a navegação do jsdom.
    let deixado: boolean | null = null;
    const ouvinte = (e: Event): void => {
      deixado = e.defaultPrevented;
      e.preventDefault();
    };
    document.addEventListener("click", ouvinte);
    try {
      fireEvent.click(voltar, { ctrlKey: true });
    } finally {
      document.removeEventListener("click", ouvinte);
    }

    expect(deixado).toBe(false);
    expect(aoVoltar).not.toHaveBeenCalled();
  });

  it("`escondida` põe `hidden` no <main>; visível, não", () => {
    const { container, rerender } = render(<PaginaDaEmenta escondida={false} aoVoltar={vi.fn()} />);
    const principal = container.querySelector("main");
    expect(principal, "não encontrei o <main>").not.toBeNull();
    expect(principal).not.toHaveAttribute("hidden");

    rerender(<PaginaDaEmenta escondida aoVoltar={vi.fn()} />);
    expect(container.querySelector("main")).toHaveAttribute("hidden");
  });

  it("o <main> da ementa não leva o id `conteudo` (é da inicial)", () => {
    const { container } = render(<PaginaDaEmenta escondida={false} aoVoltar={vi.fn()} />);
    expect(container.querySelector("main")).not.toHaveAttribute("id", "conteudo");
  });
});
