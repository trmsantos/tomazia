import { expect } from "@playwright/test";
import type { Locator, Page, Route } from "@playwright/test";

import { AGORA, NOME_DE_CARTAZ_DA_APP } from "../../src/testes/eventos";
import {
  eventosDeGestaoDeTeste,
  type EventoGestao,
  type RespostaEventosGestao,
} from "../../src/testes/gestao";
import type { ServidorFingido } from "./gestao";

/**
 * Os eventos da gestão e o `/api/eventos` público fingidos **com um único estado em memória**
 * (F4-03): um `POST/PATCH/DELETE/duplicar` em `/api/gestao/eventos…` muda o que um
 * `GET /api/eventos` devolve a seguir — é o que prova «editar um evento publicado muda o site
 * sem deploy» e «eliminar tira o evento do site» do lado do frontend (o lado do servidor é
 * `backend/tests/gestao/test_eventos.py` e `test_duplicar.py`).
 *
 *  - As três listas **calculam-se com o corte da meia-noite de Lisboa do `agora` dado** (o mesmo
 *    `AGORA` do `page.clock`, nunca o `Date.now()` do Node): `proximos` = publicados desde o
 *    corte, do mais próximo ao mais longe; `rascunhos` = não publicados (os sem data no fim);
 *    `arquivo` = publicados antes do corte, do mais recente ao mais antigo. O público dá só os
 *    publicados desde o corte, **sem** o `publicado`.
 *  - **Valida o corpo como o backend** (`extra="forbid"`): `POST` com `titulo`, `inicio`,
 *    `descricao?` e `publicado` e mais nada; `PATCH` só com chaves conhecidas, `inicio: null` e
 *    `imagem` recusados, **publicar sem data → 422 `evento_sem_data` com `campo="inicio"`**;
 *    `titulo` 1 a 120 e `descricao` até 1000 (depois de aparar, em pontos de código); `inicio` com
 *    fuso explícito. Um 422 nunca grava.
 *  - **`POST …/duplicar`** com corpo opcional `{ semanas: 1..4 }` (inteiro; `extra="forbid"`;
 *    sem corpo = 1): `k0` = o menor `k ≥ 1` com `original + 7k dias` (hora de parede de Lisboa,
 *    `fold=0`) estritamente depois de `agora`; a cópia fica em `original + 7·(k0 + semanas − 1)`
 *    dias. Original sem data → cópia sem data. A aritmética de Lisboa está aqui, escrita à parte
 *    do código de produção (um oráculo que importasse o código que testa nunca discordava dele);
 *    a regra exata, com a mudança da hora, é provada no backend.
 *  - **`pedidos`** regista tudo (método, caminho, corpo JSON, cabeçalhos); **`falhas`** injeta uma
 *    falha por rota **e por ordem do pedido** (a ordem conta os pedidos que condizem com
 *    `metodo` + `caminho`, a partir de 1).
 *
 * **O cartaz (F4-07, ADR 0028).** `PUT …/{id}/cartaz` (multipart, campo `ficheiro`) e
 * `DELETE …/{id}/cartaz` mudam o `imagem` do mesmo estado, e por isso o `GET /api/eventos`
 * seguinte já o traz. O `PUT` valida como o backend no que este lado consegue ver: `X-Tomazia`,
 * `multipart/form-data` com fronteira, um campo `ficheiro`, e bytes que comecem como JPEG, PNG ou
 * WebP (senão `400 imagem_invalida`); grava um nome novo `cartaz-<32 hex>.webp` em `ficheiros`
 * (o «`MEDIA_DIR`») e tira o antigo, como o passo 5 do ADR. O `DELETE` é idempotente (200 com
 * `imagem: null`). **`/media/cartaz-<32 hex>.webp`** serve um WebP de verdade (600 × 400, feito
 * com o Pillow do backend) se o nome estiver em `ficheiros`, e `404` se não; qualquer outro
 * `/media/…` segue para quem o registou antes (`fallback`), e os specs que já existiam não mudam.
 * O corpo de um pedido multipart regista-se como `{ multipart: true, campos, bytes }`.
 *
 * **Precedência das rotas (Playwright: a última registada ganha).** O `apoio/gestao-ementa.ts`
 * regista `**\/api/gestao/**`; quem usar também `fingirApiDeEmenta` tem de chamar **esta** função
 * **depois** dela. O `page.route` desliga a cache HTTP do browser: o e2e não vê o `max-age=60` do
 * `/api/eventos` público (os avisos dizem «pode levar um minuto»; fica dito no PR).
 */
