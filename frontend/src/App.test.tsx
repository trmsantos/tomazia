/**
 * A página pública, de cima para baixo (F3-02, secção 2).
 *
 * Era o teste de fumo da F1-01 — "o `App` arranca e mostra o nome do bar" —
 * e passa a ser também o teste da **árvore** da página, que é a única coisa
 * que nenhum dos testes de componente pode afirmar: a hierarquia de títulos
 * `h1` → `h2` → `h3`, sem saltos e com um só `h1`.
 *
 * **O que este ficheiro prova:** que o `<h1>` existe e é único; que a
 * hierarquia de títulos não salta um nível; e (P-01, ADR 0025) que a inicial
 * e a ementa são duas páginas: a ementa só se pede ao entrar nela, "Ver a
 * ementa" e "Voltar" levam de uma à outra sem pedir nada outra vez, e o
 * título, a posição e o foco mudam com a página.
 *
 * **O que deixa passar:** tudo o que é do ecrã da ementa —
 * `src/pages/publico/Ementa.test.tsx` trata disso. E a ordem visual, que em
 * jsdom não existe.
 *
 * Desde o R-02 (D4) o `<h1>` é o texto «Bar da Tomazia» do cartão de cima,
 * primeiro filho do `<main>`; o logótipo do cabeçalho passou a decorativo.
 * Continua a ser um só e continua a ser o nome do bar. P-01 (ADR 0025): já
 * não há `<h2> Ementa` na inicial; o teste «de 1 a 3 sem saltar» exige que
 * cada página comece no `h1`.
 */
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import App from "./App";
import { INFO_SEM_REDE, TEXTOS_DO_WIFI } from "./testes/cabecalho";
import { EMENTA_DE_TESTE, ID_DA_SECCAO, NOME_DO_BAR, TEXTOS_DA_EMENTA } from "./testes/ementa";
import { esquecerPosicoesParaTestes } from "./lib/rota";
import { TEXTOS_DA_ROTA, irPara } from "./testes/rota";
import { SEM_FOTOS, TEXTOS_DA_GALERIA, UMA_FOTO } from "./testes/galeria";
import { instalarDeslocamento, instalarMatchMedia } from "./testes/jsdom-da-ementa";
import { obterEmenta, obterEventos, obterGaleria, obterInfo } from "./lib/api/publico";

// P-01, Menu (Tomás 2026-11-30): o texto visível diz «menu» e o endereço é `/menu`; os nomes internos ficam.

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

// P-01 (ADR 0025): cada teste começa no caminho que escolhe, sem posições do anterior.
beforeEach(() => {
  vi.mocked(obterEmenta).mockClear();
  vi.mocked(obterEventos).mockClear();
  vi.mocked(obterGaleria).mockClear();
  vi.mocked(obterInfo).mockClear();
});

afterEach(() => {
  irPara("/");
  esquecerPosicoesParaTestes();
  vi.restoreAllMocks();
});

