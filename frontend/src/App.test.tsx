/**
 * A página pública, de cima para baixo (F3-02, secção 2).
 *
 * Era o teste de fumo da F1-01 — "o `App` arranca e mostra o nome do bar" —
 * e passa a ser também o teste da **árvore** da página, que é a única coisa
 * que nenhum dos testes de componente pode afirmar: a hierarquia de títulos
 * `h1` → `h2` → `h3`, sem saltos e com um só `h1`.
 *
 * **O que este ficheiro prova:** que o `<h1>` existe e é único; que a
 * ementa é desenhada dentro de um `<main>`, sem nenhum toque; e que a
 * hierarquia de títulos não salta um nível.
 *
 * **O que deixa passar:** tudo o que é do ecrã da ementa —
 * `src/pages/publico/Ementa.test.tsx` trata disso. E a ordem visual, que em
 * jsdom não existe.
 *
 * Desde o R-02 (D4) o `<h1>` é o texto «Bar da Tomazia» do cartão de cima,
 * primeiro filho do `<main>`; o logótipo do cabeçalho passou a decorativo.
 * Continua a ser um só, continua a ser o nome do bar, e vem antes do
 * `<h2> Ementa` (o teste «de 1 a 3 sem saltar» exige que a página comece no
 * `h1`).
 */
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import App from "./App";
import { INFO_SEM_REDE } from "./testes/cabecalho";
import { EMENTA_DE_TESTE, ID_DA_SECCAO, NOME_DO_BAR, TEXTOS_DA_EMENTA } from "./testes/ementa";
import { SEM_FOTOS, TEXTOS_DA_GALERIA } from "./testes/galeria";
import { instalarDeslocamento, instalarMatchMedia } from "./testes/jsdom-da-ementa";
import { obterEmenta, obterEventos, obterGaleria, obterInfo } from "./lib/api/publico";

/*
 * Desde a F3-03 o `App` pede duas coisas ao montar: a ementa e o `/info`, que
 * desce por propriedade até ao cabeçalho. O `obterInfo` tem de estar aqui —
 * uma fábrica de mock substitui o módulo inteiro, e uma exportação que falte
 * chega ao código como `undefined` em vez de dar erro no mock.
 *
 * `obterGaleria` chegou com a F3-05 (correção do Tomás, 6 de novembro de
 * 2026): a galeria entrou no `<App />`, a seguir aos eventos, e nunca
 * desaparece (F3-05, secção 2.1) — sem o mock, o `Galeria.tsx` chama um
 * `obterGaleria` que esta fábrica não definia, e `vitest` rebentava com
 * "No obterGaleria export is defined on the mock" assim que o componente
 * montava, muito antes de qualquer asserção deste ficheiro correr.
 */
vi.mock("./lib/api/publico", () => ({
  obterEmenta: vi.fn(),
  obterEventos: vi.fn(),
  obterGaleria: vi.fn(),
  obterInfo: vi.fn(),
}));

async function desenhar() {
  const deslocamento = instalarDeslocamento();
  const media = instalarMatchMedia();
  vi.mocked(obterEmenta).mockResolvedValue(EMENTA_DE_TESTE);
  vi.mocked(obterInfo).mockResolvedValue(INFO_SEM_REDE);
  /*
   * Sem eventos marcados: a secção da F3-04 não existe, e a árvore que este
   * ficheiro mede é a mesma de antes dela. O `mockResolvedValue` é
   * obrigatório e não higiene — um `vi.fn()` sem valor devolve `undefined`,
   * e o `.then` do componente rebenta dentro do efeito.
   */
  vi.mocked(obterEventos).mockResolvedValue({ eventos: [] });
  // Sem fotos aprovadas: o estado de lançamento da galeria (F3-05, 4.3).
  vi.mocked(obterGaleria).mockResolvedValue(SEM_FOTOS);

  const resultado = render(<App />);
  await screen.findByRole("navigation", { name: TEXTOS_DA_EMENTA.nomeDaBarra });
  // Espera a galeria assentar no estado vazio — sem isto, o teste da
  // hierarquia de títulos podia medir a árvore a meio da corrida, antes do
  // `<h3>Ainda não há fotos.</h3>` nascer, e passar sem ter visto a secção
  // inteira.
  await screen.findByRole("heading", { name: TEXTOS_DA_GALERIA.vazioTitulo });

  return {
    ...resultado,
    limpar() {
      deslocamento.restaurar();
      media.restaurar();
    },
  };
}

