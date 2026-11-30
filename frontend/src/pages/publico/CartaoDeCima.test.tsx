/**
 * R-02, 3.3 e D4: o cartão de cima, com o `<h1>` «Bar da Tomazia», a frase e
 * a cápsula do estado do momento.
 *
 * **O que prova:** que o `<h1>` é texto e vive no cartão destaque; que a
 * frase é a decidida (D3, corrigida pelo Tomás em 2026-11-27 para «café e
 * bar»); que a cápsula só existe quando há momento, com as palavras e a cor
 * certas, e que o lugar dela está reservado nos quatro estados.
 *
 * O caso sem Lisboa no `Intl` está em `CartaoDeCima.sem-lisboa.test.tsx`: o
 * falso tem de ser instalado antes das importações e vale para o ficheiro
 * inteiro.
 *
 * **Deixa passar:** a altura real da reserva contra a cápsula, que em jsdom
 * não existe e nenhum e2e mede (R-02: só a classe `min-h-capsula` e o token
 * `--altura-capsula` estão provados). O `<h1>` numa linha a 360 px prova-se no
 * `e2e/cabecalho.spec.ts`.
 */
import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { EstadoDoInfo } from "./Cabecalho";
import { CartaoDeCima } from "./CartaoDeCima";
import { classesDeBotao } from "../../components/ui/Botao";
import { NOME_DO_BAR as NOME } from "../../testes/marca";
import { TEXTOS_DA_ROTA, irPara } from "../../testes/rota";
import { LINHAS_DO_MOMENTO, horarioPadrao, infoCom, infoVazia } from "../../testes/visita-nos";

// P-01, Menu (Tomás 2026-11-30): o texto visível diz «menu» e o endereço é `/menu`; os nomes internos ficam.

const FRASE = "Estarreja · café e bar";

/** Quinta 18:00 e quinta 03:00 em Lisboa (julho: UTC+1). */
const QUINTA_18H00 = "2026-07-09T17:00:00Z";
const QUINTA_03H00 = "2026-07-09T02:00:00Z";

function desenhar(info: EstadoDoInfo, momento = QUINTA_18H00) {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(momento));
  return render(<CartaoDeCima info={info} />);
}

afterEach(() => {
  irPara("/");
  vi.useRealTimers();
});

function lugarDaCapsula(container: HTMLElement): HTMLElement {
  const lugar = container.querySelector<HTMLElement>(".min-h-capsula");
  expect(lugar, "o lugar da cápsula tem de existir sempre (3.3)").not.toBeNull();
  return lugar as HTMLElement;
}

