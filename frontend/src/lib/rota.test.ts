/**
 * P-01 (ADR 0025): o encaminhamento público, sem biblioteca. A ementa passa a
 * ter endereço próprio (`/menu`) e o site precisa de saber ir e voltar sem
 * recarregar e sem apanhar cliques que não são seus.
 */
import { act, fireEvent, render, screen } from "@testing-library/react";
import { createElement, type ReactElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { irPara } from "../testes/rota";
import {
  ancoraAntigaPara,
  aoClicarLigacaoInterna,
  corrigirAncoraAntiga,
  lerEstado,
  navegar,
  posicaoAoSair,
  esquecerPosicoesParaTestes,
  guardarPosicaoAqui,
  irAoTopo,
  rotaDe,
  useRota,
} from "./rota";

// P-01, Menu (Tomás 2026-11-30): o texto visível diz «menu» e o endereço é `/menu`; os nomes internos ficam.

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
    ["/menu", "ementa"],
    ["/menu/", "ementa"],
    ["/", "inicial"],
    // P-01, Menu (Tomás 2026-11-30): o `/ementa` antigo ainda mostra o menu (um
    // `popstate` para uma entrada de antes da mudança não passa pelo
    // `corrigirAncoraAntiga`); o arranque troca-o por `/menu` com `replaceState`.
    ["/ementa", "ementa"],
    ["/ementa/", "ementa"],
    ["/Ementa", "inicial"],
    ["/Menu", "inicial"],
    ["/menu/x", "inicial"],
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

  it("descarta os campos desconhecidos", () => {
    expect(lerEstado({ tomazia: 1, de: "ementa", nome: "Ana", extra: { a: 1 } })).toEqual({
      tomazia: 1,
      de: "ementa",
    });
  });
});

describe("ancoraAntigaPara", () => {
  it.each([
    ["/", "", "#ementa", "/menu"],
    ["/", "?x=1", "#lista-da-ementa", "/menu?x=1"],
    ["/", "", "#ementa-cafes", "/menu#ementa-cafes"],
    ["/", "", "#ementa-categoria-7", "/menu#ementa-categoria-7"],
    ["/", "", "#eventos", null],
    ["/", "", "#galeria", null],
    ["/", "", "#visita-nos", null],
    ["/", "", "#conteudo", null],
    ["/", "", "", null],
    ["/", "", "#Ementa-x", null],
    ["/gestao", "", "#ementa", null],
    ["/", "", "#ementa-Café", null],
    // P-01, Menu (Tomás 2026-11-30): o endereço `/ementa` passou a `/menu`.
    ["/ementa", "", "", "/menu"],
    ["/ementa/", "", "", "/menu"],
    ["/ementa", "?x=1", "#ementa-cafes", "/menu?x=1#ementa-cafes"],
    ["/ementa", "", "#lista-da-ementa", "/menu#lista-da-ementa"],
    ["/menu", "", "", null],
    ["/menu", "", "#ementa-cafes", null],
    ["/Ementa", "", "", null],
    ["/ementa/x", "", "", null],
  ])("(%s, %j, %j) -> %j", (pathname, search, hash, esperado) => {
    expect(ancoraAntigaPara({ pathname, search, hash })).toBe(esperado);
  });
});

describe("corrigirAncoraAntiga", () => {
  // Ronda 1 da Task 15: um popstate/reload numa entrada `/ementa` escrita pelo
  // site antes da mudança traz o `de` e o `scrollY`; a correção não os apaga.
  it("mantém o `de` e o `scrollY` da entrada que corrige", () => {
    history.replaceState({ tomazia: 1, de: "inicial", scrollY: 300 }, "", "/ementa");
    corrigirAncoraAntiga();
    expect(location.pathname).toBe("/menu");
    expect(history.state).toEqual({ tomazia: 1, de: "inicial", scrollY: 300 });
  });

  it("um estado que não é do site dá `{ tomazia: 1 }`, sem o copiar", () => {
    history.replaceState({ gestao: true, nome: "Ana" }, "", "/ementa#ementa-cafes");
    corrigirAncoraAntiga();
    expect(location.pathname + location.hash).toBe("/menu#ementa-cafes");
    expect(history.state).toEqual({ tomazia: 1 });
  });

  it("sem nada a corrigir, não toca no histórico", () => {
    history.replaceState({ tomazia: 1, scrollY: 10 }, "", "/menu");
    const substituir = vi.spyOn(history, "replaceState");
    corrigirAncoraAntiga();
    expect(substituir).not.toHaveBeenCalled();
  });
});

