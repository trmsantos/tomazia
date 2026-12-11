// @vitest-environment node
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

/**
 * O `lighthouserc.json` é o Q-01 (LCP mediano <= 2500 ms em 3 corridas; só
 * avisa, ver o ADR 0030, «Resultado do Q-01»). Estes testes fixam os
 * valores que o tornam honesto: se alguém afrouxar o limite, afinar o
 * throttling ou mandar o relatório para fora, o teste diz-o.
 */
const CAMINHO = resolve(import.meta.dirname, "..", "..", "lighthouserc.json");

interface Configuracao {
  ci: {
    collect: {
      url: string[];
      numberOfRuns: number;
      startServerCommand: string;
      startServerReadyPattern: string;
      settings: Record<string, unknown>;
    };
    assert: { assertions: Record<string, [string, Record<string, unknown>]> };
    upload: { target: string };
  };
}

const config = JSON.parse(readFileSync(CAMINHO, "utf8")) as Configuracao;

describe("lighthouserc.json (Q-01)", () => {
  it("mede só o ecrã inicial", () => {
    expect(config.ci.collect.url).toHaveLength(1);
    const url = new URL(config.ci.collect.url[0] as string);
    expect(url.pathname).toBe("/");
    expect(url.search).toBe("");
  });

  it("faz 3 corridas", () => {
    expect(config.ci.collect.numberOfRuns).toBe(3);
  });

  it("avisa do LCP acima de 2500 ms, pela mediana", () => {
    const [nivel, opcoes] = config.ci.assert.assertions["largest-contentful-paint"] ?? [];
    // ADR 0029, ponto 9, e ADR 0030, «Resultado do Q-01»: a F3-12 não cumpriu o
    // LCP e o assert ficou em "warn". Passar a "error" é decisão do Tomás.
    // O limite e a agregação não se tocam.
    expect(nivel).toBe("warn");
    expect(opcoes).toEqual({ maxNumericValue: 2500, aggregationMethod: "median" });
  });

  it("guarda os relatórios só no sistema de ficheiros", () => {
    expect(config.ci.upload.target).toBe("filesystem");
  });

  it("não afina o perfil: em settings só há onlyCategories e chromeFlags", () => {
    // Allowlist e não lista negra: formFactor, screenEmulation, throttling,
    // emulatedUserAgent... todos mudam o perfil de telemóvel de omissão.
    const permitidas = ["onlyCategories", "chromeFlags"];
    const proibidas = Object.keys(config.ci.collect.settings).filter(
      (c) => !permitidas.includes(c),
    );
    expect(proibidas).toEqual([]);
    expect(Object.keys(config.ci.collect)).not.toContain("preset");
  });

  it("a porta do url é a do startServerCommand", () => {
    const porta = new URL(config.ci.collect.url[0] as string).port;
    expect(porta).not.toBe("");
    const comando = config.ci.collect.startServerCommand;
    expect(comando).toMatch(new RegExp(`--port ${porta}(\\s|$)`));
    expect(comando).toContain("--strictPort");
    // O servidor só é dado como pronto quando escreve a porta certa.
    const padrao = config.ci.collect.startServerReadyPattern;
    expect(padrao).toMatch(new RegExp(`:${porta}$`));
  });
});
