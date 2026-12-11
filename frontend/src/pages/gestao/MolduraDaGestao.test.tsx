/**
 * F4-01, secções 5 e 6 — a moldura da gestão: a navegação, o salto, o `<main>`.
 *
 * Contrato (`src/pages/gestao/MolduraDaGestao.tsx`):
 *
 * ```tsx
 * export function MolduraDaGestao(props: { caminho: string; children: ReactNode }): ReactElement
 * ```
 *
 * `caminho` é o `pathname` atual (quem decide a ligação ativa); `children` vai
 * para dentro do `<main id="conteudo" tabindex="-1">`. A moldura **não** escolhe
 * o destino nem escreve o `<h1>`: é o `AppGestao` que o faz (testado lá).
 *
 * **O que prova:** `<nav aria-label="Gestão">` com cinco ligações (`<a href>`),
 * rótulo visível e ícone `aria-hidden`; `aria-current="page"` só na ativa
 * («Início» só em `/gestao` exato; «Mais» também por baixo de `/gestao/mais`);
 * a ordem de tabulação (salto, cinco destinos, conteúdo) e `<nav>` antes de
 * `<main>`; tocar na ativa não faz nada; tocar noutra navega sem recarregar.
 * **Deixa passar:** tudo o que é CSS (barra vs coluna, 44 px, cores) — é o e2e.
 *
 * R-04 (ADR 0031): o logótipo passa a ligação «Bar da Tomazia, início da gestão», na coluna (a
 * partir de 1024, no lugar do texto «Bar da Tomazia») e no cabeçalho do
 * telemóvel. As cinco ligações dos destinos são as da lista (`<ul>`) da `<nav>`.
 */
import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { DESTINOS_ESPERADOS, TEXTOS_DA_GESTAO, abrirEm } from "../../testes/gestao";
import { limparGuardaDeSaida } from "../../testes/guarda";
import { MolduraDaGestao } from "./MolduraDaGestao";
import { definirGuardaDeSaida } from "./navegacao";

// P-01, Menu (Tomás 2026-11-30): o texto visível diz «menu» e o endereço é `/menu`; os nomes internos ficam.

function moldura(caminho: string) {
  abrirEm(caminho);
  return render(
    <MolduraDaGestao caminho={caminho}>
      <h1>Título de teste</h1>
      <button type="button">Botão do conteúdo</button>
    </MolduraDaGestao>,
  );
}

/** As ligações dos cinco destinos: as da lista. O logótipo da coluna está na `<nav>`, fora dela. */
function ligacoes(): HTMLElement[] {
  const nav = screen.getByRole("navigation", { name: TEXTOS_DA_GESTAO.navegacao });
  return within(within(nav).getByRole("list")).getAllByRole("link");
}

/** As duas ligações do logótipo: a da coluna (1024+) e a do cabeçalho do telemóvel. */
function logotipos(): HTMLElement[] {
  return screen.getAllByRole("link", { name: TEXTOS_DA_GESTAO.inicioDaGestao });
}

beforeEach(() => {
  abrirEm("/gestao");
});

afterEach(() => {
  limparGuardaDeSaida();
  vi.restoreAllMocks();
});