export type PedidoObservado = {
  metodo: string;
  caminho: string;
  corpo: unknown;
  cabecalhos: Record<string, string>;
};

export type Falha = {
  metodo: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  /** Condiz com o caminho depois de `/api` (`/gestao/eventos`, `/gestao/eventos/11`, `/eventos`). */
  caminho: RegExp;
  /** O n-ésimo pedido que condiz (1 = o primeiro). Sem `ordem`, todos. */
  ordem?: number;
  resposta: { estado: number; corpo?: Record<string, unknown> } | "abortar";
  /** Fecha também a sessão do servidor fingido de `apoio/gestao.ts` (o `/auth/eu` passa a 401). */
  fechaSessao?: boolean;
};

export type ServidorDeEventos = {
  /** O estado «na base de dados». */
  eventos: EventoGestao[];
  pedidos: PedidoObservado[];
  falhas: Falha[];
  atrasoMs: number;
  /** Os cartazes «em `MEDIA_DIR`»: o que `/media/cartaz-*.webp` serve (F4-07). */
  ficheiros: Set<string>;
  /** Os nomes pedidos a `/media/cartaz-*.webp`, pela ordem. */
  media: string[];
};

/** O corpo de um pedido `multipart/form-data`, como fica em `PedidoObservado.corpo`. */
export type CorpoMultipart = { multipart: true; campos: string[]; bytes: number };

export const ROTA_DOS_EVENTOS_DE_GESTAO =
  /\/api\/gestao\/eventos(?:\/(\d+))?(\/duplicar|\/cartaz)?(?:\?.*)?$/;
export const ROTA_DOS_EVENTOS_PUBLICOS = "**/api/eventos";
/** Só os cartazes que a app cria (ADR 0028); o resto de `/media/` não é deste servidor. */
export const ROTA_DOS_CARTAZES = new RegExp(
  `/media/(${NOME_DE_CARTAZ_DA_APP.source.replace(/^\^|\$$/g, "")})$`,
);

/**
 * Um WebP de verdade, 600 × 400 (bordô com faixas), gerado uma vez com o Pillow do backend
 * (`Image.new` + `ImageDraw`, `quality=80`). É o que o servidor devolveria depois de recodificar:
 * a `<img>` tem de descodificar (`naturalWidth > 0`), e um PNG a fingir de WebP só o fazia porque
 * o Chromium fareja o conteúdo.
 */
export const WEBP_DO_CARTAZ = Buffer.from(
  "UklGRkQEAABXRUJQVlA4IDgEAACwTwCdASpYApABPm02mEi+IqKhI7+ow8ANiWlu4XaxApLdcNK5SZns+f/fUAE8sv5l" +
    "/Mv5l/Mv5l/Mv5l/Mv5l/Mv5l/Mv5l/Mv5l/Mv5l/Mv5l/Mv5l/Mv5l/Mv5l/Mv5l/Mv5l/Mv5l/Mv5l/Mv5l/Mv5l/M" +
    "v5l/Mv5l/Mv5l/Mv5l/Mvo1x8JALuz8r3ElTb74SAXdn5XuJKm33wkAu7PyvcSVNvvhIBd2fle4kqbfiQHjRymYI6v1l" +
    "LxZqJf/fAZtLhICmX8y/mX8y/mX8y/mX8y/mX8MGt5FbE+v6r5FbE+v6r5FbE+v6r5FbE+v6r5FbE+v6r5FbE+v6r5FY" +
    "iSfoANZkrQT246j45mIk5KWgntx1HxzMRJyUtBOSg8fFTs1+rP1Z+rP1Z+rP1Z+rL4FR9li8y/mX8y/mX8y/mX8y/mDT" +
    "amcZ2a/Vn6s/Vn6s/Vn6s/Vl8Co+yxeZfzL+ZfzL+ZfzL+ZfzBptTOM7Nfqz9Wfqz9Wfqz9Wfqy+BUfZYvMv5l/Mv5l/" +
    "Mv5l/Mv5g02pmejEE8p+J2POL+q+RWxPr+q+RWxPr+q+RWxPr+q+RWxPr+q+RWxPr+q+JSwAQ5L3lMv5l/Mv5l/Mv5l/" +
    "Mv5mH3eUEC/K9xJU2++EgF3Z+V7iSpt98JALuz8r3ElTb74SAXdn5XctNlXfl/gUFQnnONntuOjtqzlT2n+yE1piy+iJ" +
    "8YgHoZtDNoZtDNoZs9YIfH6ogY54pElTb74SAXdn5XuJKm33wkAu7PyvcSVNvvhIBd2fle4gD+f3UUQzaGbQzaGbQzaG" +
    "bQzaGbQzaGbQzaGbQzaGbQzaGbQzaGbQzaGbQzaGbQzaGbQzaGbQzaGbQy0AAP7/v1//wbzh3TgvtnS2j0AAAAAAAAAA" +
    "AAAAABFf9CW9z3/6u/qT/PXEYZkjSDoeji80KlrMI0RoJWmm/TIeji80KlrMI0RoJWmm/TIeji80KlrMI0RoJWmm/TIe" +
    "ji80KlrMI0RoJWmm/TIeji80KlrMI0RoJWmm/TIeji80KlrMI0RoJWmcQAAAAAAAAAAAAl+0GMSGh59Wz4DEtzz6tnwG" +
    "Jbnn1bPgMS3PPq2fAYlDkEIf3x0Moo/YO8eYZHiDvHmGR4g7x5hkeIO8eYZHiDvHmGRXWYAAAAEzWcAGvJGYAF6ccAGa" +
    "6EAA4fFABNJ1QlwH5eQherxljwS35HXB5tcP6aS7eGgObWcBrSPWZY8Et+R1webXD+mku3hn9AAABkf9sXcn0dgNLaO7" +
    "FeB+IsvuJYZuJe/F3EsM3Evfi7iWGbiXvxdxLDNxL34u4lhm4l78XcSs++j/BN/nO+y5c2Aeo72rMTXFNVdT7wAAAAAA" +
    "IPvZbTM0CARNlZ/NV+4ff6fP0mPKlg9Kzh1w6LPnJ/OWO/GSXZImWICfPMqulIfsPX4GmX7A0AAAAAAAAAAAAAA=",
  "base64",
);

