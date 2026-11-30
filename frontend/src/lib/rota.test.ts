/**
 * P-01 (ADR 0025): o encaminhamento público, sem biblioteca. A ementa passa a
 * ter endereço próprio (`/ementa`) e o site precisa de saber ir e voltar sem
 * recarregar e sem apanhar cliques que não são seus.
 */
import { act, fireEvent, render, screen } from "@testing-library/react";
import { createElement, type ReactElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { irPara } from "../testes/rota";
import {
  ancoraAntigaPara,
  aoClicarLigacaoInterna,
  lerEstado,
  navegar,
  posicaoAoSair,
  esquecerPosicoesParaTestes,
  rotaDe,
  useRota,
} from "./rota";

afterEach(() => {
  irPara("/");
  esquecerPosicoesParaTestes();
  vi.restoreAllMocks();
});

function definirScrollY(valor: number): void {
  Object.defineProperty(window, "scrollY", { value: valor, configurable: true, writable: true });
}

describe("rotaDe", () => {
  it.each([
    ["/ementa", "ementa"],
    ["/ementa/", "ementa"],
    ["/", "inicial"],
    ["/Ementa", "inicial"],
    ["/ementa/x", "inicial"],
    ["/qualquer", "inicial"],
    ["", "inicial"],
  ])("%j -> %s", (caminho, pagina) => {
    expect(rotaDe(caminho)).toEqual({ pagina });
  });
});

describe("lerEstado", () => {
  it.each([
    ["null", null],
    ["undefined", undefined],
    ["o estado da gestão", { gestao: true, destino: "/gestao" }],
    ["tomazia: 2", { tomazia: 2 }],
    ["scrollY negativo", { tomazia: 1, scrollY: -1 }],
    ["scrollY NaN", { tomazia: 1, scrollY: Number.NaN }],
    ["de desconhecido", { tomazia: 1, de: "gestao" }],
  ])("recusa %s", (_nome, valor) => {
    expect(lerEstado(valor)).toBeNull();
  });

  it.each([{ tomazia: 1 }, { tomazia: 1, de: "inicial", scrollY: 120 }])("aceita %j", (valor) => {
    expect(lerEstado(valor)).toEqual(valor);
  });
});

describe("ancoraAntigaPara", () => {
  it.each([
    ["/", "", "#ementa", "/ementa"],
    ["/", "?x=1", "#lista-da-ementa", "/ementa?x=1"],
    ["/", "", "#ementa-cafes", "/ementa#ementa-cafes"],
    ["/", "", "#ementa-categoria-7", "/ementa#ementa-categoria-7"],
    ["/", "", "#eventos", null],
    ["/", "", "#galeria", null],
    ["/", "", "#visita-nos", null],
    ["/", "", "#conteudo", null],
    ["/", "", "", null],
    ["/", "", "#Ementa-x", null],
    ["/gestao", "", "#ementa", null],
    ["/", "", "#ementa-Café", null],
  ])("(%s, %j, %j) -> %j", (pathname, search, hash, esperado) => {
    expect(ancoraAntigaPara({ pathname, search, hash })).toBe(esperado);
  });
});

describe("navegar", () => {
  it("guarda a posição na entrada que deixa e só depois empurra a nova", () => {
    definirScrollY(640);
    const substituir = vi.spyOn(history, "replaceState");
    const empurrar = vi.spyOn(history, "pushState");
    const aoRecuar = vi.fn();
    window.addEventListener("popstate", aoRecuar);

    navegar("/ementa");

    window.removeEventListener("popstate", aoRecuar);
    expect(substituir).toHaveBeenCalledTimes(1);
    expect(substituir).toHaveBeenCalledWith({ tomazia: 1, scrollY: 640 }, "");
    expect(empurrar).toHaveBeenCalledTimes(1);
    expect(empurrar).toHaveBeenCalledWith({ tomazia: 1, de: "inicial" }, "", "/ementa");
    expect(substituir.mock.invocationCallOrder[0]).toBeLessThan(
      empurrar.mock.invocationCallOrder[0] ?? 0,
    );
    expect(aoRecuar).toHaveBeenCalledTimes(1);
    expect(posicaoAoSair("inicial")).toBe(640);
    expect(location.pathname).toBe("/ementa");
  });

  it("com `substituir` não empurra uma entrada", () => {
    irPara("/ementa");
    const empurrar = vi.spyOn(history, "pushState");
    const substituir = vi.spyOn(history, "replaceState");

    navegar("/", { substituir: true });

    expect(empurrar).not.toHaveBeenCalled();
    expect(substituir).toHaveBeenCalledTimes(1);
    expect(substituir).toHaveBeenCalledWith({ tomazia: 1, de: "ementa" }, "", "/");
    expect(location.pathname).toBe("/");
  });
});

describe("aoClicarLigacaoInterna", () => {
  function ligacao(href: string, atributos: Record<string, string | boolean> = {}): ReactElement {
    return createElement("a", { href, onClick: aoClicarLigacaoInterna, ...atributos }, "ligação");
  }

  it("num clique simples em /ementa navega e impede o browser", () => {
    render(ligacao("/ementa"));
    const ligacaoEl = screen.getByRole("link");
    const evento = new MouseEvent("click", { bubbles: true, cancelable: true, button: 0 });
    ligacaoEl.dispatchEvent(evento);
    expect(evento.defaultPrevented).toBe(true);
    expect(location.pathname).toBe("/ementa");
  });

  it("guarda: o clique simples chega mesmo a ser intercetado (distingue «não intercetou» de «não correu»)", () => {
    const empurrar = vi.spyOn(history, "pushState");
    render(ligacao("/ementa"));
    fireEvent.click(screen.getByRole("link"));
    expect(empurrar).toHaveBeenCalledTimes(1);
  });

  it.each<[string, string, Record<string, string | boolean>, MouseEventInit]>([
    ["ctrlKey", "/ementa", {}, { ctrlKey: true }],
    ["metaKey", "/ementa", {}, { metaKey: true }],
    ["shiftKey", "/ementa", {}, { shiftKey: true }],
    ["altKey", "/ementa", {}, { altKey: true }],
    ["botão do meio", "/ementa", {}, { button: 1 }],
    ["target=_blank", "/ementa", { target: "_blank" }, {}],
    ["download", "/ementa", { download: "" }, {}],
    ["/gestao", "/gestao", {}, {}],
    ["outra origem", "https://exemplo.pt/ementa", {}, {}],
    ["fragmento", "#lista-da-ementa", {}, {}],
  ])("não interceta: %s", (_nome, href, atributos, init) => {
    const empurrar = vi.spyOn(history, "pushState");
    render(ligacao(href, atributos));
    const evento = new MouseEvent("click", { bubbles: true, cancelable: true, ...init });
    screen.getByRole("link").dispatchEvent(evento);
    expect(evento.defaultPrevented).toBe(false);
    expect(empurrar).not.toHaveBeenCalled();
  });
});

describe("useRota", () => {
  function Sonda(): ReactElement {
    return createElement("p", null, useRota().pagina);
  }

  it("segue o navegar e o recuar, e o ouvinte sai ao desmontar", () => {
    const retirar = vi.spyOn(window, "removeEventListener");
    const { unmount } = render(createElement(Sonda));
    expect(screen.getByText("inicial")).toBeInTheDocument();

    act(() => navegar("/ementa"));
    expect(screen.getByText("ementa")).toBeInTheDocument();

    act(() => {
      history.pushState(null, "", "/");
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    expect(screen.getByText("inicial")).toBeInTheDocument();

    unmount();
    expect(retirar).toHaveBeenCalledWith("popstate", expect.any(Function));
  });
});
