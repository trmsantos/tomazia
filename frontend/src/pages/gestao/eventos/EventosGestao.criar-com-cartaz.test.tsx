/**
 * F4-07 (ADR 0028, «Pôr o cartaz ao criar»), `docs/ecras/F4-07.md` 8 — criar o evento com o
 * cartaz: dois pedidos (`POST /gestao/eventos`, depois `PUT /gestao/eventos/{id}/cartaz`), um
 * evento.
 *
 * Foco da revisão, ponto 5: cada teste conta os pedidos **por método e caminho** (`pedidos()`).
 * Um `POST` que passou e um `PUT` que falhou deixam o evento criado e a folha passa a editar
 * **esse** evento, com os campos como estavam e o erro do cartaz à vista; a partir daí guardar é
 * `PATCH`, nunca um segundo `POST`. Um duplo toque faz um `POST` só. O `POST` sem resposta nunca
 * reenvia e não envia o cartaz.
 *
 * Correção ao brief (F4-07.md 13.11): `400`/`413` **descartam** o escolhido (o servidor já disse
 * que aquela imagem não serve), por isso o caso «pré-visualização + Enviar cartaz depois de criar»
 * prova-se com um `5xx` e com a falta de resposta, e o `400` prova o descarte.
 *
 * **Deixa passar:** o seletor do sistema e o `<dialog>` a sério (e2e, Task 12).
 */
import { act, fireEvent, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import * as api from "../../../lib/api/gestao-eventos";
import * as imagens from "../../../lib/imagens/reduzir";
import { erroDe, erroSemResposta, inerte } from "../../../testes/comum-gestao";
import {
  eventoDeTeste,
  eventosDeGestaoDeTeste,
  type EventoGestao,
  type RespostaEventosGestao,
} from "../../../testes/gestao";
import {
  abrirEventos,
  alterarFalso,
  assentar,
  aviso,
  criarFalso,
  eliminarFalso,
  folha,
  haFolha,
  obterFalso,
  pendente,
  preencher,
  prepararApi,
  secao,
  tocar,
} from "../../../testes/eventos-gestao";
import { TEXTOS } from "./textos";

vi.mock("../../../lib/api/gestao-eventos", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../../lib/api/gestao-eventos")>()),
  obterEventosGestao: vi.fn(),
  criarEvento: vi.fn(),
  alterarEvento: vi.fn(),
  eliminarEvento: vi.fn(),
  duplicarEvento: vi.fn(),
  enviarCartaz: vi.fn(),
  retirarCartaz: vi.fn(),
}));
vi.mock("../../../lib/imagens/reduzir", () => ({ reduzir: vi.fn() }));

const enviarFalso = vi.mocked(api.enviarCartaz);
const retirarFalso = vi.mocked(api.retirarCartaz);
const reduzirFalso = vi.mocked(imagens.reduzir);

const REDUZIDA = new Blob(["reduzida"], { type: "image/jpeg" });
const NOME_NOVO = `cartaz-${"b".repeat(32)}.webp`;
const ID_NOVO = 50;

function criado(parcial: Partial<EventoGestao> = {}): EventoGestao {
  return eventoDeTeste({
    id: ID_NOVO,
    titulo: "Fado novo",
    descricao: "Com guitarra.",
    inicio: "2026-11-20T22:00:00Z",
    ...parcial,
  });
}

/** A lista que o servidor devolve depois do `POST`: o evento novo na parte certa. */
function listaComONovo(evento: EventoGestao): RespostaEventosGestao {
  const l = eventosDeGestaoDeTeste();
  if (evento.publicado) l.proximos.push(evento);
  else l.rascunhos.unshift(evento);
  return l;
}

/** O `GET` devolve a lista de antes até ao `POST`, e depois a lista com o evento (como está agora). */
let noServidor: EventoGestao | null = null;