/**
 * A cor do meio do `WEBP_DO_CARTAZ` (a faixa escura), lida com o Pillow ao gerá-lo: (62, 15, 35).
 * Um `naturalWidth > 0` não chega para dizer que a imagem descodificou: um WebP truncado também o
 * dá, e mostra lixo (aconteceu a escrever estes testes). `exigirPixelDoCartaz` compara a cor.
 */
export const COR_DO_MEIO_DO_CARTAZ = [62, 15, 35] as const;

/** Lê o píxel do meio da `<img>` (mesma origem: o `<canvas>` não fica sujo) e compara (± 12). */
export async function exigirPixelDoCartaz(img: Locator): Promise<void> {
  const perto = (lido: string): boolean => {
    const rgb = lido.split(",").map(Number);
    return (
      rgb.length === 3 &&
      rgb.every((c, k) => Math.abs(c - (COR_DO_MEIO_DO_CARTAZ[k] ?? Number.NaN)) <= 12)
    );
  };
  await expect
    .poll(
      async () => {
        const lido = await img.evaluate((i: HTMLImageElement) => {
          if (!i.complete || i.naturalWidth === 0) return "ainda não descodificou";
          const tela = document.createElement("canvas");
          tela.width = i.naturalWidth;
          tela.height = i.naturalHeight;
          const ctx = tela.getContext("2d");
          if (ctx === null) return "sem contexto 2d";
          ctx.drawImage(i, 0, 0);
          const meio = ctx.getImageData(i.naturalWidth / 2, i.naturalHeight / 2, 1, 1).data;
          return [meio[0], meio[1], meio[2]].join(",");
        });
        // Na falha, a mensagem mostra a cor que se leu (ou porque não se leu).
        return perto(lido) ? "a cor do WebP de teste" : lido;
      },
      { message: "o cartaz descodificou inteiro (o píxel do meio tem a cor do WebP de teste)" },
    )
    .toBe("a cor do WebP de teste");
}

/** O nome que o servidor dá ao n-ésimo cartaz: `cartaz-` + 32 hex + `.webp` (ADR 0028). */
export function nomeDoCartaz(n: number): string {
  return `cartaz-${n.toString(16).padStart(32, "0")}.webp`;
}

/**
 * O campo `ficheiro` de um corpo multipart: os nomes dos campos e os primeiros bytes do
 * ficheiro. Leitura mínima (um só ficheiro, como o cliente manda), não um parser geral.
 */