describe("navegar", () => {
  it("guarda a posição na entrada que deixa e só depois empurra a nova", () => {
    definirScrollY(640);
    const substituir = vi.spyOn(history, "replaceState");
    const empurrar = vi.spyOn(history, "pushState");
    const aoRecuar = vi.fn();
    window.addEventListener("popstate", aoRecuar);

    navegar("/menu");

    window.removeEventListener("popstate", aoRecuar);
    expect(substituir).toHaveBeenCalledTimes(1);
    expect(substituir).toHaveBeenCalledWith({ tomazia: 1, scrollY: 640 }, "");
    expect(empurrar).toHaveBeenCalledTimes(1);
    expect(empurrar).toHaveBeenCalledWith({ tomazia: 1, de: "inicial" }, "", "/menu");
    expect(substituir.mock.invocationCallOrder[0]).toBeLessThan(
      empurrar.mock.invocationCallOrder[0] ?? 0,
    );
    expect(aoRecuar).toHaveBeenCalledTimes(1);
    expect(posicaoAoSair("inicial")).toBe(640);
    expect(location.pathname).toBe("/menu");
  });

  it("com `substituir` não empurra uma entrada", () => {
    irPara("/menu");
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

  it("num clique simples em /menu navega e impede o browser", () => {
    render(ligacao("/menu"));
    const ligacaoEl = screen.getByRole("link");
    const evento = new MouseEvent("click", { bubbles: true, cancelable: true, button: 0 });
    ligacaoEl.dispatchEvent(evento);
    expect(evento.defaultPrevented).toBe(true);
    expect(location.pathname).toBe("/menu");
  });

  it("guarda: o clique simples chega mesmo a ser intercetado (distingue «não intercetou» de «não correu»)", () => {
    const empurrar = vi.spyOn(history, "pushState");
    render(ligacao("/menu"));
    fireEvent.click(screen.getByRole("link"));
    expect(empurrar).toHaveBeenCalledTimes(1);
  });

  it.each<[string, string, Record<string, string | boolean>, MouseEventInit]>([
    ["ctrlKey", "/menu", {}, { ctrlKey: true }],
    ["metaKey", "/menu", {}, { metaKey: true }],
    ["shiftKey", "/menu", {}, { shiftKey: true }],
    ["altKey", "/menu", {}, { altKey: true }],
    ["botão do meio", "/menu", {}, { button: 1 }],
    ["target=_blank", "/menu", { target: "_blank" }, {}],
    ["download", "/menu", { download: "" }, {}],
    ["/gestao", "/gestao", {}, {}],
    ["outra origem", "https://exemplo.pt/menu", {}, {}],
    ["fragmento", "#lista-da-ementa", {}, {}],
  ])("não interceta: %s", (_nome, href, atributos, init) => {
    const empurrar = vi.spyOn(history, "pushState");
    render(ligacao(href, atributos));
    // Corre depois do ouvinte raiz do React: guarda o que ele deixou e cancela
    // o clique, para o jsdom não tentar navegar de verdade.
    let deixadoPeloReact: boolean | null = null;
    const ouvinte = (e: Event): void => {
      deixadoPeloReact = e.defaultPrevented;
      e.preventDefault();
    };
    document.addEventListener("click", ouvinte);
    try {
      screen
        .getByRole("link")
        .dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, ...init }));
    } finally {
      document.removeEventListener("click", ouvinte);
    }
    expect(deixadoPeloReact).toBe(false); // null = o ouvinte não correu
    expect(empurrar).not.toHaveBeenCalled();
  });

  it.each([
    ["/", "/"],
    ["/menu", "/menu"],
  ])("P-01: clicar na página em que já se está (%s) não escreve no histórico", (aqui, href) => {
    irPara(aqui);
    const empurrar = vi.spyOn(history, "pushState");
    const substituir = vi.spyOn(history, "replaceState");
    render(ligacao(href));
    const evento = new MouseEvent("click", { bubbles: true, cancelable: true, button: 0 });
    screen.getByRole("link").dispatchEvent(evento);
    expect(evento.defaultPrevented).toBe(true); // foi tratado, não é do browser
    expect(empurrar).not.toHaveBeenCalled();
    expect(substituir).not.toHaveBeenCalled();
    expect(location.pathname).toBe(aqui);
  });
});

