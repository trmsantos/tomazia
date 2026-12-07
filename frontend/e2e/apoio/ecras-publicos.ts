import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

import { TEXTOS_DA_EMENTA } from "../../src/testes/ementa";
import { TRES_EVENTOS } from "../../src/testes/eventos";
import { SETE_FOTOS } from "../../src/testes/galeria";
import { abrirAFolha, cabecalho, fingirInfoFixo } from "./cabecalho";
import { cartoes, fingirEmentaFixa } from "./ementa";
import { fingirEventosFixos, fingirOCartaz } from "./eventos";
import { fingirAGaleria, fingirOMedia } from "./galeria";

/** O catálogo dos ecrãs públicos da F3-07. `/privacidade` e `/novidades/cancelar` entram na P-03 e P-04. */

export type EcraPublico = {
  nome: string;
  caminho: string;
  abrir: (page: Page) => Promise<void>;
};

const TERCA_23H00 = new Date("2026-11-03T23:00:00Z");

async function fingirTudo(page: Page, vazia = false): Promise<void> {
  await page.clock.setFixedTime(TERCA_23H00);
  await fingirOMedia(page);
  await fingirOCartaz(page, { tipo: "chega" });
  await fingirEmentaFixa(page, vazia ? { categorias: [] } : undefined);
  await fingirEventosFixos(page, TRES_EVENTOS);
  await fingirAGaleria(page, SETE_FOTOS);
  await fingirInfoFixo(page);
}

async function ir(page: Page, caminho: string): Promise<void> {
  const resposta = await page.goto(caminho);
  expect(resposta?.status(), `não consegui abrir «${caminho}»`).toBe(200);
  await expect(cabecalho(page)).toBeVisible();
}

async function abrirInicial(page: Page): Promise<void> {
  await fingirTudo(page);
  await ir(page, "/");
  await expect(page.locator("#ver-a-ementa")).toBeVisible();
  await page.waitForLoadState("networkidle");
}

async function esperarMenu(page: Page, vazia: boolean): Promise<void> {
  await expect(page.getByRole("heading", { name: "Menu", level: 1 })).toBeVisible();
  if (vazia) await expect(page.getByText(TEXTOS_DA_EMENTA.vaziaTitulo)).toBeVisible();
  else await expect(cartoes(page).first()).toBeVisible();
  await page.waitForLoadState("networkidle");
}

export const ECRAS_PUBLICOS: readonly EcraPublico[] = [
  { nome: "Inicial", caminho: "/", abrir: abrirInicial },
  {
    nome: "Menu",
    caminho: "/menu",
    abrir: async (page) => {
      await fingirTudo(page);
      await ir(page, "/menu");
      await esperarMenu(page, false);
    },
  },
  {
    nome: "Menu vazio",
    caminho: "/menu",
    abrir: async (page) => {
      await fingirTudo(page, true);
      await ir(page, "/menu");
      await esperarMenu(page, true);
    },
  },
  {
    nome: "Menu antigo",
    caminho: "/ementa",
    abrir: async (page) => {
      await fingirTudo(page);
      await ir(page, "/ementa");
      await expect(page, "o `/ementa` antigo devia acabar em `/menu`").toHaveURL(/\/menu$/);
      await esperarMenu(page, false);
    },
  },
  {
    nome: "Folha do WiFi",
    caminho: "/",
    abrir: async (page) => {
      await fingirTudo(page);
      await ir(page, "/");
      await expect(page.locator("#ver-a-ementa")).toBeVisible();
      await abrirAFolha(page);
    },
  },
];
