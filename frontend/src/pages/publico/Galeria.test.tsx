/**
 * F3-05, secção 16.2, e F3-10 (o slide) — a secção `<section id="galeria">`, com um cliente
 * falso.
 *
 * Contrato que este ficheiro define e que `Galeria.tsx` tem de cumprir:
 *
 * ```tsx
 * export function Galeria(): ReactElement
 * ```
 *
 * Desenha a `<section id="galeria" aria-labelledby="titulo-galeria">`
 * inteira (docs/ecras/F3-05.md, secção 3): o `<h2>` **sempre presente**
 * (ao contrário dos eventos, a galeria nunca desaparece, secção 2.1), o
 * botão "Enviar uma foto" quando há pelo menos uma foto, a grelha, "Ver
 * mais fotos" quando há mais do que as seis visíveis, e o `EstadoVazio`
 * (vazio ou em erro). Vai buscar os dados sozinha a `obterGaleria()` ao
 * montar.
 *
 * **Isolamento deliberado:** este ficheiro **mocka** `FolhaEnviarFoto` e
 * `VisualizadorDeFotos` — os dois têm os seus próprios ficheiros de teste
 * (16.3, 16.4) e testá-los aqui outra vez duplicava a bateria sem provar
 * nada de novo sobre a `Galeria`. O que se prova aqui é só a **ligação**:
 * que a `Galeria` lhes passa as propriedades certas (que fotos, que
 * índice, se está aberta) quando a pessoa toca num botão.
 *
 * **Prova:** os seis estados de 12.1; zero fotos mostra o `EstadoVazio` com
 * o botão **secundário** (não principal — é a emenda de 4.3, e é o ponto
 * mais fácil de escrever ao contrário); mais de seis fotos mostra
 * exactamente seis mais "Ver mais fotos"; carregar nele revela o resto sem
 * um segundo pedido de rede; um `AbortError` não muda o estado e um
 * `ErroDaApi` muda; se uma `<img>` da grelha falhar a chegar (`onError`),
 * uma caixa neutra decorativa substitui-a e o botão, que até aí herdava o
 * nome do `alt` da imagem, ganha o seu próprio `aria-label`.
 *
 * **Deixa passar:** tudo o que é layout — número de colunas, tamanho dos
 * quadrados. jsdom não mede nada disto; isso é `e2e/galeria.spec.ts`.
 */
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import type { RenderResult } from "@testing-library/react";
import { afterEach, describe, expect, it, vi, beforeEach } from "vitest";

import { ErroDaApi } from "../../lib/api/cliente";
import type { OpcoesDePedido } from "../../lib/api/cliente";
import { obterGaleria } from "../../lib/api/publico";
import type { Galeria as RespostaDaGaleria } from "../../lib/api/publico";
import {
  FOTO_COM_LEGENDA,
  ID_DA_SECCAO,
  ID_DO_TITULO,
  DEZ_FOTOS,
  DOZE_FOTOS,
  SEM_FOTOS,
  SETE_FOTOS,
  TEXTOS_DA_GALERIA,
  UMA_FOTO,
  posicao,
} from "../../testes/galeria";
import type { FotoPublica } from "../../testes/galeria";
import { srcsetDe } from "../../lib/imagens/versoes";
import { Galeria, altDaFoto, textoDaPosicao } from "./Galeria";

vi.mock("../../lib/api/publico", () => ({ obterGaleria: vi.fn() }));

vi.mock("./FolhaEnviarFoto", () => ({
  FolhaEnviarFoto: (propriedades: { aberta: boolean; aoFechar: () => void }) => (
    <div data-testid="folha-enviar-foto-mock" data-aberta={propriedades.aberta ? "sim" : "nao"}>
      <button type="button" onClick={propriedades.aoFechar}>
        fechar a folha (mock)
      </button>
    </div>
  ),
}));

vi.mock("./VisualizadorDeFotos", () => ({
  VisualizadorDeFotos: (propriedades: {
    fotos: { id: number }[];
    indiceAberto: number | null;
    aoFechar: () => void;
    aoNavegar: (novoIndice: number) => void;
  }) => (
    <div
      data-testid="visualizador-mock"
      data-indice={String(propriedades.indiceAberto)}
      data-total={String(propriedades.fotos.length)}
    >
      <button
        type="button"
        onClick={() => {
          propriedades.aoNavegar(6);
        }}
      >
        navegar para a sétima (mock)
      </button>
      <button type="button" onClick={propriedades.aoFechar}>
        fechar o visualizador (mock)
      </button>
    </div>
  ),
}));

const pedir = vi.mocked(obterGaleria);

type PedidoEmCurso = {
  sinal: AbortSignal | undefined;
  resolver: (corpo: RespostaDaGaleria) => void;
  rejeitar: (erro: unknown) => void;
};

/** O mesmo padrão de `Eventos.test.tsx`: um pedido que fica pendurado até o teste mandar. */
function clienteFalso(): PedidoEmCurso[] {
  const pedidos: PedidoEmCurso[] = [];

  pedir.mockImplementation((opcoes?: OpcoesDePedido) => {
    let resolver: (corpo: RespostaDaGaleria) => void = () => undefined;
    let rejeitar: (erro: unknown) => void = () => undefined;
    const promessa = new Promise<RespostaDaGaleria>((cumprir, falhar) => {
      resolver = cumprir;
      rejeitar = falhar;
    });
    pedidos.push({ sinal: opcoes?.sinal, resolver, rejeitar });
    return promessa;
  });

  return pedidos;
}

async function comResposta(corpo: RespostaDaGaleria): Promise<RenderResult> {
  const pedidos = clienteFalso();
  const desenho = render(<Galeria />);
  await act(async () => {
    pedidos[0]?.resolver(corpo);
    await Promise.resolve();
  });
  return desenho;
}

