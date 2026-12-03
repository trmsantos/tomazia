/**
 * P-05, Task 10 (desenho 8.4) — o mapa do Google que só carrega ao tocar.
 *
 * **O que prova:** sem toque não há `<iframe>` nem nada do Google no DOM; depois
 * do toque há um só, com `src`, `title`, `referrerpolicy` e `sandbox` certos e
 * sem `loading`, `style` nem `allow`; o foco passa para o `<iframe>`; mostrar
 * não guarda nada; a escolha não persiste; a caixa e o `<iframe>` têm o mesmo
 * 4:3 pela classe.
 *
 * **O que deixa passar:** o tamanho real e o anel de foco (`e2e`, jsdom não
 * tem layout) e o pedido ao Google (rede, Playwright).
 */
import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { MAPA_DE_TESTE, TEXTOS_DO_MAPA } from "../../testes/visita-nos";
import { MapaAoTocar, SANDBOX_DO_MAPA, TITULO_DO_MAPA } from "./MapaAoTocar";

afterEach(() => {
  vi.restoreAllMocks();
});

function mostrar(): void {
  fireEvent.click(screen.getByRole("button", { name: TEXTOS_DO_MAPA.mostrarOMapa }));
}

function iframe(container: HTMLElement): HTMLIFrameElement {
  const encontrado = container.querySelector("iframe");
  if (encontrado === null) throw new Error("o <iframe> não está no DOM");
  return encontrado;
}

describe("antes do toque", () => {
  it("não há <iframe>, <link> nem <img> do Google; há a nota e o botão", () => {
    const { container } = render(<MapaAoTocar endereco={MAPA_DE_TESTE} />);

    expect(container.querySelector("iframe")).toBeNull();
    expect(container.querySelector("link")).toBeNull();
    expect(container.querySelector('img[src*="google"], link[href*="google"]')).toBeNull();
    expect(screen.getByText(TEXTOS_DO_MAPA.notaDoMapa)).toBeTruthy();
    expect(screen.getByRole("button", { name: TEXTOS_DO_MAPA.mostrarOMapa })).toBeTruthy();
  });

  it("os textos exportados são os validados", () => {
    expect(TITULO_DO_MAPA).toBe(TEXTOS_DO_MAPA.tituloDoMapa);
  });

  it("a caixa tem 4:3 e nenhum style", () => {
    const { container } = render(<MapaAoTocar endereco={MAPA_DE_TESTE} />);
    const caixa = screen.getByText(TEXTOS_DO_MAPA.notaDoMapa).parentElement;

    expect(caixa?.classList.contains("aspect-[4/3]")).toBe(true);
    expect(caixa?.hasAttribute("style")).toBe(false);
    expect(container.querySelector("[style]")).toBeNull();
  });
});

describe("depois do toque", () => {
  it("aparece um só <iframe> com os atributos certos", () => {
    const { container } = render(<MapaAoTocar endereco={MAPA_DE_TESTE} />);
    mostrar();

    expect(container.querySelectorAll("iframe")).toHaveLength(1);
    const f = iframe(container);
    expect(f.getAttribute("src")).toBe(MAPA_DE_TESTE);
    expect(f.title).toBe(TITULO_DO_MAPA);
    expect(f.getAttribute("referrerpolicy")).toBe("no-referrer");
    expect(f.getAttribute("sandbox")).toBe(SANDBOX_DO_MAPA);
    expect(SANDBOX_DO_MAPA).not.toContain("allow-top-navigation");
    for (const atributo of ["loading", "style", "allow"]) {
      expect(f.hasAttribute(atributo), atributo).toBe(false);
    }
  });

  it("o botão sai do DOM e o foco vai para o <iframe>", () => {
    const { container } = render(<MapaAoTocar endereco={MAPA_DE_TESTE} />);
    mostrar();

    expect(screen.queryByRole("button", { name: TEXTOS_DO_MAPA.mostrarOMapa })).toBeNull();
    expect(document.activeElement).toBe(iframe(container));
  });

  it("o invólucro do <iframe> leva o anel de foco com as classes do anel global", () => {
    const { container } = render(<MapaAoTocar endereco={MAPA_DE_TESTE} />);
    mostrar();
    const involucro = iframe(container).parentElement;

    expect(involucro?.classList.contains("outline-foco")).toBe(true);
    expect(involucro?.classList.contains("outline-offset-foco")).toBe(true);
    expect(involucro?.hasAttribute("style")).toBe(false);
  });

  it("o <iframe> tem 4:3 e nenhum style", () => {
    const { container } = render(<MapaAoTocar endereco={MAPA_DE_TESTE} />);
    mostrar();
    const f = iframe(container);

    expect(f.classList.contains("aspect-[4/3]")).toBe(true);
    expect(f.hasAttribute("style")).toBe(false);
  });

  it("não escreve em Storage nem em cookies", () => {
    const setItem = vi.spyOn(Storage.prototype, "setItem");
    const antes = document.cookie;
    render(<MapaAoTocar endereco={MAPA_DE_TESTE} />);
    mostrar();

    expect(setItem).not.toHaveBeenCalled();
    expect(document.cookie).toBe(antes);
  });

  it("montar de novo volta a mostrar a caixa", () => {
    const primeira = render(<MapaAoTocar endereco={MAPA_DE_TESTE} />);
    mostrar();
    primeira.unmount();

    const { container } = render(<MapaAoTocar endereco={MAPA_DE_TESTE} />);

    expect(container.querySelector("iframe")).toBeNull();
    expect(screen.getByRole("button", { name: TEXTOS_DO_MAPA.mostrarOMapa })).toBeTruthy();
  });
});
