import { expect } from "@playwright/test";
import type { Locator, Page, Route } from "@playwright/test";

import type { Info } from "../../src/lib/api/publico";
import {
  ID_DA_PASSWORD,
  ID_DO_DESTINO_DO_SALTO,
  ID_DO_DESTINO_DO_SALTO_NA_INICIAL,
  INFO_COM_WIFI,
  INFO_SEM_REDE,
  PASSWORD_DE_TESTE,
  REDE_DE_TESTE,
  TEXTOS_DO_WIFI,
} from "../../src/testes/cabecalho";
import { TEXTOS_DA_EMENTA, abrirAEmenta, fingirEmentaFixa } from "./ementa";

// P-01, Menu (Tomás 2026-11-30): o texto visível diz «menu» e o endereço é `/menu`; os nomes internos ficam.

/**
 * Conduzir o cabeçalho e a Folha do WiFi a partir de um Playwright.
 *
 * Mesma função que o `apoio/ementa.ts` da F3-02: os testes não dependem do
 * texto exacto de cada rótulo nem da forma do DOM, dependem do que está
 * escrito em `src/testes/cabecalho.ts` — partilhado com os testes Vitest e
 * tipado contra o OpenAPI do backend.
 */

export {
  ID_DA_PASSWORD,
  ID_DO_DESTINO_DO_SALTO,
  ID_DO_DESTINO_DO_SALTO_NA_INICIAL,
  INFO_COM_WIFI,
  INFO_SEM_REDE,
  PASSWORD_DE_TESTE,
  REDE_DE_TESTE,
  TEXTOS_DO_WIFI,
};

/** O padrão que o `page.route` intercepta. */
export const ROTA_DO_INFO = "**/api/info";

type RespostaDoInfo =
  | { tipo: "info"; corpo: Info; atrasoMs?: number }
  | { tipo: "falha" }
  | { tipo: "estado"; estado: number };

async function cumprir(rota: Route, resposta: RespostaDoInfo): Promise<void> {
  if (resposta.tipo === "falha") {
    await rota.abort("failed");
    return;
  }

  if (resposta.tipo === "estado") {
    await rota.fulfill({
      status: resposta.estado,
      contentType: "application/json",
      body: JSON.stringify({ erro: "erro_interno", mensagem: "detalhe cru do servidor" }),
    });
    return;
  }

  if (resposta.atrasoMs !== undefined) {
    await new Promise((continuar) => setTimeout(continuar, resposta.atrasoMs));
  }
  await rota.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify(resposta.corpo),
  });
}

/** Finge `GET /api/info`. Tem de ser chamado **antes** do `goto`. */
export async function fingirOInfo(
  pagina: Page,
  responder: (numeroDoPedido: number) => RespostaDoInfo,
): Promise<{ total: number }> {
  const contador = { total: 0 };

  await pagina.route(ROTA_DO_INFO, async (rota) => {
    contador.total += 1;
    await cumprir(rota, responder(contador.total));
  });

  return contador;
}

/** Atalho: responde sempre com o mesmo payload. */
export function fingirInfoFixo(pagina: Page, corpo: Info = INFO_COM_WIFI) {
  return fingirOInfo(pagina, () => ({ tipo: "info", corpo }));
}

/**
 * Abre a página pública com a ementa e o `/info` fingidos, e espera que a
 * ementa esteja pronta.
 *
 * O guarda do `abrirAEmenta` continua a valer: sem a página, tudo o que os
 * testes disserem a seguir é sobre nada.
 */
export async function abrirAPaginaPublica(
  pagina: Page,
  info: Info = INFO_COM_WIFI,
  // P-01 (ADR 0025): por omissão `/menu`, onde estava a ementa; os testes do
  // cartão de cima passam `"/"`.
  caminho: "/" | "/menu" = "/menu",
): Promise<void> {
  await fingirEmentaFixa(pagina);
  await fingirInfoFixo(pagina, info);
  await abrirAEmenta(pagina, caminho);
  await expect(
    cabecalho(pagina),
    "um `<header>` só na página: com dois, as medições de altura e de aresta deixam " +
      "de querer dizer o que dizem",
  ).toHaveCount(1);
  await expect(cabecalho(pagina)).toBeVisible();
}

