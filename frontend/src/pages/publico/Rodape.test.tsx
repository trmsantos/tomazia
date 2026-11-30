/**
 * R-02, 3.9 — o rodapé da página pública.
 *
 * **O que este ficheiro prova:** que é um `<footer>` (o `contentinfo` da
 * página) com o âmbito escuro, que diz "Bar da Tomazia · Estarreja", que não
 * tem ligações e que não escreve `style` (CSP).
 *
 * **O que deixa passar:** a cor pintada e o contraste (9,57), que em jsdom
 * não existem. As ligações que faltam ("Receber novidades", a privacidade e
 * o Livro de Reclamações) chegam na F2-07 e na F3-06b, que mudam este teste.
 */
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { Rodape } from "./Rodape";

describe("o rodapé", () => {
  it("é o `contentinfo`, um `<footer>` com o âmbito escuro", () => {
    render(<Rodape />);

    const rodape = screen.getByRole("contentinfo");
    expect(rodape.tagName).toBe("FOOTER");
    expect(rodape).toHaveClass("superficie-escura");
  });

  it("diz o nome do bar e a terra, palavra por palavra", () => {
    render(<Rodape />);

    expect(screen.getByRole("contentinfo")).toHaveTextContent(/^Bar da Tomazia · Estarreja$/);
  });

  it("não tem ligações nem `style` em linha", () => {
    const { container } = render(<Rodape />);

    expect(screen.queryAllByRole("link")).toEqual([]);
    expect(container.querySelectorAll("[style]")).toHaveLength(0);
  });

  it("leva `mt-8` por omissão, e `margem` substitui-o em vez de se somar", () => {
    const { unmount } = render(<Rodape />);
    expect(screen.getByRole("contentinfo")).toHaveClass("mt-8");
    unmount();

    render(<Rodape margem="mt-auto" />);
    const rodape = screen.getByRole("contentinfo");
    expect(rodape).toHaveClass("mt-auto");
    expect(rodape).not.toHaveClass("mt-8");
  });
});