function lerMultipart(
  corpo: Buffer,
  tipo: string,
): { campos: string[]; inicioDoFicheiro: Buffer | null } | null {
  const fronteira = /boundary=(?:"([^"]+)"|([^;]+))/.exec(tipo);
  const marca = fronteira?.[1] ?? fronteira?.[2];
  if (!tipo.startsWith("multipart/form-data") || marca === undefined) return null;
  const separador = Buffer.from(`--${marca}`);
  const campos: string[] = [];
  let inicioDoFicheiro: Buffer | null = null;
  let pos = corpo.indexOf(separador);
  while (pos !== -1) {
    const seguinte = corpo.indexOf(separador, pos + separador.length);
    if (seguinte === -1) break;
    const parte = corpo.subarray(pos + separador.length, seguinte);
    const fimDoCabecalho = parte.indexOf("\r\n\r\n");
    if (fimDoCabecalho !== -1) {
      const cabecalho = parte.subarray(0, fimDoCabecalho).toString("latin1");
      const nome = /name="([^"]*)"/.exec(cabecalho)?.[1];
      if (nome !== undefined) {
        campos.push(nome);
        if (nome === "ficheiro") inicioDoFicheiro = parte.subarray(fimDoCabecalho + 4);
      }
    }
    pos = seguinte;
  }
  return { campos, inicioDoFicheiro };
}

/** JPEG, PNG ou WebP pelos primeiros bytes (o resto, o servidor recusa com `imagem_invalida`). */
function pareceImagem(bytes: Buffer): boolean {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return true;
  if (bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])))
    return true;
  return (
    bytes.subarray(0, 4).toString("latin1") === "RIFF" &&
    bytes.subarray(8, 12).toString("latin1") === "WEBP"
  );
}

export function pedidosDe(
  servidor: ServidorDeEventos,
  metodo: string,
  caminho: RegExp = /./,
): PedidoObservado[] {
  return servidor.pedidos.filter((p) => p.metodo === metodo && caminho.test(p.caminho));
}

// ---------------------------------------------------------------------------
// Hora de Lisboa, só com `Intl` (nunca o fuso do processo)
// ---------------------------------------------------------------------------

const FORMATADOR = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Lisbon",
  hourCycle: "h23",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

type Parede = { a: number; m: number; d: number; h: number; mi: number; s: number };

function parede(ms: number): Parede {
  const p: Record<string, number> = {};
  for (const parte of FORMATADOR.formatToParts(new Date(ms))) {
    if (parte.type !== "literal") p[parte.type] = Number(parte.value);
  }
  return {
    a: p["year"] as number,
    m: p["month"] as number,
    d: p["day"] as number,
    h: p["hour"] as number,
    mi: p["minute"] as number,
    s: p["second"] as number,
  };
}
const comoUtc = (p: Parede): number => Date.UTC(p.a, p.m - 1, p.d, p.h, p.mi, p.s);
const deslocamento = (ms: number): number => comoUtc(parede(ms)) - ms;

/** Hora de parede de Lisboa → instante, com o `fold=0` do PEP 495 (a repetida: a primeira; a que não existe: a de antes do salto). */
function deParede(p: Parede): number {
  const t0 = comoUtc(p);
  const TRES_H = 3 * 3_600_000;
  const candidatos = [...new Set([deslocamento(t0 - TRES_H), deslocamento(t0 + TRES_H)])]
    .map((o) => t0 - o)
    .filter((t) => comoUtc(parede(t)) === t0)
    .sort((x, y) => x - y);
  return candidatos[0] ?? t0 - deslocamento(t0 - TRES_H);
}

/** A meia-noite de Lisboa do dia de `agora`: o corte do dia do bar (ADR 0010). */
export function corteDoDia(agora: Date): number {
  const p = parede(agora.getTime());
  return deParede({ ...p, h: 0, mi: 0, s: 0 });
}

function maisDias(p: Parede, dias: number): Parede {
  const t = new Date(Date.UTC(p.a, p.m - 1, p.d + dias, p.h, p.mi, p.s));
  return {
    a: t.getUTCFullYear(),
    m: t.getUTCMonth() + 1,
    d: t.getUTCDate(),
    h: p.h,
    mi: p.mi,
    s: p.s,
  };
}

/** A n-ésima data livre da série semanal de `inicio` (plano 11.2). Exportada para os testes lerem a regra. */
export function dataDaCopia(inicio: string, agora: Date, semanas: number): string {
  const original = parede(new Date(inicio).getTime());
  let k = 1;
  while (deParede(maisDias(original, 7 * k)) <= agora.getTime()) k += 1;
  const alvo = deParede(maisDias(original, 7 * (k + semanas - 1)));
  return new Date(alvo).toISOString().replace(".000Z", "Z");
}

// ---------------------------------------------------------------------------

const POST_CHAVES = ["titulo", "inicio", "descricao", "publicado"] as const;
const PATCH_CHAVES = ["titulo", "inicio", "descricao", "publicado"] as const;

