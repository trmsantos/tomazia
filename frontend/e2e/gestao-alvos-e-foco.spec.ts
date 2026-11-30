import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { TEXTOS as TF } from "../src/pages/gestao/galeria/textos";
import { ECRAS, FOLHAS, MEDIDAS, ecraChamado, esperarAnimacoes } from "./apoio/gestao-ecras";
import { SELETOR_INTERATIVO } from "./apoio/pagina";

/**
 * R-03, Tarefa 9 — alvos, anel de foco e axe em todos os ecrãs e Folhas da gestão,
 * a 390 × 844 e a 1024 × 768 (R-03.md 9, critérios 6 e 7; Q-03 e Q-04).
 *
 * **Prova:**
 * 1. `Tab` do princípio ao fim de cada ecrã e de cada Folha; em **cada paragem**:
 *    - o alvo tem 44 × 44 px ou mais (56 no "Aprovar" e no "Rejeitar" da fila). O
 *      alvo de um `checkbox`, `radio` ou `file` é a `<label>` que o embrulha (o
 *      Interruptor é a linha inteira), e conta a maior das duas caixas;
 *    - o anel vê-se: `outline-style` não é `none`, `outline-width` > 0, e a cor
 *      computada do `outline` tem contraste ≥ 3:1 contra o **fundo efetivo** atrás
 *      do anel (ver `medirParagem`);
 * 2. o varrimento é completo: acabou porque o `Tab` saiu da página (ou deu a volta
 *    dentro da Folha), não por falta de passos, e passou por todos os controlos
 *    visíveis do âmbito (regra 10: "não percorri" não pode passar por "não há");
 * 3. o axe não tem violações sérias nem críticas em cada ecrã e com cada Folha
 *    aberta.
 *
 * **Isto substitui o teste tautológico do anel na moldura** (`gestao.spec.ts`, o
 * "foco do ativo é dourado"), que comparava o `outline-color` com o `--cor-foco`
 * do próprio nó: passava com qualquer cor. Aqui mede-se o contraste a sério.
 *
 * **Deixa passar:** um controlo `position: absolute/fixed` cujo antepassado opaco
 * não é o que está visualmente por trás dele (o fundo efetivo segue o DOM, como a
 * regra pede); um anel tapado por outra camada.
 */

type Paragem = {
  nome: string;
  descricao: string;
  /** O nó, para detetar a volta dentro de uma Folha. */
  chave: string;
  dentroDeFolha: boolean;
  largura: number;
  altura: number;
  estiloDoAnel: string;
  espessura: number;
  corDoAnel: string;
  /** `null` quando não se encontrou fundo opaco: é "não sei", e falha. */
  fundo: string | null;
  /** O contraste do anel (já com a opacidade e as camadas translúcidas) contra o fundo. */
  contraste: number | null;
  erro: string | null;
};

/**
 * Mede o controlo focado, dentro do browser.
 *
 * **O fundo efetivo** é o primeiro antepassado com `background-color` **opaco**
 * (alfa = 1). A subida começa no **pai** quando o anel fica fora do controlo
 * (`outline-offset` ≥ 0, o caso de todo o projeto: o anel assenta na folga, que é
 * pintada pelo que está por trás), e no **próprio** controlo quando o anel é
 * desenhado para dentro (`outline-offset + outline-width ≤ 0`).
 *
 * **Os fundos transparentes e translúcidos não param a subida**, mas também não se
 * deitam fora: um `rgba(…, 0)` não pinta nada e salta-se; um translúcido
 * (0 < alfa < 1) é guardado e, chegado ao opaco, é composto por cima dele, do mais
 * fundo para o mais perto — é essa a cor que o anel tem por trás. Sem fundo opaco
 * até ao `<html>`, o resultado é `null` e o teste falha: "não encontrei fundo" não
 * pode virar branco por omissão.
 *
 * **A opacidade** do controlo e dos antepassados até ao fundo (exclusive) apaga o
 * anel antes de ele chegar ao ecrã (`apoio/pintura.ts`); entra no alfa do anel,
 * multiplicada pelo alfa da própria cor.
 *
 * As cores leem-se por um `<canvas>` de 1 × 1, que converte qualquer forma que o
 * `getComputedStyle` devolva (`rgb()`, `color(srgb …)`, `oklab()`) para sRGB de
 * 8 bits. Uma cor que o canvas recusa lança: "não consegui ler" ≠ "preto".
 */