async function desenhar(caminho = "/", galeria: typeof SEM_FOTOS = SEM_FOTOS) {
  irPara(caminho);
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
  vi.mocked(obterGaleria).mockResolvedValue(galeria);

  const resultado = render(<App />);
  if (caminho === "/menu") {
    await screen.findByRole("navigation", { name: TEXTOS_DA_EMENTA.nomeDaBarra });
  } else if (galeria !== SEM_FOTOS) {
    await waitFor(() => {
      expect(document.querySelector("#galeria ul button")).not.toBeNull();
    });
  } else {
    // Espera a galeria assentar no estado vazio — sem isto, o teste da
    // hierarquia de títulos podia medir a árvore a meio da corrida.
    await screen.findByRole("heading", { name: TEXTOS_DA_GALERIA.vazioTitulo });
  }

  return {
    ...resultado,
    deslocamento,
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

    // R-02, D4: o `<h1>` é texto, no cartão de cima, dentro do `<main>`; o
    // cabeçalho já não tem `<h1>`. P-01 (ADR 0025): a ementa não está nesta
    // página, por isso já não há `<h2> Ementa` a seguir.
    const titulo = screen.getByRole("heading", { name: NOME_DO_BAR, level: 1 });
    expect(titulo.textContent).toBe(NOME_DO_BAR);
    expect(titulo.closest("main")).not.toBeNull();
    expect(titulo.closest("header")).toBeNull();
    expect(screen.queryByRole("heading", { name: "Menu" })).toBeNull();

    limpar();
  });

  // P-01 (ADR 0025): substitui "a ementa aparece sem nenhum toque". Em `/` ela
  // não se pede e está a um toque.
  it("em `/`, a ementa não se pede e está a um toque", async () => {
    const { container, limpar } = await desenhar();

    expect(obterEmenta).not.toHaveBeenCalled();
    const principal = container.querySelector("main");
    expect(principal, "a inicial é um <main>").not.toBeNull();
    expect(
      within(principal as HTMLElement).getByRole("link", { name: TEXTOS_DA_ROTA.verAEmenta }),
    ).toBeInTheDocument();
    expect(container.querySelector(`#${ID_DA_SECCAO}`)).toBeNull();
    expect(document.title).toBe(TEXTOS_DA_ROTA.tituloDaInicial);

    limpar();
  });

  it("em `/menu`, só a ementa monta", async () => {
    const { container, limpar } = await desenhar("/menu");

    expect(container.querySelectorAll("main")).toHaveLength(1);
    expect(obterEmenta).toHaveBeenCalledTimes(1);
    expect(obterEventos).not.toHaveBeenCalled();
    expect(obterGaleria).not.toHaveBeenCalled();
    expect(document.title).toBe(TEXTOS_DA_ROTA.tituloDaEmenta);
    const h1 = screen.getByRole("heading", { level: 1, name: "Menu" });
    expect(document.activeElement, "na primeira pintura não se mexe no foco").not.toBe(h1);
    expect(screen.getByText("Galão")).toBeInTheDocument();

    limpar();
  });

  it('"Ver o menu" abre a ementa e "Voltar" devolve a inicial sem pedir outra vez', async () => {
    const { container, deslocamento, limpar } = await desenhar();
    const eventos = vi.mocked(obterEventos).mock.calls.length;
    const galeria = vi.mocked(obterGaleria).mock.calls.length;
    const info = vi.mocked(obterInfo).mock.calls.length;

    fireEvent.click(screen.getByRole("link", { name: TEXTOS_DA_ROTA.verAEmenta }), { button: 0 });

    const h1 = await screen.findByRole("heading", { level: 1, name: "Menu" });
    expect(location.pathname).toBe("/menu");
    expect(document.title).toBe(TEXTOS_DA_ROTA.tituloDaEmenta);
    expect(document.activeElement).toBe(h1);
    const inicial = container.querySelector("main#conteudo");
    expect(inicial, "a inicial fica no DOM").not.toBeNull();
    expect(inicial).toHaveAttribute("hidden");
    expect(obterEmenta).toHaveBeenCalledTimes(1);
    expect(deslocamento.daJanela().at(-1)?.opcoes.top).toBe(0);

    fireEvent.click(screen.getByRole("link", { name: TEXTOS_DA_ROTA.voltar }), { button: 0 });

    await waitFor(() => {
      expect(location.pathname).toBe("/");
    });
    await waitFor(() => {
      expect(document.title).toBe(TEXTOS_DA_ROTA.tituloDaInicial);
    });
    expect(document.activeElement).toBe(document.getElementById("ver-a-ementa"));
    expect(container.querySelector("main#conteudo")).not.toHaveAttribute("hidden");
    expect(obterEventos).toHaveBeenCalledTimes(eventos);
    expect(obterGaleria).toHaveBeenCalledTimes(galeria);
    expect(obterInfo).toHaveBeenCalledTimes(info);

    fireEvent.click(screen.getByRole("link", { name: TEXTOS_DA_ROTA.verAEmenta }), { button: 0 });
    await screen.findByRole("heading", { level: 1, name: "Menu" });
    expect(obterEmenta).toHaveBeenCalledTimes(1);

    limpar();
  });

  it("entrar direto em /menu e carregar em Voltar empurra `/` e vai ao topo", async () => {
    const { container, deslocamento, limpar } = await desenhar("/menu");
    const empurrar = vi.spyOn(history, "pushState");
    const recuar = vi.spyOn(history, "back");

    fireEvent.click(screen.getByRole("link", { name: TEXTOS_DA_ROTA.voltar }), { button: 0 });

    await waitFor(() => {
      expect(container.querySelector("main#conteudo")).not.toBeNull();
    });
    expect(empurrar).toHaveBeenCalledWith(expect.anything(), "", "/");
    expect(recuar).not.toHaveBeenCalled();
    expect(deslocamento.daJanela().at(-1)?.opcoes.top).toBe(0);
    expect(obterEventos).toHaveBeenCalledTimes(1);

    limpar();
  });

  it("os títulos vão de 1 a 3 sem saltar um nível, em `/` e em `/menu`", async () => {
    for (const caminho of ["/", "/menu"]) {
      const { container, limpar, unmount } = await desenhar(caminho);

      /*
       * R-02, D4: o `<h1>` passou para o cartão de cima, dentro do `<main>`, e o
       * `<h2>` da Folha do WiFi (que vive no cabeçalho) ficou antes dele no DOM.
       * Uma Folha fechada é um `<dialog>` sem `open`: não se desenha e não está
       * na árvore de acessibilidade, por isso os títulos dela não contam aqui.
       * P-01: o mesmo vale para o que está dentro de `[hidden]`.
       * Guarda: as Folhas estão lá, fechadas — sem elas o filtro não provava nada.
       */
      expect(container.querySelectorAll("dialog:not([open]) h2").length, caminho).toBeGreaterThan(
        0,
      );
      expect(container.querySelectorAll("dialog[open]")).toHaveLength(0);
      const niveis = [...container.querySelectorAll("h1, h2, h3, h4, h5, h6")]
        .filter((titulo) => titulo.closest("dialog:not([open]), [hidden]") === null)
        .map((titulo) => Number(titulo.tagName.slice(1)));

      expect(niveis.length, `${caminho}: o filtro viu títulos`).toBeGreaterThan(0);
      expect(niveis[0], `${caminho}: a página começa no h1`).toBe(1);
      if (caminho === "/menu") {
        expect(niveis.slice(0, 2), "h1 Ementa seguido de h2 de categoria").toEqual([1, 2]);
      }

      const saltos: string[] = [];
      niveis.forEach((nivel, indice) => {
        const anterior = niveis[indice - 1];
        if (anterior !== undefined && nivel > anterior + 1) {
          saltos.push(`h${String(anterior)} seguido de h${String(nivel)}`);
        }
      });

      expect(saltos, `${caminho}: sem saltos: h1 → h2 → h3 (F3-02, secção 2)`).toEqual([]);

      limpar();
      unmount();
    }
  });

  // P-01 (ADR 0025), correção da revisão: um modal aberto na inicial não fica aberto
  // (nem com o `overflow: hidden` no <body>) quando a pessoa muda de página.
  it("mudar de página fecha o modal aberto na inicial e tira o `sem-deslizar`", async () => {
    const { container, limpar } = await desenhar();
    fireEvent.click(screen.getByRole("button", { name: TEXTOS_DA_GALERIA.enviarUmaFoto }));
    expect(container.querySelectorAll("main#conteudo dialog[open]")).toHaveLength(1);
    expect(document.body).toHaveClass("sem-deslizar");

    // O «recuar» do browser, de `/` para `/menu`, sem passar pelo `navegar`.
    history.pushState({ tomazia: 1 }, "", "/menu");
    window.dispatchEvent(new PopStateEvent("popstate"));

    await waitFor(() => {
      expect(container.querySelectorAll("dialog[open]")).toHaveLength(0);
    });
    await waitFor(() => {
      expect(document.body).not.toHaveClass("sem-deslizar");
    });
    expect(container.querySelector("main#conteudo")).toHaveAttribute("hidden");

    limpar();
  });

  it("uma foto aberta fecha ao mudar de página, o travão sai e ao voltar a foto abre outra vez", async () => {
    const { container, limpar } = await desenhar("/", UMA_FOTO);
    const abrirFoto = (): void => {
      fireEvent.click(document.querySelector("#galeria ul button") as HTMLElement);
    };
    abrirFoto();
    expect(container.querySelectorAll("main#conteudo dialog[open]")).toHaveLength(1);
    expect(document.body).toHaveClass("sem-deslizar");

    history.pushState({ tomazia: 1 }, "", "/menu");
    window.dispatchEvent(new PopStateEvent("popstate"));

    await waitFor(() => {
      expect(container.querySelectorAll("dialog[open]")).toHaveLength(0);
    });
    await waitFor(() => {
      expect(document.body).not.toHaveClass("sem-deslizar");
    });

    history.pushState({ tomazia: 1 }, "", "/");
    window.dispatchEvent(new PopStateEvent("popstate"));
    await waitFor(() => {
      expect(container.querySelector("main#conteudo")).not.toHaveAttribute("hidden");
    });
    abrirFoto();
    expect(container.querySelectorAll("main#conteudo dialog[open]")).toHaveLength(1);
    expect(document.body).toHaveClass("sem-deslizar");

    limpar();
  });

  it('se o `history.back()` não gera `popstate`, o "Voltar" segue para `/` ao fim de um tempo', async () => {
    const { container, limpar } = await desenhar();
    fireEvent.click(screen.getByRole("link", { name: TEXTOS_DA_ROTA.verAEmenta }), { button: 0 });
    await screen.findByRole("heading", { level: 1, name: "Menu" });
    vi.spyOn(history, "back").mockImplementation(() => undefined);
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      const voltar = screen.getByRole("link", { name: TEXTOS_DA_ROTA.voltar });
      fireEvent.click(voltar, { button: 0 });
      expect(location.pathname).toBe("/menu");

      act(() => {
        vi.advanceTimersByTime(600);
      });

      expect(location.pathname).toBe("/");
      expect(container.querySelector("main#conteudo")).not.toHaveAttribute("hidden");
    } finally {
      vi.useRealTimers();
    }

    limpar();
  });

  // P-01, vaga final B4: o `popstate` (ou o `pagehide`) que chega a tempo cancela o recurso:
  // passados os 600 ms não houve navegação à mão nem entrada nova. Este teste sozinho **não**
  // apanha a falta do `clearTimeout` no `popstate`: o `aVoltar` solto pelo mesmo `popstate`
  // trava o temporizador. O teste a seguir é o que a apanha.
  it.each([
    ["um `popstate`", () => window.dispatchEvent(new PopStateEvent("popstate"))],
    ["um `pagehide`", () => window.dispatchEvent(new Event("pagehide"))],
  ])('%s antes do tempo cancela o recurso do "Voltar"', async (_nome, despachar) => {
    const { limpar } = await desenhar();
    fireEvent.click(screen.getByRole("link", { name: TEXTOS_DA_ROTA.verAEmenta }), { button: 0 });
    await screen.findByRole("heading", { level: 1, name: "Menu" });
    expect(history.state, "a entrada da ementa não diz que veio da inicial").toEqual(
      expect.objectContaining({ de: "inicial" }),
    );
    vi.spyOn(history, "back").mockImplementation(() => undefined);
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      fireEvent.click(screen.getByRole("link", { name: TEXTOS_DA_ROTA.voltar }), { button: 0 });
      expect(history.back).toHaveBeenCalledTimes(1);
      const empurrar = vi.spyOn(history, "pushState");
      const entradas = history.length;

      act(() => {
        despachar();
      });
      act(() => {
        vi.advanceTimersByTime(600);
      });

      expect(empurrar).not.toHaveBeenCalled();
      expect(history.length).toBe(entradas);
      expect(location.pathname).toBe("/menu");
    } finally {
      vi.useRealTimers();
    }

    limpar();
  });

  it('o recurso de um "Voltar" já recuado não dispara a meio do "Voltar" seguinte', async () => {
    /*
     * Sem o `clearTimeout` no `popstate`, o temporizador do primeiro toque continua vivo; o
     * segundo toque volta a armar o `aVoltar`, e aos 500 ms do primeiro o temporizador velho
     * encontra-o armado e navega à mão por cima do `back()` que ainda está a caminho.
     */
    const { limpar } = await desenhar();
    fireEvent.click(screen.getByRole("link", { name: TEXTOS_DA_ROTA.verAEmenta }), { button: 0 });
    await screen.findByRole("heading", { level: 1, name: "Menu" });
    vi.spyOn(history, "back").mockImplementation(() => undefined);
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      const empurrar = vi.spyOn(history, "pushState");
      const entradas = history.length;
      const voltar = screen.getByRole("link", { name: TEXTOS_DA_ROTA.voltar });

      fireEvent.click(voltar, { button: 0 });
      act(() => {
        window.dispatchEvent(new PopStateEvent("popstate"));
      });
      act(() => {
        vi.advanceTimersByTime(300);
      });
      fireEvent.click(voltar, { button: 0 });
      expect(history.back).toHaveBeenCalledTimes(2);
      // 550 ms depois do primeiro toque, 250 depois do segundo: só o velho podia disparar.
      act(() => {
        vi.advanceTimersByTime(250);
      });

      expect(empurrar).not.toHaveBeenCalled();
      expect(history.length).toBe(entradas);
      expect(location.pathname).toBe("/menu");
    } finally {
      vi.useRealTimers();
    }

    limpar();
  });

  // P-01 (ADR 0025), achado do e2e: os chips e o «Saltar para o conteúdo» são `<a href="#…">`
  // que o browser trata sozinho; sem isto a entrada de onde se sai fica sem posição.
  it.each([
    ["um chip", () => document.querySelector<HTMLElement>('nav a[href^="#ementa-"]')],
    [
      "o «Saltar para o conteúdo»",
      () => document.querySelector<HTMLElement>(`a[href="#lista-da-ementa"]`),
    ],
  ])("clicar em %s guarda a posição na entrada de onde se sai", async (_nome, ligacao) => {
    const { deslocamento, limpar } = await desenhar("/menu");
    deslocamento.posicionarJanela(120);
    const alvo = ligacao();
    expect(alvo, "não encontrei a ligação — não verifiquei nada").not.toBeNull();
    // O jsdom não tem `scrollIntoView`, e o salto a um fragmento chama-o pelo `popstate`.
    const original = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = vi.fn() as unknown as typeof original;
    const antes = vi.spyOn(history, "replaceState");
    // O `popstate` do fragmento chega numa tarefa do jsdom, sem ordem garantida contra um
    // `setTimeout(0)`: espera-se por ele, senão chegava no teste seguinte (1 em 8 corridas).
    const popstateDoFragmento = new Promise<void>((cumprir) => {
      window.addEventListener("popstate", () => cumprir(), { once: true });
    });
    try {
      fireEvent.click(alvo as HTMLElement);
      // A posição grava-se na entrada que se deixa, antes de o browser a trocar pela do fragmento.
      expect(antes).toHaveBeenCalledWith(expect.objectContaining({ tomazia: 1, scrollY: 120 }), "");
      await popstateDoFragmento;
    } finally {
      Element.prototype.scrollIntoView = original;
    }

    expect(deslocamento.daJanela(), "o clique num fragmento não desloca a página por si").toEqual(
      [],
    );

    limpar();
  });

  it("recuar para a entrada sem fragmento (vindo de um chip) volta à posição dela", async () => {
    const { deslocamento, limpar } = await desenhar("/menu");
    history.replaceState({ tomazia: 1, de: "inicial", scrollY: 75 }, "", "/menu");
    history.pushState(null, "", "/menu#ementa-cafes");
    deslocamento.pedidos.length = 0;

    history.replaceState({ tomazia: 1, de: "inicial", scrollY: 75 }, "", "/menu");
    window.dispatchEvent(new PopStateEvent("popstate"));

    expect(deslocamento.daJanela().at(-1)?.opcoes).toEqual({ top: 75, behavior: "instant" });

    limpar();
  });

  it("recuar para um fragmento (chip) sobe até ele", async () => {
    const { limpar } = await desenhar("/menu");
    const salto = vi.fn();
    const original = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = salto as unknown as typeof Element.prototype.scrollIntoView;
    try {
      history.pushState(null, "", "/menu#ementa-cafes");
      window.dispatchEvent(new PopStateEvent("popstate"));

      expect(salto).toHaveBeenCalledWith({ block: "start" });
      expect(salto.mock.contexts[0]).toBe(document.getElementById("ementa-cafes"));
    } finally {
      Element.prototype.scrollIntoView = original;
    }

    limpar();
  });

  it("R-05: o `body` tem `fundo-publico` enquanto o `App` está montado, e perde-o ao desmontar", async () => {
    expect(document.body).not.toHaveClass("fundo-publico");
    const { limpar, unmount } = await desenhar();
    expect(document.body).toHaveClass("fundo-publico");

    unmount();
    expect(document.body).not.toHaveClass("fundo-publico");

    limpar();
  });

  it("o `scrollRestoration` fica `manual` e repõe-se ao desmontar", async () => {
    history.scrollRestoration = "auto";
    const { limpar, unmount } = await desenhar();
    expect(history.scrollRestoration).toBe("manual");

    unmount();
    expect(history.scrollRestoration).toBe("auto");

    limpar();
  });

  it.each(["/", "/menu"])(
    "a primeira pintura em %s, em StrictMode, não move o foco",
    async (caminho) => {
      irPara(caminho);
      const deslocamento = instalarDeslocamento();
      const media = instalarMatchMedia();
      vi.mocked(obterEmenta).mockResolvedValue(EMENTA_DE_TESTE);
      vi.mocked(obterInfo).mockResolvedValue(INFO_SEM_REDE);
      vi.mocked(obterEventos).mockResolvedValue({ eventos: [] });
      vi.mocked(obterGaleria).mockResolvedValue(SEM_FOTOS);

      render(
        <StrictMode>
          <App />
        </StrictMode>,
      );
      await screen.findByRole("heading", { level: 1 });

      expect(document.activeElement).toBe(document.body);
      expect(deslocamento.daJanela()).toEqual([]);

      deslocamento.restaurar();
      media.restaurar();
    },
  );

  it('dois toques seguidos no "Voltar" fazem um só `history.back()`', async () => {
    const { limpar } = await desenhar();
    fireEvent.click(screen.getByRole("link", { name: TEXTOS_DA_ROTA.verAEmenta }), { button: 0 });
    await screen.findByRole("heading", { level: 1, name: "Menu" });
    const recuar = vi.spyOn(history, "back");
    const voltar = screen.getByRole("link", { name: TEXTOS_DA_ROTA.voltar });

    fireEvent.click(voltar, { button: 0 });
    fireEvent.click(voltar, { button: 0 });

    expect(recuar).toHaveBeenCalledTimes(1);
    await waitFor(() => {
      expect(location.pathname).toBe("/");
    });

    limpar();
  });

  /*
   * R-02, secção 2 e 3.1 (R-05: o invólucro é escuro e transparente, sobre o
   * vídeo, e já não creme): a página inteira vive nele. O `<body>` é
   * partilhado com a gestão e só ganha o fundo de recurso pela classe
   * `fundo-publico`. O rodapé fica dentro do invólucro e fora do `<main>`,
   * depois dele.
   *
   * **Deixa passar:** a cor pintada e o `min-h-dvh` a chegar ao fundo da
   * janela, que em jsdom não existem (o `e2e/cabecalho.spec.ts` mede o véu).
   */
  it("R-05: a página vive num invólucro escuro e transparente, sobre o vídeo", async () => {
    const { container, limpar } = await desenhar();

    const involucro = container.firstElementChild;
    expect(involucro, "o `App` desenha um invólucro").not.toBeNull();
    expect(involucro).toHaveClass("superficie-escura", "bg-transparent", "min-h-dvh");
    expect(involucro).toHaveClass("sobre-o-video");
    expect(involucro).not.toHaveClass("superficie-creme");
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
    expect(container.firstElementChild?.contains(rodape), "e dentro do invólucro da página").toBe(
      true,
    );

    limpar();
  });
});

