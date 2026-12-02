/**
 * F4-07 (ADR 0028), `docs/ecras/F4-07.md` 2, 3.3, 6 e 9 — a secção «Cartaz» dentro da folha de
 * editar e a lista dos eventos (a secção sozinha está em `CartazDoEvento.test.tsx`; criar com
 * cartaz é da Task 11).
 *
 * O que se prova (foco da revisão, ponto 4: «a folha com duas coisas a acontecer»):
 *  - a secção vive entre a descrição (e as notas da data) e «Assim aparece no site»;
 *  - enviar e retirar atualizam o evento **na parte da lista onde está** (próximos, rascunhos,
 *    arquivo) sem fechar a folha nem tocar no que se escreveu; o aviso vive **na secção**, com a
 *    frase do minuto só num publicado dos Próximos, e o `AvisoTemporario` fica calado (6.4);
 *  - a guarda de saída não conta um cartaz já enviado, conta um escolhido (e a preparar) e
 *    continua a contar o título; a linha da pergunta diz o que se perde (9);
 *  - guardar com um cartaz por enviar não faz pedido, mostra a frase e foca «Enviar cartaz» (6.5);
 *  - a preparar, os botões de guardar ficam inertes; a enviar, também «Cancelar», «Eliminar
 *    evento», o `Esc`, a cortina e a cruz (6.2);
 *  - `404` fecha a folha e recarrega como o `PATCH`; `409` recarrega e a folha fica; `401` login.
 *
 * **Deixa passar:** o seletor do sistema e o `<dialog>` a sério (e2e, Task 12).
 */