function medirParagem(): Paragem | null {
  const elemento = document.activeElement;
  if (elemento === null || elemento === document.body) return null;

  const tela = document.createElement("canvas");
  tela.width = 1;
  tela.height = 1;
  const contexto = tela.getContext("2d", { willReadFrequently: true });
  const rgba = (cor: string): [number, number, number, number] => {
    if (contexto === null) throw new Error("não consegui abrir o canvas para ler cores");
    // Duas sentinelas: se a cor for recusada, o fillStyle fica na anterior, e com
    // duas sentinelas diferentes a recusa não se confunde com uma cor igual a uma.
    contexto.fillStyle = "#010203";
    contexto.fillStyle = cor;
    const a = contexto.fillStyle;
    contexto.fillStyle = "#040506";
    contexto.fillStyle = cor;
    const b = contexto.fillStyle;
    if (a !== b) throw new Error(`não consegui ler a cor «${cor}»`);
    contexto.clearRect(0, 0, 1, 1);
    contexto.fillRect(0, 0, 1, 1);
    const d = contexto.getImageData(0, 0, 1, 1).data;
    return [d[0] ?? 0, d[1] ?? 0, d[2] ?? 0, (d[3] ?? 0) / 255];
  };
  const alfa = (cor: string): number => {
    const numeros = cor.match(/[\d.]+/g);
    if (numeros === null || numeros.length < 3) return 0;
    if (cor.includes("/")) return Number(numeros[numeros.length - 1]);
    return numeros.length < 4 ? 1 : Number(numeros[3]);
  };
  const compor = (
    cima: [number, number, number],
    a: number,
    baixo: [number, number, number],
  ): [number, number, number] => [
    cima[0] * a + baixo[0] * (1 - a),
    cima[1] * a + baixo[1] * (1 - a),
    cima[2] * a + baixo[2] * (1 - a),
  ];
  const luminancia = ([r, g, b]: [number, number, number]): number => {
    const canal = (c: number): number => {
      const s = c / 255;
      return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * canal(r) + 0.7152 * canal(g) + 0.0722 * canal(b);
  };

  const estilo = getComputedStyle(elemento);
  const espessura = Number.parseFloat(estilo.outlineWidth);
  const afastamento = Number.parseFloat(estilo.outlineOffset);
  const anelPorDentro = afastamento + espessura <= 0;

  let opacidade = Number.parseFloat(estilo.opacity);
  if (!Number.isFinite(opacidade)) opacidade = 1;
  const translucidos: string[] = [];
  let fundo: string | null = null;
  let subida: Element | null = anelPorDentro ? elemento : elemento.parentElement;
  while (subida !== null) {
    const seu = getComputedStyle(subida);
    const a = alfa(seu.backgroundColor);
    if (a === 1) {
      fundo = seu.backgroundColor;
      break;
    }
    if (a > 0) translucidos.unshift(seu.backgroundColor);
    if (subida !== elemento) {
      const o = Number.parseFloat(seu.opacity);
      if (Number.isFinite(o)) opacidade *= o;
    }
    subida = subida.parentElement;
  }

  let contraste: number | null = null;
  let erro: string | null = null;
  try {
    if (fundo !== null) {
      const [fr, fg, fb] = rgba(fundo);
      let atras: [number, number, number] = [fr, fg, fb];
      // Do mais fundo (o mais perto do opaco) para o mais perto do controlo.
      for (const camada of translucidos.reverse()) {
        const [r, g, b, a] = rgba(camada);
        atras = compor([r, g, b], a, atras);
      }
      const [ar, ag, ab, aa] = rgba(estilo.outlineColor);
      const anel = compor([ar, ag, ab], aa * opacidade, atras);
      const l1 = luminancia(anel);
      const l2 = luminancia(atras);
      contraste = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    }
  } catch (e) {
    erro = e instanceof Error ? e.message : String(e);
  }

  // O alvo: a caixa do controlo, ou a da `<label>` que o embrulha nos controlos
  // cujo alvo é a linha inteira (o Interruptor, as escolhas, o ficheiro).
  const caixa = elemento.getBoundingClientRect();
  let largura = caixa.width;
  let altura = caixa.height;
  if (elemento.matches('input[type="checkbox"], input[type="radio"], input[type="file"]')) {
    const id = elemento.getAttribute("id");
    const etiqueta =
      elemento.closest("label") ??
      (id === null ? null : document.querySelector(`label[for="${CSS.escape(id)}"]`));
    if (etiqueta !== null) {
      const daEtiqueta = etiqueta.getBoundingClientRect();
      largura = Math.max(largura, daEtiqueta.width);
      altura = Math.max(altura, daEtiqueta.height);
    }
  }

  // O nome: o `aria-label`, o texto, ou a `<label for>` (o Interruptor).
  const proprio = (elemento.getAttribute("aria-label") ?? elemento.textContent ?? "").trim();
  const nome = (
    proprio === "" && elemento.id !== ""
      ? (document.querySelector(`label[for="${CSS.escape(elemento.id)}"]`)?.textContent ?? "")
      : proprio
  )
    .trim()
    .slice(0, 48);

  // Uma chave estável para o nó, para saber quando o Tab deu a volta.
  const w = window as unknown as { __nos?: WeakMap<Element, string>; __proximo?: number };
  w.__nos ??= new WeakMap();
  let chave = w.__nos.get(elemento);
  if (chave === undefined) {
    w.__proximo = (w.__proximo ?? 0) + 1;
    chave = String(w.__proximo);
    w.__nos.set(elemento, chave);
  }

  return {
    nome,
    descricao: `${elemento.tagName.toLowerCase()} «${nome}»`,
    chave,
    dentroDeFolha: elemento.closest("dialog[open]") !== null,
    largura,
    altura,
    estiloDoAnel: estilo.outlineStyle,
    espessura,
    corDoAnel: estilo.outlineColor,
    fundo,
    contraste,
    erro,
  };
}

type Varrimento = {
  paragens: Paragem[];
  /** Os controlos visíveis do âmbito (a Folha aberta, ou a página). */
  visiveis: number;
  /** Acabou por o `Tab` sair da página ou dar a volta, e não por falta de passos. */
  completo: boolean;
};

const FOLGA_DE_PASSOS = 25;
/**
 * Quantos `Tab` um controlo pode gastar: um `<input type="date">` tem três
 * segmentos (dia, mês, ano) e cada um leva um `Tab`. O limite de teclas deriva
 * do DOM com esta folga; o de paragens continua a ser o número de controlos.
 */
const TABS_POR_CONTROLO = 3;

async function percorrer(page: Page): Promise<Varrimento> {
  const visiveis = await page.evaluate((seletor) => {
    // A Folha de cima: a de eliminar um evento abre por cima da do evento, e as
    // duas ficam `open` (a de baixo fica inerte por baixo da modal de cima).
    const abertas = document.querySelectorAll("dialog[open]");
    const ambito = abertas.item(abertas.length - 1) ?? document;
    return [...ambito.querySelectorAll(seletor)].filter((no) => {
      const caixa = no.getBoundingClientRect();
      if (caixa.width === 0 || caixa.height === 0) {
        // Um ficheiro escondido dentro da sua `<label>` continua a ser um controlo.
        if (!(no instanceof HTMLInputElement && no.closest("label") !== null)) return false;
      }
      if (no.matches(":disabled")) return false;
      if (no.getAttribute("tabindex") === "-1") return false;
      if (getComputedStyle(no).visibility === "hidden") return false;
      return no.closest("[inert]") === null;
    }).length;
  }, SELETOR_INTERATIVO);

  const limite = (visiveis + FOLGA_DE_PASSOS) * TABS_POR_CONTROLO;
  const foraDaPagina = (): Promise<boolean> =>
    page.evaluate(
      () => document.activeElement === null || document.activeElement === document.body,
    );

  // 1. Ir até o Tab sair da página. Sai para a interface do browser e, no Tab
  //    seguinte, volta a entrar pelo **primeiro** controlo — da página ou, com uma
  //    Folha modal aberta, da Folha. Começar aqui, e não de onde o foco estava (o
  //    <h1> do destino, o "Cancelar" da Folha), é o que garante que se percorre
  //    tudo, do princípio ao fim.
  let saiu = await foraDaPagina();
  for (let passo = 0; !saiu && passo < limite; passo += 1) {
    await page.keyboard.press("Tab");
    saiu = await foraDaPagina();
  }
  if (!saiu) return { paragens: [], visiveis, completo: false };

  // 2. O varrimento: do primeiro controlo até o Tab voltar a sair (ou dar a volta).
  const paragens: Paragem[] = [];
  const vistos = new Set<string>();
  let completo = false;
  for (let passo = 0; passo < limite; passo += 1) {
    await page.keyboard.press("Tab");
    const atual = await page.evaluate(medirParagem);
    if (atual === null) {
      completo = true;
      break;
    }
    // O mesmo controlo duas vezes seguidas não é uma volta: o `Tab` passa pelos
    // segmentos de um `<input type="date">` ou `type="time"` (dia, mês, ano;
    // horas, minutos) sem mudar de `activeElement`. Mede-se uma vez.
    if (atual.chave === paragens[paragens.length - 1]?.chave) continue;
    if (vistos.has(atual.chave)) {
      // Deu a volta: dentro de uma Folha modal o `Tab` pode regressar ao primeiro.
      completo = true;
      break;
    }
    vistos.add(atual.chave);
    paragens.push(atual);
  }
  return { paragens, visiveis, completo };
}

function exigirCompleto(varrimento: Varrimento, onde: string, minimo: number): void {
  expect(
    varrimento.completo,
    `[${onde}] guarda: o Tab esgotou os passos sem sair nem dar a volta (parou em ` +
      `${String(varrimento.paragens.length)} de ${String(varrimento.visiveis)} visíveis)`,
  ).toBe(true);
  expect(
    varrimento.paragens.length,
    `[${onde}] guarda: o Tab passou por menos controlos do que os visíveis — ` +
      "há controlos fora da ordem de tabulação, ou o varrimento saltou algum",
  ).toBeGreaterThanOrEqual(varrimento.visiveis);
  expect(
    varrimento.paragens.length,
    `[${onde}] guarda: o ecrã tem menos controlos do que devia (não carregou?)`,
  ).toBeGreaterThanOrEqual(minimo);
}

/** Os controlos da fila que pedem 56 px (Q-04 na moderação). */
const ALVOS_DE_56: ReadonlySet<string> = new Set([TF.aprovar, TF.rejeitar]);

function exigirAlvosEAnel(varrimento: Varrimento, onde: string, com56: boolean): void {
  const falhas: string[] = [];
  for (const p of varrimento.paragens) {
    const minimo = com56 && !p.dentroDeFolha && ALVOS_DE_56.has(p.nome) ? 56 : 44;
    if (p.largura < minimo || p.altura < minimo) {
      falhas.push(
        `${p.descricao}: alvo ${p.largura.toFixed(1)} × ${p.altura.toFixed(1)} (< ${String(minimo)})`,
      );
    }
    if (p.estiloDoAnel === "none" || !(p.espessura > 0)) {
      falhas.push(`${p.descricao}: sem anel (${p.estiloDoAnel}, ${String(p.espessura)} px)`);
      continue;
    }
    if (p.erro !== null) {
      falhas.push(`${p.descricao}: ${p.erro}`);
      continue;
    }
    if (p.fundo === null || p.contraste === null) {
      falhas.push(`${p.descricao}: não encontrei fundo opaco atrás do anel`);
      continue;
    }
    if (p.contraste < 3) {
      falhas.push(
        `${p.descricao}: anel ${p.corDoAnel} contra ${p.fundo} = ${p.contraste.toFixed(2)} (< 3)`,
      );
    }
  }
  expect(falhas, `[${onde}] alvos de 44 px e anel visível com contraste ≥ 3`).toEqual([]);
}

async function semViolacoesGraves(page: Page, onde: string): Promise<void> {
  await esperarAnimacoes(page);
  const resultado = await new AxeBuilder({ page }).analyze();
  const graves = resultado.violations.filter(
    (v) => v.impact === "serious" || v.impact === "critical",
  );
  expect(
    graves.map(
      (v) => `[${onde}] ${v.id}: ${v.help} — ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`,
    ),
    "o axe achou violações sérias ou críticas (Q-03)",
  ).toEqual([]);
}

for (const { largura, altura, toque } of MEDIDAS) {
  test.describe(`alvos, foco e axe (R-03.md 9.6 e 9.7), a ${String(largura)} × ${String(altura)}`, () => {
    test.use({ viewport: { width: largura, height: altura }, isMobile: toque, hasTouch: toque });

    for (const ecra of ECRAS) {
      test(`${ecra.nome}: Tab do princípio ao fim, alvos, anel e axe`, async ({ page }) => {
        await ecra.abrir(page);
        await semViolacoesGraves(page, ecra.nome);

        const varrimento = await percorrer(page);
        exigirCompleto(varrimento, ecra.nome, ecra.minimoDeFocaveis);
        const com56 = ecra.nome === "Galeria com fila";
        if (com56) {
          // Guarda: a regra dos 56 px só prova alguma coisa se o Tab passou pelos dois.
          expect(
            varrimento.paragens.filter((p) => ALVOS_DE_56.has(p.nome)).map((p) => p.nome),
            "guarda: o Tab passou pelo «Rejeitar» e pelo «Aprovar» da fila",
          ).toEqual([TF.rejeitar, TF.aprovar]);
        }
        exigirAlvosEAnel(varrimento, ecra.nome, com56);
      });
    }

    for (const folha of FOLHAS) {
      test(`Folha de ${folha.nome} (${folha.ecra}): axe, alvos e anel`, async ({ page }) => {
        await ecraChamado(folha.ecra).abrir(page);
        await folha.abrir(page);
        await semViolacoesGraves(page, `Folha de ${folha.nome}`);

        const varrimento = await percorrer(page);
        exigirCompleto(varrimento, `Folha de ${folha.nome}`, 2);
        expect(
          varrimento.paragens.filter((p) => !p.dentroDeFolha).map((p) => p.descricao),
          `[Folha de ${folha.nome}] o Tab não sai da Folha para a página por baixo`,
        ).toEqual([]);
        exigirAlvosEAnel(varrimento, `Folha de ${folha.nome}`, false);
      });
    }
  });
}
