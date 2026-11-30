// @vitest-environment node
/**
 * R-03, Tarefa 12 (decisão 2 do Tomás, 2026-11-30): a data de hoje no cabeçalho do Início, como
 * na maqueta («Quinta, 26 de novembro»), no fuso de Lisboa (ADR 0010).
 *
 * O dia muda à meia-noite **de Lisboa**, e não à do aparelho nem à de UTC: no verão Lisboa está
 * uma hora à frente de UTC, por isso as 23:00 UTC já são o dia seguinte. Os nomes vêm das
 * tabelas de `lib/formato/data-do-evento` (nunca do `Intl` do aparelho), sem o «-feira».
 */
import { describe, expect, it } from "vitest";

import { dataDeHoje } from "./data-de-hoje";

describe("dataDeHoje (R-03, Tarefa 12, decisão 2)", () => {
  it("escreve «Segunda, 2 de novembro» para o AGORA dos testes (10:00 em Lisboa)", () => {
    expect(dataDeHoje(new Date("2026-11-02T10:00:00Z"))).toBe("Segunda, 2 de novembro");
  });

  it("à volta da meia-noite de Lisboa no inverno (UTC+0): muda às 00:00", () => {
    expect(dataDeHoje(new Date("2026-11-29T23:59:59.999Z"))).toBe("Domingo, 29 de novembro");
    expect(dataDeHoje(new Date("2026-11-30T00:00:00.000Z"))).toBe("Segunda, 30 de novembro");
  });

  it("à volta da meia-noite de Lisboa no verão (UTC+1): muda às 23:00 UTC, e não às 00:00 UTC", () => {
    expect(dataDeHoje(new Date("2026-07-14T22:59:59.999Z"))).toBe("Terça, 14 de julho");
    expect(dataDeHoje(new Date("2026-07-14T23:00:00.000Z"))).toBe("Quarta, 15 de julho");
    expect(dataDeHoje(new Date("2026-07-14T23:30:00.000Z"))).toBe("Quarta, 15 de julho");
  });

  it("no dia em que Lisboa muda de hora (25 de outubro tem 25 horas) não salta nem repete o dia", () => {
    expect(dataDeHoje(new Date("2026-10-24T23:30:00Z"))).toBe("Domingo, 25 de outubro");
    expect(dataDeHoje(new Date("2026-10-25T23:30:00Z"))).toBe("Domingo, 25 de outubro");
    expect(dataDeHoje(new Date("2026-10-26T00:00:00Z"))).toBe("Segunda, 26 de outubro");
  });

  it("os sete dias, com maiúscula e sem «-feira»; nunca o ano", () => {
    const semana = [
      ["2026-11-30T12:00:00Z", "Segunda, 30 de novembro"],
      ["2026-12-01T12:00:00Z", "Terça, 1 de dezembro"],
      ["2026-12-02T12:00:00Z", "Quarta, 2 de dezembro"],
      ["2026-12-03T12:00:00Z", "Quinta, 3 de dezembro"],
      ["2026-12-04T12:00:00Z", "Sexta, 4 de dezembro"],
      ["2026-12-05T12:00:00Z", "Sábado, 5 de dezembro"],
      ["2026-12-06T12:00:00Z", "Domingo, 6 de dezembro"],
      ["2027-01-01T12:00:00Z", "Sexta, 1 de janeiro"],
    ] as const;
    for (const [instante, esperado] of semana) {
      const escrito = dataDeHoje(new Date(instante));
      expect(escrito, instante).toBe(esperado);
      expect(escrito).not.toMatch(/feira|\d{4}/);
    }
  });
});