describe("o cartão de cima", () => {
  it("o <h1> é o texto «Bar da Tomazia», dentro do cartão destaque", () => {
    desenhar({ estado: "a-carregar" });

    const titulo = screen.getByRole("heading", { level: 1, name: NOME });
    expect(titulo.textContent).toBe(NOME);
    expect(titulo.closest(".superficie-destaque")).not.toBeNull();
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
  });

  it("tem a frase «Estarreja · café e bar»", () => {
    desenhar({ estado: "a-carregar" });
    expect(screen.getByText(FRASE)).toBeInTheDocument();
  });

  it("não tem nenhum style inline", () => {
    const { container } = desenhar({
      estado: "pronto",
      info: infoCom({ horario: horarioPadrao() }),
    });
    expect(container.querySelectorAll("[style]")).toHaveLength(0);
  });

  const SEM_MOMENTO: [string, EstadoDoInfo][] = [
    ["a carregar", { estado: "a-carregar" }],
    ["falhou", { estado: "falhou" }],
    ["pronto sem horário", { estado: "pronto", info: { ...infoVazia(), horario: null } }],
  ];

  for (const [nome, info] of SEM_MOMENTO) {
    it(`${nome}: não há cápsula, mas o lugar dela está reservado`, () => {
      const { container } = desenhar(info);
      const lugar = lugarDaCapsula(container);

      expect(lugar.children, "nunca «Fechado» por omissão (F3-06a, regra 10)").toHaveLength(0);
      expect(screen.queryByText(/Aberto|Fechado/)).toBeNull();
    });
  }

  it("quinta às 18:00, 17:00–02:00: «Aberto até às 02:00», em sucesso", () => {
    const { container } = desenhar({
      estado: "pronto",
      info: infoCom({ horario: horarioPadrao() }),
    });

    const capsula = screen.getByText(LINHAS_DO_MOMENTO.ateAsDuas);
    expect(capsula.parentElement).toBe(lugarDaCapsula(container));
    expect(capsula).toHaveClass("text-sucesso", "superficie-creme", "rounded-cheio");
    expect(capsula.querySelector("span[aria-hidden]")).toHaveClass("bg-sucesso");
  });

  it("quinta às 03:00: «Fechado · …», em text-texto e não em sucesso", () => {
    const { container } = desenhar(
      { estado: "pronto", info: infoCom({ horario: horarioPadrao() }) },
      QUINTA_03H00,
    );

    const capsula = screen.getByText(LINHAS_DO_MOMENTO.fechadoAbreHoje);
    expect(capsula.parentElement).toBe(lugarDaCapsula(container));
    expect(capsula).toHaveClass("text-texto");
    expect(capsula).not.toHaveClass("text-sucesso");
    expect(capsula.querySelector("span[aria-hidden]")).toHaveClass("bg-texto-suave");
  });

  it("a cápsula não é região viva", () => {
    desenhar({ estado: "pronto", info: infoCom({ horario: horarioPadrao() }) });

    const capsula = screen.getByText(LINHAS_DO_MOMENTO.ateAsDuas);
    expect(capsula.getAttribute("role")).toBeNull();
    expect(capsula.hasAttribute("aria-live")).toBe(false);
    expect(capsula.closest("[role=status], [aria-live]")).toBeNull();
  });
});

// P-01 (ADR 0025): a ementa tem página própria; o cartão de cima leva lá com um toque.
describe('o "Ver o menu"', () => {
  const ESTADOS: [string, EstadoDoInfo][] = [
    ["a-carregar", { estado: "a-carregar" }],
    ["falhou", { estado: "falhou" }],
    ["pronto sem horário", { estado: "pronto", info: infoVazia() }],
    ["pronto", { estado: "pronto", info: infoCom({ horario: horarioPadrao() }) }],
  ];

  it.each(ESTADOS)("existe com o /info em %s, e não depende dele", (_nome, info) => {
    const { container } = desenhar(info);

    const ligacao = screen.getByRole("link", { name: TEXTOS_DA_ROTA.verAEmenta });
    expect(ligacao).toHaveAttribute("href", "/menu");
    expect(ligacao.id).toBe("ver-a-ementa");
    expect(ligacao).toHaveAttribute("data-variante", "dourado");
    for (const classe of [...classesDeBotao("dourado").split(/\s+/), "mt-4", "w-full"]) {
      expect(ligacao, classe).toHaveClass(classe);
    }
    expect(ligacao.hasAttribute("style")).toBe(false);
    expect(ligacao.closest(".superficie-destaque")).not.toBeNull();
    const lugar = lugarDaCapsula(container);
    expect(
      lugar.compareDocumentPosition(ligacao) & Node.DOCUMENT_POSITION_FOLLOWING,
      "vem depois do lugar da cápsula",
    ).toBeTruthy();
  });

  it("é a única ligação do cartão", () => {
    desenhar({ estado: "a-carregar" });
    expect(screen.getAllByRole("link")).toHaveLength(1);
  });

  it("um clique simples leva a /menu", () => {
    desenhar({ estado: "a-carregar" });
    fireEvent.click(screen.getByRole("link", { name: TEXTOS_DA_ROTA.verAEmenta }), { button: 0 });
    expect(location.pathname).toBe("/menu");
  });
});
