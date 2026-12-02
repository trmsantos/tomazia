/**
 * R-03, 3.6 e D3.4 — a ementa da gestão no estilo B: só o que se desenha muda.
 * Os controlos da F4-02 (D4) têm os testes dos outros ficheiros e ficam como estão.
 *
 * Lê classes porque o que interessa é que a ementa use as funções partilhadas
 * (`classesDeChip`, `classesDeCartao`) e não cópias; a cor e a medida pintadas
 * medem-se no e2e (`e2e/gestao-ementa.spec.ts`).
 */
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { classesDeCartao } from "../../../components/ui/Cartao";
import { classesDeChip } from "../../../components/ui/Chip";
import { IconeDeLupa } from "../../../components/ui/IconeDeLupa";
import { TEXTOS_DA_EMENTA_GESTAO as T } from "../../../testes/gestao";
import {
  abrirEmenta,
  botaoDoPreco,
  campoDoPreco,
  linhaDe,
  obterFalso,
  prepararApi,
  secao,
  tocar,
} from "../../../testes/ementa-gestao";

vi.mock("../../../lib/api/gestao-ementa", () => ({
  obterEmentaGestao: vi.fn(),
  criarProduto: vi.fn(),
  alterarProduto: vi.fn(),
  reordenarProdutos: vi.fn(),
}));

afterEach(() => {
  cleanup();
});

function classesDe(no: Element): string[] {
  return no.className.split(/\s+/).filter((c) => c !== "");
}
function chips(): HTMLElement[] {
  return within(screen.getByRole("navigation", { name: T.navegacaoDeCategorias })).getAllByRole(
    "link",
  );
}