beforeEach(() => {
  prepararApi();
  noServidor = null;
  enviarFalso.mockReset();
  retirarFalso.mockReset();
  reduzirFalso.mockReset();
  reduzirFalso.mockResolvedValue({ estado: "reduzida", ficheiro: REDUZIDA });
  obterFalso.mockImplementation(() =>
    Promise.resolve(noServidor === null ? eventosDeGestaoDeTeste() : listaComONovo(noServidor)),
  );
  criarFalso.mockImplementation((novo) => {
    noServidor = criado({ publicado: novo.publicado });
    return Promise.resolve(noServidor);
  });
  enviarFalso.mockImplementation((id) => {
    if (noServidor === null || noServidor.id !== id) throw new Error(`PUT para ${String(id)}`);
    noServidor = { ...noServidor, imagem: NOME_NOVO };
    return Promise.resolve(noServidor);
  });
  alterarFalso.mockImplementation((id, corpo) =>
    Promise.resolve({ ...(noServidor ?? criado()), id, ...corpo } as EventoGestao),
  );
});

// --- Os pedidos, por método e caminho ------------------------------------------------

type Contagem = Record<string, number>;

/** Todos os pedidos feitos à API de gestão de eventos, como `MÉTODO caminho` → quantas vezes. */
function pedidos(): Contagem {
  const c: Contagem = {};
  const somar = (chave: string): void => {
    c[chave] = (c[chave] ?? 0) + 1;
  };
  criarFalso.mock.calls.forEach(() => {
    somar("POST /gestao/eventos");
  });
  for (const [id] of enviarFalso.mock.calls) somar(`PUT /gestao/eventos/${String(id)}/cartaz`);
  for (const [id] of retirarFalso.mock.calls) somar(`DELETE /gestao/eventos/${String(id)}/cartaz`);
  for (const [id] of alterarFalso.mock.calls) somar(`PATCH /gestao/eventos/${String(id)}`);
  for (const [id] of eliminarFalso.mock.calls) somar(`DELETE /gestao/eventos/${String(id)}`);
  return c;
}

const POST = "POST /gestao/eventos";
const PUT = `PUT /gestao/eventos/${String(ID_NOVO)}/cartaz`;

// --- O DOM -------------------------------------------------------------------

function secaoDoCartaz(): HTMLElement {
  return within(folha()).getByRole("region", { name: TEXTOS.cartazTitulo });
}
function campoDoCartaz(): HTMLInputElement {
  const c = secaoDoCartaz().querySelector<HTMLInputElement>('input[type="file"]');
  if (c === null) throw new Error("sem campo de ficheiro");
  return c;
}
function imagemDaSecao(): HTMLImageElement | null {
  return secaoDoCartaz().querySelector("img");
}
function erroDaSecao(): HTMLElement | null {
  return secaoDoCartaz().querySelector<HTMLElement>(".text-erro");
}
function haBotaoNaSecao(nome: string): boolean {
  return within(secaoDoCartaz()).queryByRole("button", { name: nome }) !== null;
}
function aPreparar(): boolean {
  return within(secaoDoCartaz()).queryByText(TEXTOS.aPrepararCartaz) !== null;
}
function botaoDaFolha(nome: string | RegExp): HTMLElement {
  return within(folha()).getByRole("button", { name: nome });
}
function linhaDaPergunta(): string | null {
  if (!haFolha(TEXTOS.saidaTitulo)) return null;
  return folha(TEXTOS.saidaTitulo).querySelector("p")?.textContent ?? null;
}

async function umaTarefa(): Promise<void> {
  await act(async () => {
    await new Promise<void>((resolver) => {
      setImmediate(resolver);
    });
  });
}

async function escolher(): Promise<void> {
  const ficheiro = new File([Uint8Array.from([1, 2, 3])], "cartaz.jpg", { type: "image/jpeg" });
  await act(async () => {
    fireEvent.change(campoDoCartaz(), { target: { files: [ficheiro] } });
    await Promise.resolve();
  });
  await assentar();
  for (let i = 0; i < 10 && aPreparar(); i += 1) await umaTarefa();
  await assentar();
}

