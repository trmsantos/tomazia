/**
 * F4-07 (ADR 0028), `docs/ecras/F4-07.md` 3 a 7 e 10 — a secção «Cartaz» e a folha de retirar,
 * sozinhas (a integração na folha do evento é da Task 10; criar com cartaz, da Task 11).
 *
 * A secção recebe o `escolhido` de quem a usa (controlado, para sobreviver à passagem de criar a
 * editar); aqui um banco de ensaio guarda-o em estado, como a folha vai fazer, e o `evento`
 * atualiza-se com o que o `aoMudar` traz.
 *
 * O que se prova: os estados da tabela 4; que ao criar (`evento: null`) **nenhum** pedido parte;
 * que a pré-visualização é `data:` e nunca `blob:` (a CSP de produção bloqueia-o; o jsdom não a
 * aplica, por isso aqui prova-se a forma); que a `mensagem` do backend nunca chega ao ecrã; que
 * `400`/`413` descartam o escolhido e `409`/`5xx`/sem resposta o mantêm; o foco da tabela 10.1;
 * que um segundo toque a meio não faz um segundo pedido; e que um `Esc` na folha de retirar não
 * chega à folha de baixo (a de retirar vive dentro da do evento).
 *
 * **Deixa passar:** o seletor do sistema, o anel de foco desenhado e o `<dialog>` a sério (e2e,
 * Task 12).
 */
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactElement } from "react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ErroDaApi } from "../../../lib/api/cliente";
import * as api from "../../../lib/api/gestao-eventos";
import type { EventoGestao } from "../../../lib/api/gestao-eventos";
import * as imagens from "../../../lib/imagens/reduzir";
import {
  assentar,
  avancar,
  comSinal,
  erroDe,
  erroSemResposta,
  inerte,
  MENSAGEM_DO_BACKEND,
  pendente,
  tocar,
  tocarDuasVezes,
} from "../../../testes/comum-gestao";
import { type CartazEscolhido, CartazDoEvento, type OcupacaoDoCartaz } from "./CartazDoEvento";
import { TEXTOS } from "./textos";

vi.mock("../../../lib/api/gestao-eventos", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../../lib/api/gestao-eventos")>()),
  enviarCartaz: vi.fn(),
  retirarCartaz: vi.fn(),
}));
vi.mock("../../../lib/imagens/reduzir", () => ({ reduzir: vi.fn() }));

const enviarFalso = vi.mocked(api.enviarCartaz);
const retirarFalso = vi.mocked(api.retirarCartaz);
const reduzirFalso = vi.mocked(imagens.reduzir);

const REDUZIDA = new Blob(["reduzida"], { type: "image/jpeg" });
const NOME_ATUAL = `cartaz-${"a".repeat(32)}.webp`;
const NOME_NOVO = `cartaz-${"b".repeat(32)}.webp`;
const NOME_DE_OUTRO_APARELHO = `cartaz-${"c".repeat(32)}.webp`;

function eventoDeTeste(mudancas: Partial<EventoGestao> = {}): EventoGestao {
  return {
    id: 7,
    titulo: "Noite de fado",
    descricao: null,
    inicio: "2026-12-12T21:00:00Z",
    publicado: true,
    imagem: null,
    ...mudancas,
  };
}

const aoEscolher = vi.fn<(e: CartazEscolhido | null) => void>();
const aoMudar = vi.fn<(e: EventoGestao, aviso: "enviado" | "trocado" | "retirado") => void>();
const aoPerderSessao = vi.fn<() => void>();
const aoDesatualizar = vi.fn<(motivo: "evento-inexistente" | "cartaz-mudou") => void>();
const aoMudarOcupacao = vi.fn<(o: OcupacaoDoCartaz) => void>();
/** O evento que a lista traz quando recarrega (409). */
let recarregado: EventoGestao | null = null;

function Banco({
  evento: inicial,
  escolhido: escolhidoInicial = null,
  erroInicial = null,
  noSite = true,
  pedidoDeEnvio = 0,
  erroInicialDaImagem = false,
  parado = false,
}: {
  evento: EventoGestao | null;
  escolhido?: CartazEscolhido | null;
  erroInicial?: string | null;
  noSite?: boolean;
  pedidoDeEnvio?: number;
  erroInicialDaImagem?: boolean;
  parado?: boolean;
}): ReactElement {
  const [evento, setEvento] = useState(inicial);
  const [escolhido, setEscolhido] = useState(escolhidoInicial);
  return (
    <CartazDoEvento
      evento={evento}
      escolhido={escolhido}
      aoEscolher={(e) => {
        aoEscolher(e);
        setEscolhido(e);
      }}
      erroInicial={erroInicial}
      noSite={noSite}
      aoMudar={(atualizado, aviso) => {
        aoMudar(atualizado, aviso);
        setEvento(atualizado);
      }}
      aoPerderSessao={aoPerderSessao}
      aoMudarOcupacao={aoMudarOcupacao}
      pedidoDeEnvio={pedidoDeEnvio}
      erroInicialDaImagem={erroInicialDaImagem}
      parado={parado}
      aoDesatualizar={(motivo) => {
        aoDesatualizar(motivo);
        if (motivo === "cartaz-mudou" && recarregado !== null) setEvento(recarregado);
      }}
    />
  );
}

function montar(props: Parameters<typeof Banco>[0]): void {
  render(<Banco {...props} />);
}

beforeEach(() => {
  for (const f of [
    enviarFalso,
    retirarFalso,
    reduzirFalso,
    aoEscolher,
    aoMudar,
    aoPerderSessao,
    aoDesatualizar,
    aoMudarOcupacao,
  ]) {
    f.mockReset();
  }
  recarregado = null;
  reduzirFalso.mockResolvedValue({ estado: "reduzida", ficheiro: REDUZIDA });
  enviarFalso.mockImplementation((id) => Promise.resolve(eventoDeTeste({ id, imagem: NOME_NOVO })));
  retirarFalso.mockImplementation((id) => Promise.resolve(eventoDeTeste({ id, imagem: null })));
});
afterEach(() => {
  vi.useRealTimers();
});

// --- O DOM -------------------------------------------------------------------

function secao(): HTMLElement {
  return screen.getByRole("region", { name: TEXTOS.cartazTitulo });
}
function campo(): HTMLInputElement {
  const c = secao().querySelector<HTMLInputElement>('input[type="file"]');
  if (c === null) throw new Error("sem campo de ficheiro");
  return c;
}
function rotuloDoCampo(): HTMLLabelElement {
  const r = campo().closest("label");
  if (r === null) throw new Error("o campo não está dentro de um <label>");
  return r;
}
function botaoDaSecao(nome: string): HTMLElement {
  return within(secao()).getByRole("button", { name: nome });
}
function haBotaoDaSecao(nome: string): boolean {
  return within(secao()).queryByRole("button", { name: nome }) !== null;
}
function imagem(): HTMLImageElement | null {
  return secao().querySelector("img");
}
function linhaDeErro(): HTMLElement | null {
  return secao().querySelector<HTMLElement>(".text-erro");
}
function linhaDeSucesso(): HTMLElement | null {
  return secao().querySelector<HTMLElement>(".text-sucesso");
}
function aPreparar(): boolean {
  return within(secao()).queryByText(TEXTOS.aPrepararCartaz) !== null;
}
function folhaDeRetirar(): HTMLElement {
  return screen.getByRole("dialog", { name: TEXTOS.retirarTitulo });
}
function haFolhaDeRetirar(): boolean {
  return screen.queryByRole("dialog", { name: TEXTOS.retirarTitulo }) !== null;
}