describe("a navegação", () => {
  it("há uma só <nav>, chamada «Gestão», com cinco ligações por ordem", () => {
    moldura("/gestao");

    expect(screen.getAllByRole("navigation")).toHaveLength(1);
    expect(ligacoes().map((ligacao) => ligacao.textContent)).toEqual(
      DESTINOS_ESPERADOS.map((destino) => destino.rotulo),
    );
  });

  it("cada ligação é um <a href> para a sua rota", () => {
    moldura("/gestao");

    ligacoes().forEach((ligacao, indice) => {
      expect(ligacao.tagName).toBe("A");
      expect(ligacao).toHaveAttribute("href", DESTINOS_ESPERADOS[indice]?.caminho);
    });
  });

  it("ícone e texto, os dois: um <svg aria-hidden> por ligação, e o nome acessível é só o rótulo", () => {
    moldura("/gestao");

    ligacoes().forEach((ligacao, indice) => {
      const icone = ligacao.querySelector("svg");
      expect(icone, `«${ligacao.textContent ?? ""}» sem ícone`).not.toBeNull();
      expect(icone).toHaveAttribute("aria-hidden", "true");
      expect(screen.getByRole("link", { name: DESTINOS_ESPERADOS[indice]?.rotulo })).toBe(ligacao);
    });
  });

  it.each(DESTINOS_ESPERADOS)(
    "em $caminho só «$rotulo» leva aria-current=page",
    ({ caminho, rotulo }) => {
      moldura(caminho);

      for (const ligacao of ligacoes()) {
        if (ligacao.textContent === rotulo) {
          expect(ligacao).toHaveAttribute("aria-current", "page");
        } else {
          expect(
            ligacao,
            `«${ligacao.textContent ?? ""}» não devia ser a atual`,
          ).not.toHaveAttribute("aria-current");
        }
      }
    },
  );

  it("«Início» não é ativo em /gestao/ementa", () => {
    moldura("/gestao/ementa");
    expect(screen.getByRole("link", { name: "Início" })).not.toHaveAttribute("aria-current");
  });

  it("«Mais» é ativo também por baixo de /gestao/mais", () => {
    moldura("/gestao/mais/conta");
    expect(screen.getByRole("link", { name: "Mais" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Início" })).not.toHaveAttribute("aria-current");
  });

  it("«Sair» não está na moldura: vive em «Mais»", () => {
    moldura("/gestao");
    expect(screen.queryByRole("button", { name: TEXTOS_DA_GESTAO.sair })).toBeNull();
    expect(screen.queryByRole("link", { name: TEXTOS_DA_GESTAO.sair })).toBeNull();
  });
});

describe("o salto, a ordem e o <main>", () => {
  it("o <main> é o nó de #conteudo, com tabindex -1, e leva o conteúdo", () => {
    moldura("/gestao");

    const principal = screen.getByRole("main");
    expect(principal).toHaveAttribute("id", "conteudo");
    expect(principal).toHaveAttribute("tabindex", "-1");
    expect(within(principal).getByRole("heading", { level: 1 })).toHaveTextContent(
      "Título de teste",
    );
  });

  it("«Saltar para o conteúdo» aponta para #conteudo", () => {
    moldura("/gestao");
    expect(screen.getByRole("link", { name: TEXTOS_DA_GESTAO.saltar })).toHaveAttribute(
      "href",
      "#conteudo",
    );
  });

  // R-04: o logótipo da coluna vem antes dos destinos (só se vê a partir de 1024) e o do
  // telemóvel antes do conteúdo (só se vê abaixo). Em cada largura há um, e o outro é
  // `display: none`, fora da ordem de tabulação: isso prova-se no e2e.
  it("a ordem de tabulação: salto, logótipo, os cinco destinos, logótipo, o conteúdo", () => {
    const { container } = moldura("/gestao");

    const focaveis = [...container.querySelectorAll<HTMLElement>("a[href], button")].map(
      (elemento) => elemento.getAttribute("aria-label") ?? elemento.textContent,
    );

    expect(focaveis).toEqual([
      TEXTOS_DA_GESTAO.saltar,
      TEXTOS_DA_GESTAO.inicioDaGestao,
      ...DESTINOS_ESPERADOS.map((destino) => destino.rotulo),
      TEXTOS_DA_GESTAO.inicioDaGestao,
      "Botão do conteúdo",
    ]);
  });

  it("a <nav> vem antes do <main> no HTML", () => {
    moldura("/gestao");

    const posicao = screen
      .getByRole("navigation", { name: TEXTOS_DA_GESTAO.navegacao })
      .compareDocumentPosition(screen.getByRole("main"));
    expect(posicao & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe("tocar numa ligação", () => {
  it("noutro destino: empurra o endereço e não deixa o browser recarregar", () => {
    const empurrar = vi.spyOn(window.history, "pushState");
    moldura("/gestao");

    const seguiuOPadrao = fireEvent.click(screen.getByRole("link", { name: "Eventos" }));

    expect(seguiuOPadrao, "o clique tem de levar preventDefault").toBe(false);
    expect(empurrar).toHaveBeenCalledTimes(1);
    expect(empurrar.mock.calls[0]?.[2]).toBe("/gestao/eventos");
    expect(window.location.pathname).toBe("/gestao/eventos");
  });

  it("na ativa: não faz nada — nem entrada nova no histórico, nem recarregar", () => {
    const empurrar = vi.spyOn(window.history, "pushState");
    const substituir = vi.spyOn(window.history, "replaceState");
    moldura("/gestao/ementa");
    substituir.mockClear();

    const seguiuOPadrao = fireEvent.click(screen.getByRole("link", { name: "Menu" }));

    expect(seguiuOPadrao).toBe(false);
    expect(empurrar).not.toHaveBeenCalled();
    expect(substituir).not.toHaveBeenCalled();
  });
});

/**
 * F4-05a, plano 2.2 — a subrota `/gestao/mais/definicoes`: «Mais» continua ativo,
 * tocar nele leva a `/gestao/mais` (antes não fazia nada e o dono ficava preso),
 * e os toques da barra passam pela guarda de saída (D3).
 */
describe("a subrota /gestao/mais/definicoes", () => {
  it("«Mais» é o ativo (o `aria-current` exato é da ui-ux: «page» ou «true») e os outros não", () => {
    moldura("/gestao/mais/definicoes");
    expect(screen.getByRole("link", { name: "Mais" }).getAttribute("aria-current")).toMatch(
      /^(page|true)$/,
    );
    for (const rotulo of ["Início", "Menu", "Eventos", "Galeria"]) {
      expect(screen.getByRole("link", { name: rotulo })).not.toHaveAttribute("aria-current");
    }
  });

  it("tocar em «Mais» na subrota navega para /gestao/mais (uma entrada nova, sem recarregar)", () => {
    const empurrar = vi.spyOn(window.history, "pushState");
    moldura("/gestao/mais/definicoes");

    const seguiuOPadrao = fireEvent.click(screen.getByRole("link", { name: "Mais" }));

    expect(seguiuOPadrao).toBe(false);
    expect(empurrar).toHaveBeenCalledTimes(1);
    expect(window.location.pathname).toBe("/gestao/mais");
  });

  it("tocar em «Mais» em /gestao/mais continua a não fazer nada", () => {
    const empurrar = vi.spyOn(window.history, "pushState");
    moldura("/gestao/mais");
    fireEvent.click(screen.getByRole("link", { name: "Mais" }));
    expect(empurrar).not.toHaveBeenCalled();
    expect(window.location.pathname).toBe("/gestao/mais");
  });
});

describe("a guarda de saída na barra (D3)", () => {
  it("com guarda a tratar: tocar noutro destino não navega e chama a guarda", () => {
    const guarda = vi.fn<(seguir: () => void) => boolean>(() => true);
    moldura("/gestao/mais/definicoes");
    definirGuardaDeSaida(guarda);

    const seguiuOPadrao = fireEvent.click(screen.getByRole("link", { name: "Menu" }));

    expect(seguiuOPadrao, "o clique não deixa o browser recarregar").toBe(false);
    expect(guarda).toHaveBeenCalledTimes(1);
    expect(window.location.pathname).toBe("/gestao/mais/definicoes");
  });

  it("`seguir` faz a navegação que foi tocada", () => {
    let seguir: () => void = () => undefined;
    moldura("/gestao/mais/definicoes");
    definirGuardaDeSaida((s) => {
      seguir = s;
      return true;
    });
    fireEvent.click(screen.getByRole("link", { name: "Menu" }));
    definirGuardaDeSaida(null);
    seguir();
    expect(window.location.pathname).toBe("/gestao/ementa");
  });

  it("também tocar em «Mais» na subrota pergunta antes", () => {
    const guarda = vi.fn<(seguir: () => void) => boolean>(() => true);
    moldura("/gestao/mais/definicoes");
    definirGuardaDeSaida(guarda);
    fireEvent.click(screen.getByRole("link", { name: "Mais" }));
    expect(guarda).toHaveBeenCalledTimes(1);
    expect(window.location.pathname).toBe("/gestao/mais/definicoes");
  });

  it("com a guarda a devolver false, navega", () => {
    moldura("/gestao/mais/definicoes");
    definirGuardaDeSaida(() => false);
    fireEvent.click(screen.getByRole("link", { name: "Menu" }));
    expect(window.location.pathname).toBe("/gestao/ementa");
  });
});

/**
 * R-03, 3.1 — a barra flutuante, o ativo em cápsula e o cabeçalho com o logótipo.
 * O jsdom não resolve CSS: aqui só se prova que as classes certas estão lá; as
 * medidas (73 px, 44 px, a ocupação, o anel dourado) são do e2e.
 */
describe("a barra flutuante (R-03, 3.1)", () => {
  function barra(): HTMLElement {
    return screen.getByRole("navigation", { name: TEXTOS_DA_GESTAO.navegacao });
  }

  it("a <nav> é a barra flutuante escura, com cantos de barra e folga de 12 px aos lados", () => {
    moldura("/gestao");

    const classes = barra().classList;
    for (const classe of [
      "superficie-escura",
      "barra-flutuante-da-gestao",
      "fixed",
      "inset-x-3",
      "h-barra-gestao",
      "max-w-coluna",
      "rounded-barra",
      "p-2",
    ]) {
      expect(classes.contains(classe), `a <nav> devia ter «${classe}»`).toBe(true);
    }
    // R-03: a barra flutuante não tem fio (sai o border-t do F4-01).
    expect(barra().className).not.toMatch(/\bborder-t\b/);
  });

  it("a partir de 1024 a <nav> é a coluna lateral: sticky, sem cantos e sem largura máxima", () => {
    moldura("/gestao");

    for (const classe of ["lg:sticky", "lg:h-screen", "lg:rounded-nenhum", "lg:max-w-none"]) {
      expect(barra().classList.contains(classe), `a <nav> devia ter «${classe}»`).toBe(true);
    }
  });

  it("o ativo é a cápsula bg-texto text-fundo, com aria-current; os outros são text-texto-suave", () => {
    moldura("/gestao/ementa");

    const ativa = screen.getByRole("link", { name: "Menu" });
    expect(ativa).toHaveAttribute("aria-current", "page");
    for (const classe of ["bg-texto", "text-fundo", "font-forte", "rounded-botao"]) {
      expect(ativa.classList.contains(classe), `a ativa devia ter «${classe}»`).toBe(true);
    }
    for (const ligacao of ligacoes().filter((l) => l !== ativa)) {
      expect(ligacao.classList.contains("bg-texto")).toBe(false);
      expect(ligacao.classList.contains("text-texto-suave")).toBe(true);
    }
  });

  it("as classes que o R-03 tirou não voltam: a marca de 2 px e o âmbito da coluna", () => {
    const { container } = moldura("/gestao");
    const html = container.innerHTML;
    expect(html).not.toContain("border-t-marca");
    expect(html).not.toContain("ativo-na-coluna-da-gestao");
  });

  // R-04 (ADR 0031): o logótipo do telemóvel deixa de ser `aria-hidden` e passa a ligação.
  it("o cabeçalho do telemóvel: o logótipo 44×44 numa ligação, escondido a partir de 1024, antes do <main>", () => {
    const { container } = moldura("/gestao");

    const nav = screen.getByRole("navigation", { name: TEXTOS_DA_GESTAO.navegacao });
    const imagem = [...container.querySelectorAll("img")].find((img) => !nav.contains(img));
    expect(imagem, "falta o logótipo fora da <nav>").toBeDefined();
    expect(imagem).toHaveAttribute("alt", "");
    expect(imagem).toHaveAttribute("width", "44");
    expect(imagem).toHaveAttribute("height", "44");
    expect(imagem?.closest('[aria-hidden="true"]'), "já não é aria-hidden").toBeNull();
    const cabecalho = imagem?.closest(".lg\\:hidden");
    expect(cabecalho, "escondido a partir de 1024").not.toBeNull();
    // Nem <header> nem banner: um cabeçalho só com o logótipo não é um marco.
    expect(screen.queryByRole("banner")).toBeNull();
    const posicao = cabecalho?.compareDocumentPosition(screen.getByRole("main")) ?? 0;
    expect(posicao & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("o <main> continua a descontar a ocupação da barra pela classe da folga", () => {
    moldura("/gestao");
    expect(screen.getByRole("main").classList.contains("folga-da-barra-da-gestao")).toBe(true);
  });
});

describe("a ligação de salto (R-03, 3.1)", () => {
  it("é do papel, com borda e cantos de botão: no painel o anel dourado dava 1,72 (critério 9.6)", () => {
    moldura("/gestao");
    const salto = screen.getByRole("link", { name: TEXTOS_DA_GESTAO.saltar });
    for (const classe of ["superficie-papel", "rounded-botao", "border-medio", "border-contorno"]) {
      expect(salto.classList.contains(classe), `o salto devia ter «${classe}»`).toBe(true);
    }
    expect(salto.classList.contains("superficie-painel")).toBe(false);
  });
});

/**
 * R-04 (ADR 0031): o logótipo volta ao Início da gestão, nas duas larguras.
 *
 * Na coluna (1024+) o logótipo toma o lugar do texto «Bar da Tomazia»; no
 * telemóvel é o do cabeçalho, que deixa de ser decorativo. Os dois são um
 * `<a href="/gestao">` com `aria-label` «Bar da Tomazia, início da gestão» e o `<img alt="">`
 * lá dentro, e o clique segue o dos destinos: passa pela guarda de saída e, no
 * Início exato, não faz nada.
 *
 * **Deixa passar:** qual dos dois se vê em cada largura, os 44 px e o anel de
 * foco (`e2e/logotipo-inicio.spec.ts`).
 */
describe("o logótipo volta ao Início (R-04)", () => {
  it('há dois, um na <nav> fora da lista e um fora da <nav>, os dois <a href="/gestao">', () => {
    moldura("/gestao/eventos");
    const nav = screen.getByRole("navigation", { name: TEXTOS_DA_GESTAO.navegacao });
    const lista = within(nav).getByRole("list");

    const [daColuna, doTelemovel] = logotipos();
    expect(logotipos()).toHaveLength(2);
    for (const ligacao of logotipos()) {
      expect(ligacao.tagName).toBe("A");
      expect(ligacao).toHaveAttribute("href", "/gestao");
      expect(ligacao).toHaveAttribute("aria-label", TEXTOS_DA_GESTAO.inicioDaGestao);
      expect(ligacao).not.toHaveAttribute("aria-current");
      expect(ligacao.getAttribute("style"), "sem style inline (CSP)").toBeNull();
      expect(ligacao.classList.contains("rounded-cheio"), "anel redondo, como o logótipo").toBe(
        true,
      );
      const imagem = ligacao.querySelector("img");
      expect(imagem).not.toBeNull();
      expect(imagem).toHaveAttribute("alt", "");
      expect(imagem).toHaveAttribute("src", "/marca/logo-88.webp");
    }
    expect(nav.contains(daColuna ?? null)).toBe(true);
    expect(lista.contains(daColuna ?? null)).toBe(false);
    expect(nav.contains(doTelemovel ?? null)).toBe(false);
  });

  it("a coluna já não tem o texto «Bar da Tomazia»: é o logótipo que lá está", () => {
    moldura("/gestao");
    expect(screen.queryByText(TEXTOS_DA_GESTAO.nomeDoBar)).toBeNull();
    const [daColuna] = logotipos();
    for (const classe of ["hidden", "lg:block"]) {
      expect(daColuna?.classList.contains(classe), `o da coluna devia ter «${classe}»`).toBe(true);
    }
  });

  it.each([0, 1])("o logótipo %i, fora do Início: um clique simples empurra /gestao", (indice) => {
    const empurrar = vi.spyOn(window.history, "pushState");
    moldura("/gestao/eventos");

    const seguiuOPadrao = fireEvent.click(logotipos()[indice] as HTMLElement, { button: 0 });

    expect(seguiuOPadrao, "o clique tem de levar preventDefault").toBe(false);
    expect(empurrar).toHaveBeenCalledTimes(1);
    expect(empurrar.mock.calls[0]?.[2]).toBe("/gestao");
    expect(window.location.pathname).toBe("/gestao");
  });

  it("numa subrota de «Mais» também volta ao Início", () => {
    moldura("/gestao/mais/definicoes");
    fireEvent.click(logotipos()[0] as HTMLElement, { button: 0 });
    expect(window.location.pathname).toBe("/gestao");
  });

  it.each([0, 1])("o logótipo %i, no Início exato: não faz nada", (indice) => {
    const empurrar = vi.spyOn(window.history, "pushState");
    const substituir = vi.spyOn(window.history, "replaceState");
    moldura("/gestao");
    substituir.mockClear();

    const seguiuOPadrao = fireEvent.click(logotipos()[indice] as HTMLElement, { button: 0 });

    expect(seguiuOPadrao, "nem o browser recarrega").toBe(false);
    expect(empurrar).not.toHaveBeenCalled();
    expect(substituir).not.toHaveBeenCalled();
    expect(window.location.pathname).toBe("/gestao");
  });

  it.each([
    ["Ctrl", { ctrlKey: true }],
    ["Cmd", { metaKey: true }],
    ["Shift", { shiftKey: true }],
    ["o botão do meio", { button: 1 }],
  ])("com %s o clique é do browser", (_nome, opcoes) => {
    const empurrar = vi.spyOn(window.history, "pushState");
    moldura("/gestao/eventos");

    const seguiuOPadrao = fireEvent.click(logotipos()[0] as HTMLElement, { button: 0, ...opcoes });

    expect(seguiuOPadrao).toBe(true);
    expect(empurrar).not.toHaveBeenCalled();
    expect(window.location.pathname).toBe("/gestao/eventos");
  });

  it.each([0, 1])("o logótipo %i, com alterações por guardar: pergunta e não navega", (indice) => {
    const guarda = vi.fn<(seguir: () => void) => boolean>(() => true);
    moldura("/gestao/mais/definicoes");
    definirGuardaDeSaida(guarda);

    const seguiuOPadrao = fireEvent.click(logotipos()[indice] as HTMLElement, { button: 0 });

    expect(seguiuOPadrao).toBe(false);
    expect(guarda).toHaveBeenCalledTimes(1);
    expect(window.location.pathname).toBe("/gestao/mais/definicoes");
  });

  it("e o `seguir` da guarda leva ao Início", () => {
    let seguir: () => void = () => undefined;
    moldura("/gestao/mais/definicoes");
    definirGuardaDeSaida((s) => {
      seguir = s;
      return true;
    });
    fireEvent.click(logotipos()[1] as HTMLElement, { button: 0 });
    definirGuardaDeSaida(null);
    seguir();
    expect(window.location.pathname).toBe("/gestao");
  });
});