async function abrirCriar(): Promise<void> {
  await tocar(screen.getByRole("button", { name: TEXTOS.novoEvento }));
}

/** Abre «Novo evento», escreve os campos e escolhe um cartaz. */
async function criarComCartaz(): Promise<void> {
  await abrirEventos();
  await abrirCriar();
  preencher({ titulo: "Fado novo", descricao: "Com guitarra.", data: "2026-11-20", hora: "22:00" });
  await escolher();
}

function camposComoEstavam(): void {
  const f = within(folha(TEXTOS.tituloEditar));
  expect(f.getByLabelText(TEXTOS.etiquetaTitulo)).toHaveValue("Fado novo");
  expect(f.getByLabelText(TEXTOS.etiquetaDescricao)).toHaveValue("Com guitarra.");
  expect(f.getByLabelText(TEXTOS.etiquetaData)).toHaveValue("2026-11-20");
  expect(f.getByLabelText(TEXTOS.etiquetaHora)).toHaveValue("22:00");
}

// --- Antes de guardar (8.1) --------------------------------------------------

describe("a secção na folha de criar (8.1)", () => {
  it("está lá, sem «Enviar cartaz»; escolhido, mostra o corte e a nota de que vai com o evento; nenhum pedido", async () => {
    await abrirEventos();
    await abrirCriar();
    expect(secaoDoCartaz()).toHaveTextContent(TEXTOS.semCartaz);

    await escolher();

    expect(imagemDaSecao()?.getAttribute("src")).toMatch(/^data:/);
    expect(secaoDoCartaz()).toHaveTextContent(TEXTOS.cartazVaiComOEvento);
    expect(haBotaoNaSecao(TEXTOS.enviarCartaz)).toBe(false);
    expect(haBotaoNaSecao(TEXTOS.deixarSemCartaz)).toBe(true);
    expect(within(folha()).getByText(TEXTOS.temCartaz)).toBeInTheDocument();
    expect(pedidos()).toEqual({});
  });

  it("«Deixar sem cartaz» volta a Sem cartaz e criar não leva cartaz: um POST, nenhum PUT", async () => {
    await criarComCartaz();
    await tocar(within(secaoDoCartaz()).getByRole("button", { name: TEXTOS.deixarSemCartaz }));
    await tocar(botaoDaFolha(TEXTOS.publicar));
    expect(pedidos()).toEqual({ [POST]: 1 });
  });

  it("criar sem cartaz é o da F4-03: um POST, nenhum PUT", async () => {
    await abrirEventos();
    await abrirCriar();
    preencher({ titulo: "Fado novo", data: "2026-11-20", hora: "22:00" });
    await tocar(botaoDaFolha(TEXTOS.publicar));
    expect(pedidos()).toEqual({ [POST]: 1 });
    expect(haFolha(TEXTOS.tituloCriar)).toBe(false);
  });
});

// --- Os dois correm bem (8.3) ------------------------------------------------

describe("os dois correm bem (8.3)", () => {
  it.each([
    ["«Publicar»", TEXTOS.publicar],
    ["«Guardar rascunho»", TEXTOS.guardarRascunho],
  ] as const)(
    "%s: um POST, um PUT para o id devolvido com o Blob reduzido; a folha fecha; a lista tem o cartaz",
    async (_c, nome) => {
      await criarComCartaz();
      await tocar(botaoDaFolha(nome));

      expect(pedidos()).toEqual({ [POST]: 1, [PUT]: 1 });
      expect(enviarFalso).toHaveBeenCalledWith(
        ID_NOVO,
        REDUZIDA,
        expect.objectContaining({ sinal: expect.any(AbortSignal) as unknown }),
      );
      expect(haFolha(TEXTOS.tituloCriar)).toBe(false);
      expect(haFolha(TEXTOS.tituloEditar)).toBe(false);
      // O aviso de hoje, sem frase sobre o cartaz.
      expect(aviso()).not.toBeNull();
      expect(aviso()?.textContent).not.toMatch(/cartaz/i);

      await tocar(screen.getByRole("button", { name: "Fado novo" }));
      expect(imagemDaSecao()?.getAttribute("src")).toBe(`/media/${NOME_NOVO}`);
    },
  );
});