/** Deixa correr uma tarefa do ciclo de eventos de verdade (o `FileReader` do jsdom precisa). */
async function umaTarefa(): Promise<void> {
  await act(async () => {
    await new Promise<void>((resolver) => {
      setImmediate(resolver);
    });
  });
}

function ficheiroFalso(nome = "cartaz.jpg"): File {
  return new File([Uint8Array.from([1, 2, 3])], nome, { type: "image/jpeg" });
}

/** Escolhe um ficheiro e espera a redução e a pré-visualização (ou a recusa). */
async function escolher(ficheiro: File = ficheiroFalso()): Promise<void> {
  await escolherSemEsperar(ficheiro);
  for (let i = 0; i < 10 && aPreparar(); i += 1) await umaTarefa();
  await assentar();
}
async function escolherSemEsperar(ficheiro: File = ficheiroFalso()): Promise<void> {
  await act(async () => {
    fireEvent.change(campo(), { target: { files: [ficheiro] } });
    await Promise.resolve();
  });
  await assentar();
}

/**
 * Dois toques **no mesmo tique**, sem o React desenhar pelo meio: só um guarda num `ref` os
 * trava (o `aria-disabled` do botão ainda não chegou ao DOM no segundo).
 */
async function tocarDuasVezesNoMesmoTique(elemento: HTMLElement): Promise<void> {
  act(() => {
    fireEvent.click(elemento);
    fireEvent.click(elemento);
  });
  await assentar();
}

/** Um escolhido já pronto, como a folha o passa depois de um criar que falhou. */
const ESCOLHIDO: CartazEscolhido = {
  imagem: REDUZIDA,
  previsualizacao: "data:image/jpeg;base64,cmVkdXppZGE=",
};

// --- Os estados (tabela 4) ----------------------------------------------------

describe("o invólucro (3.1)", () => {
  it("é uma <section> com o <h3> «Cartaz» por nome", () => {
    montar({ evento: eventoDeTeste() });
    const s = secao();
    expect(s.tagName).toBe("SECTION");
    const h3 = within(s).getByRole("heading", { level: 3 });
    expect(h3).toHaveTextContent(TEXTOS.cartazTitulo);
  });

  it('o campo: <input type=file> sr-only dentro de um <label>, `accept="image/*"`, nome acessível do rótulo', () => {
    montar({ evento: eventoDeTeste() });
    expect(screen.getByLabelText(TEXTOS.escolherCartaz)).toBe(campo());
    expect(campo()).toHaveAttribute("accept", "image/*");
    expect(campo()).toHaveClass("sr-only");
    expect(campo()).not.toHaveAttribute("disabled");
    // O anel de foco desenha-se no <label>, porque o <input> não se vê (3.4).
    expect(rotuloDoCampo().className).toMatch(/has-\[:focus-visible\]:outline-foco/);
    expect(rotuloDoCampo().className).toMatch(/has-\[:focus-visible\]:outline-offset-foco/);
    expect(rotuloDoCampo().className).toMatch(/min-h-toque/);
    expect(rotuloDoCampo().className).toMatch(/w-full/);
  });
});

describe("Sem cartaz (editar e criar)", () => {
  it.each([
    ["editar", eventoDeTeste()],
    ["criar", null],
  ] as const)(
    "%s: «Sem cartaz.», só «Escolher cartaz» (secundário), sem caixa",
    (_modo, evento) => {
      montar({ evento });
      expect(secao()).toHaveTextContent(TEXTOS.semCartaz);
      expect(imagem()).toBeNull();
      expect(rotuloDoCampo()).toHaveTextContent(TEXTOS.escolherCartaz);
      expect(rotuloDoCampo().className).toMatch(/border-contorno/);
      expect(within(secao()).queryAllByRole("button")).toHaveLength(0);
    },
  );
});