import { act, fireEvent, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import * as api from "../../../lib/api/gestao-eventos";
import * as imagens from "../../../lib/imagens/reduzir";
import { erroDe, erroSemResposta, inerte } from "../../../testes/comum-gestao";
import {
  CARTAZ_DA_GESTAO,
  eventosDeGestaoDeTeste,
  type EventoGestao,
  type RespostaEventosGestao,
} from "../../../testes/gestao";
import {
  abrirEventos,
  alterarFalso,
  assentar,
  aviso,
  eliminarFalso,
  escrever,
  folha,
  haFolha,
  obterFalso,
  pendente,
  prepararApi,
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
const NOME_DE_OUTRO_APARELHO = `cartaz-${"c".repeat(32)}.webp`;

/** O evento da lista de teste, como o servidor o devolve depois do `PUT`/`DELETE`. */
function daLista(id: number, mudancas: Partial<EventoGestao>): EventoGestao {
  const l = eventosDeGestaoDeTeste();
  const e = [...l.proximos, ...l.rascunhos, ...l.arquivo].find((x) => x.id === id);
  if (e === undefined) throw new Error(`sem o evento ${String(id)}`);
  return { ...e, ...mudancas };
}

beforeEach(() => {
  prepararApi();
  enviarFalso.mockReset();
  retirarFalso.mockReset();
  reduzirFalso.mockReset();
  reduzirFalso.mockResolvedValue({ estado: "reduzida", ficheiro: REDUZIDA });
  enviarFalso.mockImplementation((id) => Promise.resolve(daLista(id, { imagem: NOME_NOVO })));
  retirarFalso.mockImplementation((id) => Promise.resolve(daLista(id, { imagem: null })));
});

// --- O DOM -------------------------------------------------------------------

function folhaDeEditar(): HTMLElement {
  return folha(TEXTOS.tituloEditar);
}
function secaoDoCartaz(): HTMLElement {
  return within(folhaDeEditar()).getByRole("region", { name: TEXTOS.cartazTitulo });
}
function campoDoCartaz(): HTMLInputElement {
  const c = secaoDoCartaz().querySelector<HTMLInputElement>('input[type="file"]');
  if (c === null) throw new Error("sem campo de ficheiro");
  return c;
}
function botaoDaSecao(nome: string): HTMLElement {
  return within(secaoDoCartaz()).getByRole("button", { name: nome });
}
function imagemDaSecao(): HTMLImageElement | null {
  return secaoDoCartaz().querySelector("img");
}
function sucessoDaSecao(): string | null {
  return secaoDoCartaz().querySelector(".text-sucesso")?.textContent ?? null;
}
function erroDaSecao(): string | null {
  return secaoDoCartaz().querySelector(".text-erro")?.textContent ?? null;
}
function aPreparar(): boolean {
  return within(secaoDoCartaz()).queryByText(TEXTOS.aPrepararCartaz) !== null;
}
function botaoDaFolha(nome: string): HTMLElement {
  return within(folhaDeEditar()).getByRole("button", { name: nome });
}
function cancelarEvento(alvo: HTMLElement): void {
  fireEvent(alvo, new Event("cancel", { cancelable: true }));
}

async function abrirEditar(titulo: string): Promise<void> {
  await tocar(screen.getByRole("button", { name: titulo }));
}
async function abrirArquivo(): Promise<void> {
  await tocar(screen.getByRole("button", { name: TEXTOS.verOArquivo(2) }));
}

async function umaTarefa(): Promise<void> {
  await act(async () => {
    await new Promise<void>((resolver) => {
      setImmediate(resolver);
    });
  });
}

async function escolherSemEsperar(): Promise<void> {
  const ficheiro = new File([Uint8Array.from([1, 2, 3])], "cartaz.jpg", { type: "image/jpeg" });
  await act(async () => {
    fireEvent.change(campoDoCartaz(), { target: { files: [ficheiro] } });
    await Promise.resolve();
  });
  await assentar();
}

/** Escolhe um ficheiro e espera a redução e a pré-visualização (`FileReader` do jsdom). */
async function escolher(): Promise<void> {
  await escolherSemEsperar();
  for (let i = 0; i < 10 && aPreparar(); i += 1) await umaTarefa();
  await assentar();
}

async function enviar(): Promise<void> {
  await tocar(botaoDaSecao(TEXTOS.enviarCartaz));
}

/** A linha da pergunta de sair (a segunda folha), ou `null` se não perguntou. */
function linhaDaPergunta(): string | null {
  if (!haFolha(TEXTOS.saidaTitulo)) return null;
  const p = folha(TEXTOS.saidaTitulo).querySelector("p");
  return p?.textContent ?? null;
}

function beforeunloadTravado(): boolean {
  const evento = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(evento);
  return evento.defaultPrevented;
}

// --- Onde fica ---------------------------------------------------------------

describe("a secção na folha de editar (F4-07.md 2)", () => {
  it("fica depois da descrição e da data e antes de «Assim aparece no site», com o <h3> «Cartaz»", async () => {
    await abrirEventos();
    await abrirEditar("Fado ao vivo");

    const f = folhaDeEditar();
    const s = secaoDoCartaz();
    expect(within(s).getByRole("heading", { level: 3 })).toHaveTextContent(TEXTOS.cartazTitulo);
    const descricao = within(f).getByLabelText(TEXTOS.etiquetaDescricao);
    const hora = within(f).getByLabelText(TEXTOS.etiquetaHora);
    const assim = within(f).getByText(TEXTOS.assimApareceTitulo);
    expect(descricao.compareDocumentPosition(s) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(hora.compareDocumentPosition(s) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(s.compareDocumentPosition(assim) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("o cartaz atual mostra-se de /media/, com «Trocar cartaz» e «Retirar cartaz»", async () => {
    await abrirEventos();
    await abrirArquivo();
    await abrirEditar("Noite de samba");

    expect(imagemDaSecao()?.getAttribute("src")).toBe(`/media/${CARTAZ_DA_GESTAO}`);
    expect(screen.getByLabelText(TEXTOS.trocarCartaz)).toBe(campoDoCartaz());
    expect(botaoDaSecao(TEXTOS.retirarCartaz)).toBeInTheDocument();
  });

  // F4-07 (ADR 0028), Task 11: a folha de criar passou a ter a secção (sem «Enviar cartaz»); está
  // provado em `EventosGestao.criar-com-cartaz.test.tsx`.
});

// --- Enviar ------------------------------------------------------------------

describe("enviar atualiza a folha e a lista, sem fechar nem perder o que se escreveu (6.2)", () => {
  it.each([
    ["nos Próximos, publicado: com a frase do minuto", "Fado ao vivo", false, TEXTOS.cartazEnviado],
    ["nos rascunhos: forma curta", "Rascunho com data", false, TEXTOS.cartazEnviadoCurto],
    ["no arquivo: forma curta", "Fado de outubro", true, TEXTOS.cartazEnviadoCurto],
  ] as const)("%s", async (_caso, titulo, noArquivo, frase) => {
    await abrirEventos();
    if (noArquivo) await abrirArquivo();
    await abrirEditar(titulo);
    escrever(TEXTOS.etiquetaTitulo, `${titulo} (novo)`);

    await escolher();
    await enviar();

    expect(enviarFalso).toHaveBeenCalledTimes(1);
    // A folha fica, com o que se escreveu.
    expect(haFolha(TEXTOS.tituloEditar)).toBe(true);
    expect(within(folhaDeEditar()).getByLabelText(TEXTOS.etiquetaTitulo)).toHaveValue(
      `${titulo} (novo)`,
    );
    // A secção passou a «Com cartaz», com o nome que a resposta trouxe.
    expect(imagemDaSecao()?.getAttribute("src")).toBe(`/media/${NOME_NOVO}`);
    expect(screen.getByLabelText(TEXTOS.trocarCartaz)).toBe(campoDoCartaz());
    // O aviso vive na secção, não no `AvisoTemporario` (tapado pela folha modal).
    expect(sucessoDaSecao()).toBe(frase);
    expect(aviso()).toBeNull();
    // Nenhum PATCH: o título escrito só vai com «Guardar».
    expect(alterarFalso).not.toHaveBeenCalled();
  });

  it("a lista ficou com o evento novo: reaberta, a folha mostra o cartaz enviado", async () => {
    await abrirEventos();
    await abrirEditar("Rascunho com data");
    await escolher();
    await enviar();

    await tocar(botaoDaFolha(TEXTOS.cancelar));
    expect(haFolha(TEXTOS.tituloEditar)).toBe(false);
    expect(obterFalso).toHaveBeenCalledTimes(1);

    await abrirEditar("Rascunho com data");
    expect(imagemDaSecao()?.getAttribute("src")).toBe(`/media/${NOME_NOVO}`);
    // Uma abertura nova é uma secção nova: o aviso da anterior não volta.
    expect(sucessoDaSecao()).toBeNull();
  });

  it("trocar no arquivo: «Cartaz trocado.» (forma curta)", async () => {
    await abrirEventos();
    await abrirArquivo();
    await abrirEditar("Noite de samba");
    await escolher();
    await enviar();
    expect(sucessoDaSecao()).toBe(TEXTOS.cartazTrocadoCurto);
    expect(imagemDaSecao()?.getAttribute("src")).toBe(`/media/${NOME_NOVO}`);
  });

  it("a `PreVisualizacao` diz que há cartaz com o escolhido e depois de enviar (3.3)", async () => {
    await abrirEventos();
    await abrirEditar("Fado ao vivo");
    expect(within(folhaDeEditar()).queryByText(TEXTOS.temCartaz)).toBeNull();

    await escolher();
    expect(within(folhaDeEditar()).getByText(TEXTOS.temCartaz)).toBeInTheDocument();

    await enviar();
    expect(within(folhaDeEditar()).getByText(TEXTOS.temCartaz)).toBeInTheDocument();
  });

  // Ronda 1 da Task 12 (ui-ux, B2): «No site, o cartaz aparece…» contradizia «o site também não o
  // mostra». A linha aparece com um cartaz escolhido, ou com a `imagem` do evento **que se
  // mostrou**; com o `onError` da caixa, sai.
  it("a `PreVisualizacao` cala o `temCartaz` quando o cartaz atual não se mostra, e volta com um escolhido e depois de enviar", async () => {
    await abrirEventos();
    await abrirArquivo();
    await abrirEditar("Noite de samba");
    expect(within(folhaDeEditar()).getByText(TEXTOS.temCartaz)).toBeInTheDocument();

    const img = imagemDaSecao();
    expect(img, "guarda: a caixa do cartaz atual existe").not.toBeNull();
    act(() => {
      if (img !== null) fireEvent.error(img);
    });
    expect(within(folhaDeEditar()).getByText(TEXTOS.cartazNaoSeMostra)).toBeInTheDocument();
    expect(within(folhaDeEditar()).queryByText(TEXTOS.temCartaz)).toBeNull();

    await escolher();
    expect(within(folhaDeEditar()).getByText(TEXTOS.temCartaz)).toBeInTheDocument();

    await enviar();
    expect(imagemDaSecao()?.getAttribute("src")).toBe(`/media/${NOME_NOVO}`);
    expect(within(folhaDeEditar()).getByText(TEXTOS.temCartaz)).toBeInTheDocument();
  });

  it("depois de enviar, «Guardar alterações» faz o PATCH só do título (o cartaz não vai nele)", async () => {
    await abrirEventos();
    await abrirEditar("Fado ao vivo");
    escrever(TEXTOS.etiquetaTitulo, "Fado ao vivo (novo)");
    await escolher();
    await enviar();
    alterarFalso.mockResolvedValueOnce(
      daLista(11, { titulo: "Fado ao vivo (novo)", imagem: NOME_NOVO }),
    );

    await tocar(botaoDaFolha(TEXTOS.guardarAlteracoes));

    expect(alterarFalso).toHaveBeenCalledTimes(1);
    expect(alterarFalso.mock.calls[0]?.[1]).toEqual({ titulo: "Fado ao vivo (novo)" });
  });
});

// --- Retirar -----------------------------------------------------------------

describe("retirar atualiza a folha e a lista (6.6)", () => {
  it("a folha de retirar fecha, a do evento fica; «Cartaz retirado.» na secção; reaberta, sem cartaz", async () => {
    await abrirEventos();
    await abrirArquivo();
    await abrirEditar("Noite de samba");

    await tocar(botaoDaSecao(TEXTOS.retirarCartaz));
    await tocar(
      within(folha(TEXTOS.retirarTitulo)).getByRole("button", { name: TEXTOS.retirarCartaz }),
    );

    expect(retirarFalso).toHaveBeenCalledTimes(1);
    expect(haFolha(TEXTOS.retirarTitulo)).toBe(false);
    expect(haFolha(TEXTOS.tituloEditar)).toBe(true);
    expect(sucessoDaSecao()).toBe(TEXTOS.cartazRetiradoCurto);
    expect(aviso()).toBeNull();
    expect(within(folhaDeEditar()).queryByText(TEXTOS.temCartaz)).toBeNull();

    // Retirado não é «por guardar»: fecha sem pergunta.
    await tocar(botaoDaFolha(TEXTOS.cancelar));
    expect(linhaDaPergunta()).toBeNull();
    expect(haFolha(TEXTOS.tituloEditar)).toBe(false);

    await abrirEditar("Noite de samba");
    expect(imagemDaSecao()).toBeNull();
    expect(screen.getByLabelText(TEXTOS.escolherCartaz)).toBe(campoDoCartaz());
  });

  it("num publicado dos Próximos, «Cartaz retirado.» leva a frase do minuto", async () => {
    prepararApi(
      ((l: RespostaEventosGestao) => {
        l.proximos[0] = { ...l.proximos[0]!, imagem: CARTAZ_DA_GESTAO };
        return l;
      })(eventosDeGestaoDeTeste()),
    );
    await abrirEventos();
    await abrirEditar("Fado ao vivo");
    await tocar(botaoDaSecao(TEXTOS.retirarCartaz));
    await tocar(
      within(folha(TEXTOS.retirarTitulo)).getByRole("button", { name: TEXTOS.retirarCartaz }),
    );
    expect(sucessoDaSecao()).toBe(TEXTOS.cartazRetirado);
  });

  it("`404` no retirar: as duas folhas fecham, a lista recarrega, «Este evento já não existe.»", async () => {
    await abrirEventos();
    await abrirArquivo();
    await abrirEditar("Noite de samba");
    retirarFalso.mockRejectedValueOnce(erroDe(404, "evento_inexistente"));

    await tocar(botaoDaSecao(TEXTOS.retirarCartaz));
    await tocar(
      within(folha(TEXTOS.retirarTitulo)).getByRole("button", { name: TEXTOS.retirarCartaz }),
    );

    expect(haFolha(TEXTOS.retirarTitulo)).toBe(false);
    expect(haFolha(TEXTOS.tituloEditar)).toBe(false);
    expect(obterFalso).toHaveBeenCalledTimes(2);
    expect(aviso()?.textContent).toContain(TEXTOS.jaNaoExiste);
  });
});

// --- A guarda de saída (9) ---------------------------------------------------

describe("a guarda de saída conta o cartaz por enviar, não o enviado (9)", () => {
  it("um cartaz já enviado não pergunta nada (nem «Cancelar», nem `beforeunload`)", async () => {
    await abrirEventos();
    await abrirEditar("Fado ao vivo");
    await escolher();
    expect(beforeunloadTravado()).toBe(true);
    await enviar();

    expect(beforeunloadTravado()).toBe(false);
    await tocar(botaoDaFolha(TEXTOS.cancelar));
    expect(linhaDaPergunta()).toBeNull();
    expect(haFolha(TEXTOS.tituloEditar)).toBe(false);
  });

  it("só o cartaz escolhido: pergunta com «o cartaz que escolheste não fica guardado»", async () => {
    await abrirEventos();
    await abrirEditar("Fado ao vivo");
    await escolher();

    await tocar(botaoDaFolha(TEXTOS.cancelar));
    expect(linhaDaPergunta()).toBe(TEXTOS.saidaLinhaCartaz);
    expect(haFolha(TEXTOS.tituloEditar)).toBe(true);
  });

  it("título e cartaz: pergunta com a linha dos dois", async () => {
    await abrirEventos();
    await abrirEditar("Fado ao vivo");
    escrever(TEXTOS.etiquetaTitulo, "Outro título");
    await escolher();

    cancelarEvento(folhaDeEditar());
    await assentar();
    expect(linhaDaPergunta()).toBe(TEXTOS.saidaLinhaTudo);
  });

  it("enviado o cartaz, o título mudado continua a perguntar, com a linha de hoje", async () => {
    await abrirEventos();
    await abrirEditar("Fado ao vivo");
    escrever(TEXTOS.etiquetaTitulo, "Outro título");
    await escolher();
    await enviar();

    await tocar(botaoDaFolha(TEXTOS.cancelar));
    expect(linhaDaPergunta()).toBe(TEXTOS.saidaLinha);
  });

  it("«Sair sem guardar» com o cartaz escolhido fecha as duas e larga o escolhido", async () => {
    await abrirEventos();
    await abrirEditar("Fado ao vivo");
    await escolher();
    await tocar(botaoDaFolha(TEXTOS.cancelar));
    await tocar(within(folha(TEXTOS.saidaTitulo)).getByRole("button", { name: TEXTOS.saidaSair }));

    expect(haFolha(TEXTOS.tituloEditar)).toBe(false);
    expect(enviarFalso).not.toHaveBeenCalled();
    expect(beforeunloadTravado()).toBe(false);

    await abrirEditar("Fado ao vivo");
    expect(imagemDaSecao()).toBeNull();
    expect(within(folhaDeEditar()).queryByText(TEXTOS.temCartaz)).toBeNull();
  });

  it("a preparar conta como cartaz escolhido", async () => {
    const reducao = pendente<Awaited<ReturnType<typeof imagens.reduzir>>>();
    reduzirFalso.mockReturnValueOnce(reducao.promessa);
    await abrirEventos();
    await abrirEditar("Fado ao vivo");
    await escolherSemEsperar();
    expect(aPreparar()).toBe(true);

    await tocar(botaoDaFolha(TEXTOS.cancelar));
    expect(linhaDaPergunta()).toBe(TEXTOS.saidaLinhaCartaz);
  });

  it("«Deixar sem cartaz» desfaz a escolha: fecha sem pergunta", async () => {
    await abrirEventos();
    await abrirEditar("Fado ao vivo");
    await escolher();
    await tocar(botaoDaSecao(TEXTOS.deixarSemCartaz));

    await tocar(botaoDaFolha(TEXTOS.cancelar));
    expect(linhaDaPergunta()).toBeNull();
    expect(haFolha(TEXTOS.tituloEditar)).toBe(false);
  });
});

// --- Guardar com um cartaz por enviar (6.5) ----------------------------------

describe("guardar com um cartaz escolhido e não enviado (6.5)", () => {
  it.each([
    ["«Guardar alterações» (publicado)", "Fado ao vivo", TEXTOS.guardarAlteracoes],
    ["«Publicar» (rascunho)", "Rascunho com data", TEXTOS.publicar],
    ["«Guardar rascunho»", "Rascunho com data", TEXTOS.guardarRascunho],
  ] as const)(
    "%s: nenhum pedido, a frase na secção e o foco em «Enviar cartaz»",
    async (_caso, titulo, nome) => {
      await abrirEventos();
      await abrirEditar(titulo);
      escrever(TEXTOS.etiquetaTitulo, `${titulo} (novo)`);
      await escolher();

      await tocar(botaoDaFolha(nome));

      expect(alterarFalso).not.toHaveBeenCalled();
      expect(enviarFalso).not.toHaveBeenCalled();
      expect(haFolha(TEXTOS.tituloEditar)).toBe(true);
      expect(erroDaSecao()).toBe(TEXTOS.cartazPorEnviar);
      expect(document.activeElement).toBe(botaoDaSecao(TEXTOS.enviarCartaz));
    },
  );

  it("sem nada escrito também não fecha a folha (largava o cartaz sem pergunta)", async () => {
    await abrirEventos();
    await abrirEditar("Fado ao vivo");
    await escolher();
    await tocar(botaoDaFolha(TEXTOS.guardarAlteracoes));

    expect(haFolha(TEXTOS.tituloEditar)).toBe(true);
    expect(erroDaSecao()).toBe(TEXTOS.cartazPorEnviar);
  });

  it("tocar duas vezes volta a pôr o foco em «Enviar cartaz»", async () => {
    await abrirEventos();
    await abrirEditar("Fado ao vivo");
    await escolher();
    await tocar(botaoDaFolha(TEXTOS.guardarAlteracoes));
    botaoDaFolha(TEXTOS.cancelar).focus();
    await tocar(botaoDaFolha(TEXTOS.guardarAlteracoes));
    expect(document.activeElement).toBe(botaoDaSecao(TEXTOS.enviarCartaz));
  });

  it("depois de enviar, guardar volta a funcionar", async () => {
    await abrirEventos();
    await abrirEditar("Fado ao vivo");
    escrever(TEXTOS.etiquetaTitulo, "Fado ao vivo (novo)");
    await escolher();
    await tocar(botaoDaFolha(TEXTOS.guardarAlteracoes));
    await enviar();
    alterarFalso.mockResolvedValueOnce(daLista(11, { titulo: "Fado ao vivo (novo)" }));

    await tocar(botaoDaFolha(TEXTOS.guardarAlteracoes));
    expect(alterarFalso).toHaveBeenCalledTimes(1);
  });
});

// --- Ocupação: a preparar e a enviar (4, 6.2) --------------------------------

describe("a preparar e a enviar", () => {
  it("a preparar: os botões de guardar ficam inertes e não fazem pedido; «Cancelar» não", async () => {
    const reducao = pendente<Awaited<ReturnType<typeof imagens.reduzir>>>();
    reduzirFalso.mockReturnValueOnce(reducao.promessa);
    await abrirEventos();
    await abrirEditar("Rascunho com data");
    escrever(TEXTOS.etiquetaTitulo, "Outro");
    await escolherSemEsperar();

    for (const nome of [TEXTOS.publicar, TEXTOS.guardarRascunho]) {
      expect(inerte(botaoDaFolha(nome)), nome).toBe(true);
    }
    expect(inerte(botaoDaFolha(TEXTOS.cancelar))).toBe(false);
    expect(inerte(botaoDaFolha(TEXTOS.eliminarEvento))).toBe(false);
    await tocar(botaoDaFolha(TEXTOS.guardarRascunho));
    expect(alterarFalso).not.toHaveBeenCalled();

    await act(async () => {
      reducao.resolver({ estado: "reduzida", ficheiro: REDUZIDA });
      await Promise.resolve();
    });
    for (let i = 0; i < 10 && aPreparar(); i += 1) await umaTarefa();
    await assentar();
    expect(inerte(botaoDaFolha(TEXTOS.guardarRascunho))).toBe(false);
  });

  it("a enviar: guardar, «Cancelar», «Eliminar evento», `Esc`, cortina e cruz não fecham nem pedem; os campos escrevem-se", async () => {
    const envio = pendente<EventoGestao>();
    enviarFalso.mockReturnValueOnce(envio.promessa);
    await abrirEventos();
    await abrirEditar("Fado ao vivo");
    await escolher();
    await enviar();

    for (const nome of [TEXTOS.guardarAlteracoes, TEXTOS.cancelar, TEXTOS.eliminarEvento]) {
      expect(inerte(botaoDaFolha(nome)), nome).toBe(true);
    }
    await tocar(botaoDaFolha(TEXTOS.guardarAlteracoes));
    await tocar(botaoDaFolha(TEXTOS.cancelar));
    await tocar(botaoDaFolha(TEXTOS.eliminarEvento));
    cancelarEvento(folhaDeEditar());
    await assentar();
    await tocar(folhaDeEditar());
    await tocar(within(folhaDeEditar()).getByRole("button", { name: "Fechar" }));

    expect(haFolha(TEXTOS.tituloEditar)).toBe(true);
    expect(linhaDaPergunta()).toBeNull();
    expect(haFolha(TEXTOS.tituloEliminar)).toBe(false);
    expect(alterarFalso).not.toHaveBeenCalled();
    expect(eliminarFalso).not.toHaveBeenCalled();

    // Os campos continuam editáveis: o `PUT` não lhes toca.
    escrever(TEXTOS.etiquetaTitulo, "Escrito a meio do envio");
    expect(within(folhaDeEditar()).getByLabelText(TEXTOS.etiquetaTitulo)).toHaveValue(
      "Escrito a meio do envio",
    );

    await act(async () => {
      envio.resolver(daLista(11, { imagem: NOME_NOVO }));
      await Promise.resolve();
    });
    await assentar();

    expect(inerte(botaoDaFolha(TEXTOS.cancelar))).toBe(false);
    expect(within(folhaDeEditar()).getByLabelText(TEXTOS.etiquetaTitulo)).toHaveValue(
      "Escrito a meio do envio",
    );
    // Agora o `Esc` pergunta (o título mudou), já não fica parado.
    cancelarEvento(folhaDeEditar());
    await assentar();
    expect(linhaDaPergunta()).toBe(TEXTOS.saidaLinha);
  });
});

// --- Os erros que a lista resolve --------------------------------------------

describe("erros do `PUT` que mexem na lista", () => {
  it("`404 evento_inexistente`: a folha fecha, a lista recarrega, «Este evento já não existe.»", async () => {
    await abrirEventos();
    await abrirEditar("Fado ao vivo");
    await escolher();
    enviarFalso.mockRejectedValueOnce(erroDe(404, "evento_inexistente"));

    await enviar();

    expect(haFolha(TEXTOS.tituloEditar)).toBe(false);
    expect(obterFalso).toHaveBeenCalledTimes(2);
    expect(aviso()?.textContent).toContain(TEXTOS.jaNaoExiste);
    // A folha fechou sem pergunta e sem guarda pendurada.
    expect(linhaDaPergunta()).toBeNull();
    expect(beforeunloadTravado()).toBe(false);
  });

  it("`409 cartaz_mudou`: a lista recarrega, a folha fica com o erro e «Manter o atual» é o cartaz que voltou", async () => {
    await abrirEventos();
    await abrirEditar("Fado ao vivo");
    escrever(TEXTOS.etiquetaTitulo, "Escrito antes do 409");
    await escolher();
    // Sem cartaz, desistir diz «Deixar sem cartaz».
    expect(botaoDaSecao(TEXTOS.deixarSemCartaz)).toBeInTheDocument();
    obterFalso.mockImplementation(() =>
      Promise.resolve(
        ((l: RespostaEventosGestao) => {
          l.proximos[0] = { ...l.proximos[0]!, imagem: NOME_DE_OUTRO_APARELHO };
          return l;
        })(eventosDeGestaoDeTeste()),
      ),
    );
    enviarFalso.mockRejectedValueOnce(erroDe(409, "cartaz_mudou"));

    await enviar();

    expect(obterFalso).toHaveBeenCalledTimes(2);
    expect(haFolha(TEXTOS.tituloEditar)).toBe(true);
    expect(erroDaSecao()).toBe(TEXTOS.cartazMudou);
    expect(within(folhaDeEditar()).getByLabelText(TEXTOS.etiquetaTitulo)).toHaveValue(
      "Escrito antes do 409",
    );
    // O escolhido fica, e desistir agora quer dizer «Manter o atual» (o de outro aparelho).
    await tocar(botaoDaSecao(TEXTOS.manterOAtual));
    expect(imagemDaSecao()?.getAttribute("src")).toBe(`/media/${NOME_DE_OUTRO_APARELHO}`);
  });

  it("sem resposta: nada recarrega, a folha fica com o escolhido", async () => {
    await abrirEventos();
    await abrirEditar("Fado ao vivo");
    await escolher();
    enviarFalso.mockRejectedValueOnce(erroSemResposta());

    await enviar();

    expect(obterFalso).toHaveBeenCalledTimes(1);
    expect(erroDaSecao()).toBe(TEXTOS.cartazSemResposta);
    await tocar(botaoDaFolha(TEXTOS.cancelar));
    expect(linhaDaPergunta()).toBe(TEXTOS.saidaLinhaCartaz);
  });

  it("`401`: login, como as outras ações", async () => {
    const sessao = await abrirEventos();
    await abrirEditar("Fado ao vivo");
    await escolher();
    enviarFalso.mockRejectedValueOnce(erroDe(401, "sessao_em_falta"));

    await enviar();

    expect(sessao.aoPerderSessao).toHaveBeenCalledTimes(1);
  });

  it("o `PUT` leva o id do evento aberto e o `Blob` reduzido", async () => {
    await abrirEventos();
    await abrirEditar("Sessão de jazz");
    await escolher();
    await enviar();
    expect(enviarFalso).toHaveBeenCalledWith(
      13,
      REDUZIDA,
      expect.objectContaining({ sinal: expect.any(AbortSignal) as unknown }),
    );
  });

  it("a frase do backend nunca aparece", async () => {
    await abrirEventos();
    await abrirEditar("Fado ao vivo");
    await escolher();
    enviarFalso.mockRejectedValueOnce(erroDe(500, "cartaz_nao_guardado"));
    await enviar();
    expect(document.body.textContent).not.toContain("MENSAGEM-DO-BACKEND");
    expect(erroDaSecao()).toBe(TEXTOS.cartazServidor);
  });
});