describe("a ementa da gestão no estilo B", () => {
  it("os chips levam as classes de `classesDeChip` nos dois estados", async () => {
    prepararApi();
    await abrirEmenta("/gestao/ementa?categoria=garrafeira");
    const [inativo, ativo] = chips();
    expect(inativo).toBeDefined();
    expect(ativo).toHaveAttribute("aria-current", "true");
    for (const classe of classesDeChip(false).split(/\s+/)) {
      expect(classesDe(inativo as HTMLElement), classe).toContain(classe);
    }
    for (const classe of classesDeChip(true).split(/\s+/)) {
      expect(classesDe(ativo as HTMLElement), classe).toContain(classe);
    }
    expect(classesDe(ativo as HTMLElement)).not.toContain("rounded-pequeno");
  });

  it("o modo «Ordenar» pára os chips, à vista e sem a cápsula a mudar", async () => {
    prepararApi();
    await abrirEmenta("/gestao/ementa?categoria=garrafeira");
    await tocar(screen.getByRole("button", { name: T.ordenar }));
    for (const chip of chips()) {
      expect(chip).toHaveAttribute("aria-disabled", "true");
      expect(classesDe(chip)).toEqual(
        expect.arrayContaining(["rounded-cheio", "opacity-desativado"]),
      );
    }
  });

  it("a categoria não é um cartão; o produto é, em papel", async () => {
    prepararApi();
    await abrirEmenta("/gestao/ementa?categoria=garrafeira");
    const categoria = secao("Garrafeira");
    expect(classesDe(categoria)).not.toContain("superficie-painel");
    expect(classesDe(categoria)).not.toContain("p-4");
    const h2 = within(categoria).getByRole("heading", { level: 2 });
    expect(classesDe(h2)).toEqual(expect.arrayContaining(["font-seccao", "text-seccao"]));
    expect(classesDe(h2)).not.toContain("font-titulo");

    const linha = linhaDe("Vinho tinto da casa");
    for (const classe of classesDeCartao("papel").split(/\s+/)) {
      expect(classesDe(linha), classe).toContain(classe);
    }
    expect(classesDe(linha)).toEqual(expect.arrayContaining(["p-4", "gap-2"]));
    expect(classesDe(linha)).not.toContain("border-t");
  });

  it("o botão do preço é um botão de caixa clara, sem `tabular-nums`", async () => {
    prepararApi();
    await abrirEmenta("/gestao/ementa?categoria=garrafeira");
    const classes = classesDe(botaoDoPreco("Vinho tinto da casa", "6,50 €"));
    expect(classes).toEqual(
      expect.arrayContaining(["rounded-botao", "border-medio", "border-contorno", "bg-controlo"]),
    );
    expect(classes).not.toContain("tabular-nums");
    expect(classes).not.toContain("rounded-pequeno");
  });

  it("a pesquisa e a edição do preço são campos `rounded-campo` sobre `bg-controlo`", async () => {
    prepararApi();
    await abrirEmenta("/gestao/ementa?categoria=garrafeira");
    const pesquisa = screen.getByLabelText(T.pesquisa);
    expect(classesDe(pesquisa)).toEqual(expect.arrayContaining(["rounded-campo", "bg-controlo"]));
    expect(classesDe(pesquisa)).not.toContain("bg-transparent");
    await tocar(botaoDoPreco("Vinho tinto da casa", "6,50 €"));
    expect(classesDe(campoDoPreco())).toEqual(
      expect.arrayContaining(["rounded-campo", "bg-controlo"]),
    );
  });

  // R-03, Tarefa 12 (decisão 6 do Tomás, 2026-11-30): a lupa da ementa pública dentro do campo
  // de pesquisa, decorativa. O nome acessível do campo («Pesquisar produto») não muda, e o texto
  // escrito começa depois da lupa (`pl-12`, 48 px), sem a tapar.
  it("a pesquisa tem a lupa da ementa pública, aria-hidden, sem mudar o nome do campo", async () => {
    prepararApi();
    await abrirEmenta();
    const pesquisa = screen.getByRole("textbox", { name: T.pesquisa });
    expect(pesquisa).toHaveAccessibleName(T.pesquisa);
    const caixa = pesquisa.parentElement as HTMLElement;
    const lupa = caixa.querySelector("svg");
    expect(lupa, "a lupa está na caixa do campo").not.toBeNull();
    // Só a pesquisa tem lupa: nenhum outro sítio da ementa (antes de desenhar a de referência).
    expect(document.querySelectorAll('svg circle[r="6"]')).toHaveLength(1);
    const { container } = render(<IconeDeLupa />);
    expect(lupa?.outerHTML).toBe(container.innerHTML);
    expect(lupa?.getAttribute("aria-hidden")).toBe("true");
    const envolta = lupa?.parentElement as HTMLElement;
    expect(envolta.getAttribute("aria-hidden")).toBe("true");
    expect(classesDe(envolta)).toEqual(
      expect.arrayContaining(["pointer-events-none", "absolute", "text-texto-suave"]),
    );
    expect(classesDe(caixa)).toContain("relative");
    expect(classesDe(pesquisa)).toContain("pl-12");
    expect(classesDe(pesquisa)).not.toContain("px-3");
  });

  it("o modo «Ordenar»: a lista é um cartão de papel e a pega tem o canto do botão", async () => {
    prepararApi();
    await abrirEmenta("/gestao/ementa?categoria=garrafeira");
    await tocar(screen.getByRole("button", { name: T.ordenar }));
    const lista = secao("Garrafeira").querySelector("ul");
    expect(lista).not.toBeNull();
    for (const classe of classesDeCartao("papel").split(/\s+/)) {
      expect(classesDe(lista as Element), classe).toContain(classe);
    }
    expect(classesDe(lista as Element)).toContain("px-4");
    const pega = secao("Garrafeira").querySelector("[data-pega]");
    expect(classesDe(pega as Element)).toContain("rounded-botao");
    expect(classesDe(pega as Element)).not.toContain("rounded-pequeno");
  });

  it("o esqueleto vem da primitiva: três cápsulas, o título, três cartões escondidos", async () => {
    obterFalso.mockReturnValue(new Promise(() => undefined));
    await abrirEmenta();
    const regiao = document.querySelector('[aria-busy="true"]');
    expect(regiao).not.toBeNull();
    expect(regiao?.querySelectorAll(".bg-fio-interno")).toHaveLength(0);
    expect(regiao?.querySelectorAll(".superficie-painel")).toHaveLength(0);
    expect(regiao?.querySelectorAll(".bg-esqueleto.rounded-cheio.w-1\\/4")).toHaveLength(3);
    expect(regiao?.querySelectorAll(".bg-esqueleto.w-1\\/3")).toHaveLength(1);
    const cartoes = regiao?.querySelectorAll(".superficie-papel") ?? [];
    expect(cartoes).toHaveLength(3);
    for (const cartao of cartoes) {
      expect(cartao).toHaveAttribute("aria-hidden", "true");
      expect(cartao.querySelectorAll(".bg-esqueleto").length).toBe(2);
      expect(cartao.querySelector(".min-w-preco-gestao.flex-none")).not.toBeNull();
    }
  });

  it("o título é o `TituloDoDestino`", async () => {
    prepararApi();
    await abrirEmenta();
    const h1 = screen.getByRole("heading", { level: 1 });
    expect(classesDe(h1)).toEqual(expect.arrayContaining(["font-titulo", "text-titulo"]));
    expect(classesDe(h1.parentElement as HTMLElement)).toContain("lg:pt-8");
  });
});