async function comFalha(estado: number | null): Promise<RenderResult> {
  const pedidos = clienteFalso();
  const desenho = render(<Galeria />);
  await act(async () => {
    pedidos[0]?.rejeitar(new ErroDaApi("falhou", { estado, codigo: null }));
    await Promise.resolve();
  });
  return desenho;
}

function seccao(): HTMLElement {
  const regiao = document.querySelector<HTMLElement>(`#${ID_DA_SECCAO}`);
  if (regiao === null) {
    throw new Error(
      `não encontrei a <section id="${ID_DA_SECCAO}">. A galeria nunca desaparece (2.1) — ` +
        "se isto falhar, o resto do teste não está a ver nada.",
    );
  }
  return regiao;
}

beforeEach(() => {
  pedir.mockReset();
});

describe("o <h2> está sempre presente (a galeria nunca desaparece, 2.1)", () => {
  it("a carregar: <h2> mais o esqueleto do slide, numa região aria-busy, sem botões", () => {
    clienteFalso();
    render(<Galeria />);

    expect(screen.getByRole("heading", { name: TEXTOS_DA_GALERIA.titulo })).toBeInTheDocument();

    const regiao = seccao().querySelector('[aria-busy="true"]');
    expect(regiao).not.toBeNull();
    for (const filho of Array.from(regiao?.querySelectorAll("div") ?? [])) {
      if (filho.className.includes("bg-esqueleto") || filho.className.includes("min-h-toque")) {
        expect(filho).toHaveAttribute("aria-hidden", "true");
      }
    }
    expect(regiao?.querySelector("button, img, [tabindex]")).toBeNull();
    expect(within(seccao()).queryByRole("list", { hidden: true })).toBeNull();
  });

  it("zero fotos: <h2> mais o EstadoVazio, com o botão SECUNDÁRIO (emenda de 4.3)", async () => {
    await comResposta(SEM_FOTOS);

    expect(screen.getByRole("heading", { name: TEXTOS_DA_GALERIA.titulo })).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: TEXTOS_DA_GALERIA.vazioTitulo }),
    ).toBeInTheDocument();
    expect(screen.getByText(TEXTOS_DA_GALERIA.vazioLinha)).toBeInTheDocument();

    const botao = screen.getByRole("button", { name: TEXTOS_DA_GALERIA.enviarUmaFoto });
    expect(
      botao.className,
      "o botão do EstadoVazio da galeria é secundário — um 'Enviar uma foto' dourado ao " +
        "lado do 'WiFi' do cabeçalho seria uma segunda ação dourada ao mesmo tempo (4.3)",
    ).not.toMatch(/\bbg-acao\b/);
  });

  it("o pedido falhou: <h2> mais o EstadoVazio em erro, com 'Tentar outra vez'", async () => {
    await comFalha(null);

    expect(screen.getByRole("heading", { name: TEXTOS_DA_GALERIA.titulo })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: TEXTOS_DA_GALERIA.erroTitulo })).toBeInTheDocument();
    expect(screen.getByText(TEXTOS_DA_GALERIA.erroSemResposta)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: TEXTOS_DA_GALERIA.tentarOutraVez }),
    ).toBeInTheDocument();
  });

  it("«não há fotos» e «não consegui perguntar» não dão o mesmo ecrã (regra 10)", async () => {
    const vazio = await comResposta(SEM_FOTOS);
    const htmlDoVazio = vazio.container.innerHTML;
    vazio.unmount();

    const falhado = await comFalha(null);

    expect(
      htmlDoVazio.length,
      "guarda: o vazio tem mesmo de ter desenhado alguma coisa",
    ).toBeGreaterThan(0);
    expect(falhado.container.innerHTML).not.toBe(htmlDoVazio);
  });

  it("sem resposta e com resposta do servidor dão linhas diferentes", async () => {
    const semResposta = await comFalha(null);
    expect(screen.getByText(TEXTOS_DA_GALERIA.erroSemResposta)).toBeInTheDocument();
    semResposta.unmount();

    await comFalha(500);
    expect(screen.getByText(TEXTOS_DA_GALERIA.erroComResposta)).toBeInTheDocument();
  });
});

/**
 * Como o slide decide a foto atual em jsdom: o índice vive em estado; os
 * botões e as setas mudam-no e chamam `scrollTo({ left })` na faixa; o gesto
 * (scroll nativo) lê-se do `scrollLeft` dividido pelo passo entre itens
 * (`offsetLeft`), no evento `scroll`. O jsdom não faz layout, por isso aqui o
 * `offsetLeft` é simulado (100 px por item) e o gesto é um `scrollLeft`
 * escrito à mão seguido de `fireEvent.scroll`.
 */
const PASSO = 100;

let chamadasDeScrollTo: ScrollToOptions[] = [];

beforeEach(() => {
  chamadasDeScrollTo = [];
  Object.defineProperty(HTMLElement.prototype, "scrollTo", {
    configurable: true,
    writable: true,
    value(opcoes: ScrollToOptions) {
      chamadasDeScrollTo.push(opcoes);
    },
  });
  Object.defineProperty(HTMLLIElement.prototype, "offsetLeft", {
    configurable: true,
    get(this: HTMLLIElement) {
      return Array.from(this.parentElement?.children ?? []).indexOf(this) * PASSO;
    },
  });
});

/*
 * R-06: a `Galeria` pergunta a `matchMedia("(min-width: 1024px)")` quantas
 * fotos cabem. O `matchMedia` do jsdom responde pela janela dele, que tem
 * 1024 px de largura, e daria «computador» a todos os testes sem que nenhum o
 * pedisse. Aqui instala-se um que o teste comanda (telemóvel por omissão) e
 * que avisa os ouvintes de `change` como o browser faz quando a janela
 * atravessa os 1024 px.
 */
