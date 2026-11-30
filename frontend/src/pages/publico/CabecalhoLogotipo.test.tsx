/**
 * F3-08, secção 8 (componente): o logótipo do cabeçalho, em jsdom.
 *
 * É a versão barata dos testes de `e2e/logotipo.spec.ts`: o que se pode
 * provar sem layout (atributos, estrutura, ausência de ligação e de
 * `tabindex`). Tamanhos reais, `srcset` escolhido e círculo desenhado são do
 * browser.
 *
 * R-02, D4: substitui a F3-08. O `<h1>` passou a ser o texto «Bar da Tomazia»
 * do cartão de cima (`CartaoDeCima.tsx`); o logótipo fica decorativo
 * (`alt=""`) e sai do `<h1>`. O leitor de ecrã ouve o nome uma vez, no título.
 */
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { ID_DO_DESTINO_DO_SALTO_NA_INICIAL, INFO_SEM_REDE } from "../../testes/cabecalho";
import { Cabecalho } from "./Cabecalho";

function logotipo(container: HTMLElement): HTMLImageElement {
  const img = container.querySelector<HTMLImageElement>("header img");
  expect(img, "o cabeçalho não tem <img>: falta o logótipo").not.toBeNull();
  return img as HTMLImageElement;
}

describe("o logótipo do cabeçalho (R-02, D4)", () => {
  it("é um <img> decorativo, 44×44, sem lazy e com srcset 1x/2x/3x", () => {
    const { container } = render(
      <Cabecalho
        info={{ estado: "pronto", info: INFO_SEM_REDE }}
        destinoDoSalto={ID_DO_DESTINO_DO_SALTO_NA_INICIAL}
      />,
    );
    const img = logotipo(container);

    expect(img.getAttribute("alt"), "D4: decorativo, o nome está no <h1> do cartão").toBe("");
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
      />,
    );
    const img = logotipo(container);

    expect(img.closest("h1")).toBeNull();
    expect(container.querySelectorAll("h1")).toHaveLength(0);
    expect(screen.queryAllByRole("heading", { level: 1 })).toHaveLength(0);
  });

  it("não é uma ligação, não é focável, e o botão «WiFi» continua", () => {
    const { container } = render(
      <Cabecalho info={{ estado: "falhou" }} destinoDoSalto={ID_DO_DESTINO_DO_SALTO_NA_INICIAL} />,
    );
    const img = logotipo(container);

    expect(img.closest("a, button")).toBeNull();
    expect(img.hasAttribute("tabindex")).toBe(false);
    expect(screen.getByRole("button", { name: "WiFi" })).toBeInTheDocument();
  });
});