/** O cabeçalho fixo. Um só — mais do que um e as medições não querem dizer nada. */
export function cabecalho(pagina: Page) {
  return pagina.locator("header");
}

export function botaoDoWifi(pagina: Page) {
  return pagina.getByRole("button", { name: TEXTOS_DO_WIFI.wifi, exact: true });
}

export function folhaDoWifi(pagina: Page) {
  return pagina.getByRole("dialog");
}

export function ligacaoDeSalto(pagina: Page) {
  return pagina.getByRole("link", { name: TEXTOS_DO_WIFI.saltar });
}

export function botaoDeCopiar(pagina: Page) {
  return pagina.getByRole("button", { name: TEXTOS_DO_WIFI.copiar });
}

/** O `<h1> Ementa`, que é o que o `pt-cabecalho` do `<main>` protege. */
export function tituloDaEmenta(pagina: Page) {
  // P-01 (ADR 0025): o título da ementa passou de `<h2>` a `<h1>`.
  return pagina.getByRole("heading", { name: TEXTOS_DA_EMENTA.titulo, level: 1 });
}

/**
 * Abre a Folha e espera que ela esteja mesmo aberta.
 *
 * Sem a espera, a medição seguinte pode acontecer a meio da animação de
 * subida e medir uma Folha a caminho — que é uma falha de temporização a
 * passar por uma falha de desenho.
 */
export async function abrirAFolha(pagina: Page): Promise<void> {
  // O guarda antes do toque: sem ele, um cabeçalho sem botão dá um teste
  // pendurado 30 s que acaba em «locator.click: Test timeout exceeded» — uma
  // mensagem sobre o Playwright, e não sobre o ecrã.
  await expect(
    botaoDoWifi(pagina),
    "não encontrei o botão «WiFi» no cabeçalho: isto é a ausência do botão, não uma " +
      "Folha que não abriu",
  ).toBeVisible({ timeout: 5_000 });

  await botaoDoWifi(pagina).click();
  await expect(folhaDoWifi(pagina)).toBeVisible();
  await expect(
    folhaDoWifi(pagina).getByRole("heading", { name: TEXTOS_DO_WIFI.wifi }),
  ).toBeVisible();
}

/**
 * Uma `navigator.clipboard` que recusa sempre, instalada antes do `goto`.
 *
 * É o caminho de 8.1 que se pode exercitar num browser sem pedir permissões:
 * a API existe, a promessa é recusada, e o que se mede é o que o ecrã faz a
 * seguir — a frase de falha, e o botão que não se mexeu.
 */
export async function recusarACopia(pagina: Page): Promise<void> {
  await pagina.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: () =>
          Promise.reject(new DOMException("Write permission denied.", "NotAllowedError")),
      },
    });
  });
}

/**
 * O valor computado de um token de comprimento, em píxeis.
 *
 * Mede-o como o browser o mediria — com um elemento a sério — em vez de
 * repetir a conta em JavaScript. Devolve `0` quando não se conseguiu
 * resolver, e quem chama **tem de** distinguir isso de "o token é zero":
 * ver o guarda em `e2e/cabecalho.spec.ts`.
 */
export function medirToken(pagina: Page, nome: string): Promise<{ bruto: string; altura: number }> {
  return pagina.evaluate((token) => {
    const bruto = getComputedStyle(document.documentElement).getPropertyValue(token).trim();
    const regua = document.createElement("div");
    regua.style.height = bruto;
    regua.style.position = "absolute";
    document.body.append(regua);
    const altura = regua.getBoundingClientRect().height;
    regua.remove();
    return { bruto, altura };
  }, nome);
}

/**
 * P-01 (ADR 0025): o cartão de cima da inicial, o único `.superficie-destaque`
 * que contém o «Ver o menu» (os cartões dos eventos usam a mesma classe).
 */
export function cartaoDeCimaDaInicial(pagina: Page): Locator {
  return pagina.locator(".superficie-destaque", { has: pagina.locator("#ver-a-ementa") });
}
