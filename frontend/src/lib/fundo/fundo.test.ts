/**
 * R-05: a decisão de deixar o fundo em vídeo tocar.
 *
 * **Prova:** que o vídeo não toca com movimento reduzido nem com poupança de dados.
 */
import { describe, expect, it } from "vitest";

import { videoPodeTocar } from "./fundo";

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