// --- A guardar (8.2) ---------------------------------------------------------

describe("a guardar (8.2): do POST até ao fim do PUT", () => {
  it("«A guardar…», o outro botão, «Cancelar» e os controlos da secção inertes; Esc não fecha", async () => {
    const envio = pendente<EventoGestao>();
    enviarFalso.mockImplementationOnce(() => {
      noServidor = { ...noServidor!, imagem: NOME_NOVO };
      return envio.promessa;
    });
    await criarComCartaz();
    await tocar(botaoDaFolha(TEXTOS.publicar));

    // O POST já respondeu; o PUT está no ar: a folha ainda é a de criar, a guardar.
    expect(pedidos()).toEqual({ [POST]: 1, [PUT]: 1 });
    expect(botaoDaFolha(TEXTOS.aGuardar)).toHaveAttribute("aria-busy", "true");
    expect(inerte(botaoDaFolha(TEXTOS.guardarRascunho))).toBe(true);
    expect(inerte(botaoDaFolha(TEXTOS.cancelar))).toBe(true);
    expect(campoDoCartaz()).toHaveAttribute("aria-disabled", "true");
    expect(
      inerte(within(secaoDoCartaz()).getByRole("button", { name: TEXTOS.deixarSemCartaz })),
    ).toBe(true);
    fireEvent(folha(), new Event("cancel", { cancelable: true }));
    await assentar();
    expect(haFolha(TEXTOS.tituloCriar)).toBe(true);
    expect(linhaDaPergunta()).toBeNull();

    await act(async () => {
      envio.resolver(noServidor!);
      await Promise.resolve();
    });
    await assentar();
    expect(haFolha(TEXTOS.tituloCriar)).toBe(false);
    expect(pedidos()).toEqual({ [POST]: 1, [PUT]: 1 });
  });

  it("duplo toque em «Publicar» no mesmo tique: um POST só, um PUT só", async () => {
    const resposta = pendente<EventoGestao>();
    criarFalso.mockImplementationOnce(() => {
      noServidor = criado();
      return resposta.promessa;
    });
    await criarComCartaz();

    act(() => {
      fireEvent.click(botaoDaFolha(TEXTOS.publicar));
      fireEvent.click(botaoDaFolha(TEXTOS.publicar));
    });
    await assentar();
    await act(async () => {
      resposta.resolver(noServidor!);
      await Promise.resolve();
    });
    await assentar();

    expect(pedidos()).toEqual({ [POST]: 1, [PUT]: 1 });
  });
});

// --- O POST passou e o PUT falhou (8.4) --------------------------------------

