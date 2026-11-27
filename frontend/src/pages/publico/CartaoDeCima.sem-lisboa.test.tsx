/**
 * R-02, 3.3 — o cartão de cima num aparelho sem `Europe/Lisbon` no `Intl`.
 *
 * O ficheiro **inteiro** corre com `Intl.DateTimeFormat` a levantar
 * `RangeError` para `timeZone: "Europe/Lisbon"`, instalado antes de qualquer
 * importação (`vi.hoisted`), como em `VisitaNos.sem-lisboa.test.tsx`.
 *
 * **O que prova:** sem Lisboa não há cápsula (não se adivinha o estado com o
 * relógio do telemóvel, e nunca «Fechado» por omissão), o lugar dela fica
 * reservado e o cartão não rebenta.
 *
 * **Deixa passar:** os aparelhos reais sem ICU completo.
 */
import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  const Original = Intl.DateTimeFormat;
  function SemLisboa(
    this: unknown,
    locales?: string | string[],
    opcoes?: Intl.DateTimeFormatOptions,
  ): Intl.DateTimeFormat {
    if (opcoes?.timeZone === "Europe/Lisbon") {
      throw new RangeError("Invalid time zone specified: Europe/Lisbon");
    }
    return new Original(locales, opcoes);
  }
  SemLisboa.prototype = Original.prototype;
  SemLisboa.supportedLocalesOf = Original.supportedLocalesOf.bind(Original);
  Object.defineProperty(Intl, "DateTimeFormat", {
    configurable: true,
    writable: true,
    value: SemLisboa,
  });
});

import { CartaoDeCima } from "./CartaoDeCima";
import { NOME_DO_BAR } from "../../testes/marca";
import { horarioPadrao, infoCom } from "../../testes/visita-nos";

/** Quinta 18:00 em Lisboa (julho: UTC+1): com Lisboa, a cápsula dizia «Aberto». */
const QUINTA_18H00 = "2026-07-09T17:00:00Z";

afterEach(() => {
  vi.useRealTimers();
});

describe("o cartão de cima sem Lisboa", () => {
  it("o falso está instalado: Europe/Lisbon lança e os outros fusos não", () => {
    // Regra 10: sem esta prova, "não há cápsula" podia ser só o falso que não
    // pegou e um horário que calhou não dar momento nenhum.
    expect(() => new Intl.DateTimeFormat("pt-PT", { timeZone: "Europe/Lisbon" })).toThrow(
      RangeError,
    );
    expect(() => new Intl.DateTimeFormat("pt-PT", { timeZone: "UTC" })).not.toThrow();
  });

  it("com horário, não há cápsula, mas o lugar dela fica reservado", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(QUINTA_18H00));
    const { container } = render(
      <CartaoDeCima info={{ estado: "pronto", info: infoCom({ horario: horarioPadrao() }) }} />,
    );

    expect(screen.getByRole("heading", { level: 1, name: NOME_DO_BAR })).toBeInTheDocument();
    const lugar = container.querySelector<HTMLElement>(".min-h-capsula");
    expect(lugar, "o lugar da cápsula tem de existir sempre (3.3)").not.toBeNull();
    expect(lugar?.children, "nunca «Fechado» por omissão (F3-06a, regra 10)").toHaveLength(0);
    expect(screen.queryByText(/Aberto|Fechado/)).toBeNull();
  });
});