describe("Com cartaz (editar)", () => {
  it("a caixa do cartaz público (3:2, object-cover) com `/media/<imagem>` e alt «Cartaz atual»", () => {
    montar({ evento: eventoDeTeste({ imagem: NOME_ATUAL }) });
    const img = imagem();
    expect(img).not.toBeNull();
    expect(img).toHaveAttribute("src", `/media/${NOME_ATUAL}`);
    expect(img).toHaveAttribute("alt", TEXTOS.altCartazAtual);
    expect(img).not.toHaveAttribute("loading");
    expect(img).toHaveClass("object-cover");
    const caixa = img?.parentElement;
    for (const c of [
      "aspect-cartaz",
      "w-full",
      "overflow-hidden",
      "rounded-pequeno",
      "border",
      "border-fio-interno",
      "bg-esqueleto",
    ]) {
      expect(caixa).toHaveClass(c);
    }
    expect(caixa).not.toHaveClass("mt-4");
    expect(secao()).toHaveTextContent(TEXTOS.corteDoCartaz);
    expect(secao()).not.toHaveTextContent(TEXTOS.semCartaz);
  });

  it("«Trocar cartaz» (o <label>) e «Retirar cartaz», os dois secundários, nesta ordem", () => {
    montar({ evento: eventoDeTeste({ imagem: NOME_ATUAL }) });
    expect(screen.getByLabelText(TEXTOS.trocarCartaz)).toBe(campo());
    const retirar = botaoDaSecao(TEXTOS.retirarCartaz);
    expect(retirar).toHaveAttribute("data-variante", "secundario");
    expect(
      rotuloDoCampo().compareDocumentPosition(retirar) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("a imagem de /media/ que falha: sai a caixa e fica a linha «Não consegui mostrar o cartaz…»", async () => {
    montar({ evento: eventoDeTeste({ imagem: NOME_ATUAL }) });
    const img = imagem();
    if (img === null) throw new Error("sem imagem");
    await act(async () => {
      fireEvent.error(img);
      await Promise.resolve();
    });
    expect(imagem()).toBeNull();
    expect(secao()).toHaveTextContent(TEXTOS.cartazNaoSeMostra);
    expect(secao()).not.toHaveTextContent(TEXTOS.corteDoCartaz);
    expect(screen.getByLabelText(TEXTOS.trocarCartaz)).toBe(campo());
    expect(haBotaoDaSecao(TEXTOS.retirarCartaz)).toBe(true);
  });
});

describe("A preparar (o `reduzir()` a correr)", () => {
  it("caixa vazia, «A preparar o cartaz…» num role=status, passado 1 s a frase da demora; «Escolher outro» inerte", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const reducao = pendente<Awaited<ReturnType<typeof imagens.reduzir>>>();
    reduzirFalso.mockReturnValue(reducao.promessa);
    montar({ evento: eventoDeTeste() });

    await escolherSemEsperar();

    const estado = within(secao()).getByRole("status");
    expect(estado).toHaveTextContent(TEXTOS.aPrepararCartaz);
    expect(estado).not.toHaveTextContent(TEXTOS.demoraCartaz);
    expect(secao().querySelector(".aspect-cartaz")).not.toBeNull();
    expect(imagem()).toBeNull();
    expect(rotuloDoCampo()).toHaveTextContent(TEXTOS.escolherOutro);
    expect(inerte(campo())).toBe(true);
    expect(rotuloDoCampo().className).toMatch(/opacity-desativado/);

    await avancar(1000);
    expect(within(secao()).getByRole("status")).toHaveTextContent(TEXTOS.demoraCartaz);

    // Inerte trava o seletor: o clique no <input> é cancelado.
    const clique = new MouseEvent("click", { bubbles: true, cancelable: true });
    campo().dispatchEvent(clique);
    expect(clique.defaultPrevented).toBe(true);
  });
});

describe("escolher um ficheiro (6.1)", () => {
  it("chama o `reduzir()` com o ficheiro e mostra a pré-visualização em `data:` (nunca `blob:`), alt «Cartaz escolhido»", async () => {
    montar({ evento: eventoDeTeste() });
    const f = ficheiroFalso();
    await escolher(f);

    expect(reduzirFalso).toHaveBeenCalledWith(f);
    expect(aoEscolher).toHaveBeenCalledTimes(1);
    const escolhido = aoEscolher.mock.calls[0]?.[0];
    expect(escolhido?.imagem).toBe(REDUZIDA);
    expect(escolhido?.previsualizacao).toMatch(/^data:/);
    const img = imagem();
    expect(img?.getAttribute("src")).toMatch(/^data:/);
    expect(img?.getAttribute("src")).not.toMatch(/^blob:/);
    expect(img).toHaveAttribute("alt", TEXTOS.altCartazEscolhido);
    expect(secao()).toHaveTextContent(TEXTOS.corteDoCartaz);
    expect(enviarFalso).not.toHaveBeenCalled();
  });

  it("um só <input> em toda a vida da secção: o mesmo nó de «Escolher cartaz» a «Escolher outro» e a «Trocar cartaz»", async () => {
    montar({ evento: eventoDeTeste() });
    const antes = campo();
    await escolher();
    expect(screen.getByLabelText(TEXTOS.escolherOutro)).toBe(antes);
    await tocar(botaoDaSecao(TEXTOS.enviarCartaz));
    expect(screen.getByLabelText(TEXTOS.trocarCartaz)).toBe(antes);
  });

  it("`reduzir()` a dizer que não é imagem: erro na secção, o campo reposto e com o erro descrito, NENHUM pedido", async () => {
    reduzirFalso.mockResolvedValue({ estado: "nao-descodificou" });
    montar({ evento: eventoDeTeste({ imagem: NOME_ATUAL }) });
    await escolher(ficheiroFalso("nao-e-imagem.jpg"));

    expect(linhaDeErro()).toHaveTextContent(TEXTOS.cartazNaoAbre);
    expect(aoEscolher).not.toHaveBeenCalled();
    expect(enviarFalso).not.toHaveBeenCalled();
    expect(campo().value).toBe("");
    expect(campo()).toHaveAttribute("aria-invalid", "true");
    expect(campo()).toHaveAccessibleDescription(TEXTOS.cartazNaoAbre);
    expect(document.activeElement).toBe(campo());
    // Volta ao estado de antes: o cartaz atual.
    expect(imagem()).toHaveAttribute("src", `/media/${NOME_ATUAL}`);
  });

  it.each(["nao-codificou", "sem-contexto", "demorou-demais"] as const)(
    "`reduzir()` → %s: a mesma recusa, sem pedido",
    async (estado) => {
      reduzirFalso.mockResolvedValue({ estado });
      montar({ evento: eventoDeTeste() });
      await escolher();
      expect(linhaDeErro()).toHaveTextContent(TEXTOS.cartazNaoAbre);
      expect(enviarFalso).not.toHaveBeenCalled();
      expect(secao()).toHaveTextContent(TEXTOS.semCartaz);
    },
  );

  it("cada escolha invalida a anterior: um resultado tardio nunca se sobrepõe", async () => {
    const primeira = pendente<Awaited<ReturnType<typeof imagens.reduzir>>>();
    const blobDaSegunda = new Blob(["segunda"], { type: "image/jpeg" });
    reduzirFalso.mockReturnValueOnce(primeira.promessa);
    reduzirFalso.mockResolvedValueOnce({ estado: "reduzida", ficheiro: blobDaSegunda });
    montar({ evento: eventoDeTeste() });

    await escolherSemEsperar(ficheiroFalso("primeira.jpg"));
    // A preparar, o clique está travado; para provar a corrida, a segunda escolha chega na mesma
    // (um `change` não passa pelo clique).
    await escolher(ficheiroFalso("segunda.jpg"));
    primeira.resolver({ estado: "reduzida", ficheiro: REDUZIDA });
    await assentar();
    for (let i = 0; i < 5; i += 1) await umaTarefa();

    expect(aoEscolher).toHaveBeenCalledTimes(1);
    expect(aoEscolher.mock.calls[0]?.[0]?.imagem).toBe(blobDaSegunda);
    for (const [e] of aoEscolher.mock.calls) expect(e?.imagem).not.toBe(REDUZIDA);
  });
});

describe("Escolhido, por enviar (editar)", () => {
  it("sem cartaz antes: «Enviar cartaz» (secundário), «Escolher outro» (discreto), «Deixar sem cartaz» (discreto), por esta ordem", async () => {
    montar({ evento: eventoDeTeste() });
    await escolher();

    const enviar = botaoDaSecao(TEXTOS.enviarCartaz);
    const deixar = botaoDaSecao(TEXTOS.deixarSemCartaz);
    expect(enviar).toHaveAttribute("data-variante", "secundario");
    expect(deixar).toHaveAttribute("data-variante", "discreto");
    expect(rotuloDoCampo()).toHaveTextContent(TEXTOS.escolherOutro);
    expect(rotuloDoCampo().className).toMatch(/text-texto-suave/);
    expect(
      enviar.compareDocumentPosition(rotuloDoCampo()) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      rotuloDoCampo().compareDocumentPosition(deixar) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(haBotaoDaSecao(TEXTOS.manterOAtual)).toBe(false);
    expect(secao()).not.toHaveTextContent(TEXTOS.cartazVaiComOEvento);
  });

  it("com cartaz antes: «Manter o atual» em vez de «Deixar sem cartaz»; tocar volta ao atual, sem pedido, foco no campo", async () => {
    montar({ evento: eventoDeTeste({ imagem: NOME_ATUAL }) });
    await escolher();
    expect(haBotaoDaSecao(TEXTOS.deixarSemCartaz)).toBe(false);

    await tocar(botaoDaSecao(TEXTOS.manterOAtual));

    expect(aoEscolher).toHaveBeenLastCalledWith(null);
    expect(imagem()).toHaveAttribute("src", `/media/${NOME_ATUAL}`);
    expect(document.activeElement).toBe(screen.getByLabelText(TEXTOS.trocarCartaz));
    expect(enviarFalso).not.toHaveBeenCalled();
    expect(retirarFalso).not.toHaveBeenCalled();
  });

  it("«Deixar sem cartaz» volta a «Sem cartaz», sem pedido, foco em «Escolher cartaz»", async () => {
    montar({ evento: eventoDeTeste() });
    await escolher();
    await tocar(botaoDaSecao(TEXTOS.deixarSemCartaz));
    expect(aoEscolher).toHaveBeenLastCalledWith(null);
    expect(secao()).toHaveTextContent(TEXTOS.semCartaz);
    expect(document.activeElement).toBe(screen.getByLabelText(TEXTOS.escolherCartaz));
    expect(enviarFalso).not.toHaveBeenCalled();
  });
});

describe("criar (`evento: null`): só escolhe, pré-visualiza e chama `aoEscolher`", () => {
  it("escolhido: caixa em `data:`, legenda do corte e a nota de criar; «Escolher outro» (secundário) e «Deixar sem cartaz»; sem «Enviar cartaz»", async () => {
    montar({ evento: null });
    await escolher();

    expect(imagem()?.getAttribute("src")).toMatch(/^data:/);
    expect(secao()).toHaveTextContent(TEXTOS.corteDoCartaz);
    expect(secao()).toHaveTextContent(TEXTOS.cartazVaiComOEvento);
    expect(rotuloDoCampo()).toHaveTextContent(TEXTOS.escolherOutro);
    expect(rotuloDoCampo().className).toMatch(/border-contorno/);
    expect(botaoDaSecao(TEXTOS.deixarSemCartaz)).toHaveAttribute("data-variante", "discreto");
    expect(haBotaoDaSecao(TEXTOS.enviarCartaz)).toBe(false);
    expect(haBotaoDaSecao(TEXTOS.retirarCartaz)).toBe(false);
    expect(aoEscolher).toHaveBeenCalledTimes(1);
  });

  it("nunca faz pedido nenhum: escolher, escolher outro e deixar sem cartaz", async () => {
    montar({ evento: null });
    await escolher();
    await escolher(ficheiroFalso("outro.jpg"));
    await tocar(botaoDaSecao(TEXTOS.deixarSemCartaz));
    expect(enviarFalso).not.toHaveBeenCalled();
    expect(retirarFalso).not.toHaveBeenCalled();
    expect(secao()).toHaveTextContent(TEXTOS.semCartaz);
  });
});

describe("`erroInicial` (o `PUT` que falhou depois do `POST`)", () => {
  it("mostra o erro e «Enviar cartaz» com o `escolhido` que recebeu; o foco vai à linha de erro", async () => {
    montar({
      evento: eventoDeTeste(),
      escolhido: ESCOLHIDO,
      erroInicial: TEXTOS.criadoCartazFalhou,
    });
    await assentar();

    expect(linhaDeErro()).toHaveTextContent(TEXTOS.criadoCartazFalhou);
    expect(imagem()).toHaveAttribute("src", ESCOLHIDO.previsualizacao);
    const div = linhaDeErro()?.parentElement;
    expect(div).toHaveAttribute("tabindex", "-1");
    expect(document.activeElement).toBe(div);

    await tocar(botaoDaSecao(TEXTOS.enviarCartaz));
    expect(enviarFalso).toHaveBeenCalledWith(7, ESCOLHIDO.imagem, comSinal);
  });

  it("a linha de erro é a primeira a seguir ao <h3>, com role=status no <p> (não alert)", () => {
    montar({
      evento: eventoDeTeste(),
      escolhido: ESCOLHIDO,
      erroInicial: TEXTOS.criadoCartazFalhou,
    });
    const h3 = within(secao()).getByRole("heading", { level: 3 });
    const div = h3.nextElementSibling;
    expect(div).toHaveAttribute("tabindex", "-1");
    const p = div?.querySelector("p");
    expect(p).toHaveAttribute("role", "status");
    expect(p).toHaveClass("text-corpo", "text-erro");
    expect(within(secao()).queryByRole("alert")).toBeNull();
  });
});

// --- Enviar (6.2, 6.3, 6.4) -----------------------------------------------------

describe("enviar", () => {
  it("`enviarCartaz` com o resultado do `reduzir()` e um sinal (prazo)", async () => {
    montar({ evento: eventoDeTeste() });
    await escolher();
    await tocar(botaoDaSecao(TEXTOS.enviarCartaz));
    expect(enviarFalso).toHaveBeenCalledTimes(1);
    expect(enviarFalso).toHaveBeenCalledWith(7, REDUZIDA, comSinal);
  });

  it("o prazo é de 30 s (um envio por dados móveis), não os 10 s das leituras", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    let sinal: AbortSignal | undefined;
    enviarFalso.mockImplementation((_id, _b, opcoes) => {
      sinal = opcoes?.sinal;
      return new Promise(() => undefined);
    });
    montar({ evento: eventoDeTeste(), escolhido: ESCOLHIDO });
    await tocar(botaoDaSecao(TEXTOS.enviarCartaz));
    await avancar(29_000);
    expect(sinal?.aborted).toBe(false);
    await avancar(1_000);
    expect(sinal?.aborted).toBe(true);
  });

  it("a enviar: «A enviar…» com aria-busy; «Escolher outro» e «Deixar sem cartaz» inertes; um segundo toque não faz um segundo pedido", async () => {
    const pedido = pendente<EventoGestao>();
    enviarFalso.mockReturnValue(pedido.promessa);
    montar({ evento: eventoDeTeste() });
    await escolher();

    const enviar = botaoDaSecao(TEXTOS.enviarCartaz);
    await tocarDuasVezes(enviar);

    expect(enviarFalso).toHaveBeenCalledTimes(1);
    expect(enviar).toHaveTextContent(TEXTOS.aEnviarCartaz);
    expect(enviar).toHaveAttribute("aria-busy", "true");
    expect(inerte(enviar)).toBe(true);
    expect(inerte(campo())).toBe(true);
    expect(inerte(botaoDaSecao(TEXTOS.deixarSemCartaz))).toBe(true);

    await tocar(botaoDaSecao(TEXTOS.deixarSemCartaz));
    expect(aoEscolher).toHaveBeenCalledTimes(1);

    pedido.resolver(eventoDeTeste({ imagem: NOME_NOVO }));
    await assentar();
    expect(enviarFalso).toHaveBeenCalledTimes(1);
  });

  it("dois toques no mesmo tique: um pedido só (o guarda vive num `ref`, não só no estado)", async () => {
    enviarFalso.mockReturnValue(new Promise(() => undefined));
    montar({ evento: eventoDeTeste(), escolhido: ESCOLHIDO });
    await tocarDuasVezesNoMesmoTique(botaoDaSecao(TEXTOS.enviarCartaz));
    expect(enviarFalso).toHaveBeenCalledTimes(1);
  });

  it("sucesso sem cartaz antes: «Com cartaz» com a imagem nova, aoMudar(«enviado»), escolhido largado, linha de sucesso, foco em «Trocar cartaz»", async () => {
    montar({ evento: eventoDeTeste() });
    await escolher();
    await tocar(botaoDaSecao(TEXTOS.enviarCartaz));

    expect(aoMudar).toHaveBeenCalledWith(eventoDeTeste({ imagem: NOME_NOVO }), "enviado");
    expect(aoEscolher).toHaveBeenLastCalledWith(null);
    expect(imagem()).toHaveAttribute("src", `/media/${NOME_NOVO}`);
    const sucesso = linhaDeSucesso();
    expect(sucesso).toHaveTextContent(TEXTOS.cartazEnviado);
    expect(sucesso).toHaveAttribute("role", "status");
    expect(sucesso).toHaveClass("text-nota");
    expect(document.activeElement).toBe(screen.getByLabelText(TEXTOS.trocarCartaz));
    // Por baixo dos botões (6.4).
    const retirar = botaoDaSecao(TEXTOS.retirarCartaz);
    expect(
      retirar.compareDocumentPosition(sucesso as Node) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("sucesso com cartaz antes: aoMudar(«trocado») e «Cartaz trocado…»", async () => {
    montar({ evento: eventoDeTeste({ imagem: NOME_ATUAL }) });
    await escolher();
    await tocar(botaoDaSecao(TEXTOS.enviarCartaz));
    expect(aoMudar).toHaveBeenCalledWith(expect.objectContaining({ imagem: NOME_NOVO }), "trocado");
    expect(linhaDeSucesso()).toHaveTextContent(TEXTOS.cartazTrocado);
  });

  it("num rascunho ou no arquivo (`noSite` falso): a forma curta, sem a frase do minuto", async () => {
    montar({ evento: eventoDeTeste({ publicado: false }), noSite: false });
    await escolher();
    await tocar(botaoDaSecao(TEXTOS.enviarCartaz));
    expect(linhaDeSucesso()?.textContent).toBe(TEXTOS.cartazEnviadoCurto);
  });

  it("a linha de sucesso sai na ação seguinte da secção (escolher)", async () => {
    montar({ evento: eventoDeTeste() });
    await escolher();
    await tocar(botaoDaSecao(TEXTOS.enviarCartaz));
    expect(linhaDeSucesso()).not.toBeNull();
    await escolher(ficheiroFalso("outro.jpg"));
    expect(linhaDeSucesso()).toBeNull();
  });
});

describe("os erros do `PUT` (6.3): a frase do ecrã, nunca a `mensagem` do backend", () => {
  const DESCARTAM = [
    ["400 imagem_invalida", erroDe(400, "imagem_invalida"), TEXTOS.cartazInvalido],
    [
      "400 imagem_demasiado_grande",
      erroDe(400, "imagem_demasiado_grande"),
      TEXTOS.cartazPixeisAMais,
    ],
    [
      "413 ficheiro_grande_demais",
      erroDe(413, "ficheiro_grande_demais"),
      TEXTOS.cartazGrandeDemais,
    ],
    [
      "413 corpo_demasiado_grande",
      erroDe(413, "corpo_demasiado_grande"),
      TEXTOS.cartazGrandeDemais,
    ],
  ] as const;

  it.each(DESCARTAM)(
    "%s: a frase, o escolhido descarta-se, o campo reposto, foco no campo",
    async (_n, erro, frase) => {
      enviarFalso.mockRejectedValue(erro);
      montar({ evento: eventoDeTeste({ imagem: NOME_ATUAL }) });
      await escolher();
      await tocar(botaoDaSecao(TEXTOS.enviarCartaz));

      expect(linhaDeErro()).toHaveTextContent(frase);
      expect(secao()).not.toHaveTextContent(MENSAGEM_DO_BACKEND);
      expect(aoEscolher).toHaveBeenLastCalledWith(null);
      expect(haBotaoDaSecao(TEXTOS.enviarCartaz)).toBe(false);
      expect(imagem()).toHaveAttribute("src", `/media/${NOME_ATUAL}`);
      expect(campo().value).toBe("");
      expect(campo()).toHaveAttribute("aria-invalid", "true");
      expect(document.activeElement).toBe(campo());
      expect(aoMudar).not.toHaveBeenCalled();
    },
  );

  const MANTEM = [
    ["409 cartaz_mudou", erroDe(409, "cartaz_mudou"), TEXTOS.cartazMudou],
    ["sem resposta", erroSemResposta(), TEXTOS.cartazSemResposta],
    ["500 cartaz_nao_guardado", erroDe(500, "cartaz_nao_guardado"), TEXTOS.cartazServidor],
    ["502", erroDe(502), TEXTOS.cartazServidor],
    ["403", erroDe(403, "pedido_sem_cabecalho"), TEXTOS.cartazServidor],
    ["código desconhecido", erroDe(400, "outra_coisa"), TEXTOS.cartazServidor],
    [
      "corpo ilegível",
      new ErroDaApi("ilegível", { estado: 200, codigo: null }),
      TEXTOS.cartazServidor,
    ],
    ["411", erroDe(411, "tamanho_do_pedido_em_falta"), TEXTOS.cartazNaoEnviado],
    ["422 dados_invalidos", erroDe(422, "dados_invalidos"), TEXTOS.cartazNaoEnviado],
  ] as const;

  it.each(MANTEM)(
    "%s: a frase, o escolhido fica, foco em «Enviar cartaz»",
    async (_n, erro, frase) => {
      enviarFalso.mockRejectedValue(erro);
      montar({ evento: eventoDeTeste() });
      await escolher();
      const antes = aoEscolher.mock.calls.length;
      await tocar(botaoDaSecao(TEXTOS.enviarCartaz));

      expect(linhaDeErro()).toHaveTextContent(frase);
      expect(secao()).not.toHaveTextContent(MENSAGEM_DO_BACKEND);
      expect(aoEscolher.mock.calls.length).toBe(antes);
      expect(imagem()?.getAttribute("src")).toMatch(/^data:/);
      const enviar = botaoDaSecao(TEXTOS.enviarCartaz);
      expect(inerte(enviar)).toBe(false);
      expect(document.activeElement).toBe(enviar);
      expect(aoMudar).not.toHaveBeenCalled();
      expect(aoPerderSessao).not.toHaveBeenCalled();
    },
  );

  it("um erro que não é da API: a frase do servidor, nunca a mensagem do erro", async () => {
    enviarFalso.mockRejectedValue(new Error(MENSAGEM_DO_BACKEND));
    montar({ evento: eventoDeTeste() });
    await escolher();
    await tocar(botaoDaSecao(TEXTOS.enviarCartaz));
    expect(linhaDeErro()).toHaveTextContent(TEXTOS.cartazServidor);
    expect(secao()).not.toHaveTextContent(MENSAGEM_DO_BACKEND);
  });

  it("409: pede à lista para recarregar e o «Manter o atual» passa a referir-se ao cartaz que ela trouxe", async () => {
    enviarFalso.mockRejectedValue(erroDe(409, "cartaz_mudou"));
    recarregado = eventoDeTeste({ imagem: NOME_DE_OUTRO_APARELHO });
    montar({ evento: eventoDeTeste() });
    await escolher();
    await tocar(botaoDaSecao(TEXTOS.enviarCartaz));

    expect(aoDesatualizar).toHaveBeenCalledWith("cartaz-mudou");
    expect(haBotaoDaSecao(TEXTOS.manterOAtual)).toBe(true);
    await tocar(botaoDaSecao(TEXTOS.manterOAtual));
    expect(imagem()).toHaveAttribute("src", `/media/${NOME_DE_OUTRO_APARELHO}`);
  });

  it("404 evento_inexistente: avisa quem a usa (que fecha a folha e recarrega) e não escreve nada", async () => {
    enviarFalso.mockRejectedValue(erroDe(404, "evento_inexistente"));
    montar({ evento: eventoDeTeste() });
    await escolher();
    await tocar(botaoDaSecao(TEXTOS.enviarCartaz));
    expect(aoDesatualizar).toHaveBeenCalledWith("evento-inexistente");
    expect(linhaDeErro()).toBeNull();
    expect(secao()).not.toHaveTextContent(MENSAGEM_DO_BACKEND);
  });

  it("401: `aoPerderSessao` e mais nada", async () => {
    enviarFalso.mockRejectedValue(erroDe(401, "sessao_em_falta"));
    montar({ evento: eventoDeTeste() });
    await escolher();
    await tocar(botaoDaSecao(TEXTOS.enviarCartaz));
    expect(aoPerderSessao).toHaveBeenCalledTimes(1);
    expect(linhaDeErro()).toBeNull();
    expect(aoMudar).not.toHaveBeenCalled();
    expect(aoDesatualizar).not.toHaveBeenCalled();
    expect(secao()).not.toHaveTextContent(MENSAGEM_DO_BACKEND);
  });

  it("o erro limpa-se ao escolher outro ficheiro", async () => {
    enviarFalso.mockRejectedValueOnce(erroSemResposta());
    montar({ evento: eventoDeTeste() });
    await escolher();
    await tocar(botaoDaSecao(TEXTOS.enviarCartaz));
    expect(linhaDeErro()).not.toBeNull();
    await escolher(ficheiroFalso("outro.jpg"));
    expect(linhaDeErro()).toBeNull();
  });

  it("sem resposta, tocar outra vez envia outra vez (repetir é seguro) e o sucesso limpa o erro", async () => {
    enviarFalso.mockRejectedValueOnce(erroSemResposta());
    montar({ evento: eventoDeTeste() });
    await escolher();
    await tocar(botaoDaSecao(TEXTOS.enviarCartaz));
    await tocar(botaoDaSecao(TEXTOS.enviarCartaz));
    expect(enviarFalso).toHaveBeenCalledTimes(2);
    expect(linhaDeErro()).toBeNull();
    expect(linhaDeSucesso()).toHaveTextContent(TEXTOS.cartazEnviado);
  });
});

// --- Retirar (6.6, 7) -------------------------------------------------------------

describe("retirar", () => {
  async function abrirRetirar(): Promise<void> {
    await tocar(botaoDaSecao(TEXTOS.retirarCartaz));
  }

  it("abre a folha «Tem a certeza?» com as duas linhas, «Retirar cartaz» (perigo) e «Cancelar»; o foco começa em «Cancelar»; sem pedido", async () => {
    montar({ evento: eventoDeTeste({ imagem: NOME_ATUAL }) });
    await abrirRetirar();

    const f = folhaDeRetirar();
    expect(f).toHaveTextContent(TEXTOS.vaisRetirar("Noite de fado"));
    expect(f).toHaveTextContent(TEXTOS.retirarAviso);
    const confirmar = within(f).getByRole("button", { name: TEXTOS.retirarCartaz });
    expect(confirmar).toHaveAttribute("data-variante", "perigo");
    const cancelar = within(f).getByRole("button", { name: TEXTOS.cancelar });
    expect(document.activeElement).toBe(cancelar);
    expect(f.querySelector('[data-variante="dourado"]')).toBeNull();
    expect(retirarFalso).not.toHaveBeenCalled();
  });

  it("«Cancelar» fecha sem pedido e devolve o foco a «Retirar cartaz» da secção", async () => {
    montar({ evento: eventoDeTeste({ imagem: NOME_ATUAL }) });
    await abrirRetirar();
    await tocar(within(folhaDeRetirar()).getByRole("button", { name: TEXTOS.cancelar }));
    expect(haFolhaDeRetirar()).toBe(false);
    expect(retirarFalso).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(botaoDaSecao(TEXTOS.retirarCartaz));
  });

  it("o `Esc` na folha de retirar fecha-a sem pedido e não chega à folha de baixo", async () => {
    const aoCancelarDeBaixo = vi.fn();
    render(
      <dialog onCancel={aoCancelarDeBaixo} open>
        <Banco evento={eventoDeTeste({ imagem: NOME_ATUAL })} />
      </dialog>,
    );
    await abrirRetirar();
    await act(async () => {
      fireEvent(folhaDeRetirar(), new Event("cancel", { cancelable: true }));
      await Promise.resolve();
    });
    await assentar();
    expect(haFolhaDeRetirar()).toBe(false);
    expect(aoCancelarDeBaixo).not.toHaveBeenCalled();
    expect(retirarFalso).not.toHaveBeenCalled();
  });

  it("confirmar: `retirarCartaz` (um, com sinal); sucesso fecha a folha, «Sem cartaz», aoMudar(«retirado»), linha de sucesso, foco em «Escolher cartaz»", async () => {
    montar({ evento: eventoDeTeste({ imagem: NOME_ATUAL }) });
    await abrirRetirar();
    await tocar(within(folhaDeRetirar()).getByRole("button", { name: TEXTOS.retirarCartaz }));

    expect(retirarFalso).toHaveBeenCalledTimes(1);
    expect(retirarFalso).toHaveBeenCalledWith(7, comSinal);
    expect(haFolhaDeRetirar()).toBe(false);
    expect(aoMudar).toHaveBeenCalledWith(expect.objectContaining({ imagem: null }), "retirado");
    expect(secao()).toHaveTextContent(TEXTOS.semCartaz);
    expect(linhaDeSucesso()).toHaveTextContent(TEXTOS.cartazRetirado);
    expect(document.activeElement).toBe(screen.getByLabelText(TEXTOS.escolherCartaz));
  });

  it("num rascunho: «Cartaz retirado.» (forma curta)", async () => {
    montar({ evento: eventoDeTeste({ imagem: NOME_ATUAL, publicado: false }), noSite: false });
    await abrirRetirar();
    await tocar(within(folhaDeRetirar()).getByRole("button", { name: TEXTOS.retirarCartaz }));
    expect(linhaDeSucesso()?.textContent).toBe(TEXTOS.cartazRetiradoCurto);
  });

  it("a retirar: «A retirar…», «Cancelar» inerte, o `Esc` não fecha, e um segundo toque não faz pedido", async () => {
    const pedido = pendente<EventoGestao>();
    retirarFalso.mockReturnValue(pedido.promessa);
    montar({ evento: eventoDeTeste({ imagem: NOME_ATUAL }) });
    await abrirRetirar();
    const confirmar = within(folhaDeRetirar()).getByRole("button", { name: TEXTOS.retirarCartaz });
    await tocarDuasVezes(confirmar);

    expect(retirarFalso).toHaveBeenCalledTimes(1);
    expect(confirmar).toHaveTextContent(TEXTOS.aRetirarCartaz);
    expect(inerte(within(folhaDeRetirar()).getByRole("button", { name: TEXTOS.cancelar }))).toBe(
      true,
    );
    await act(async () => {
      fireEvent(folhaDeRetirar(), new Event("cancel", { cancelable: true }));
      await Promise.resolve();
    });
    expect(haFolhaDeRetirar()).toBe(true);

    pedido.resolver(eventoDeTeste({ imagem: null }));
    await assentar();
    expect(haFolhaDeRetirar()).toBe(false);
  });

  it("confirmar duas vezes no mesmo tique: um `DELETE` só", async () => {
    retirarFalso.mockReturnValue(new Promise(() => undefined));
    montar({ evento: eventoDeTeste({ imagem: NOME_ATUAL }) });
    await abrirRetirar();
    await tocarDuasVezesNoMesmoTique(
      within(folhaDeRetirar()).getByRole("button", { name: TEXTOS.retirarCartaz }),
    );
    expect(retirarFalso).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["sem resposta", erroSemResposta(), TEXTOS.retirarSemResposta],
    ["500", erroDe(500), TEXTOS.retirarServidor],
    ["403", erroDe(403), TEXTOS.retirarServidor],
  ] as const)(
    "%s: a frase dentro da folha de retirar, que fica aberta; nunca a mensagem do backend",
    async (_n, erro, frase) => {
      retirarFalso.mockRejectedValue(erro);
      montar({ evento: eventoDeTeste({ imagem: NOME_ATUAL }) });
      await abrirRetirar();
      await tocar(within(folhaDeRetirar()).getByRole("button", { name: TEXTOS.retirarCartaz }));

      const f = folhaDeRetirar();
      const linha = within(f).getByRole("status");
      expect(linha).toHaveTextContent(frase);
      expect(linha).toHaveClass("text-corpo", "text-erro");
      expect(f).not.toHaveTextContent(MENSAGEM_DO_BACKEND);
      // Por cima dos botões.
      const confirmar = within(f).getByRole("button", { name: TEXTOS.retirarCartaz });
      expect(
        linha.compareDocumentPosition(confirmar) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      expect(aoMudar).not.toHaveBeenCalled();
    },
  );

  it("409 cartaz_mudou: a folha de retirar fecha, a lista recarrega, a secção mostra o que ela trouxe com a frase do 409; foco em «Retirar cartaz»", async () => {
    retirarFalso.mockRejectedValue(erroDe(409, "cartaz_mudou"));
    recarregado = eventoDeTeste({ imagem: NOME_DE_OUTRO_APARELHO });
    montar({ evento: eventoDeTeste({ imagem: NOME_ATUAL }) });
    await abrirRetirar();
    await tocar(within(folhaDeRetirar()).getByRole("button", { name: TEXTOS.retirarCartaz }));

    expect(haFolhaDeRetirar()).toBe(false);
    expect(aoDesatualizar).toHaveBeenCalledWith("cartaz-mudou");
    expect(imagem()).toHaveAttribute("src", `/media/${NOME_DE_OUTRO_APARELHO}`);
    expect(linhaDeErro()).toHaveTextContent(TEXTOS.cartazMudou);
    expect(document.activeElement).toBe(botaoDaSecao(TEXTOS.retirarCartaz));
  });

  it("404: a folha de retirar fecha e quem a usa é avisado", async () => {
    retirarFalso.mockRejectedValue(erroDe(404, "evento_inexistente"));
    montar({ evento: eventoDeTeste({ imagem: NOME_ATUAL }) });
    await abrirRetirar();
    await tocar(within(folhaDeRetirar()).getByRole("button", { name: TEXTOS.retirarCartaz }));
    expect(haFolhaDeRetirar()).toBe(false);
    expect(aoDesatualizar).toHaveBeenCalledWith("evento-inexistente");
  });

  it("401: `aoPerderSessao` e mais nada", async () => {
    retirarFalso.mockRejectedValue(erroDe(401, "sessao_em_falta"));
    montar({ evento: eventoDeTeste({ imagem: NOME_ATUAL }) });
    await abrirRetirar();
    await tocar(within(folhaDeRetirar()).getByRole("button", { name: TEXTOS.retirarCartaz }));
    expect(aoPerderSessao).toHaveBeenCalledTimes(1);
    expect(aoMudar).not.toHaveBeenCalled();
    expect(aoDesatualizar).not.toHaveBeenCalled();
    expect(document.body).not.toHaveTextContent(MENSAGEM_DO_BACKEND);
  });

  it("depois de trocar ou retirar com sucesso, a falha de mostrar a imagem antiga não passa para a nova", async () => {
    montar({ evento: eventoDeTeste({ imagem: NOME_ATUAL }) });
    const img = imagem();
    if (img === null) throw new Error("sem imagem");
    await act(async () => {
      fireEvent.error(img);
      await Promise.resolve();
    });
    expect(secao()).toHaveTextContent(TEXTOS.cartazNaoSeMostra);
    await escolher();
    await tocar(botaoDaSecao(TEXTOS.enviarCartaz));
    expect(imagem()).toHaveAttribute("src", `/media/${NOME_NOVO}`);
    expect(secao()).not.toHaveTextContent(TEXTOS.cartazNaoSeMostra);
  });
});

describe("nenhum dourado (R-03 D1)", () => {
  it("em nenhum estado da secção", async () => {
    montar({ evento: eventoDeTeste({ imagem: NOME_ATUAL }) });
    expect(secao().querySelector('[data-variante="dourado"]')).toBeNull();
    expect(secao().innerHTML).not.toMatch(/dourad/);
    await escolher();
    expect(secao().innerHTML).not.toMatch(/dourad/);
  });
});

// F4-07, Task 10: o que a folha do evento precisa de saber e de pedir à secção.

describe("`aoMudarOcupacao`: a folha sabe quando a secção prepara ou envia (4, 6.2)", () => {
  function ultimas(): OcupacaoDoCartaz[] {
    return aoMudarOcupacao.mock.calls.map(([o]) => o);
  }

  it("livre → a-preparar → livre ao escolher; → a-enviar → livre ao enviar", async () => {
    montar({ evento: eventoDeTeste() });
    expect(ultimas().at(-1)).toBe("livre");
    const reducao = pendente<Awaited<ReturnType<typeof imagens.reduzir>>>();
    reduzirFalso.mockReturnValueOnce(reducao.promessa);
    await escolherSemEsperar();
    expect(ultimas().at(-1)).toBe("a-preparar");
    await act(async () => {
      reducao.resolver({ estado: "reduzida", ficheiro: REDUZIDA });
      await Promise.resolve();
    });
    for (let i = 0; i < 10 && aPreparar(); i += 1) await umaTarefa();
    await assentar();
    expect(ultimas().at(-1)).toBe("livre");

    const envio = pendente<EventoGestao>();
    enviarFalso.mockReturnValueOnce(envio.promessa);
    await tocar(botaoDaSecao(TEXTOS.enviarCartaz));
    expect(ultimas().at(-1)).toBe("a-enviar");
    await act(async () => {
      envio.resolver(eventoDeTeste({ imagem: NOME_NOVO }));
      await Promise.resolve();
    });
    await assentar();
    expect(ultimas().at(-1)).toBe("livre");
  });

  it("uma preparação que falha volta a livre", async () => {
    reduzirFalso.mockResolvedValueOnce({ estado: "nao-descodificou" });
    montar({ evento: eventoDeTeste() });
    await escolher();
    expect(ultimas().at(-1)).toBe("livre");
  });

  it("não repete a mesma ocupação a cada desenho", async () => {
    montar({ evento: eventoDeTeste() });
    await escolher();
    const antes = aoMudarOcupacao.mock.calls.length;
    await tocar(botaoDaSecao(TEXTOS.deixarSemCartaz));
    expect(aoMudarOcupacao.mock.calls.length).toBe(antes);
  });
});

describe("`pedidoDeEnvio`: guardar com um cartaz por enviar (6.5)", () => {
  function Pedinte({ evento }: { evento: EventoGestao | null }): ReactElement {
    const [pedido, setPedido] = useState(0);
    return (
      <>
        <button
          type="button"
          onClick={() => {
            setPedido((n) => n + 1);
          }}
        >
          Guardar de fora
        </button>
        <Banco evento={evento} pedidoDeEnvio={pedido} />
      </>
    );
  }

  it("com um escolhido: a frase na linha de erro e o foco em «Enviar cartaz», a cada pedido", async () => {
    render(<Pedinte evento={eventoDeTeste()} />);
    await escolher();
    await tocar(screen.getByRole("button", { name: "Guardar de fora" }));
    expect(linhaDeErro()).toHaveTextContent(TEXTOS.cartazPorEnviar);
    expect(document.activeElement).toBe(botaoDaSecao(TEXTOS.enviarCartaz));
    expect(enviarFalso).not.toHaveBeenCalled();

    screen.getByRole("button", { name: "Guardar de fora" }).focus();
    await tocar(screen.getByRole("button", { name: "Guardar de fora" }));
    expect(document.activeElement).toBe(botaoDaSecao(TEXTOS.enviarCartaz));
  });

  it("sem escolhido, ou ao criar, o pedido não mostra nada", async () => {
    render(<Pedinte evento={eventoDeTeste()} />);
    await tocar(screen.getByRole("button", { name: "Guardar de fora" }));
    expect(linhaDeErro()).toBeNull();
  });

  it("a frase limpa-se ao enviar com sucesso", async () => {
    render(<Pedinte evento={eventoDeTeste()} />);
    await escolher();
    await tocar(screen.getByRole("button", { name: "Guardar de fora" }));
    await tocar(botaoDaSecao(TEXTOS.enviarCartaz));
    expect(linhaDeErro()).toBeNull();
  });
});

// F4-07, Task 11: criar com cartaz.

describe("`erroInicialDaImagem` (o `400`/`413` do `PUT` ao criar, que descartou o escolhido)", () => {
  it("o campo fica aria-invalid e descrito pela frase; o foco vai à linha de erro (8.4)", async () => {
    montar({
      evento: eventoDeTeste(),
      erroInicial: TEXTOS.criadoCartazInvalido,
      erroInicialDaImagem: true,
    });
    await assentar();
    expect(campo()).toHaveAttribute("aria-invalid", "true");
    expect(campo().getAttribute("aria-describedby")).toBe(linhaDeErro()?.id);
    expect(document.activeElement).toBe(linhaDeErro()?.parentElement);
  });

  it("sem ele, o erro inicial não marca o campo (o escolhido ficou: a imagem está boa)", async () => {
    montar({
      evento: eventoDeTeste(),
      escolhido: ESCOLHIDO,
      erroInicial: TEXTOS.criadoCartazFalhou,
    });
    await assentar();
    expect(campo()).not.toHaveAttribute("aria-invalid");
  });
});

describe("`parado` (a folha está a guardar o evento, 8.2)", () => {
  it("ao criar, com escolhido: o campo e «Deixar sem cartaz» ficam inertes, e uma escolha não prepara nada", async () => {
    montar({ evento: null, escolhido: ESCOLHIDO, parado: true });
    expect(campo()).toHaveAttribute("aria-disabled", "true");
    expect(inerte(botaoDaSecao(TEXTOS.deixarSemCartaz))).toBe(true);
    await escolherSemEsperar();
    expect(reduzirFalso).not.toHaveBeenCalled();
  });

  it("ao editar: «Enviar cartaz» e «Retirar cartaz» inertes", () => {
    montar({ evento: eventoDeTeste(), escolhido: ESCOLHIDO, parado: true });
    expect(inerte(botaoDaSecao(TEXTOS.enviarCartaz))).toBe(true);
  });

  it("ao editar com cartaz: «Retirar cartaz» inerte", () => {
    montar({ evento: eventoDeTeste({ imagem: NOME_ATUAL }), parado: true });
    expect(inerte(botaoDaSecao(TEXTOS.retirarCartaz))).toBe(true);
  });
});