/**
 * R-04 (ADR 0031): o logótipo do cabeçalho volta à página inicial.
 *
 * O `Cabecalho` só intercepta o clique simples (`CabecalhoLogotipo.test.tsx`);
 * o que ele faz decide o `App`, que conhece a página e o histórico:
 *
 * - na inicial, vai ao topo: sem entrada nova nem `replaceState` (que apagava
 *   o `de` e o `scrollY` da entrada), e sem mexer no foco;
 * - na ementa, leva **sempre ao topo da inicial** (decisão do Tomás,
 *   2026-12-11): empurra `/` com `scrollY: 0`, sem `history.back()` e sem a
 *   posição guardada. O foco vai para o «Ver o menu», como em qualquer mudança
 *   de página pelo `navegar`. O «Voltar» continua a devolver a posição.
 *
 * O movimento reduzido prova-se no `rota.test.ts` (`irAoTopo`) e no browser
 * (`e2e/logotipo-inicio.spec.ts`).
 */
describe("o logótipo volta ao início (R-04)", () => {
  function logotipo(): HTMLElement {
    return screen.getByRole("link", { name: TEXTOS_DO_WIFI.paginaInicial });
  }

  it("na inicial: vai ao topo, sem entrada nova no histórico e sem mudar de página", async () => {
    const { deslocamento, limpar } = await desenhar();
    deslocamento.posicionarJanela(900);
    // O foco está no logótipo, como fica depois de um toque ou de um Enter, e não sai de lá.
    logotipo().focus();
    const focadoAntes = document.activeElement;
    expect(focadoAntes, "guarda: o foco tem de estar no logótipo").toBe(logotipo());
    const empurrar = vi.spyOn(history, "pushState");
    const substituir = vi.spyOn(history, "replaceState");
    const recuar = vi.spyOn(history, "back");
    const antes = deslocamento.daJanela().length;

    const seguiuOPadrao = fireEvent.click(logotipo(), { button: 0 });

    expect(seguiuOPadrao, "o browser não recarrega a página").toBe(false);
    expect(empurrar).not.toHaveBeenCalled();
    expect(substituir).not.toHaveBeenCalled();
    expect(recuar).not.toHaveBeenCalled();
    expect(location.pathname).toBe("/");
    const pedidos = deslocamento.daJanela().slice(antes);
    expect(pedidos, "um só pedido de deslocamento, para o topo").toHaveLength(1);
    expect(pedidos[0]?.opcoes.top).toBe(0);
    // `instalarMatchMedia` responde «sem preferência»: o deslize é suave.
    expect(pedidos[0]?.opcoes.behavior).toBe("smooth");
    expect(document.activeElement, "o foco não sai de onde estava").toBe(focadoAntes);

    limpar();
  });

  it("na ementa, vindo da inicial a meio: abre a inicial no topo, sem recuar nem a posição guardada", async () => {
    const { container, deslocamento, limpar } = await desenhar();
    // A pessoa desceu na inicial antes de abrir o menu: o «Voltar» devolvia-a aos 900.
    deslocamento.posicionarJanela(900);
    fireEvent.click(screen.getByRole("link", { name: TEXTOS_DA_ROTA.verAEmenta }), { button: 0 });
    await screen.findByRole("heading", { level: 1, name: "Menu" });
    const recuar = vi.spyOn(history, "back");
    const empurrar = vi.spyOn(history, "pushState");
    const antes = deslocamento.daJanela().length;

    fireEvent.click(logotipo(), { button: 0 });

    expect(recuar, "não recua no histórico, ao contrário do «Voltar»").not.toHaveBeenCalled();
    expect(empurrar).toHaveBeenCalledTimes(1);
    expect(empurrar.mock.calls[0]?.[2]).toBe("/");
    expect(empurrar.mock.calls[0]?.[0]).toMatchObject({ scrollY: 0 });
    await waitFor(() => {
      expect(document.title).toBe(TEXTOS_DA_ROTA.tituloDaInicial);
    });
    expect(location.pathname).toBe("/");
    expect(container.querySelector("main#conteudo")).not.toHaveAttribute("hidden");
    const pedidos = deslocamento.daJanela().slice(antes);
    expect(pedidos.at(-1)?.opcoes.top, "o topo, e não os 900 guardados").toBe(0);
    expect(pedidos.map((pedido) => pedido.opcoes.top)).not.toContain(900);
    // O mesmo foco de qualquer mudança de página pelo `navegar` (P-01).
    expect(document.activeElement).toBe(document.getElementById("ver-a-ementa"));

    limpar();
  });

  it("entrando direto em /menu: empurra `/`, vai ao topo e monta a inicial", async () => {
    const { container, deslocamento, limpar } = await desenhar("/menu");
    const empurrar = vi.spyOn(history, "pushState");
    const recuar = vi.spyOn(history, "back");

    const seguiuOPadrao = fireEvent.click(logotipo(), { button: 0 });

    expect(seguiuOPadrao).toBe(false);
    await waitFor(() => {
      expect(container.querySelector("main#conteudo")).not.toBeNull();
    });
    expect(empurrar).toHaveBeenCalledWith(expect.anything(), "", "/");
    expect(recuar).not.toHaveBeenCalled();
    expect(location.pathname).toBe("/");
    expect(deslocamento.daJanela().at(-1)?.opcoes.top).toBe(0);

    limpar();
  });

  it("Ctrl+clique na ementa não é do site: nem histórico nem mudança de página", async () => {
    const { limpar } = await desenhar("/menu");
    const empurrar = vi.spyOn(history, "pushState");
    const recuar = vi.spyOn(history, "back");

    const seguiuOPadrao = fireEvent.click(logotipo(), { button: 0, ctrlKey: true });

    expect(seguiuOPadrao, "o browser abre a inicial noutro separador").toBe(true);
    expect(empurrar).not.toHaveBeenCalled();
    expect(recuar).not.toHaveBeenCalled();
    expect(location.pathname).toBe("/menu");

    limpar();
  });
});