function pontos(texto: string): number {
  return [...texto].length;
}
function eObjeto(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === "object" && valor !== null && !Array.isArray(valor);
}
function leInicio(valor: unknown): string | null {
  if (typeof valor !== "string") return null;
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?(\.\d+)?(Z|[+-]\d{2}:\d{2})$/.test(valor))
    return null;
  const ms = new Date(valor).getTime();
  if (Number.isNaN(ms)) return null;
  const ano = new Date(ms).getUTCFullYear();
  if (ano < 1970 || ano > 9000) return null;
  return new Date(ms).toISOString().replace(".000Z", "Z");
}

type Recusa = { erro: string; campo?: string };

function validarTitulo(v: unknown): Recusa | null {
  if (typeof v !== "string") return { erro: "dados_invalidos", campo: "titulo" };
  const n = pontos(v.trim());
  return n < 1 || n > 120 ? { erro: "dados_invalidos", campo: "titulo" } : null;
}
function validarDescricao(v: unknown): Recusa | null {
  if (v === null) return null;
  if (typeof v !== "string") return { erro: "dados_invalidos", campo: "descricao" };
  return pontos(v.trim()) > 1000 ? { erro: "dados_invalidos", campo: "descricao" } : null;
}

async function json(rota: Route, estado: number, corpo?: unknown): Promise<void> {
  if (estado === 204) {
    await rota.fulfill({ status: 204 });
    return;
  }
  await rota.fulfill({
    status: estado,
    contentType: "application/json",
    headers: { "Cache-Control": "no-store" },
    body: JSON.stringify(corpo ?? {}),
  });
}

function recusa(r: Recusa, estado = 422): { estado: number; corpo: Record<string, unknown> } {
  return {
    estado,
    corpo: {
      erro: r.erro,
      mensagem: "MENSAGEM-GENERICA-DO-BACKEND (nunca aparece no ecrã)",
      ...(r.campo === undefined ? {} : { campo: r.campo }),
    },
  };
}

/** `eventos` tem de vir como as três listas do servidor ou como a lista plana. */
export function achatar(inicial: RespostaEventosGestao | EventoGestao[]): EventoGestao[] {
  return Array.isArray(inicial)
    ? structuredClone(inicial)
    : structuredClone([...inicial.proximos, ...inicial.rascunhos, ...inicial.arquivo]);
}

/** As três listas, como o servidor as divide com o corte do dia do bar de `agora`. */
export function listasDe(eventos: EventoGestao[], agora: Date): RespostaEventosGestao {
  const corte = corteDoDia(agora);
  const tempo = (e: EventoGestao): number => new Date(e.inicio ?? 0).getTime();
  const publicados = eventos.filter((e) => e.publicado && e.inicio !== null);
  return {
    proximos: publicados
      .filter((e) => tempo(e) >= corte)
      .sort((a, b) => tempo(a) - tempo(b) || a.id - b.id),
    rascunhos: eventos
      .filter((e) => !e.publicado)
      .sort((a, b) => {
        if (a.inicio === null && b.inicio === null) return a.id - b.id;
        if (a.inicio === null) return 1;
        if (b.inicio === null) return -1;
        return tempo(a) - tempo(b) || a.id - b.id;
      }),
    arquivo: publicados
      .filter((e) => tempo(e) < corte)
      .sort((a, b) => tempo(b) - tempo(a) || a.id - b.id),
  };
}

/**
 * A falha injetada para este pedido, se houver uma (a ordem conta os pedidos que condizem com
 * `metodo` + `caminho`; `pedidos` já inclui o pedido corrente).
 */
async function falhaInjetada(
  servidor: ServidorDeEventos,
  sessao: ServidorFingido | undefined,
  rota: Route,
  metodo: string,
  caminho: string,
): Promise<boolean> {
  const n = servidor.pedidos.filter((p) => p.metodo === metodo && p.caminho === caminho).length;
  for (const falha of servidor.falhas) {
    if (falha.metodo !== metodo || !falha.caminho.test(caminho)) continue;
    if (falha.ordem !== undefined && falha.ordem !== n) continue;
    if (falha.fechaSessao === true && sessao !== undefined) sessao.sessaoAberta = false;
    if (falha.resposta === "abortar") await rota.abort("failed");
    else await json(rota, falha.resposta.estado, falha.resposta.corpo);
    return true;
  }
  return false;
}

