/**
 * R-03, 3.8 — «Assim aparece no site» desenha o mesmo cartão que a página pública.
 *
 * O markup da `PreVisualizacao` é uma cópia do `CartaoDoEvento` de `pages/publico/Eventos.tsx`
 * (a gestão não importa desenho do público, R-03.md 3.8). O que impede as duas cópias de se
 * afastarem é este ficheiro: desenha as duas com o mesmo evento e compara o `outerHTML` do
 * `<h3>` (o bloco da data, o nome e a linha da data) e o da descrição.
 *
 * **Prova:** o mesmo `<h3>` e a mesma descrição, com e sem descrição; que o rascunho sem data não
 * tem bloco nem cartão (sem `inicio` não há dia nem mês para escrever); que o cartão assenta no
 * creme do site e é papel.
 *
 * **Deixa passar:** o que precisa de layout e de cor computada (e2e `gestao-eventos.spec.ts`).
 */
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { diaEMesDoEvento, formatarDataDoEvento } from "../../../lib/formato/data-do-evento";
import { AGORA, evento } from "../../../testes/eventos";
import { CartaoDoEvento } from "../../publico/Eventos";
import { PreVisualizacao } from "./PreVisualizacao";
import { TEXTOS } from "./textos";

const INICIO = "2026-11-05T22:00:00Z";
const TITULO = "Noite de fado";
const DESCRICAO = "Primeira linha.\nSegunda linha.";

function publico(descricao: string | null): HTMLElement {
  const { container } = render(
    <ul>
      <CartaoDoEvento
        evento={evento({ id: 7, titulo: TITULO, inicio: INICIO, descricao, imagem: null })}
        data={formatarDataDoEvento(INICIO, AGORA)}
        bloco={diaEMesDoEvento(INICIO)}
      />
    </ul>,
  );
  return container;
}

function previsto(props: { descricao?: string; inicio?: string | null; temCartaz?: boolean }) {
  const { container } = render(
    <PreVisualizacao
      titulo={TITULO}
      descricao={props.descricao ?? ""}
      inicio={props.inicio === undefined ? INICIO : props.inicio}
      agora={AGORA}
      publicado
      temCartaz={props.temCartaz ?? false}
    />,
  );
  return container;
}

/** O `<h3>` do cartão (o outro `<h3>` é «Assim aparece no site.»). */
function h3DoCartao(raiz: HTMLElement): HTMLElement {
  const cabecalhos = [...raiz.querySelectorAll("h3")].filter((h) =>
    (h.textContent ?? "").includes(TITULO),
  );
  expect(cabecalhos, "guarda: um só <h3> com o nome do evento").toHaveLength(1);
  return cabecalhos[0] as HTMLElement;
}

function descricaoDe(raiz: HTMLElement): HTMLElement | null {
  return [...raiz.querySelectorAll("p")].find((p) => p.textContent === DESCRICAO) ?? null;
}

describe("a pré-visualização é o cartão público (R-03, 3.8)", () => {
  it("o mesmo <h3>, à letra: bloco da data, nome e linha da data", () => {
    const html = h3DoCartao(publico(DESCRICAO)).outerHTML;
    expect(h3DoCartao(previsto({ descricao: DESCRICAO })).outerHTML).toBe(html);
  });

  it("a mesma descrição, à letra (texto e não texto suave, com as quebras de linha)", () => {
    const daPagina = descricaoDe(publico(DESCRICAO));
    const daGestao = descricaoDe(previsto({ descricao: DESCRICAO }));
    expect(daPagina, "guarda: a página desenha a descrição").not.toBeNull();
    expect(daGestao?.outerHTML).toBe(daPagina?.outerHTML);
  });

  it("sem descrição, nenhum dos dois tem o parágrafo", () => {
    const pagina = publico(null);
    const gestao = previsto({ descricao: "   " });
    expect(h3DoCartao(gestao).outerHTML).toBe(h3DoCartao(pagina).outerHTML);
    expect(h3DoCartao(pagina).nextElementSibling).toBeNull();
    expect(h3DoCartao(gestao).nextElementSibling).toBeNull();
  });

  it("o bloco é aria-hidden, com o dia e o mês do evento", () => {
    const { dia, mes } = diaEMesDoEvento(INICIO);
    const bloco = h3DoCartao(previsto({})).querySelector(':scope > span[aria-hidden="true"]');
    expect(bloco).not.toBeNull();
    expect([...(bloco?.children ?? [])].map((s) => s.textContent)).toEqual([dia, mes]);
  });

  it("o cartão é papel e assenta no creme do site (um papel sobre o papel da Folha perdia a aresta)", () => {
    const cartao = h3DoCartao(previsto({})).parentElement;
    expect(cartao).toHaveClass("superficie-papel");
    expect(cartao?.parentElement).toHaveClass("superficie-creme");
  });

  it("um rascunho sem data não tem bloco nem cartão: só a linha do cartaz, se houver", () => {
    const comCartaz = previsto({ inicio: null, temCartaz: true });
    expect(comCartaz.querySelector('span[aria-hidden="true"]')).toBeNull();
    expect(comCartaz.querySelector("h3")).toBeNull();
    expect(comCartaz.textContent).toBe(TEXTOS.temCartaz);

    const semCartaz = previsto({ inicio: null });
    expect(semCartaz.innerHTML).toBe("");
  });
});
