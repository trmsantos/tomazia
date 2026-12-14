/**
 * R-05: o fundo em vídeo.
 *
 * **Prova:** o primeiro render não tem `src` nem `autoplay` (a página pinta
 * antes de o vídeo ser pedido); o `src` só chega depois do `load` da janela,
 * ou logo, se esse `load` já passou; pausar pára e retomar toca outra vez; e
 * um `play()` recusado (poupança de energia do iOS) não deixa rejeições por
 * tratar.
 *
 * **Deixa passar:** o pedido de rede, que é de `e2e/fundo-video.spec.ts`.
 */
import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import urlDoVideo from "../../assets/fundo/fundo-720.mp4";
import { FundoEmVideo } from "./FundoEmVideo";

let play: ReturnType<typeof vi.spyOn>;
let pause: ReturnType<typeof vi.spyOn>;

/** O jsdom não implementa `play` nem `pause`. */
beforeEach(() => {
  play = vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
  pause = vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
});

function lerVideo(contentor: HTMLElement): HTMLVideoElement {
  const video = contentor.querySelector("video");
  if (video === null) throw new Error("não há <video>");
  return video;
}

function estadoDoDocumento(estado: DocumentReadyState): void {
  vi.spyOn(document, "readyState", "get").mockReturnValue(estado);
}

describe("o primeiro render", () => {
  it("tem poster e não tem src nem autoplay", () => {
    estadoDoDocumento("loading");
    const { container } = render(<FundoEmVideo ativo />);
    const video = lerVideo(container);

    expect(video.getAttribute("poster")).toBe("/fundo/fundo-720.webp");
    expect(video.muted).toBe(true);
    expect(video.loop).toBe(true);
    expect(video.getAttribute("playsinline")).not.toBeNull();
    expect(video.getAttribute("preload")).toBe("none");
    expect(video.getAttribute("aria-hidden")).toBe("true");
    expect(video.hasAttribute("src")).toBe(false);
    expect(video.hasAttribute("autoplay")).toBe(false);

    const veu = container.querySelector(".fundo-video-veu");
    expect(veu).not.toBeNull();
    expect(veu?.getAttribute("aria-hidden")).toBe("true");
  });
});

describe("quando o vídeo começa", () => {
  it("espera pelo `load` da janela", () => {
    estadoDoDocumento("loading");
    const { container } = render(<FundoEmVideo ativo />);
    const video = lerVideo(container);

    expect(video.hasAttribute("src")).toBe(false);
    expect(play).not.toHaveBeenCalled();

    act(() => {
      window.dispatchEvent(new Event("load"));
    });

    expect(video.getAttribute("src")).toBe(urlDoVideo);
    expect(play).toHaveBeenCalledTimes(1);
  });

  it("começa logo se o `load` já aconteceu (Review Focus 1)", () => {
    estadoDoDocumento("complete");
    const { container } = render(<FundoEmVideo ativo />);

    expect(lerVideo(container).getAttribute("src")).toBe(urlDoVideo);
    expect(play).toHaveBeenCalledTimes(1);
  });

  it("não começa nunca com `ativo` falso, nem depois do `load`", () => {
    estadoDoDocumento("loading");
    const { container } = render(<FundoEmVideo ativo={false} />);
    act(() => {
      window.dispatchEvent(new Event("load"));
    });

    expect(lerVideo(container).hasAttribute("src")).toBe(false);
    expect(play).not.toHaveBeenCalled();
  });
});

describe("retomar depois do `load`", () => {
  it("pausado desde o início: o `load` passa e retomar começa o vídeo", () => {
    estadoDoDocumento("loading");
    const { container, rerender } = render(<FundoEmVideo ativo={false} />);
    act(() => {
      window.dispatchEvent(new Event("load"));
    });
    expect(lerVideo(container).hasAttribute("src")).toBe(false);

    rerender(<FundoEmVideo ativo />);
    expect(lerVideo(container).getAttribute("src")).toBe(urlDoVideo);
    expect(play).toHaveBeenCalledTimes(1);
  });

  it("pausado antes do `load` e retomado depois dele começa o vídeo", () => {
    estadoDoDocumento("loading");
    const { container, rerender } = render(<FundoEmVideo ativo />);
    rerender(<FundoEmVideo ativo={false} />);
    act(() => {
      window.dispatchEvent(new Event("load"));
    });

    rerender(<FundoEmVideo ativo />);
    expect(lerVideo(container).getAttribute("src")).toBe(urlDoVideo);
    expect(play).toHaveBeenCalledTimes(1);
  });
});

describe("pausar e retomar", () => {
  it("pára ao perder `ativo`, mantém o src, e toca outra vez ao voltar", () => {
    estadoDoDocumento("complete");
    const { container, rerender } = render(<FundoEmVideo ativo />);
    expect(play).toHaveBeenCalledTimes(1);

    rerender(<FundoEmVideo ativo={false} />);
    expect(pause).toHaveBeenCalledTimes(1);
    expect(lerVideo(container).getAttribute("src")).toBe(urlDoVideo);

    rerender(<FundoEmVideo ativo />);
    expect(play).toHaveBeenCalledTimes(2);
  });
});

describe("um `play()` recusado (Review Focus 3)", () => {
  it("não lança e não deixa rejeições por tratar", async () => {
    const rejeicoes: unknown[] = [];
    const ouvir = (evento: Event): void => {
      rejeicoes.push(evento);
    };
    window.addEventListener("unhandledrejection", ouvir);
    play.mockReturnValue(Promise.reject(new DOMException("NotAllowedError")));
    estadoDoDocumento("complete");

    expect(() => render(<FundoEmVideo ativo />)).not.toThrow();
    await new Promise((continuar) => setTimeout(continuar, 0));

    window.removeEventListener("unhandledrejection", ouvir);
    expect(rejeicoes).toHaveLength(0);
  });
});