describe("o POST passou e o PUT falhou (8.4): a folha passa a editar esse evento", () => {
  it.each([
    ["5xx", erroDe(500, "cartaz_nao_guardado"), TEXTOS.criadoCartazFalhou],
    ["409", erroDe(409, "cartaz_mudou"), TEXTOS.criadoCartazFalhou],
    ["sem resposta", erroSemResposta(), TEXTOS.criadoCartazSemResposta],
  ] as const)(
    "%s: «Editar evento», os campos, a pré-visualização, o erro com foco, «Enviar cartaz»; o escolhido fica",
    async (_c, erro, frase) => {
      enviarFalso.mockRejectedValueOnce(erro);
      await criarComCartaz();
      await tocar(botaoDaFolha(TEXTOS.publicar));

      expect(pedidos()).toEqual({ [POST]: 1, [PUT]: 1 });
      expect(haFolha(TEXTOS.tituloCriar)).toBe(false);
      expect(haFolha(TEXTOS.tituloEditar)).toBe(true);
      camposComoEstavam();
      expect(imagemDaSecao()?.getAttribute("src")).toMatch(/^data:/);
      expect(erroDaSecao()?.textContent).toBe(frase);
      expect(haBotaoNaSecao(TEXTOS.enviarCartaz)).toBe(true);
      // Foco na linha de erro (o `div`), não em «Enviar cartaz» (8.4).
      expect(document.activeElement).toBe(erroDaSecao()?.parentElement);
      // Os botões de editar: publicou, só «Guardar alterações»; e «Eliminar evento».
      expect(within(folha()).queryByRole("button", { name: TEXTOS.publicar })).toBeNull();
      expect(botaoDaFolha(TEXTOS.guardarAlteracoes)).toBeInTheDocument();
      expect(botaoDaFolha(TEXTOS.eliminarEvento)).toBeInTheDocument();
      // O evento está na lista (publicado: nos próximos), e sem `AvisoTemporario`.
      expect(
        within(secao(TEXTOS.proximos)).getByRole("button", { name: "Fado novo" }),
      ).toBeInTheDocument();
      expect(aviso()).toBeNull();
    },
  );

  it("rascunho: fica nos rascunhos e os botões são «Publicar» e «Guardar rascunho»", async () => {
    enviarFalso.mockRejectedValueOnce(erroDe(500));
    await criarComCartaz();
    await tocar(botaoDaFolha(TEXTOS.guardarRascunho));

    expect(pedidos()).toEqual({ [POST]: 1, [PUT]: 1 });
    expect(haFolha(TEXTOS.tituloEditar)).toBe(true);
    expect(
      within(secao(TEXTOS.rascunhos)).getByRole("button", { name: "Fado novo" }),
    ).toBeInTheDocument();
    expect(botaoDaFolha(TEXTOS.publicar)).toBeInTheDocument();
    expect(botaoDaFolha(TEXTOS.guardarRascunho)).toBeInTheDocument();
  });

  it("depois: guardar com o cartaz por enviar não pede nada (6.5); «Enviar cartaz» é mais um PUT e nenhum POST; guardar sem mudanças fecha sem POST", async () => {
    enviarFalso.mockRejectedValueOnce(erroDe(500));
    await criarComCartaz();
    await tocar(botaoDaFolha(TEXTOS.publicar));

    await tocar(botaoDaFolha(TEXTOS.guardarAlteracoes));
    expect(pedidos()).toEqual({ [POST]: 1, [PUT]: 1 });
    expect(erroDaSecao()?.textContent).toBe(TEXTOS.cartazPorEnviar);

    await tocar(within(secaoDoCartaz()).getByRole("button", { name: TEXTOS.enviarCartaz }));
    expect(pedidos()).toEqual({ [POST]: 1, [PUT]: 2 });
    expect(imagemDaSecao()?.getAttribute("src")).toBe(`/media/${NOME_NOVO}`);

    await tocar(botaoDaFolha(TEXTOS.guardarAlteracoes));
    expect(pedidos()).toEqual({ [POST]: 1, [PUT]: 2 });
    expect(haFolha(TEXTOS.tituloEditar)).toBe(false);
  });

  it("depois: mudar o título e guardar é um PATCH ao evento criado, nunca um POST", async () => {
    enviarFalso.mockRejectedValueOnce(erroSemResposta());
    await criarComCartaz();
    await tocar(botaoDaFolha(TEXTOS.publicar));
    await tocar(within(secaoDoCartaz()).getByRole("button", { name: TEXTOS.deixarSemCartaz }));
    fireEvent.change(within(folha()).getByLabelText(TEXTOS.etiquetaTitulo), {
      target: { value: "Fado novo (mudado)" },
    });

    await tocar(botaoDaFolha(TEXTOS.guardarAlteracoes));

    expect(pedidos()).toEqual({
      [POST]: 1,
      [PUT]: 1,
      [`PATCH /gestao/eventos/${String(ID_NOVO)}`]: 1,
    });
  });

  it.each([
    ["400 imagem_invalida", erroDe(400, "imagem_invalida"), TEXTOS.criadoCartazInvalido],
    [
      "400 imagem_demasiado_grande",
      erroDe(400, "imagem_demasiado_grande"),
      TEXTOS.criadoCartazPixeis,
    ],
    ["413", erroDe(413, "ficheiro_grande_demais"), TEXTOS.criadoCartazGrande],
  ] as const)(
    "%s: o escolhido descarta-se (Sem cartaz), a frase diz que o evento ficou, o campo fica aria-invalid, foco no erro",
    async (_c, erro, frase) => {
      enviarFalso.mockRejectedValueOnce(erro);
      await criarComCartaz();
      await tocar(botaoDaFolha(TEXTOS.publicar));

      expect(pedidos()).toEqual({ [POST]: 1, [PUT]: 1 });
      expect(haFolha(TEXTOS.tituloEditar)).toBe(true);
      camposComoEstavam();
      expect(imagemDaSecao()).toBeNull();
      expect(secaoDoCartaz()).toHaveTextContent(TEXTOS.semCartaz);
      expect(haBotaoNaSecao(TEXTOS.enviarCartaz)).toBe(false);
      expect(erroDaSecao()?.textContent).toBe(frase);
      expect(screen.getByLabelText(TEXTOS.escolherCartaz)).toBe(campoDoCartaz());
      expect(campoDoCartaz()).toHaveAttribute("aria-invalid", "true");
      expect(campoDoCartaz().getAttribute("aria-describedby")).toBe(erroDaSecao()?.id);
      expect(document.activeElement).toBe(erroDaSecao()?.parentElement);
      // Sem cartaz por enviar: guardar sem mudanças fecha sem pedido, e nunca um POST.
      await tocar(botaoDaFolha(TEXTOS.guardarAlteracoes));
      expect(pedidos()).toEqual({ [POST]: 1, [PUT]: 1 });
      expect(haFolha(TEXTOS.tituloEditar)).toBe(false);
    },
  );
});

