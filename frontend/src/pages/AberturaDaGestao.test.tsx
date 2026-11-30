/**
 * R-03, 3.2 — a abertura da gestão em esqueleto. Prova a estrutura (região em
 * carga, barra, título, cartões, e a variante do login sem barra); as medidas
 * são do e2e (`e2e/gestao.spec.ts`).
 */
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import {
  AAbrirAGestao,
  CLASSES_DA_BARRA_DA_GESTAO,
  CLASSES_DO_CONTEUDO_DA_GESTAO,
} from "./AberturaDaGestao";

describe("com barra", () => {
  it("um <main aria-busy> sem texto, sem role=status, sem botões nem ligações", () => {
    const { container } = render(<AAbrirAGestao comBarra />);

    const regiao = container.querySelector("main");
    expect(regiao).toHaveAttribute("aria-busy", "true");
    expect(regiao?.getAttribute("role")).toBeNull();
    expect(container.textContent).toBe("");
    expect(container.querySelector("[role='status'], button, a, input")).toBeNull();
  });

  it("a barra é um bloco aria-hidden com as classes da <nav> e cinco células com esqueleto", () => {
    const { container } = render(<AAbrirAGestao comBarra />);

    const barra = container.querySelector<HTMLElement>(".barra-flutuante-da-gestao");
    expect(barra).not.toBeNull();
    expect(barra).toHaveAttribute("aria-hidden", "true");
    for (const classe of CLASSES_DA_BARRA_DA_GESTAO.split(" ")) {
      expect(barra?.classList.contains(classe), classe).toBe(true);
    }
    expect(barra?.querySelectorAll(".bg-esqueleto")).toHaveLength(5);
  });

  it("o <main> usa as classes do conteúdo da gestão, e o esqueleto é o do título e de dois cartões", () => {
    const { container } = render(<AAbrirAGestao comBarra />);

    const regiao = container.querySelector("main");
    for (const classe of CLASSES_DO_CONTEUDO_DA_GESTAO.split(" ")) {
      expect(regiao?.classList.contains(classe), classe).toBe(true);
    }
    expect(regiao?.querySelector(".h-\\[var\\(--texto-titulo\\)\\]")).not.toBeNull();
    expect(regiao?.querySelectorAll('[aria-hidden="true"].superficie-papel')).toHaveLength(2);
  });

  it("não usa bg-fio-interno nem animação (ADR 0024)", () => {
    const { container } = render(<AAbrirAGestao comBarra />);
    expect(container.innerHTML).not.toContain("bg-fio-interno");
    expect(container.innerHTML).not.toContain("animate-");
  });
});

describe("sem barra (o login)", () => {
  it("a faixa do Entrar e a folha creme, sem barra e sem texto", () => {
    const { container } = render(<AAbrirAGestao comBarra={false} />);

    expect(container.querySelector(".barra-flutuante-da-gestao")).toBeNull();
    expect(container.querySelector("main")).toHaveAttribute("aria-busy", "true");
    expect(container.querySelector(".superficie-destaque")).not.toBeNull();
    expect(container.textContent).toBe("");
    expect(container.querySelector("[role='status'], button, a, input")).toBeNull();
  });
});
