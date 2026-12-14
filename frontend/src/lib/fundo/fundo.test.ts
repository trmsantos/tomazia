/**
 * R-05: a pausa do fundo em vídeo e a decisão de o deixar tocar.
 *
 * **Prova:** que ler e guardar a pausa nunca lança (Safari privado e cookies
 * bloqueados fazem o `localStorage` lançar), que `false` remove a chave, e que
 * o vídeo não toca com movimento reduzido nem com poupança de dados.
 */
import { afterEach, describe, expect, it, vi } from "vitest";

import { CHAVE_DA_PAUSA, guardarPausa, lerPausa, videoPodeTocar } from "./fundo";

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

describe("lerPausa", () => {
  it("dá false sem chave", () => {
    expect(lerPausa()).toBe(false);
  });

  it("dá true com «1»", () => {
    localStorage.setItem(CHAVE_DA_PAUSA, "1");
    expect(lerPausa()).toBe(true);
  });

  it("dá false quando o getItem lança", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new DOMException("SecurityError");
    });
    expect(lerPausa()).toBe(false);
  });
});

describe("guardarPausa", () => {
  it("true escreve «1»", () => {
    guardarPausa(true);
    expect(localStorage.getItem(CHAVE_DA_PAUSA)).toBe("1");
  });

  it("false remove a chave", () => {
    localStorage.setItem(CHAVE_DA_PAUSA, "1");
    guardarPausa(false);
    expect(localStorage.getItem(CHAVE_DA_PAUSA)).toBeNull();
  });

  it("não lança quando setItem e removeItem lançam", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("QuotaExceededError");
    });
    vi.spyOn(Storage.prototype, "removeItem").mockImplementation(() => {
      throw new DOMException("SecurityError");
    });
    expect(() => {
      guardarPausa(true);
    }).not.toThrow();
    expect(() => {
      guardarPausa(false);
    }).not.toThrow();
  });
});

type JanelaFalsa = Window;

function janela(reduzido: boolean, ligacao?: { saveData: boolean }): JanelaFalsa {
  return {
    matchMedia: (consulta: string) => ({
      matches: consulta === "(prefers-reduced-motion: reduce)" && reduzido,
    }),
    navigator: { connection: ligacao },
  } as unknown as JanelaFalsa;
}

describe("videoPodeTocar", () => {
  it("não toca com movimento reduzido", () => {
    expect(videoPodeTocar(janela(true))).toBe(false);
  });

  it("não toca com poupança de dados", () => {
    expect(videoPodeTocar(janela(false, { saveData: true }))).toBe(false);
  });

  it("toca sem os dois", () => {
    expect(videoPodeTocar(janela(false, { saveData: false }))).toBe(true);
  });

  it("toca sem navigator.connection", () => {
    expect(videoPodeTocar(janela(false))).toBe(true);
  });
});