export async function fingirApiDeEventos(
  pagina: Page,
  opcoes: {
    inicial?: RespostaEventosGestao | EventoGestao[];
    /** O instante em que o servidor vive; o mesmo do `page.clock.install({ time })`. */
    agora?: Date;
    falhas?: Falha[];
    sessao?: ServidorFingido;
    atrasoMs?: number;
  } = {},
): Promise<ServidorDeEventos> {
  const agora = opcoes.agora ?? AGORA;
  const servidor: ServidorDeEventos = {
    eventos: achatar(opcoes.inicial ?? eventosDeGestaoDeTeste()),
    pedidos: [],
    falhas: opcoes.falhas ?? [],
    atrasoMs: opcoes.atrasoMs ?? 0,
    ficheiros: new Set<string>(),
    media: [],
  };
  for (const e of servidor.eventos) {
    if (e.imagem !== null && ROTA_DOS_CARTAZES.test(`/media/${e.imagem}`))
      servidor.ficheiros.add(e.imagem);
  }
  let proximoCartaz = 1;
  let proximoId = Math.max(1000, ...servidor.eventos.map((e) => e.id + 1));

  await pagina.route(ROTA_DOS_EVENTOS_DE_GESTAO, async (rota) => {
    const pedido = rota.request();
    const metodo = pedido.method();
    const url = new URL(pedido.url());
    const caminho = url.pathname.replace(/^\/api/, "");
    const m = /^\/gestao\/eventos(?:\/(\d+))?(\/duplicar|\/cartaz)?$/.exec(caminho);
    const id = m?.[1] === undefined ? null : Number(m[1]);
    const duplicar = m?.[2] === "/duplicar";
    const cartaz = m?.[2] === "/cartaz";
    const tipo = pedido.headers()["content-type"] ?? "";
    const bruto = pedido.postDataBuffer();
    const eMultipart = tipo.startsWith("multipart/");
    const multipart = eMultipart ? lerMultipart(bruto ?? Buffer.alloc(0), tipo) : null;
    // Um corpo multipart tem bytes binários: nunca se lê como texto nem como JSON.
    const texto = eMultipart ? null : pedido.postData();
    let corpo: unknown;
    let corpoIlegivel = false;
    if (eMultipart) {
      corpo = {
        multipart: true,
        campos: multipart?.campos ?? [],
        bytes: bruto?.length ?? 0,
      } satisfies CorpoMultipart;
    } else if (texto !== null && texto !== "") {
      try {
        corpo = JSON.parse(texto);
      } catch {
        corpoIlegivel = true;
      }
    }
    servidor.pedidos.push({ metodo, caminho, corpo, cabecalhos: pedido.headers() });
    if (servidor.atrasoMs > 0) await new Promise((r) => setTimeout(r, servidor.atrasoMs));

    if (await falhaInjetada(servidor, opcoes.sessao, rota, metodo, caminho)) return;

    if (opcoes.sessao !== undefined && !opcoes.sessao.sessaoAberta) {
      await json(rota, 401, { erro: "sessao_em_falta", mensagem: "Precisas de entrar." });
      return;
    }
    if (pedido.headers()["x-tomazia"] !== "1" && metodo !== "GET") {
      await json(rota, 403, { erro: "pedido_recusado", mensagem: "x" });
      return;
    }

    const achado = id === null ? undefined : servidor.eventos.find((e) => e.id === id);

    if (id === null && metodo === "GET") {
      await json(rota, 200, listasDe(servidor.eventos, agora));
      return;
    }

    if (id === null && metodo === "POST") {
      if (corpoIlegivel || !eObjeto(corpo)) {
        const r = recusa({ erro: "dados_invalidos" });
        await json(rota, r.estado, r.corpo);
        return;
      }
      const extra = Object.keys(corpo).find((c) => !(POST_CHAVES as readonly string[]).includes(c));
      const falta = (["titulo", "inicio", "publicado"] as const).find((c) => !(c in corpo));
      const inicio = leInicio(corpo["inicio"]);
      const erro =
        (extra !== undefined ? ({ erro: "dados_invalidos" } as Recusa) : null) ??
        (falta !== undefined ? { erro: "dados_invalidos", campo: falta } : null) ??
        validarTitulo(corpo["titulo"]) ??
        (inicio === null ? { erro: "dados_invalidos", campo: "inicio" } : null) ??
        validarDescricao(corpo["descricao"] ?? null) ??
        (typeof corpo["publicado"] !== "boolean"
          ? { erro: "dados_invalidos", campo: "publicado" }
          : null);
      if (erro !== null) {
        const r = recusa(erro);
        await json(rota, r.estado, r.corpo);
        return;
      }
      const descricao = typeof corpo["descricao"] === "string" ? corpo["descricao"].trim() : "";
      const novo: EventoGestao = {
        id: proximoId++,
        titulo: (corpo["titulo"] as string).trim(),
        inicio,
        descricao: descricao === "" ? null : descricao,
        imagem: null,
        publicado: corpo["publicado"] as boolean,
      };
      servidor.eventos.push(novo);
      await json(rota, 201, novo);
      return;
    }

    if (id !== null && achado === undefined) {
      await json(rota, 404, { erro: "evento_inexistente", mensagem: "Não encontrei o evento." });
      return;
    }

    if (achado !== undefined && cartaz && metodo === "PUT") {
      const ficheiro = multipart?.inicioDoFicheiro ?? null;
      if (multipart === null || ficheiro === null || multipart.campos.length !== 1) {
        const r = recusa({ erro: "dados_invalidos" });
        await json(rota, r.estado, r.corpo);
        return;
      }
      if (!pareceImagem(ficheiro)) {
        const r = recusa({ erro: "imagem_invalida" }, 400);
        await json(rota, r.estado, r.corpo);
        return;
      }
      const antigo = achado.imagem;
      const novo = nomeDoCartaz(proximoCartaz++);
      servidor.ficheiros.add(novo);
      achado.imagem = novo;
      // O passo 5 do ADR 0028: o antigo sai do disco se nenhum evento o usar (só os `cartaz-…`).
      if (antigo !== null && !servidor.eventos.some((e) => e.imagem === antigo))
        servidor.ficheiros.delete(antigo);
      await json(rota, 200, achado);
      return;
    }

    if (achado !== undefined && cartaz && metodo === "DELETE") {
      const antigo = achado.imagem;
      achado.imagem = null;
      if (antigo !== null && !servidor.eventos.some((e) => e.imagem === antigo))
        servidor.ficheiros.delete(antigo);
      await json(rota, 200, achado);
      return;
    }

    if (achado !== undefined && !duplicar && !cartaz && metodo === "PATCH") {
      if (corpoIlegivel || !eObjeto(corpo)) {
        const r = recusa({ erro: "dados_invalidos" });
        await json(rota, r.estado, r.corpo);
        return;
      }
      const extra = Object.keys(corpo).find(
        (c) => !(PATCH_CHAVES as readonly string[]).includes(c),
      );
      const inicio = "inicio" in corpo ? leInicio(corpo["inicio"]) : achado.inicio;
      const publicado = "publicado" in corpo ? corpo["publicado"] : achado.publicado;
      const erro =
        (extra !== undefined ? ({ erro: "dados_invalidos" } as Recusa) : null) ??
        ("titulo" in corpo ? validarTitulo(corpo["titulo"]) : null) ??
        ("inicio" in corpo && inicio === null
          ? { erro: "dados_invalidos", campo: "inicio" }
          : null) ??
        ("descricao" in corpo ? validarDescricao(corpo["descricao"]) : null) ??
        (typeof publicado !== "boolean" ? { erro: "dados_invalidos", campo: "publicado" } : null) ??
        (publicado && inicio === null ? { erro: "evento_sem_data", campo: "inicio" } : null);
      if (erro !== null) {
        const r = recusa(erro);
        await json(rota, r.estado, r.corpo);
        return;
      }
      if ("titulo" in corpo) achado.titulo = (corpo["titulo"] as string).trim();
      if ("inicio" in corpo) achado.inicio = inicio;
      if ("descricao" in corpo) {
        const d = typeof corpo["descricao"] === "string" ? corpo["descricao"].trim() : "";
        achado.descricao = d === "" ? null : d;
      }
      if ("publicado" in corpo) achado.publicado = publicado as boolean;
      await json(rota, 200, achado);
      return;
    }

    if (achado !== undefined && !duplicar && !cartaz && metodo === "DELETE") {
      servidor.eventos.splice(servidor.eventos.indexOf(achado), 1);
      const orfao = achado.imagem;
      if (orfao !== null && !servidor.eventos.some((e) => e.imagem === orfao))
        servidor.ficheiros.delete(orfao);
      await json(rota, 204);
      return;
    }

    if (achado !== undefined && duplicar && metodo === "POST") {
      let semanas = 1;
      if (corpoIlegivel) {
        const r = recusa({ erro: "dados_invalidos" });
        await json(rota, r.estado, r.corpo);
        return;
      }
      if (corpo !== undefined && corpo !== null) {
        const extra = eObjeto(corpo) ? Object.keys(corpo).find((c) => c !== "semanas") : "?";
        const valor = eObjeto(corpo) && "semanas" in corpo ? corpo["semanas"] : 1;
        const bom =
          typeof valor === "number" && Number.isInteger(valor) && valor >= 1 && valor <= 4;
        if (extra !== undefined || !bom) {
          const r = recusa({
            erro: "dados_invalidos",
            ...(extra === undefined ? { campo: "semanas" } : {}),
          });
          await json(rota, r.estado, r.corpo);
          return;
        }
        semanas = valor;
      }
      const copia: EventoGestao = {
        ...achado,
        id: proximoId++,
        publicado: false,
        inicio: achado.inicio === null ? null : dataDaCopia(achado.inicio, agora, semanas),
      };
      servidor.eventos.push(copia);
      await json(rota, 201, copia);
      return;
    }

    await json(rota, 405, { erro: "metodo_nao_permitido", mensagem: "x" });
  });

  await fingirOSitePublicoDe(pagina, servidor, { agora, sessao: opcoes.sessao });

  return servidor;
}