/**
 * R-05: o fundo em vídeo no `App`. Um só `<video>`, que sobrevive à ida e
 * volta entre `/` e `/menu`, e que não tem pausa.
 */
describe("o fundo em vídeo (R-05)", () => {
  it("há um só <video>, o mesmo, depois de ir a /menu e voltar (Review Focus 4)", async () => {
    const { limpar } = await desenhar();
    const antes = document.querySelectorAll("video");
    expect(antes).toHaveLength(1);

    fireEvent.click(screen.getByRole("link", { name: TEXTOS_DA_ROTA.verAEmenta }), { button: 0 });
    await screen.findByRole("heading", { level: 1, name: "Menu" });
    fireEvent.click(screen.getByRole("link", { name: TEXTOS_DA_ROTA.voltar }), { button: 0 });
    await screen.findByRole("heading", { level: 1, name: NOME_DO_BAR });

    const depois = document.querySelectorAll("video");
    expect(depois).toHaveLength(1);
    expect(depois[0]).toBe(antes[0]);
    expect(depois[0]?.closest("main")).toBeNull();

    limpar();
  });

  it("não há botão de pausa (R-06: o vídeo dura 5 s e pára sozinho)", async () => {
    const { limpar } = await desenhar();

    expect(screen.queryByRole("button", { name: /^(Pausar|Retomar)/ })).toBeNull();

    limpar();
  });

  it("uma chave `tomazia.fundo.pausado` antiga é ignorada e o vídeo toca (Review Focus 5)", async () => {
    localStorage.setItem("tomazia.fundo.pausado", "1");
    vi.spyOn(document, "readyState", "get").mockReturnValue("complete");
    const { limpar } = await desenhar();

    const video = document.querySelector("video");
    expect(video?.getAttribute("src")).toContain("fundo-5s");

    localStorage.removeItem("tomazia.fundo.pausado");
    limpar();
  });
});
