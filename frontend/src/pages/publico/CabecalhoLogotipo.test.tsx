/**
 * F3-08, secção 8 (componente): o logótipo do cabeçalho, em jsdom.
 *
 * É a versão barata dos testes de `e2e/logotipo.spec.ts`: o que se pode
 * provar sem layout (atributos, estrutura, a ligação e o clique). Tamanhos
 * reais, `srcset` escolhido, círculo desenhado e anel de foco são do browser.
 *
 * R-02, D4: o `<h1>` passou a ser o texto «Bar da Tomazia» do cartão de cima
 * (`CartaoDeCima.tsx`); a imagem continua decorativa (`alt=""`) e fora do
 * `<h1>`.
 *
 * R-04 (ADR 0031, substitui a parte «não é uma ligação» da D4): o logótipo
 * fica dentro de um `<a href="/">` chamado «Bar da Tomazia, página inicial». O nome está no
 * `aria-label` da ligação e a imagem continua com `alt=""`, como os outros
 * controlos só com imagem do projeto (o «Abrir pesquisa» da ementa, o
 * `rotulo` do `Botao`). Só o clique simples é do site; Ctrl, Cmd, Shift, Alt e
 * o botão do meio ficam com o browser. O que o clique faz (ir ao topo ou
 * mudar de página) decide o `App` (`App.test.tsx`).
 */
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import {
  ID_DO_DESTINO_DO_SALTO_NA_INICIAL,
  INFO_SEM_REDE,
  TEXTOS_DO_WIFI,
} from "../../testes/cabecalho";
import { Cabecalho } from "./Cabecalho";

function logotipo(container: HTMLElement): HTMLImageElement {
  const img = container.querySelector<HTMLImageElement>("header img");
  expect(img, "o cabeçalho não tem <img>: falta o logótipo").not.toBeNull();
  return img as HTMLImageElement;
}

function desenhar(aoIrParaOInicio: () => void = () => undefined) {
  return render(
    <Cabecalho
      info={{ estado: "pronto", info: INFO_SEM_REDE }}
      destinoDoSalto={ID_DO_DESTINO_DO_SALTO_NA_INICIAL}
      aoIrParaOInicio={aoIrParaOInicio}
    />,
  );
}

function ligacao(): HTMLAnchorElement {
  return screen.getByRole("link", { name: TEXTOS_DO_WIFI.paginaInicial }) as HTMLAnchorElement;
}

describe("o logótipo do cabeçalho (R-02, D4)", () => {
  it("é um <img> decorativo, 44×44, sem lazy e com srcset 1x/2x/3x", () => {
    const { container } = desenhar();
    const img = logotipo(container);

    expect(img.getAttribute("alt"), "o nome está no aria-label da ligação").toBe("");
    expect(img.getAttribute("width")).toBe("44");
    expect(img.getAttribute("height")).toBe("44");
    expect(img.getAttribute("src")).toBe("/marca/logo-88.webp");
    expect(img.getAttribute("srcset")).toBe(
      "/marca/logo-44.webp 1x, /marca/logo-88.webp 2x, /marca/logo-132.webp 3x",
    );
    expect(img.getAttribute("loading")).not.toBe("lazy");
    expect(img.getAttribute("style"), "sem style inline (CSP, ADR 0008)").toBeNull();
  });

  it("não está dentro de um <h1>, e o cabeçalho não tem <h1>", () => {
    const { container } = render(
      <Cabecalho
        info={{ estado: "a-carregar" }}
        destinoDoSalto={ID_DO_DESTINO_DO_SALTO_NA_INICIAL}
        aoIrParaOInicio={() => undefined}
      />,
    );
    const img = logotipo(container);

    expect(img.closest("h1")).toBeNull();
    expect(container.querySelectorAll("h1")).toHaveLength(0);
    expect(screen.queryAllByRole("heading", { level: 1 })).toHaveLength(0);
  });
});

describe("o logótipo volta ao início (R-04, ADR 0031)", () => {
  it('é um <a href="/"> chamado «Bar da Tomazia, página inicial», com o logótipo lá dentro', () => {
    const { container } = desenhar();
    const a = ligacao();

    expect(a.tagName).toBe("A");
    expect(a).toHaveAttribute("href", "/");
    expect(a).toHaveAttribute("aria-label", TEXTOS_DO_WIFI.paginaInicial);
    expect(a.contains(logotipo(container)), "o <img> vive dentro da ligação").toBe(true);
    expect(a.closest("header"), "a ligação é do cabeçalho").not.toBeNull();
    expect(a.getAttribute("style"), "sem style inline (CSP, ADR 0008)").toBeNull();
    expect(a).not.toHaveAttribute("tabindex");
    expect(a).not.toHaveAttribute("target");
  });

  it("o anel é redondo, como o logótipo, e a ligação não encolhe", () => {
    desenhar();
    const classes = ligacao().classList;
    for (const classe of ["rounded-cheio", "shrink-0"]) {
      expect(classes.contains(classe), `a ligação devia ter «${classe}»`).toBe(true);
    }
  });

  it("vem depois da ligação de salto e antes do «WiFi»", () => {
    const { container } = desenhar();
    // Os da Folha do WiFi (o «Fechar») vivem num `<dialog>` fechado, fora da ordem.
    const controlos = [...container.querySelectorAll<HTMLElement>("a[href], button")].filter(
      (controlo) => controlo.closest("dialog") === null,
    );
    expect(controlos.map((c) => c.getAttribute("aria-label") ?? c.textContent)).toEqual([
      TEXTOS_DO_WIFI.saltar,
      TEXTOS_DO_WIFI.paginaInicial,
      TEXTOS_DO_WIFI.wifi,
    ]);
  });

  it("um clique simples é do site: não deixa o browser seguir e pede ao App", () => {
    const aoIr = vi.fn();
    desenhar(aoIr);

    const seguiuOPadrao = fireEvent.click(ligacao(), { button: 0 });

    expect(seguiuOPadrao, "o clique simples leva preventDefault").toBe(false);
    expect(aoIr).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["Ctrl", { ctrlKey: true }],
    ["Cmd", { metaKey: true }],
    ["Shift", { shiftKey: true }],
    ["Alt", { altKey: true }],
    ["o botão do meio", { button: 1 }],
  ])("com %s o clique é do browser: nem preventDefault nem pedido ao App", (_nome, opcoes) => {
    const aoIr = vi.fn();
    desenhar(aoIr);

    const seguiuOPadrao = fireEvent.click(ligacao(), { button: 0, ...opcoes });

    expect(seguiuOPadrao, "o browser abre onde a pessoa pediu").toBe(true);
    expect(aoIr).not.toHaveBeenCalled();
  });

  it("o botão «WiFi» continua no cabeçalho", () => {
    desenhar();
    expect(screen.getByRole("button", { name: TEXTOS_DO_WIFI.wifi })).toBeInTheDocument();
  });
});