describe("a página pública", () => {
  it("mostra o nome do bar, uma vez só", async () => {
    const { limpar } = await desenhar();

    expect(screen.getByRole("heading", { name: NOME_DO_BAR, level: 1 })).toBeInTheDocument();
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);

    // R-02, D4: o `<h1>` é texto, no cartão de cima, dentro do `<main>` e
    // antes do `<h2> Ementa`; o cabeçalho já não tem `<h1>`.
    const titulo = screen.getByRole("heading", { name: NOME_DO_BAR, level: 1 });
    expect(titulo.textContent).toBe(NOME_DO_BAR);
    expect(titulo.closest("main")).not.toBeNull();
    expect(titulo.closest("header")).toBeNull();
    const ementa = screen.getByRole("heading", { level: 2, name: "Ementa" });
    expect(
      titulo.compareDocumentPosition(ementa) & Node.DOCUMENT_POSITION_FOLLOWING,
      "o <h1> vem antes do <h2> Ementa",
    ).toBeTruthy();

    limpar();
  });

  it("a ementa aparece sem nenhum toque, dentro do `main`", async () => {
    const { container, limpar } = await desenhar();

    const principal = container.querySelector("main");
    expect(principal, "a ementa é o conteúdo principal da página").not.toBeNull();
    expect(principal?.querySelector(`#${ID_DA_SECCAO}`)).not.toBeNull();
    expect(screen.getByText("Galão")).toBeInTheDocument();

    limpar();
  });

  it("os títulos vão de 1 a 3 sem saltar um nível", async () => {
    const { container, limpar } = await desenhar();

    /*
     * R-02, D4: o `<h1>` passou para o cartão de cima, dentro do `<main>`, e o
     * `<h2>` da Folha do WiFi (que vive no cabeçalho) ficou antes dele no DOM.
     * Uma Folha fechada é um `<dialog>` sem `open`: não se desenha e não está
     * na árvore de acessibilidade, por isso os títulos dela não contam aqui.
     * Guarda: as Folhas estão lá, fechadas — sem elas o filtro não provava nada.
     */
    expect(container.querySelectorAll("dialog:not([open]) h2").length).toBeGreaterThan(0);
    expect(container.querySelectorAll("dialog[open]")).toHaveLength(0);
    const niveis = [...container.querySelectorAll("h1, h2, h3, h4, h5, h6")]
      .filter((titulo) => titulo.closest("dialog:not([open])") === null)
      .map((titulo) => Number(titulo.tagName.slice(1)));

    expect(niveis[0], "a página começa no h1").toBe(1);

    const saltos: string[] = [];
    niveis.forEach((nivel, indice) => {
      const anterior = niveis[indice - 1];
      if (anterior !== undefined && nivel > anterior + 1) {
        saltos.push(`h${String(anterior)} seguido de h${String(nivel)}`);
      }
    });

    expect(saltos, "sem saltos: h1 → h2 → h3 (F3-02, secção 2)").toEqual([]);

    limpar();
  });

  /*
   * R-02, secção 2 e 3.1: a página inteira vive num invólucro creme. O
   * `<body>` continua bordo-noite, porque o `index.html` é o mesmo da
   * gestão; o creme é do `App`. O rodapé fica dentro do invólucro e fora do
   * `<main>`, depois dele.
   *
   * **Deixa passar:** a cor pintada e o `min-h-dvh` a chegar ao fundo da
   * janela, que em jsdom não existem (o `e2e/cabecalho.spec.ts` lê o fundo
   * do invólucro).
   */
  it("R-02: a página vive num invólucro creme", async () => {
    const { container, limpar } = await desenhar();

    const involucro = container.firstElementChild;
    expect(involucro, "o `App` desenha um invólucro").not.toBeNull();
    expect(involucro).toHaveClass("superficie-creme", "min-h-dvh");
    expect(involucro?.querySelector("header"), "o cabeçalho vive no invólucro").not.toBeNull();
    expect(involucro?.querySelector("main"), "o `<main>` vive no invólucro").not.toBeNull();

    limpar();
  });

  it("R-02: o rodapé vem depois do `<main>`, fora dele", async () => {
    const { container, limpar } = await desenhar();

    const rodape = screen.getByRole("contentinfo");
    expect(rodape).toHaveTextContent("Bar da Tomazia · Estarreja");

    const principal = container.querySelector("main");
    if (principal === null) throw new Error("não encontrei o `<main>` — não verifiquei a ordem");
    expect(principal.contains(rodape), "o rodapé fica fora do `<main>`").toBe(false);
    expect(
      principal.compareDocumentPosition(rodape) & Node.DOCUMENT_POSITION_FOLLOWING,
      "o rodapé vem depois do `<main>`",
    ).toBeTruthy();
    expect(container.firstElementChild?.contains(rodape), "e dentro do invólucro creme").toBe(true);

    limpar();
  });
});