describe("`401` no PUT (8.6)", () => {
  it("leva ao login; um POST, um PUT, e nada mais", async () => {
    enviarFalso.mockRejectedValueOnce(erroDe(401, "sessao_em_falta"));
    const sessao = await abrirEventos();
    await abrirCriar();
    preencher({ titulo: "Fado novo", data: "2026-11-20", hora: "22:00" });
    await escolher();
    await tocar(botaoDaFolha(TEXTOS.publicar));

    expect(sessao.aoPerderSessao).toHaveBeenCalledTimes(1);
    expect(pedidos()).toEqual({ [POST]: 1, [PUT]: 1 });
  });
});

// --- O POST sem resposta (8.5) -----------------------------------------------

describe("o POST sem resposta (8.5): nunca reenvia, nunca envia o cartaz", () => {
  it("encontrou o evento: a folha fecha, «O evento ficou guardado, sem o cartaz.»; nenhum PUT", async () => {
    criarFalso.mockImplementationOnce(() => {
      noServidor = criado();
      return Promise.reject(erroSemResposta());
    });
    await criarComCartaz();
    await tocar(botaoDaFolha(TEXTOS.publicar));

    expect(pedidos()).toEqual({ [POST]: 1 });
    expect(haFolha(TEXTOS.tituloCriar)).toBe(false);
    expect(aviso()).toHaveTextContent(TEXTOS.guardadoSemCartaz);
  });

  it("não encontrou: a folha fica com o escrito e o cartaz; tentar outra vez envia o evento e o cartaz", async () => {
    criarFalso.mockImplementationOnce(() => Promise.reject(erroSemResposta()));
    await criarComCartaz();
    await tocar(botaoDaFolha(TEXTOS.publicar));

    expect(pedidos()).toEqual({ [POST]: 1 });
    expect(haFolha(TEXTOS.tituloCriar)).toBe(true);
    expect(within(folha()).getByText(TEXTOS.criarNaoEncontrado)).toBeInTheDocument();
    expect(imagemDaSecao()?.getAttribute("src")).toMatch(/^data:/);

    await tocar(botaoDaFolha(TEXTOS.publicar));
    expect(pedidos()).toEqual({ [POST]: 2, [PUT]: 1 });
    expect(haFolha(TEXTOS.tituloCriar)).toBe(false);
  });

  it("a recarga também falhou: a folha fica e a frase diz que o cartaz não foi", async () => {
    criarFalso.mockImplementationOnce(() => Promise.reject(erroSemResposta()));
    await criarComCartaz();
    obterFalso.mockImplementation(() => Promise.reject(erroSemResposta()));
    await tocar(botaoDaFolha(TEXTOS.publicar));

    expect(pedidos()).toEqual({ [POST]: 1 });
    expect(haFolha(TEXTOS.tituloCriar)).toBe(true);
    expect(within(folha()).getByText(TEXTOS.criarSemSaberCartaz)).toBeInTheDocument();
  });

  it("sem cartaz, as frases são as da F4-03", async () => {
    criarFalso.mockImplementationOnce(() => {
      noServidor = criado();
      return Promise.reject(erroSemResposta());
    });
    await abrirEventos();
    await abrirCriar();
    preencher({
      titulo: "Fado novo",
      descricao: "Com guitarra.",
      data: "2026-11-20",
      hora: "22:00",
    });
    await tocar(botaoDaFolha(TEXTOS.publicar));
    expect(aviso()).toHaveTextContent(TEXTOS.eventoGuardadoSemResposta);
  });
});

