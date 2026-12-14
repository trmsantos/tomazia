// @vitest-environment node
/**
 * R-05 — as superfícies sobre o vídeo.
 *
 * O véu (85 % de bordo-tomazia) e o cabeçalho (92 % de bordo-noite) são
 * translúcidos: o que se vê por trás é o vídeo, que não se controla. O pior
 * caso possível é um fotograma branco, e é contra ele que se mede. Os alfas
 * lêem-se do texto dos tokens, não se copiam para aqui.
 */
import { describe, expect, it } from "vitest";

import { contrasteDeCores, lerCor, sobrepor } from "../testes/contraste";
import type { Rgb } from "../testes/contraste";
import { blocosDosTokens, resolver } from "../testes/tokens";

const BRANCO: Rgb = { vermelho: 255, verde: 255, azul: 255 };
const blocos = blocosDosTokens();

/** `color-mix(in srgb, var(--x) N%, transparent)` → a cor de `--x` e o alfa N/100. */
function misturaComTransparente(token: string): { cor: Rgb; alfa: number } {
  const texto = blocos.get(":root")?.get(token);
  if (texto === undefined) throw new Error(`${token} não existe em :root de tokens.css`);
  const forma =
    /^color-mix\(\s*in\s+srgb\s*,\s*var\((--[a-z0-9-]+)\)\s+(\d+(?:\.\d+)?)%\s*,\s*transparent\s*\)$/i;
  const partes = forma.exec(texto);
  if (partes?.[1] === undefined || partes[2] === undefined) {
    throw new Error(
      `${token} não tem a forma color-mix(in srgb, var(--x) N%, transparent): «${texto}»`,
    );
  }
  const hex = resolver(blocos, ":root", partes[1]);
  const cor = hex === null ? null : lerCor(hex);
  if (cor === null) throw new Error(`não consegui resolver ${partes[1]} (de ${token})`);
  return { cor, alfa: Number.parseFloat(partes[2]) / 100 };
}

function papel(ambito: string, nome: string): Rgb {
  const hex = resolver(blocos, ambito, nome);
  const cor = hex === null ? null : lerCor(hex);
  if (cor === null) throw new Error(`não consegui resolver ${nome} em ${ambito}`);
  return cor;
}

describe("R-05: contraste sobre o vídeo, no pior caso (fotograma branco)", () => {
  it("o véu a 85 %: creme-papel e creme-sombra passam 4,5", () => {
    const veu = misturaComTransparente("--cor-veu");
    expect(veu.alfa).toBeGreaterThan(0);
    const fundo = sobrepor(veu.cor, BRANCO, veu.alfa);
    for (const nome of ["--cor-creme-papel", "--cor-creme-sombra"]) {
      const r = contrasteDeCores(papel(":root", nome), fundo);
      expect(r, `${nome} sobre o véu`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("o cabeçalho a 92 %: textos 4,5 e foco 3", () => {
    const cab = misturaComTransparente("--cor-cabecalho-translucido");
    const fundo = sobrepor(cab.cor, BRANCO, cab.alfa);
    for (const nome of ["--cor-creme-papel", "--cor-creme-sombra"]) {
      expect(contrasteDeCores(papel(":root", nome), fundo), nome).toBeGreaterThanOrEqual(4.5);
    }
    for (const nome of ["--cor-foco", "--cor-contorno"]) {
      expect(
        contrasteDeCores(papel(".superficie-translucida", nome), fundo),
        `${nome} em .superficie-translucida`,
      ).toBeGreaterThanOrEqual(3);
    }
  });

  it("o botão de ação da .superficie-translucida: o texto sobre a ação passa 4,5", () => {
    const r = contrasteDeCores(
      papel(".superficie-translucida", "--cor-texto-sobre-acao"),
      papel(".superficie-translucida", "--cor-acao"),
    );
    expect(r).toBeGreaterThanOrEqual(4.5);
  });

  it(".superficie-translucida tem os papéis da .superficie-escura", () => {
    const escura = blocos.get(".superficie-escura");
    const translucida = blocos.get(".superficie-translucida");
    expect(escura?.size ?? 0, "não li a .superficie-escura").toBeGreaterThan(10);
    expect(translucida?.size ?? 0, "não li a .superficie-translucida").toBeGreaterThan(10);
    for (const papelDaEscura of escura?.keys() ?? []) {
      expect(translucida?.has(papelDaEscura), papelDaEscura).toBe(true);
    }
  });
});

describe("R-05: o texto solto no invólucro, sobre o véu, no pior caso", () => {
  // O invólucro do `App` é `.superficie-escura.sobre-o-video`: os papéis são os do
  // escuro, e `.sobre-o-video` reatribui só o que não chega ao mínimo sobre o véu.
  const papeisDoInvolucro = (nome: string): string => {
    const nosso = blocos.get(".sobre-o-video");
    if (nosso === undefined) throw new Error("tokens.css não tem o âmbito .sobre-o-video");
    return nosso.has(nome) ? ".sobre-o-video" : ".superficie-escura";
  };

  it.each([
    ["--cor-texto", 4.5],
    ["--cor-texto-suave", 4.5],
    ["--cor-texto-marca", 4.5],
    ["--cor-erro", 4.5],
    ["--cor-sucesso", 3],
  ] as const)("%s sobre o véu sobre branco: mínimo %s", (nome, minimo) => {
    const veu = misturaComTransparente("--cor-veu");
    const fundo = sobrepor(veu.cor, BRANCO, veu.alfa);
    const r = contrasteDeCores(papel(papeisDoInvolucro(nome), nome), fundo);
    expect(r, `${nome}: ${r.toFixed(2)}`).toBeGreaterThanOrEqual(minimo);
  });
});