const matchMediaOriginal = window.matchMedia;
let computador = false;
let ouvintes: ((evento: MediaQueryListEvent) => void)[] = [];

beforeEach(() => {
  computador = false;
  ouvintes = [];
  window.matchMedia = ((consulta: string) => ({
    get matches() {
      return consulta === "(min-width: 1024px)" && computador;
    },
    media: consulta,
    onchange: null,
    addEventListener: (_tipo: string, ouvinte: (evento: MediaQueryListEvent) => void) => {
      ouvintes.push(ouvinte);
    },
    removeEventListener: (_tipo: string, ouvinte: (evento: MediaQueryListEvent) => void) => {
      ouvintes = ouvintes.filter((outro) => outro !== ouvinte);
    },
    addListener: () => undefined,
    removeListener: () => undefined,
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
});

afterEach(() => {
  window.matchMedia = matchMediaOriginal;
});

function faixa(): HTMLElement {
  return within(seccao()).getByRole("list");
}

function botaoAnterior(): HTMLElement {
  return screen.getByRole("button", { name: TEXTOS_DA_GALERIA.fotoAnterior });
}

function botaoSeguinte(): HTMLElement {
  return screen.getByRole("button", { name: TEXTOS_DA_GALERIA.fotoSeguinte });
}

/** O gesto: o scroll nativo assentou no item `n` (a partir de 0). */
function deslizarPara(n: number): void {
  const lista = faixa();
  Object.defineProperty(lista, "scrollLeft", { configurable: true, value: n * PASSO });
  fireEvent.scroll(lista);
}

function posicaoLida(): string {
  return within(seccao()).getByText(/^(Foto \d+|Fotos \d+ a \d+) de \d+\.$/).textContent ?? "";
}

describe("o slide, de uma a dez fotos", () => {
  it("uma foto: o slide, a posição «Foto 1 de 1.» e os dois botões em aria-disabled", async () => {
    await comResposta(UMA_FOTO);

    expect(within(faixa()).getAllByRole("listitem")).toHaveLength(1);
    expect(posicaoLida()).toBe(posicao(1, 1));
    expect(botaoAnterior()).toHaveAttribute("aria-disabled", "true");
    expect(botaoSeguinte()).toHaveAttribute("aria-disabled", "true");
  });

  it("o grupo tem o nome «Fotos do bar» e a descrição de função «slide»", async () => {
    await comResposta(DEZ_FOTOS);

    const grupo = screen.getByRole("group", { name: "Fotos do bar" });
    expect(grupo).toHaveAttribute("aria-roledescription", "slide");
  });

  it("a faixa tem as classes de scroll-snap e nenhum elemento do slide leva style", async () => {
    await comResposta(DEZ_FOTOS);

    for (const classe of [
      "snap-x",
      "snap-mandatory",
      "overflow-x-auto",
      "motion-safe:scroll-smooth",
    ]) {
      expect(faixa()).toHaveClass(classe);
    }
    expect(
      seccao().querySelectorAll("[style]"),
      "CSP style-src 'self': nenhum elemento do slide pode ter style inline",
    ).toHaveLength(0);
  });

  it("dez fotos: dez itens, sem «Ver mais fotos»", async () => {
    await comResposta(DEZ_FOTOS);

    expect(within(faixa()).getAllByRole("listitem")).toHaveLength(10);
    expect(posicaoLida()).toBe(posicao(1, 10));
    expect(screen.queryByRole("button", { name: TEXTOS_DA_GALERIA.verMaisFotos })).toBeNull();
  });

  it("doze fotos: só as dez primeiras (as mais recentes) entram no slide e no Visualizador", async () => {
    await comResposta(DOZE_FOTOS);

    expect(within(faixa()).getAllByRole("listitem")).toHaveLength(10);
    expect(within(faixa()).getAllByRole("img")).toHaveLength(10);
    expect(posicaoLida()).toBe(posicao(1, 10));
    expect(screen.queryByRole("button", { name: TEXTOS_DA_GALERIA.verMaisFotos })).toBeNull();
    expect(screen.getByTestId("visualizador-mock")).toHaveAttribute("data-total", "10");
  });

  it("«Enviar uma foto» fica por baixo do slide e da posição", async () => {
    await comResposta(DEZ_FOTOS);

    const enviar = screen.getByRole("button", { name: TEXTOS_DA_GALERIA.enviarUmaFoto });
    const lista = faixa();
    expect(
      lista.compareDocumentPosition(enviar) & Node.DOCUMENT_POSITION_FOLLOWING,
      "o botão de enviar vem depois da faixa no DOM",
    ).toBeTruthy();
    expect(enviar.className).not.toMatch(/\bbg-acao\b/);
    expect(
      screen.getByText(posicao(1, 10)).compareDocumentPosition(enviar) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });
});

describe("a posição «Foto n de m.»", () => {
  it("tem aria-live=polite e aria-atomic=true, e não é role=status", async () => {
    await comResposta(DEZ_FOTOS);

    const linha = screen.getByText(posicao(1, 10));
    expect(linha).toHaveAttribute("aria-live", "polite");
    expect(linha).toHaveAttribute("aria-atomic", "true");
    expect(linha).not.toHaveAttribute("role", "status");
  });
});

describe("as três vias levam à mesma foto (critério 2)", () => {
  it("o botão «Foto seguinte»: foto 2, scrollTo ao passo do segundo item, foco no botão", async () => {
    await comResposta(DEZ_FOTOS);

    botaoSeguinte().focus();
    fireEvent.click(botaoSeguinte());

    expect(posicaoLida()).toBe(posicao(2, 10));
    expect(chamadasDeScrollTo).toEqual([{ left: PASSO }]);
    expect(
      chamadasDeScrollTo[0],
      "sem behavior: o motion-safe:scroll-smooth da faixa decide (3.4)",
    ).not.toHaveProperty("behavior");
    expect(botaoSeguinte()).toHaveFocus();
  });

  it("a seta ArrowRight na faixa: foto 2", async () => {
    await comResposta(DEZ_FOTOS);

    fireEvent.keyDown(faixa(), { key: "ArrowRight" });

    expect(posicaoLida()).toBe(posicao(2, 10));
    expect(chamadasDeScrollTo).toEqual([{ left: PASSO }]);
  });

  it("a seta ArrowRight com o foco no botão da foto: foto 2 e o foco não se move", async () => {
    await comResposta(DEZ_FOTOS);

    const botaoDaFoto = within(faixa()).getAllByRole("button")[0] as HTMLElement;
    botaoDaFoto.focus();
    fireEvent.keyDown(botaoDaFoto, { key: "ArrowRight" });

    expect(posicaoLida()).toBe(posicao(2, 10));
    expect(botaoDaFoto).toHaveFocus();
  });

  it("o gesto (scroll nativo até ao segundo item): foto 2, sem scrollTo", async () => {
    await comResposta(DEZ_FOTOS);

    deslizarPara(1);

    expect(posicaoLida()).toBe(posicao(2, 10));
    expect(chamadasDeScrollTo, "o gesto já moveu a faixa, o código não a mexe outra vez").toEqual(
      [],
    );
  });

  it("depois do gesto, o botão seguinte leva à foto 3 e a seta anterior volta à 2", async () => {
    await comResposta(DEZ_FOTOS);

    deslizarPara(1);
    fireEvent.click(botaoSeguinte());
    expect(posicaoLida()).toBe(posicao(3, 10));

    fireEvent.keyDown(faixa(), { key: "ArrowLeft" });
    expect(posicaoLida()).toBe(posicao(2, 10));
  });

  it("um scroll a meio caminho entre duas fotos não muda a posição anunciada", async () => {
    await comResposta(DEZ_FOTOS);

    const lista = faixa();
    Object.defineProperty(lista, "scrollLeft", { configurable: true, value: PASSO / 2 });
    fireEvent.scroll(lista);

    expect(posicaoLida()).toBe(posicao(1, 10));
  });

  it("durante um deslize pedido pelo botão, os scrolls intermédios não repõem a foto antiga", async () => {
    await comResposta(DEZ_FOTOS);

    fireEvent.click(botaoSeguinte());
    deslizarPara(0);
    expect(posicaoLida()).toBe(posicao(2, 10));

    deslizarPara(1);
    expect(posicaoLida()).toBe(posicao(2, 10));
  });
});

describe("o destino de um deslize nunca fica preso", () => {
  it("abrir e fechar o Visualizador na mesma foto e depois um scroll para a quarta dá «Foto 4 de 10.»", async () => {
    await comResposta(DEZ_FOTOS);

    fireEvent.click(within(faixa()).getAllByRole("button")[0] as HTMLElement);
    fireEvent.click(screen.getByRole("button", { name: /fechar o visualizador/i }));
    deslizarPara(3);

    expect(posicaoLida()).toBe(posicao(4, 10));
    fireEvent.click(botaoSeguinte());
    expect(posicaoLida()).toBe(posicao(5, 10));
  });

  it("o evento scrollend limpa o destino de um deslize que não chegou lá", async () => {
    await comResposta(DEZ_FOTOS);

    fireEvent.click(botaoSeguinte());
    fireEvent(faixa(), new Event("scrollend"));
    deslizarPara(0);

    expect(posicaoLida()).toBe(posicao(1, 10));
  });
});

describe("larguras fracionárias", () => {
  it("com a faixa a 357,6 px, assentar na décima foto dá «Foto 10 de 10.»", async () => {
    Object.defineProperty(HTMLLIElement.prototype, "offsetLeft", {
      configurable: true,
      get(this: HTMLLIElement) {
        const i = Array.from(this.parentElement?.children ?? []).indexOf(this);
        return Math.round(i * 365.6);
      },
    });
    await comResposta(DEZ_FOTOS);

    const lista = faixa();
    Object.defineProperty(lista, "scrollLeft", { configurable: true, value: 9 * 365.6 });
    fireEvent.scroll(lista);

    expect(posicaoLida()).toBe(posicao(10, 10));
  });
});

describe("os extremos, sem ciclo (critério 4)", () => {
  it("na primeira: «Foto anterior» está em aria-disabled, sem disabled, e clicar não muda nada", async () => {
    await comResposta(DEZ_FOTOS);

    expect(botaoAnterior()).toHaveAttribute("aria-disabled", "true");
    expect(botaoAnterior()).not.toBeDisabled();
    expect(botaoSeguinte()).not.toHaveAttribute("aria-disabled");

    fireEvent.click(botaoAnterior());
    fireEvent.keyDown(faixa(), { key: "ArrowLeft" });

    expect(posicaoLida()).toBe(posicao(1, 10));
    expect(chamadasDeScrollTo).toEqual([]);
  });

  it("na última: «Foto seguinte» está em aria-disabled, e não há ciclo para a primeira", async () => {
    await comResposta(DEZ_FOTOS);

    deslizarPara(9);
    expect(posicaoLida()).toBe(posicao(10, 10));
    expect(botaoSeguinte()).toHaveAttribute("aria-disabled", "true");
    expect(botaoSeguinte()).not.toBeDisabled();
    expect(botaoAnterior()).not.toHaveAttribute("aria-disabled");

    fireEvent.click(botaoSeguinte());
    fireEvent.keyDown(faixa(), { key: "ArrowRight" });

    expect(posicaoLida()).toBe(posicao(10, 10));
    expect(chamadasDeScrollTo).toEqual([]);
  });

  it("as setas da faixa não saltam nos extremos (preventDefault só quando há para onde ir)", async () => {
    await comResposta(DEZ_FOTOS);

    expect(fireEvent.keyDown(faixa(), { key: "ArrowLeft" })).toBe(true);
    expect(fireEvent.keyDown(faixa(), { key: "ArrowRight" })).toBe(false);
  });
});

describe("nenhum temporizador mexe no slide (critério 3)", () => {
  it("com relógio simulado, 60 s não mudam a foto atual", async () => {
    vi.useFakeTimers();
    try {
      await comResposta(DEZ_FOTOS);

      expect(posicaoLida()).toBe(posicao(1, 10));
      act(() => {
        vi.advanceTimersByTime(60_000);
      });

      expect(posicaoLida()).toBe(posicao(1, 10));
      expect(chamadasDeScrollTo).toEqual([]);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("a ordem de tabulação e o carregamento das imagens", () => {
  it("só o botão da foto atual é paragem de tabulação; os outros têm tabindex=-1", async () => {
    await comResposta(DEZ_FOTOS);

    const botoes = within(faixa()).getAllByRole("button");
    expect(botoes[0]).not.toHaveAttribute("tabindex", "-1");
    for (const botao of botoes.slice(1)) expect(botao).toHaveAttribute("tabindex", "-1");

    deslizarPara(3);
    const depois = within(faixa()).getAllByRole("button");
    expect(depois[3]).not.toHaveAttribute("tabindex", "-1");
    expect(depois[0]).toHaveAttribute("tabindex", "-1");
  });

  it("a faixa não é paragem de tabulação, nem inert nem aria-hidden", async () => {
    await comResposta(DEZ_FOTOS);

    expect(faixa()).not.toHaveAttribute("tabindex");
    expect(faixa()).not.toHaveAttribute("inert");
    expect(faixa()).not.toHaveAttribute("aria-hidden");
  });

  it("a ordem no DOM é: anterior, foto, seguinte, enviar", async () => {
    await comResposta(DEZ_FOTOS);

    const focaveis = within(seccao())
      .getAllByRole("button")
      .filter(
        (botao) =>
          botao.getAttribute("tabindex") !== "-1" &&
          botao.closest('[data-testid$="-mock"]') === null,
      )
      .map(
        (botao) =>
          botao.getAttribute("aria-label") ??
          botao.querySelector("img")?.getAttribute("alt") ??
          botao.textContent,
      );
    expect(focaveis).toEqual([
      TEXTOS_DA_GALERIA.fotoAnterior,
      altDaFoto(DEZ_FOTOS.fotos[0] as FotoPublica),
      TEXTOS_DA_GALERIA.fotoSeguinte,
      TEXTOS_DA_GALERIA.enviarUmaFoto,
    ]);
  });

  it("exatamente uma <img> sem loading=lazy (a primeira); as outras são lazy", async () => {
    await comResposta(DEZ_FOTOS);

    const imagens = within(faixa()).getAllByRole("img");
    expect(imagens).toHaveLength(10);
    expect(imagens.filter((imagem) => imagem.getAttribute("loading") !== "lazy")).toEqual([
      imagens[0],
    ]);
    for (const imagem of imagens.slice(1)) expect(imagem).toHaveAttribute("loading", "lazy");
  });

  it("todas as fotos têm fetchpriority=low: cedem a rede ao cartaz (F3-12, ADR 0030)", async () => {
    await comResposta(DEZ_FOTOS);

    const imagens = within(faixa()).getAllByRole("img");
    expect(imagens).toHaveLength(10);
    for (const imagem of imagens) expect(imagem).toHaveAttribute("fetchpriority", "low");
  });
});

describe("abrir a Folha 'Enviar uma foto'", () => {
  it("carregar no botão passa aberta=true ao mock da Folha", async () => {
    await comResposta(UMA_FOTO);

    expect(screen.getByTestId("folha-enviar-foto-mock")).toHaveAttribute("data-aberta", "nao");

    fireEvent.click(screen.getByRole("button", { name: TEXTOS_DA_GALERIA.enviarUmaFoto }));

    expect(screen.getByTestId("folha-enviar-foto-mock")).toHaveAttribute("data-aberta", "sim");
  });

  it("o botão do EstadoVazio também abre a mesma Folha", async () => {
    await comResposta(SEM_FOTOS);

    fireEvent.click(screen.getByRole("button", { name: TEXTOS_DA_GALERIA.enviarUmaFoto }));

    expect(screen.getByTestId("folha-enviar-foto-mock")).toHaveAttribute("data-aberta", "sim");
  });

  it("o mock de aoFechar fecha a Folha outra vez", async () => {
    await comResposta(UMA_FOTO);
    fireEvent.click(screen.getByRole("button", { name: TEXTOS_DA_GALERIA.enviarUmaFoto }));
    expect(screen.getByTestId("folha-enviar-foto-mock")).toHaveAttribute("data-aberta", "sim");

    fireEvent.click(screen.getByRole("button", { name: /fechar a folha/i }));

    expect(screen.getByTestId("folha-enviar-foto-mock")).toHaveAttribute("data-aberta", "nao");
  });
});

describe("abrir o Visualizador numa foto do slide (F3-10, 6)", () => {
  it("tocar na foto atual passa indiceAberto=0 e as dez fotos ao Visualizador", async () => {
    await comResposta(DOZE_FOTOS);

    expect(screen.getByTestId("visualizador-mock")).toHaveAttribute("data-indice", "null");

    fireEvent.click(within(faixa()).getAllByRole("button")[0] as HTMLElement);

    expect(screen.getByTestId("visualizador-mock")).toHaveAttribute("data-indice", "0");
    expect(screen.getByTestId("visualizador-mock")).toHaveAttribute("data-total", "10");
  });

  it("depois de deslizar para a quarta, tocar abre o Visualizador no índice 3", async () => {
    await comResposta(DEZ_FOTOS);

    deslizarPara(3);
    fireEvent.click(within(faixa()).getAllByRole("button")[3] as HTMLElement);

    expect(screen.getByTestId("visualizador-mock")).toHaveAttribute("data-indice", "3");
  });

  it("ao fechar, o slide fica na foto onde o Visualizador terminou, sem animação, com o foco nela", async () => {
    await comResposta(DEZ_FOTOS);

    deslizarPara(3);
    fireEvent.click(within(faixa()).getAllByRole("button")[3] as HTMLElement);
    fireEvent.click(screen.getByRole("button", { name: /navegar para a sétima/i }));
    expect(screen.getByTestId("visualizador-mock")).toHaveAttribute("data-indice", "6");
    chamadasDeScrollTo = [];

    fireEvent.click(screen.getByRole("button", { name: /fechar o visualizador/i }));

    expect(screen.getByTestId("visualizador-mock")).toHaveAttribute("data-indice", "null");
    expect(posicaoLida()).toBe(posicao(7, 10));
    expect(chamadasDeScrollTo).toEqual([{ left: 6 * PASSO, behavior: "instant" }]);
    expect(within(faixa()).getAllByRole("button")[6]).toHaveFocus();
    expect(within(faixa()).getAllByRole("button")[6]).not.toHaveAttribute("tabindex", "-1");
  });

  it("cada item é um <button> à volta de uma <img>, nunca uma <a>, e só ganha aria-label se a imagem falhar", async () => {
    await comResposta(UMA_FOTO);

    const item = within(faixa()).getAllByRole("listitem")[0] as HTMLElement;
    expect(within(item).getByRole("img").closest("a")).toBeNull();
    const botao = within(item).getByRole("button");
    expect(botao).not.toHaveAttribute("aria-label");
    expect(botao).toHaveClass("bg-esqueleto", "rounded-pequeno");

    fireEvent.error(within(item).getByRole("img"));

    expect(within(item).queryByRole("img")).toBeNull();
    expect(
      within(item).getByRole("button", { name: altDaFoto(FOTO_COM_LEGENDA) }),
      "sem a <img> o botão só tem nome por causa do aria-label",
    ).toBeInTheDocument();
  });
});

/*
 * F3-12 (ADR 0030): a foto do slide pede a versão do tamanho do ecrã. Os nomes
 * de `src/testes/galeria.ts` têm 40 hexadecimais e não batem com o padrão da app
 * (32), por isso estes testes escrevem os seus. Um `error` com `srcset` volta ao
 * original; só o segundo (ou o primeiro, sem `srcset`) dá a caixa neutra.
 */
describe("as versões da foto (F3-12)", () => {
  const FICHEIRO_DA_APP = `${"cd".repeat(16)}.webp`;
  const FOTO_DA_APP: FotoPublica = { id: 1, ficheiro: FICHEIRO_DA_APP, descricao: null };

  function primeiroItem(): HTMLElement {
    return within(faixa()).getAllByRole("listitem")[0] as HTMLElement;
  }

  it("a foto da app tem o `srcset` das versões e um `sizes`", async () => {
    await comResposta({ fotos: [FOTO_DA_APP] });

    const imagem = within(primeiroItem()).getByRole("img");
    expect(srcsetDe(FICHEIRO_DA_APP), "guarda: o nome tem de ser do padrão da app").toBeDefined();
    expect(imagem.getAttribute("srcset")).toBe(srcsetDe(FICHEIRO_DA_APP));
    expect(imagem.getAttribute("sizes") ?? "").not.toBe("");
    expect(imagem).toHaveAttribute("src", `/media/${FICHEIRO_DA_APP}`);
  });

  it("o primeiro `error` tira o `srcset` e deixa o original, sem caixa neutra", async () => {
    await comResposta({ fotos: [FOTO_DA_APP] });

    fireEvent.error(within(primeiroItem()).getByRole("img"));

    const imagem = within(primeiroItem()).getByRole("img");
    expect(imagem).toHaveAttribute("src", `/media/${FICHEIRO_DA_APP}`);
    expect(imagem).not.toHaveAttribute("srcset");
    expect(within(primeiroItem()).getByRole("button")).not.toHaveAttribute("aria-label");
  });

  it("o segundo `error` dá a caixa neutra e o `aria-label` de sempre", async () => {
    await comResposta({ fotos: [FOTO_DA_APP] });

    fireEvent.error(within(primeiroItem()).getByRole("img"));
    fireEvent.error(within(primeiroItem()).getByRole("img"));

    expect(within(primeiroItem()).queryByRole("img")).toBeNull();
    expect(
      within(primeiroItem()).getByRole("button", { name: altDaFoto(FOTO_DA_APP) }),
    ).toHaveAttribute("aria-label", altDaFoto(FOTO_DA_APP));
    expect(primeiroItem().querySelector(".aspect-foto")).not.toBeNull();
  });

  it("um nome do site antigo não tem `srcset`, e o primeiro `error` já é a falha", async () => {
    const antiga: FotoPublica = { id: 1, ficheiro: "fados.jpg", descricao: null };
    await comResposta({ fotos: [antiga] });

    const imagem = within(primeiroItem()).getByRole("img");
    expect(imagem).not.toHaveAttribute("srcset");
    expect(imagem).not.toHaveAttribute("sizes");

    fireEvent.error(imagem);

    expect(within(primeiroItem()).queryByRole("img")).toBeNull();
    expect(within(primeiroItem()).getByRole("button")).toHaveAttribute(
      "aria-label",
      altDaFoto(antiga),
    );
  });
});

describe("o cancelamento não é um erro (regra 10, outra vez)", () => {
  it("desmontar aborta o pedido em curso, sem levar a estado de erro nenhum", async () => {
    const pedidos = clienteFalso();
    const { unmount } = render(<Galeria />);
    await act(async () => {
      await Promise.resolve();
    });

    expect(pedidos[0]?.sinal?.aborted).toBe(false);
    unmount();
    expect(pedidos[0]?.sinal?.aborted).toBe(true);
  });

  it("um AbortError não muda o estado; um ErroDaApi muda", async () => {
    const pedidosCancelados = clienteFalso();
    const { unmount } = render(<Galeria />);
    await act(async () => {
      pedidosCancelados[0]?.rejeitar(new DOMException("abortado", "AbortError"));
      await Promise.resolve();
    });
    // Nem o título de erro nem a lista aparecem: o cancelamento não decide nada.
    expect(screen.queryByRole("heading", { name: TEXTOS_DA_GALERIA.erroTitulo })).toBeNull();
    unmount();

    await comFalha(500);
    expect(
      screen.getByRole("heading", { name: TEXTOS_DA_GALERIA.erroTitulo }),
      "um ErroDaApi a sério tem de levar ao ecrã de erro",
    ).toBeInTheDocument();
  });
});

describe("o nome acessível da secção vem do <h2>, pelo id do contrato (3)", () => {
  it("aria-labelledby aponta para o id do título", async () => {
    await comResposta(UMA_FOTO);

    const regiao = seccao();
    expect(regiao).toHaveAttribute("aria-labelledby", ID_DO_TITULO);
    expect(screen.getByRole("heading", { name: TEXTOS_DA_GALERIA.titulo })).toHaveAttribute(
      "id",
      ID_DO_TITULO,
    );
  });
});

describe("textoDaPosicao (R-06)", () => {
  it.each([
    [0, 3, 7, "Fotos 1 a 3 de 7."],
    [4, 3, 7, "Fotos 5 a 7 de 7."],
    [0, 3, 2, "Fotos 1 a 2 de 2."],
    [0, 3, 1, "Foto 1 de 1."],
    [2, 1, 7, "Foto 3 de 7."],
  ])("(%i, %i, %i) dá «%s»", (indice, visiveis, total, esperado) => {
    expect(textoDaPosicao(indice, visiveis, total)).toBe(esperado);
  });
});

/** R-06: a partir de 1024 px a faixa mostra três fotos e as setas andam uma. */
describe("no computador, três fotos de cada vez (R-06)", () => {
  beforeEach(() => {
    computador = true;
  });

  function mudarPara(eComputador: boolean): void {
    computador = eComputador;
    act(() => {
      for (const ouvinte of ouvintes) {
        ouvinte({ matches: eComputador, media: "(min-width: 1024px)" } as MediaQueryListEvent);
      }
    });
  }

  function avancar(vezes: number): void {
    for (let n = 0; n < vezes; n += 1) fireEvent.click(botaoSeguinte());
  }

  it("com 7 fotos começa em «Fotos 1 a 3 de 7.» e a «Foto seguinte» desativa-se no índice 4", async () => {
    await comResposta(SETE_FOTOS);

    expect(posicaoLida()).toBe("Fotos 1 a 3 de 7.");
    avancar(3);
    expect(posicaoLida()).toBe("Fotos 4 a 6 de 7.");
    expect(botaoSeguinte()).not.toHaveAttribute("aria-disabled");

    avancar(1);
    expect(posicaoLida()).toBe("Fotos 5 a 7 de 7.");
    expect(botaoSeguinte()).toHaveAttribute("aria-disabled", "true");
    expect(chamadasDeScrollTo.at(-1)).toEqual({ left: 4 * PASSO });

    chamadasDeScrollTo = [];
    avancar(1);
    fireEvent.keyDown(faixa(), { key: "ArrowRight" });
    expect(posicaoLida()).toBe("Fotos 5 a 7 de 7.");
    expect(chamadasDeScrollTo).toEqual([]);
  });

  function botaoDaFoto(n: number): HTMLElement {
    return within(faixa()).getAllByRole("button")[n] as HTMLElement;
  }

  /** A seta do teclado onde está o foco, como o browser a entrega. */
  function teclar(tecla: "ArrowLeft" | "ArrowRight", vezes = 1): void {
    for (let n = 0; n < vezes; n += 1) {
      fireEvent.keyDown(document.activeElement ?? document.body, { key: tecla });
    }
  }

  function paragensDeTabulacao(): HTMLElement[] {
    return within(faixa())
      .getAllByRole("button")
      .filter((botao) => botao.getAttribute("tabindex") === "0");
  }

  it("ArrowRight leva o foco à foto 2 sem mexer na janela: «Fotos 1 a 3 de 7.»", async () => {
    await comResposta(SETE_FOTOS);
    botaoDaFoto(0).focus();

    teclar("ArrowRight");

    expect(botaoDaFoto(1)).toHaveFocus();
    expect(paragensDeTabulacao()).toEqual([botaoDaFoto(1)]);
    expect(posicaoLida()).toBe("Fotos 1 a 3 de 7.");
    expect(chamadasDeScrollTo).toEqual([]);
  });

  it("ArrowRight ×6 da foto 1 chega à 7, com o foco e a paragem nela: «Fotos 5 a 7 de 7.»", async () => {
    await comResposta(SETE_FOTOS);
    botaoDaFoto(0).focus();

    teclar("ArrowRight", 6);

    expect(botaoDaFoto(6)).toHaveFocus();
    expect(paragensDeTabulacao()).toEqual([botaoDaFoto(6)]);
    expect(posicaoLida()).toBe("Fotos 5 a 7 de 7.");
    // Na última foto, a seta já não tem para onde ir e não impede o browser.
    expect(fireEvent.keyDown(botaoDaFoto(6), { key: "ArrowRight" })).toBe(true);
  });

  it("ArrowLeft da foto 5 com a janela em 5 a 7 recua a janela: «Fotos 4 a 6 de 7.»", async () => {
    await comResposta(SETE_FOTOS);
    avancar(4);
    expect(posicaoLida()).toBe("Fotos 5 a 7 de 7.");
    botaoDaFoto(4).focus();

    teclar("ArrowLeft");

    expect(botaoDaFoto(3)).toHaveFocus();
    expect(paragensDeTabulacao()).toEqual([botaoDaFoto(3)]);
    expect(posicaoLida()).toBe("Fotos 4 a 6 de 7.");
    expect(chamadasDeScrollTo.at(-1)).toEqual({ left: 3 * PASSO });
  });

  it("as setas do ecrã que tiram a foto com foco da janela levam a paragem para a primeira à vista", async () => {
    await comResposta(SETE_FOTOS);
    botaoDaFoto(0).focus();

    fireEvent.click(botaoSeguinte());

    expect(posicaoLida()).toBe("Fotos 2 a 4 de 7.");
    expect(paragensDeTabulacao()).toEqual([botaoDaFoto(1)]);
  });

  it("com 2 fotos: «Fotos 1 a 2 de 2.» e as duas setas desativadas (Review Focus 1)", async () => {
    await comResposta({ ...SETE_FOTOS, fotos: SETE_FOTOS.fotos.slice(0, 2) });

    expect(posicaoLida()).toBe("Fotos 1 a 2 de 2.");
    expect(botaoAnterior()).toHaveAttribute("aria-disabled", "true");
    expect(botaoSeguinte()).toHaveAttribute("aria-disabled", "true");
  });

  it("com 1 foto: «Foto 1 de 1.» e as duas setas desativadas", async () => {
    await comResposta({ ...SETE_FOTOS, fotos: SETE_FOTOS.fotos.slice(0, 1) });

    expect(posicaoLida()).toBe("Foto 1 de 1.");
    expect(botaoAnterior()).toHaveAttribute("aria-disabled", "true");
    expect(botaoSeguinte()).toHaveAttribute("aria-disabled", "true");
  });

  it("ao passar a computador no índice 5, nenhum desenho mostra o texto sem o limite («Fotos 6 a 7»)", async () => {
    await comResposta(SETE_FOTOS);
    mudarPara(false);
    avancar(5);
    expect(posicaoLida()).toBe("Foto 6 de 7.");

    // Regista tudo o que o texto da posição foi, incluindo desenhos intermédios.
    const vistos: string[] = [];
    const observador = new MutationObserver((registos) => {
      for (const r of registos) {
        if (r.oldValue !== null) vistos.push(r.oldValue);
        r.removedNodes.forEach((no) => vistos.push(no.textContent ?? ""));
      }
    });
    observador.observe(seccao(), {
      subtree: true,
      childList: true,
      characterData: true,
      characterDataOldValue: true,
    });
    mudarPara(true);
    const restantes = observador.takeRecords();
    for (const r of restantes) {
      if (r.oldValue !== null) vistos.push(r.oldValue);
      r.removedNodes.forEach((no) => vistos.push(no.textContent ?? ""));
    }
    observador.disconnect();

    expect(posicaoLida()).toBe("Fotos 5 a 7 de 7.");
    expect(vistos).not.toContain("Fotos 6 a 7 de 7.");
  });

  it("um gesto que assente para lá da última posição possível conta como a última", async () => {
    await comResposta(SETE_FOTOS);

    deslizarPara(6);
    expect(posicaoLida()).toBe("Fotos 5 a 7 de 7.");
  });

  it("passar a telemóvel no índice 4 fica no 4; voltar ao computador no 6 limita a 4 (Review Focus 2)", async () => {
    await comResposta(SETE_FOTOS);
    avancar(4);
    expect(posicaoLida()).toBe("Fotos 5 a 7 de 7.");

    mudarPara(false);
    expect(posicaoLida()).toBe("Foto 5 de 7.");
    expect(botaoSeguinte()).not.toHaveAttribute("aria-disabled");

    avancar(2);
    expect(posicaoLida()).toBe("Foto 7 de 7.");

    mudarPara(true);
    expect(posicaoLida()).toBe("Fotos 5 a 7 de 7.");
    expect(botaoSeguinte()).toHaveAttribute("aria-disabled", "true");
    expect(botaoAnterior()).not.toHaveAttribute("aria-disabled");
    expect(chamadasDeScrollTo.at(-1)).toEqual({ left: 4 * PASSO, behavior: "instant" });
  });

  it("fechar o Visualizador na foto 7 dá «Fotos 5 a 7 de 7.», com o foco na 7 (Review Focus 3)", async () => {
    await comResposta(SETE_FOTOS);

    fireEvent.click(within(faixa()).getAllByRole("button")[0] as HTMLElement);
    fireEvent.click(screen.getByRole("button", { name: /navegar para a sétima/i }));
    chamadasDeScrollTo = [];
    fireEvent.click(screen.getByRole("button", { name: /fechar o visualizador/i }));

    expect(posicaoLida()).toBe("Fotos 5 a 7 de 7.");
    expect(chamadasDeScrollTo).toEqual([{ left: 4 * PASSO, behavior: "instant" }]);
    const botoes = within(faixa()).getAllByRole("button");
    expect(botoes[6]).toHaveFocus();
    expect(botoes[6]).toHaveAttribute("tabindex", "0");
    expect(botoes.filter((botao) => botao.getAttribute("tabindex") === "0")).toHaveLength(1);
  });
});
