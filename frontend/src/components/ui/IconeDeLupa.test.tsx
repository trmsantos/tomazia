/**
 * R-03, Tarefa 12 (decisão 6 do Tomás, 2026-11-30) — a lupa.
 *
 * Era uma função dentro de `pages/publico/Ementa.tsx`. A pesquisa da ementa da gestão passa a
 * ter a mesma lupa, e em vez de copiar o SVG ele sai para aqui e os dois ecrãs importam-no.
 * O que se prende: o desenho é exatamente o que a página pública tinha (o `outerHTML`, escrito
 * por extenso), é decorativo (`aria-hidden`, sem `<title>`, sem nome) e pinta com `currentColor`.
 */
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { IconeDeLupa } from "./IconeDeLupa";

/** O `outerHTML` da lupa da ementa pública antes de sair de `Ementa.tsx` (R-02). */
const LUPA_DO_R02 =
  '<svg aria-hidden="true" viewBox="0 0 24 24" class="h-6 w-6" fill="none" stroke="currentColor" ' +
  'stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="6"></circle>' +
  '<path d="M15.5 15.5 L20 20"></path></svg>';

describe("IconeDeLupa", () => {
  it("é o mesmo SVG que a ementa pública desenhava", () => {
    const { container } = render(<IconeDeLupa />);
    expect(container.innerHTML).toBe(LUPA_DO_R02);
  });

  it("é decorativo: aria-hidden, sem <title>, sem nome e sem foco", () => {
    const { container } = render(<IconeDeLupa />);
    const svg = container.querySelector("svg");
    expect(svg).not.toBeNull();
    expect(svg?.getAttribute("aria-hidden")).toBe("true");
    expect(svg?.querySelector("title")).toBeNull();
    expect(svg?.hasAttribute("aria-label")).toBe(false);
    expect(svg?.hasAttribute("focusable")).toBe(false);
    expect(svg?.hasAttribute("tabindex")).toBe(false);
    expect(svg?.getAttribute("stroke")).toBe("currentColor");
  });
});
