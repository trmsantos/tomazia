/**
 * R-03, Tarefa 9 — a aritmética do contraste do anel de foco, fora do browser.
 *
 * O browser só lê as cores (por canvas, em sRGB de 8 bits, ver
 * `gestao-alvos-e-foco.spec.ts`); a composição e o contraste fazem-se aqui, em
 * funções puras, para poderem ser provadas à mão sem página nenhuma. Foi uma
 * composição pela ordem errada que motivou isto (ronda de correção 1 da Tarefa 9):
 * dentro de um `page.evaluate` não havia teste que a apanhasse.
 */

export type Rgb = readonly [number, number, number];
export type Rgba = readonly [number, number, number, number];

/** `cima` (com o seu alfa vezes `alfaExtra`) por cima de `base`, opaca. */
export function comporPorCima(cima: Rgba, base: Rgb, alfaExtra = 1): Rgb {
  const a = cima[3] * alfaExtra;
  return [
    cima[0] * a + base[0] * (1 - a),
    cima[1] * a + base[1] * (1 - a),
    cima[2] * a + base[2] * (1 - a),
  ];
}

/**
 * A cor que está por trás do anel: o fundo opaco, com as camadas translúcidas
 * pintadas por cima **do mais longe para o mais perto** do controlo. É a ordem em
 * que o browser pinta: o antepassado mais alto primeiro, o mais perto por último.
 */
export function fundoAtrasDoAnel(opaco: Rgb, camadasDoMaisLongeAoMaisPerto: readonly Rgba[]): Rgb {
  return camadasDoMaisLongeAoMaisPerto.reduce<Rgb>(
    (atras, camada) => comporPorCima(camada, atras),
    opaco,
  );
}

function luminancia([r, g, b]: Rgb): number {
  const canal = (c: number): number => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * canal(r) + 0.7152 * canal(g) + 0.0722 * canal(b);
}

/** A razão de contraste da WCAG entre duas cores opacas. */
export function razaoDeContraste(a: Rgb, b: Rgb): number {
  const la = luminancia(a);
  const lb = luminancia(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/**
 * O contraste do anel como chega ao ecrã: a cor do anel, apagada pela opacidade
 * do controlo e dos antepassados, composta sobre o que está atrás, contra isso.
 */
export function contrasteDoAnel(anel: Rgba, opacidade: number, atras: Rgb): number {
  return razaoDeContraste(comporPorCima(anel, atras, opacidade), atras);
}
