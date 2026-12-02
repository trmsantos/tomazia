import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import { TEXTOS as T } from "../src/pages/gestao/eventos/textos";
import { AGORA } from "../src/testes/eventos";
import { eventoDeTeste, eventosDeGestaoDeTeste, type EventoGestao } from "../src/testes/gestao";
import { fingirInfoFixo } from "./apoio/cabecalho";
import { guardar } from "./apoio/capturas";
import { fingirEmentaFixa } from "./apoio/ementa";
import { fingirApiDeSessao } from "./apoio/gestao";
import {
  achatar,
  fingirApiDeEventos,
  gerarPngNaPagina,
  nomeDoCartaz,
  type Falha,
  type ServidorDeEventos,
} from "./apoio/gestao-eventos";

// Só nas capturas: 24 h e dd/mm, como o dono as vê.
test.use({ locale: "pt-PT", timezoneId: "Europe/Lisbon" });

/**
 * F4-07 — as capturas que a revisão ui-ux confirma contra `docs/ecras/F4-07.md` e que o PR abre,
 * a 390 × 844. Não comparam com imagem de referência. Vão para `test-results/capturas/`
 * (`f407-390-<nome>.png`) e copiam-se à mão para `docs/ecras/capturas/F4-07/390-<nome>.png`.
 *
 * Antes de cada captura: as animações acabadas e as imagens à vista descodificadas (uma captura
 * com a caixa ainda no esqueleto passava por «o cartaz não aparece»).
 */

const CARTAZ_ATUAL = nomeDoCartaz(0x500);
const PERDIDO = nomeDoCartaz(0x404);

function inicial(): EventoGestao[] {
  return [
    ...achatar(eventosDeGestaoDeTeste()).map((e) =>
      e.id === 11 ? { ...e, imagem: CARTAZ_ATUAL } : e,
    ),
    eventoDeTeste({
      id: 15,
      titulo: "Cartaz perdido",
      inicio: "2026-11-25T22:00:00Z",
      imagem: PERDIDO,
    }),
  ];
}

async function abrir(page: Page, falhas: Falha[] = []): Promise<ServidorDeEventos> {
  const sessao = await fingirApiDeSessao(page, { sessaoAberta: true });
  const servidor = await fingirApiDeEventos(page, {
    inicial: inicial(),
    falhas,
    sessao,
    agora: AGORA,
  });
  // O «Cartaz perdido» aponta para um ficheiro que não está em `media/` (o 404 do 4).
  servidor.ficheiros.delete(PERDIDO);
  await fingirInfoFixo(page);
  await fingirEmentaFixa(page);
  await page.clock.install({ time: AGORA });
  await page.goto("/gestao/eventos");
  await expect(page.getByRole("heading", { level: 1, name: T.titulo })).toBeVisible();
  await expect(page.getByRole("region", { name: T.proximos })).toBeVisible();
  return servidor;
}

function seccao(page: Page): Locator {
  return page.getByRole("region", { name: T.cartazTitulo, exact: true });
}
function botao(alvo: Page | Locator, nome: string): Locator {
  return alvo.getByRole("button", { name: nome, exact: true });
}

async function escolher(page: Page, rotulo: string): Promise<void> {
  const png = await gerarPngNaPagina(page);
  await seccao(page)
    .getByLabel(rotulo, { exact: true })
    .setInputFiles({ name: "cartaz.png", mimeType: "image/png", buffer: png });
  await expect(seccao(page).getByRole("img", { name: T.altCartazEscolhido })).toBeVisible();
}

async function assentar(page: Page): Promise<void> {
  await page.evaluate(async () => {
    await Promise.all(
      document
        .getAnimations()
        .filter((a) => a.effect?.getComputedTiming().iterations !== Infinity)
        .map((a) => a.finished.catch(() => undefined)),
    );
    await Promise.all(
      [...document.images]
        .filter((i) => i.getBoundingClientRect().height > 0)
        .map((i) => i.decode().catch(() => undefined)),
    );
  });
}

/** A secção a meio do ecrã (a folha faz scroll dentro dela, F4-03 11). */
async function tirar(page: Page, nome: string, alvo?: Locator): Promise<void> {
  if (alvo !== undefined) {
    await alvo.evaluate((el) => {
      el.scrollIntoView({ block: "center" });
    });
  }
  await assentar(page);
  // O foco não é o assunto destas capturas: sem ele, nenhum anel fica por acaso num campo.
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  });
  await guardar(`f407-390-${nome}`, (caminho) => page.screenshot({ path: caminho }));
}

const NOVO = { titulo: "Noite de teste com cartaz", data: "2026-11-04", hora: "21:30" };

