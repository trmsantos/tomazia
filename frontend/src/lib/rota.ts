import type { MouseEvent } from "react";
import { useMemo, useSyncExternalStore } from "react";

/**
 * O encaminhamento público (P-01, ADR 0025), sem biblioteca: `location.pathname`,
 * `history.pushState`/`replaceState` e o `popstate`, como na gestão. É um
 * módulo à parte porque a gestão é outro pacote e o público não a importa (Q-02).
 */

export type Rota = { pagina: "inicial" } | { pagina: "ementa" };
export type Pagina = Rota["pagina"];

/**
 * P-01, Menu (Tomás 2026-11-30): o endereço público é `/menu`. O nome interno
 * (`ementa`, `CAMINHO_DA_EMENTA`) fica, como os ficheiros e o `/api/ementa`.
 */
export const CAMINHO_DA_EMENTA = "/menu";

/** O endereço de antes da mudança para «menu»: ainda abre o menu, e o arranque troca-o. */
const CAMINHOS_ANTIGOS: ReadonlySet<string> = new Set(["/ementa", "/ementa/"]);
export const TITULO_DA_PAGINA: Readonly<Record<Pagina, string>> = {
  inicial: "Bar da Tomazia",
  ementa: "Menu · Bar da Tomazia",
};

/** O que o site guarda no `history.state`. Nunca dados da pessoa. */
export type EstadoDoHistorico = { tomazia: 1; de?: Pagina; scrollY?: number };

/** Os caminhos que o `aoClicarLigacaoInterna` trata; o resto é do browser. */
const CAMINHOS_INTERNOS: ReadonlySet<string> = new Set(["/", "/menu", "/menu/"]);

/** Última posição de scroll guardada ao sair de cada página. */
const posicoes = new Map<Pagina, number>();

/**
 * O `/ementa` antigo continua a dar o menu: o arranque troca-o por `/menu`
 * (`corrigirAncoraAntiga`), mas um `popstate` para uma entrada guardada antes
 * da mudança não passa por lá, e cair na inicial seria pior.
 */
export function rotaDe(pathname: string): Rota {
  return pathname === "/menu" || pathname === "/menu/" || CAMINHOS_ANTIGOS.has(pathname)
    ? { pagina: "ementa" }
    : { pagina: "inicial" };
}

/** Só o que o site escreveu: qualquer outra forma (a gestão, `null`, lixo) dá `null`. */
export function lerEstado(valor: unknown): EstadoDoHistorico | null {
  if (typeof valor !== "object" || valor === null) return null;
  const o = valor as Record<string, unknown>;
  if (o.tomazia !== 1) return null;
  if (o.de !== undefined && o.de !== "inicial" && o.de !== "ementa") return null;
  if (
    o.scrollY !== undefined &&
    !(typeof o.scrollY === "number" && Number.isFinite(o.scrollY) && o.scrollY >= 0)
  ) {
    return null;
  }
  const estado: EstadoDoHistorico = { tomazia: 1 };
  if (o.de !== undefined) estado.de = o.de;
  if (o.scrollY !== undefined) estado.scrollY = o.scrollY;
  return estado;
}

/**
 * `/#ementa…` (endereços do site antigo da página única) e `/ementa` (o
 * endereço antes de «menu», Tomás 2026-11-30) -> o endereço novo, ou `null`.
 * O fragmento do `/ementa` passa inteiro: os ids (`ementa-cafes`) não mudaram.
 */
export function ancoraAntigaPara(local: {
  pathname: string;
  search: string;
  hash: string;
}): string | null {
  if (CAMINHOS_ANTIGOS.has(local.pathname)) {
    return CAMINHO_DA_EMENTA + local.search + local.hash;
  }
  if (local.pathname !== "/") return null;
  if (local.hash === "#ementa" || local.hash === "#lista-da-ementa") {
    return CAMINHO_DA_EMENTA + local.search;
  }
  if (/^#ementa-[a-z0-9-]+$/.test(local.hash)) {
    return CAMINHO_DA_EMENTA + local.search + local.hash;
  }
  return null;
}