// --- Sair e abrir outra vez (9) ----------------------------------------------

describe("sair da folha de criar com um cartaz escolhido (9)", () => {
  it("só o cartaz: a pergunta aparece; «Sair sem guardar» fecha sem pedido nenhum", async () => {
    await abrirEventos();
    await abrirCriar();
    await escolher();

    await tocar(botaoDaFolha(TEXTOS.cancelar));
    expect(linhaDaPergunta()).toBe(TEXTOS.saidaLinhaCartaz);
    await tocar(within(folha(TEXTOS.saidaTitulo)).getByRole("button", { name: TEXTOS.saidaSair }));

    expect(haFolha(TEXTOS.tituloCriar)).toBe(false);
    expect(pedidos()).toEqual({});
  });

  it("abrir «Novo evento» outra vez: sem cartaz escolhido, nada herdado", async () => {
    await abrirEventos();
    await abrirCriar();
    await escolher();
    await tocar(botaoDaFolha(TEXTOS.cancelar));
    await tocar(within(folha(TEXTOS.saidaTitulo)).getByRole("button", { name: TEXTOS.saidaSair }));

    await abrirCriar();
    expect(imagemDaSecao()).toBeNull();
    expect(secaoDoCartaz()).toHaveTextContent(TEXTOS.semCartaz);
    expect(within(folha()).queryByText(TEXTOS.temCartaz)).toBeNull();
    await tocar(botaoDaFolha(TEXTOS.cancelar));
    expect(linhaDaPergunta()).toBeNull();
  });

  it("depois de um criar com o cartaz a falhar, fechar e abrir outra vez o evento não traz o escolhido nem o erro", async () => {
    enviarFalso.mockRejectedValueOnce(erroDe(500));
    await criarComCartaz();
    await tocar(botaoDaFolha(TEXTOS.publicar));
    await tocar(within(secaoDoCartaz()).getByRole("button", { name: TEXTOS.deixarSemCartaz }));
    await tocar(botaoDaFolha(TEXTOS.cancelar));
    expect(haFolha(TEXTOS.tituloEditar)).toBe(false);

    await tocar(screen.getByRole("button", { name: "Fado novo" }));
    expect(imagemDaSecao()).toBeNull();
    expect(erroDaSecao()).toBeNull();
  });
});