/**
 * O lado público do mesmo estado: `GET /api/eventos` (os Próximos, sem `publicado`) e
 * `/media/cartaz-<32 hex>.webp` (F4-07). O `fingirApiDeEventos` chama-a na sua página; um teste
 * pode chamá-la **noutra página do mesmo contexto** para ver o site sem fechar a folha da
 * gestão (o `page.route` é por página, o estado é o `servidor`). Não finge o resto do site
 * (`info`, menu): isso é de quem abre a página.
 */
export async function fingirOSitePublicoDe(
  pagina: Page,
  servidor: ServidorDeEventos,
  opcoes: { agora?: Date; sessao?: ServidorFingido } = {},
): Promise<void> {
  const agora = opcoes.agora ?? AGORA;
  await pagina.route(ROTA_DOS_EVENTOS_PUBLICOS, async (rota) => {
    const pedido = rota.request();
    servidor.pedidos.push({
      metodo: pedido.method(),
      caminho: "/eventos",
      corpo: undefined,
      cabecalhos: pedido.headers(),
    });
    if (await falhaInjetada(servidor, opcoes.sessao, rota, pedido.method(), "/eventos")) return;
    const { proximos } = listasDe(servidor.eventos, agora);
    await rota.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { "Cache-Control": "no-store" },
      body: JSON.stringify({
        eventos: proximos.map(({ id, titulo, inicio, descricao, imagem }) => ({
          id,
          titulo,
          inicio,
          descricao,
          imagem,
        })),
      }),
    });
  });

  await pagina.route(ROTA_DOS_CARTAZES, async (rota) => {
    const nome = ROTA_DOS_CARTAZES.exec(new URL(rota.request().url()).pathname)?.[1];
    if (nome === undefined) {
      await rota.fallback();
      return;
    }
    servidor.media.push(nome);
    if (!servidor.ficheiros.has(nome)) {
      await rota.fulfill({ status: 404, contentType: "text/plain", body: "não existe" });
      return;
    }
    await rota.fulfill({
      status: 200,
      contentType: "image/webp",
      headers: { "Cache-Control": "no-store" },
      body: WEBP_DO_CARTAZ,
    });
  });
}