describe("guardarPosicaoAqui", () => {
  it("guarda o scroll no mapa e na entrada atual, sem perder o resto do estado", () => {
    irPara("/menu");
    history.replaceState({ tomazia: 1, de: "inicial" }, "");
    definirScrollY(320);
    guardarPosicaoAqui();
    expect(posicaoAoSair("ementa")).toBe(320);
    expect(history.state).toEqual({ tomazia: 1, de: "inicial", scrollY: 320 });
  });

  it("sobre um estado que não é nosso, começa de novo", () => {
    history.replaceState({ gestao: true }, "");
    definirScrollY(10);
    guardarPosicaoAqui();
    expect(history.state).toEqual({ tomazia: 1, scrollY: 10 });
  });
});

describe("navegar com `substituir`", () => {
  it("não guarda a posição e funde `opcoes.estado`", () => {
    irPara("/menu");
    definirScrollY(999);
    navegar("/", { substituir: true, estado: { scrollY: 50 } });
    expect(posicaoAoSair("ementa")).toBeUndefined();
    expect(history.state).toEqual({ tomazia: 1, de: "ementa", scrollY: 50 });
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

    act(() => navegar("/menu"));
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

/**
 * R-04 (ADR 0031): o logótipo na inicial leva ao topo. O movimento reduzido lê-se
 * no momento do clique, como na ementa (F3-02, 3.5), e sem `matchMedia` (um
 * browser antigo) desliza: é o que acontecia antes de haver a preferência.
 */
describe("irAoTopo", () => {
  function comMatchMedia(reduzido: boolean | null): () => void {
    const original = Object.getOwnPropertyDescriptor(window, "matchMedia");
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      writable: true,
      value:
        reduzido === null
          ? undefined
          : (consulta: string) => ({
              matches: consulta === "(prefers-reduced-motion: reduce)" && reduzido,
              media: consulta,
            }),
    });
    return () => {
      if (original === undefined) delete (window as { matchMedia?: unknown }).matchMedia;
      else Object.defineProperty(window, "matchMedia", original);
    };
  }

  it.each([
    ["sem preferência", false, "smooth"],
    ["com movimento reduzido", true, "instant"],
    ["sem matchMedia", null, "smooth"],
  ] as const)(
    "%s: desliza para o topo, com o comportamento certo",
    (_nome, reduzido, comportamento) => {
      const restaurar = comMatchMedia(reduzido);
      const deslizar = vi.spyOn(window, "scrollTo").mockImplementation(() => undefined);
      const empurrar = vi.spyOn(history, "pushState");
      const substituir = vi.spyOn(history, "replaceState");

      irAoTopo();

      restaurar();
      expect(deslizar).toHaveBeenCalledTimes(1);
      expect(deslizar).toHaveBeenCalledWith({ top: 0, behavior: comportamento });
      expect(empurrar).not.toHaveBeenCalled();
      expect(substituir).not.toHaveBeenCalled();
    },
  );
});