async function novoComCartaz(page: Page): Promise<void> {
  await botao(page, T.novoEvento).tap();
  await page.getByLabel(T.etiquetaTitulo, { exact: true }).fill(NOVO.titulo);
  await page.getByLabel(T.etiquetaData, { exact: true }).fill(NOVO.data);
  await page.getByLabel(T.etiquetaHora, { exact: true }).fill(NOVO.hora);
  await escolher(page, T.escolherCartaz);
}

const ERRO = (estado: number, erro: string): Falha["resposta"] => ({
  estado,
  corpo: { erro, mensagem: "x" },
});

test.describe("telemóvel, 390 × 844", () => {
  test("criar: com cartaz escolhido; criado com o cartaz a falhar (500) e recusado (400)", async ({
    page,
  }) => {
    // Os ids que o servidor fingido dá aos dois eventos novos (o `ordem` conta por caminho).
    await abrir(page, [
      {
        metodo: "PUT",
        caminho: /\/gestao\/eventos\/1000\/cartaz$/,
        ordem: 1,
        resposta: ERRO(500, "cartaz_nao_guardado"),
      },
      {
        metodo: "PUT",
        caminho: /\/gestao\/eventos\/1001\/cartaz$/,
        ordem: 1,
        resposta: ERRO(400, "imagem_invalida"),
      },
    ]);
    await novoComCartaz(page);
    await tirar(page, "criar-com-cartaz-escolhido", seccao(page));

    await botao(page, T.publicar).tap();
    await expect(seccao(page).getByText(T.criadoCartazFalhou)).toBeVisible();
    await tirar(page, "criado-cartaz-falhou", seccao(page));
    await botao(seccao(page), T.deixarSemCartaz).tap();
    await botao(page, T.cancelar).tap();
    await expect(page.getByRole("dialog")).toHaveCount(0);

    // O 2.º PUT do servidor é recusado: o cartaz escolhido sai da caixa (§13.11).
    await novoComCartaz(page);
    await page.getByLabel(T.etiquetaTitulo, { exact: true }).fill("Outra noite de teste");
    await botao(page, T.publicar).tap();
    await expect(seccao(page).getByText(T.criadoCartazInvalido)).toBeVisible();
    await tirar(page, "criado-cartaz-recusado", seccao(page));
  });

  test("editar: sem cartaz, com pré-visualização, a enviar, enviado, com erro", async ({
    page,
  }) => {
    const servidor = await abrir(page, [
      {
        metodo: "PUT",
        caminho: /\/gestao\/eventos\/12\/cartaz$/,
        ordem: 2,
        resposta: ERRO(400, "imagem_invalida"),
      },
    ]);
    await botao(page, "Karaoke de teste").tap();
    await tirar(page, "editar-sem-cartaz", seccao(page));

    await escolher(page, T.escolherCartaz);
    await tirar(page, "editar-com-pre-visualizacao", seccao(page));

    servidor.atrasoMs = 4000;
    await botao(seccao(page), T.enviarCartaz).tap();
    await expect(botao(seccao(page), T.aEnviarCartaz)).toBeVisible();
    await tirar(page, "editar-a-enviar", seccao(page));
    await expect(seccao(page).getByText(T.cartazEnviado)).toBeVisible({ timeout: 10_000 });
    servidor.atrasoMs = 0;
    await tirar(page, "editar-cartaz-enviado", seccao(page));

    await escolher(page, T.trocarCartaz);
    await botao(seccao(page), T.enviarCartaz).tap();
    await expect(seccao(page).getByText(T.cartazInvalido)).toBeVisible();
    await tirar(page, "editar-com-erro", seccao(page));
  });

  test("editar: com cartaz, folha de retirar, cartaz que não se mostra", async ({ page }) => {
    await abrir(page);
    await botao(page, "Fado ao vivo").tap();
    await expect(seccao(page).getByRole("img", { name: T.altCartazAtual })).toBeVisible();
    await tirar(page, "editar-com-cartaz", seccao(page));

    await botao(seccao(page), T.retirarCartaz).tap();
    await expect(page.getByRole("dialog", { name: T.retirarTitulo })).toBeVisible();
    await tirar(page, "folha-retirar");
    await botao(page.getByRole("dialog", { name: T.retirarTitulo }), T.cancelar).tap();
    await botao(page, T.cancelar).tap();

    await botao(page, "Cartaz perdido").tap();
    await expect(seccao(page).getByText(T.cartazNaoSeMostra)).toBeVisible();
    await tirar(page, "cartaz-que-nao-se-mostra", seccao(page));
  });

  test("a inicial, com o cartão do evento com cartaz", async ({ page }) => {
    await abrir(page);
    await page.goto("/");
    const cartao = page
      .locator("#eventos")
      .getByRole("listitem")
      .filter({ hasText: "Fado ao vivo" });
    const img = cartao.locator("img");
    await img.scrollIntoViewIfNeeded();
    await expect
      .poll(() => img.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0))
      .toBe(true);
    await tirar(page, "inicial-com-cartaz", cartao);
  });
});
