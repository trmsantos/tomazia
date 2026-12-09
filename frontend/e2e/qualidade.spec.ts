import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { CAMINHO_DA_EMENTA, rotaDe } from "../src/lib/rota";
import type { Pagina } from "../src/lib/rota";
import { ROTAS_DA_GESTAO } from "../src/pages/gestao/navegacao";
import { descreverViolacao, violacoesSerias } from "./apoio/axe";
import { guardar, PASTA } from "./apoio/capturas";
import { ECRAS_PUBLICOS } from "./apoio/ecras-publicos";
import { ECRAS, esperarAnimacoes } from "./apoio/gestao-ecras";
import { existsSync } from "node:fs";

/**
 * F3-07 — o axe (Q-03) e uma captura 390 × 844 de cada ecrã, público e da gestão.
 * É o que o job `e2e` do CI corre com `--grep @ci`.
 */

test.use({ locale: "pt-PT", channel: "chromium", launchOptions: { args: ["--lang=pt-PT"] } });

type Item = {
  grupo: string;
  nome: string;
  abrir: (page: Page) => Promise<void>;
};

function slug(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

const ITENS: readonly Item[] = [
  ...ECRAS_PUBLICOS.map((e) => ({ grupo: "público", nome: e.nome, abrir: e.abrir })),
  ...ECRAS.map((e) => ({ grupo: "gestão", nome: e.nome, abrir: e.abrir })),
];
const nomeDaCaptura = (i: Item): string => `Q-390-${slug(i.grupo)}-${slug(i.nome)}`;
const NOMES_DAS_CAPTURAS = ITENS.map(nomeDaCaptura);

const caminhosVistos = new Set<string>();

test.describe.serial("qualidade ponta a ponta", () => {
  ITENS.forEach((item) => {
    test(`${item.grupo}: ${item.nome}`, { tag: "@ci" }, async ({ page }) => {
      await item.abrir(page);
      caminhosVistos.add(new URL(page.url()).pathname);
      await esperarAnimacoes(page);
      await guardar(nomeDaCaptura(item), (c) => page.screenshot({ path: c, fullPage: true }));
      const ecra = `${item.grupo}: ${item.nome}`;
      const violacoes = await violacoesSerias(page, ecra);
      expect(
        violacoes.map((v) => descreverViolacao(ecra, v)),
        "o axe achou violações sérias ou críticas (Q-03)",
      ).toEqual([]);
    });
  });

  test("cobertura: cada rota tem um ecrã no catálogo", { tag: "@ci" }, () => {
    const paginas: Record<Pagina, string> = { inicial: "/", ementa: CAMINHO_DA_EMENTA };
    const publicas = Object.entries(paginas).map(([pagina, caminho]) => {
      expect(rotaDe(caminho).pagina, `«${caminho}» devia ser a página «${pagina}»`).toBe(pagina);
      return caminho;
    });
    const esperados = [...publicas, ...ROTAS_DA_GESTAO, "/gestao/entrar"];
    expect(esperados.length, "a lista do que devia estar coberto está vazia").toBeGreaterThan(0);
    const emFalta = esperados.filter((r) => !caminhosVistos.has(r));
    expect(emFalta, `rotas sem ecrã no catálogo da qualidade: ${emFalta.join(", ")}`).toEqual([]);
  });

  test("controlo positivo: o axe apanha uma imagem sem alt", { tag: "@ci" }, async ({ page }) => {
    await page.goto("about:blank");
    await page.setContent("<!doctype html><html lang='pt-PT'><body><img src='x'></body></html>");
    const violacoes = await violacoesSerias(page, "controlo");
    expect(violacoes.length, "o axe devia ter apanhado a imagem sem alt").toBeGreaterThanOrEqual(1);
  });

  test("contagem: uma captura por ecrã", { tag: "@ci" }, () => {
    expect(new Set(NOMES_DAS_CAPTURAS).size, "dois ecrãs com a mesma captura").toBe(ITENS.length);
    const emFalta = NOMES_DAS_CAPTURAS.filter((n) => !existsSync(`${PASTA}/${n}.png`));
    expect(emFalta, `capturas que não foram escritas: ${emFalta.join(", ")}`).toEqual([]);
  });
});