/**
 * `replaceState`, nunca `pushState`: o recuar não pode voltar a `/#ementa` nem a `/ementa`.
 * O estado da entrada passa pelo `lerEstado`: o `de` e o `scrollY` que o site lá escreveu
 * ficam (o «Voltar» e a posição dependem deles), e o que não é do site cai.
 */
export function corrigirAncoraAntiga(): void {
  const novo = ancoraAntigaPara(location);
  if (novo !== null) history.replaceState(lerEstado(history.state) ?? { tomazia: 1 }, "", novo);
}

/** Um clique «normal» (sem Ctrl, Cmd, Shift nem Alt, botão principal) deixa de ser do browser. */
export function eCliqueSimples(evento: MouseEvent<HTMLAnchorElement>): boolean {
  return (
    evento.button === 0 && !evento.metaKey && !evento.ctrlKey && !evento.shiftKey && !evento.altKey
  );
}

/**
 * Leva a janela ao topo da página em que está, sem tocar no histórico (R-04,
 * ADR 0031: o logótipo na inicial). Nem `pushState` (o recuar ficava preso na
 * mesma página) nem `replaceState` (apagava o `de` e o `scrollY` da entrada).
 *
 * O movimento reduzido lê-se no momento da chamada, como na ementa (F3-02,
 * 3.5): a preferência muda a meio de uma sessão. Sem `matchMedia`, desliza.
 */
export function irAoTopo(): void {
  const reduzido =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  window.scrollTo({ top: 0, behavior: reduzido ? "instant" : "smooth" });
}

export function posicaoAoSair(pagina: Pagina): number | undefined {
  return posicoes.get(pagina);
}

export function esquecerPosicoesParaTestes(): void {
  posicoes.clear();
}

/** Guarda o scroll da página atual no mapa e na entrada do histórico em que estamos. */
export function guardarPosicaoAqui(): void {
  const scrollY = window.scrollY;
  posicoes.set(rotaDe(location.pathname).pagina, scrollY);
  history.replaceState({ ...(lerEstado(history.state) ?? { tomazia: 1 }), scrollY }, "");
}

export function navegar(
  destino: string,
  opcoes?: { substituir?: boolean; estado?: { scrollY?: number } },
): void {
  const de = rotaDe(location.pathname).pagina;
  if (opcoes?.substituir !== true) guardarPosicaoAqui();
  const estado: EstadoDoHistorico = { tomazia: 1, de, ...opcoes?.estado };
  if (opcoes?.substituir === true) history.replaceState(estado, "", destino);
  else history.pushState(estado, "", destino);
  // Como a gestão: um só mecanismo serve o `navegar` e o recuar.
  window.dispatchEvent(new PopStateEvent("popstate"));
}

export function aoClicarLigacaoInterna(evento: MouseEvent<HTMLAnchorElement>): void {
  if (!eCliqueSimples(evento) || evento.defaultPrevented) return;
  const a = evento.currentTarget;
  const alvo = a.getAttribute("target");
  if (alvo !== null && alvo !== "" && alvo !== "_self") return;
  if (a.hasAttribute("download")) return;
  const href = a.getAttribute("href");
  if (href === null) return;
  const url = new URL(href, location.href);
  if (url.origin !== location.origin) return;
  if (!CAMINHOS_INTERNOS.has(url.pathname)) return;
  // Um salto dentro da mesma página (`#lista-da-ementa`) é do browser.
  if (url.pathname === location.pathname && url.search === location.search && url.hash !== "") {
    return;
  }
  evento.preventDefault();
  // A mesma página, sem fragmento: não há para onde ir. Nem entrada nova (o
  // recuar ficava preso na mesma página) nem `replaceState` (apagava o `de` e
  // o `scrollY` da entrada): não se faz nada, e o clique fica só sem efeito.
  if (url.pathname === location.pathname && url.search === location.search) return;
  navegar(url.pathname + url.search + url.hash);
}

function subscrever(aoMudar: () => void): () => void {
  window.addEventListener("popstate", aoMudar);
  return () => window.removeEventListener("popstate", aoMudar);
}

export function useRota(): Rota {
  const caminho = useSyncExternalStore(
    subscrever,
    () => location.pathname,
    () => "/",
  );
  return useMemo(() => rotaDe(caminho), [caminho]);
}
