/**
 * R-03, 3.8 (vaga final, M3) — o bloco da data da linha da gestão é o do cartão público.
 *
 * O `BlocoDaData` de `LinhaDoEvento.tsx` é uma cópia do `<span aria-hidden>` do `CartaoDoEvento`
 * de `pages/publico/Eventos.tsx` (a gestão não importa desenho do público, R-03.md 3.8). A
 * `PreVisualizacao` tem o seu próprio teste de paridade (`PreVisualizacao.test.tsx`); este é o da
 * linha, que até aqui não tinha nenhum e podia afastar-se em silêncio.
 *
 * **Prova:** no bloco cheio (um evento próximo), as mesmas classes (como conjunto: o `juntar` da
 * gestão pode reordená-las), o mesmo `aria-hidden`, e o mesmo interior à letra (o dia e o mês
 * curto de Lisboa, com as mesmas classes). No bloco esbatido (o arquivo), as mesmas classes de
 * forma, sem o `superficie-destaque`, com a borda e o texto suave.
 *
 * **Deixa passar:** a cor computada e o layout (e2e `gestao-eventos.spec.ts`).
 */
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { diaEMesDoEvento, formatarDataDoEvento } from "../../../lib/formato/data-do-evento";
import { AGORA, evento } from "../../../testes/eventos";
import { eventoDeTeste } from "../../../testes/gestao";
import { CartaoDoEvento } from "../../publico/Eventos";
import { LinhaDoEvento } from "./LinhaDoEvento";
import { TEXTOS } from "./textos";

const TITULO = "Fado ao vivo";

function blocoDoPublico(inicio: string): HTMLElement {
  const { container } = render(
    <ul>
      <CartaoDoEvento
        evento={evento({ id: 7, titulo: TITULO, inicio, descricao: null, imagem: null })}
        data={formatarDataDoEvento(inicio, AGORA)}
        bloco={diaEMesDoEvento(inicio)}
      />
    </ul>,
  );
  const blocos = container.querySelectorAll('h3 > span[aria-hidden="true"]');
  expect(blocos, "guarda: o cartão público tem um bloco da data").toHaveLength(1);
  return blocos[0] as HTMLElement;
}

function blocoDaGestao(inicio: string, noArquivo: boolean): HTMLElement {
  const { container } = render(
    <ul>
      <LinhaDoEvento
        evento={eventoDeTeste({ id: 11, titulo: TITULO, inicio })}
        agora={AGORA}
        noArquivo={noArquivo}
        ligado
        interruptorParado={false}
        aDuplicar={false}
        nota={null}
        registar={() => () => undefined}
        aoAbrir={() => undefined}
        aoMudarPublicado={() => undefined}
        aoDuplicar={() => undefined}
      />
    </ul>,
  );
  const blocos = [...container.querySelectorAll('span[aria-hidden="true"]')].filter((no) =>
    no.classList.contains("w-bloco-data"),
  );
  expect(blocos, "guarda: a linha tem um bloco da data").toHaveLength(1);
  return blocos[0] as HTMLElement;
}

const classes = (no: Element): string[] => [...no.classList].sort();

describe("o bloco da data da linha é o do cartão público (R-03, 3.8)", () => {
  for (const inicio of ["2026-11-05T22:00:00Z", "2026-11-06T00:30:00Z", "2026-12-24T23:30:00Z"]) {
    it(`cheio (${inicio}): as mesmas classes, o mesmo aria-hidden e o mesmo interior`, () => {
      const publico = blocoDoPublico(inicio);
      const gestao = blocoDaGestao(inicio, false);

      expect(classes(gestao)).toEqual(classes(publico));
      expect(gestao.getAttribute("aria-hidden")).toBe("true");
      expect(gestao.innerHTML).toBe(publico.innerHTML);
      // Guarda: o interior não é vazio dos dois lados (o dia e o mês de Lisboa).
      const { dia, mes } = diaEMesDoEvento(inicio);
      expect(gestao.textContent).toBe(`${dia}${mes}`);
    });
  }

  it("esbatido (arquivo): a forma do cheio, sem o destaque, com borda e texto suave", () => {
    const inicio = "2026-10-29T22:00:00Z";
    const publico = classes(blocoDoPublico(inicio));
    const esbatido = classes(blocoDaGestao(inicio, true));

    const forma = publico.filter((c) => c !== "superficie-destaque");
    expect(publico, "guarda: o cheio público é destaque").toContain("superficie-destaque");
    expect(esbatido).toEqual(
      [...forma, "border-medio", "border-contorno-superficie", "text-texto-suave"].sort(),
    );
  });
});

// R-03, Tarefa 12 (decisão 7 do Tomás, 2026-11-30): o interruptor «Publicado» alinhado à direita,
// como o «Disponível» da ementa — a linha do interruptor ocupa a largura do cartão (a etiqueta à
// esquerda, o carril encostado à direita) e o «Duplicar» vem por baixo, à esquerda. A ordem no DOM
// (interruptor, depois «Duplicar») não muda. A posição pintada mede-se no e2e.
describe("o interruptor «Publicado» à direita (R-03, Tarefa 12, decisão 7)", () => {
  function linha(noArquivo: boolean): HTMLElement {
    const { container } = render(
      <ul>
        <LinhaDoEvento
          evento={eventoDeTeste({ id: 12, titulo: TITULO, inicio: "2026-11-05T22:00:00Z" })}
          agora={AGORA}
          noArquivo={noArquivo}
          ligado
          interruptorParado={false}
          aDuplicar={false}
          nota={null}
          registar={() => () => undefined}
          aoAbrir={() => undefined}
          aoMudarPublicado={() => undefined}
          aoDuplicar={() => undefined}
        />
      </ul>,
    );
    return container.querySelector("li") as HTMLElement;
  }

  it("a caixa do interruptor tem a largura toda (era `w-1/2`) e o «Duplicar» vem a seguir, por baixo", () => {
    linha(false);
    const interruptor = screen.getByRole("switch");
    const etiqueta = interruptor.closest("label") as HTMLElement;
    const caixa = etiqueta.parentElement as HTMLElement;
    const acoes = caixa.parentElement as HTMLElement;
    const duplicar = screen.getByRole("button", { name: TEXTOS.duplicarDe(TITULO) });

    expect(etiqueta.className).toMatch(/\bw-full\b/);
    expect(etiqueta.className).toMatch(/\bjustify-between\b/);
    expect(caixa.className.split(/\s+/)).toContain("w-full");
    expect(caixa.className).not.toMatch(/w-1\/2/);
    expect(acoes.className.split(/\s+/)).toEqual(
      expect.arrayContaining(["flex", "flex-col", "items-start"]),
    );
    expect(acoes.className).not.toMatch(/justify-between|flex-wrap/);
    expect(acoes).toContainElement(duplicar);
    expect(
      interruptor.compareDocumentPosition(duplicar) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("no arquivo não há interruptor e o «Duplicar» fica sozinho, à esquerda", () => {
    const li = linha(true);
    expect(screen.queryByRole("switch")).toBeNull();
    const duplicar = screen.getByRole("button", { name: TEXTOS.duplicarDe(TITULO) });
    expect(li).toContainElement(duplicar);
  });
});