/**
 * Um PNG a sério, feito num `<canvas>` da página (o `reduzir()` tem de o conseguir abrir), para o
 * `setInputFiles` do cartaz (F4-07). Bordô com uma faixa creme: na captura vê-se o corte 3:2.
 */
export async function gerarPngNaPagina(page: Page, largura = 1200, altura = 800): Promise<Buffer> {
  const bytes = await page.evaluate(
    async ({ largura, altura }) => {
      const tela = document.createElement("canvas");
      tela.width = largura;
      tela.height = altura;
      const ctx = tela.getContext("2d");
      if (ctx === null) throw new Error("sem contexto 2d: não consegui gerar o PNG de teste");
      ctx.fillStyle = "#5d1f3a";
      ctx.fillRect(0, 0, largura, altura);
      ctx.fillStyle = "#f5e6d3";
      ctx.fillRect(largura / 10, altura / 3, (largura * 8) / 10, altura / 3);
      const blob = await new Promise<Blob | null>((r) => {
        tela.toBlob(r, "image/png");
      });
      if (blob === null) throw new Error("toBlob devolveu null: não consegui gerar o PNG de teste");
      return [...new Uint8Array(await blob.arrayBuffer())];
    },
    { largura, altura },
  );
  const png = Buffer.from(bytes);
  // Regra 10: um «PNG» vazio ou que não é PNG dava o caminho do erro a passar por feliz.
  expect(png.subarray(1, 4).toString("latin1"), "guarda: o ficheiro gerado é um PNG").toBe("PNG");
  return png;
}
