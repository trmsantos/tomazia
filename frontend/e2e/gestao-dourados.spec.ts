import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { medirDourados, medirNaFolha, provaDoMedidor } from "./apoio/dourados";
import {
  type Ecra,
  ECRAS,
  ESTADOS_EXTRA,
  FOLHAS,
  MEDIDAS,
  ecraChamado,
  esperarAnimacoes,
} from "./apoio/gestao-ecras";

/**
 * R-03, Tarefa 9 — "um só dourado por ecrã", medido pela cor computada (R-03.md 6;
 * critério 9.2), em todos os ecrãs e em todas as Folhas da gestão, a 390 × 844 e a
 * 1024 × 768.
 *
 * **Prova:**
 * 1. em cada ecrã o medidor funciona (`provaDoMedidor`, um dourado plantado tem de
 *    ser apanhado) e leu o ecrã (`vistos > 20`): um zero quer dizer "medi e não
 *    havia", nunca "não li" (regra 10);
 * 2. os dourados alcançáveis são no máximo um, e **todos** os dourados pintados,
 *    alcançáveis ou não, são `[data-variante="dourado"]`;
 * 3. onde o ecrã tem a sua ação dourada, há exatamente um e é ela, pelo nome e
 *    pelo fundo computado; nos outros, zero;
 * 4. com cada Folha aberta, parada e com o principal inteiro na janela
 *    (`medirNaFolha`), zero dourados alcançáveis, e o principal tem o fundo
 *    esperado lido no painel da Folha;
 * 5. a abrir a gestão (o esqueleto): zero.
 *
 * **Deixa passar:** um dourado com menos de 8 × 8 px (o medidor não os conta: não
 * competem com uma ação) e um que só apareça a meio de uma animação.
 */

/** O fundo computado do controlo é o dourado-latão computado no mesmo âmbito. */
async function fundoEDourado(page: Page, dourado: NonNullable<Ecra["dourado"]>) {
  return page
    .getByRole(dourado.papel, { name: dourado.nome, exact: true })
    .first()
    .evaluate((no) => {
      const prova = document.createElement("span");
      prova.style.color = "var(--cor-dourado-latao)";
      no.parentElement?.append(prova);
      const dourado = getComputedStyle(prova).color;
      prova.remove();
      return {
        fundo: getComputedStyle(no).backgroundColor,
        dourado,
        variante: no.getAttribute("data-variante"),
      };
    });
}

async function semDouradoAlcancavel(page: Page, onde: string): Promise<void> {
  await provaDoMedidor(page);
  const medicao = await medirDourados(page);
  expect(medicao.vistos, `[${onde}] guarda: o medidor leu o ecrã`).toBeGreaterThan(20);
  expect(
    medicao.dourados.filter((d) => d.alcancavel).map((d) => d.descricao),
    `[${onde}] nenhum dourado alcançável (R-03, D1)`,
  ).toEqual([]);
}

for (const { largura, altura, toque } of MEDIDAS) {
  test.describe(`um só dourado (R-03.md 6), a ${String(largura)} × ${String(altura)}`, () => {
    test.use({ viewport: { width: largura, height: altura }, isMobile: toque, hasTouch: toque });

    for (const ecra of ECRAS) {
      test(`${ecra.nome}: ${ecra.dourado === null ? "nenhum dourado" : `só «${ecra.dourado.nome}»`}`, async ({
        page,
      }) => {
        await ecra.abrir(page);

        await provaDoMedidor(page);
        const medicao = await medirDourados(page);
        expect(medicao.vistos, `[${ecra.nome}] guarda: o medidor leu o ecrã`).toBeGreaterThan(20);

        expect(
          medicao.dourados.filter((d) => !d.dourado).map((d) => d.descricao),
          `[${ecra.nome}] todo o dourado pintado é a variante declarada (data-variante)`,
        ).toEqual([]);

        const alcancaveis = medicao.dourados.filter((d) => d.alcancavel);
        expect(
          alcancaveis.length,
          `[${ecra.nome}] no máximo um dourado: ${alcancaveis.map((d) => d.descricao).join(", ")}`,
        ).toBeLessThanOrEqual(1);

        if (ecra.dourado === null) {
          expect(
            alcancaveis.map((d) => d.descricao),
            `[${ecra.nome}] este ecrã não tem ação dourada`,
          ).toEqual([]);
          await expect(page.locator('[data-variante="dourado"]')).toHaveCount(0);
        } else {
          expect(alcancaveis, `[${ecra.nome}] exatamente um dourado`).toHaveLength(1);
          const cores = await fundoEDourado(page, ecra.dourado);
          expect(cores.dourado, "guarda: li o token do dourado").not.toBe("");
          expect(cores.variante, `[${ecra.nome}] «${ecra.dourado.nome}» é a variante dourada`).toBe(
            "dourado",
          );
          expect(cores.fundo, `[${ecra.nome}] «${ecra.dourado.nome}» está pintado de dourado`).toBe(
            cores.dourado,
          );
        }
      });
    }

    for (const estado of ESTADOS_EXTRA) {
      test(`${estado.nome}: nenhum dourado`, async ({ page }) => {
        await ecraChamado(estado.ecra).abrir(page);
        await estado.entrar(page);
        await esperarAnimacoes(page);
        await semDouradoAlcancavel(page, estado.nome);
      });
    }

    for (const folha of FOLHAS) {
      test(`Folha de ${folha.nome} (${folha.ecra}): nenhum dourado`, async ({ page }) => {
        await ecraChamado(folha.ecra).abrir(page);
        const dialogo = await folha.abrir(page);
        await medirNaFolha(
          page,
          `Folha de ${folha.nome}`,
          folha.principal(dialogo),
          (onde) => semDouradoAlcancavel(page, onde),
          folha.principalEsperado,
        );
      });
    }

    test("a abrir a gestão (o esqueleto): nenhum dourado", async ({ page }) => {
      // O `/auth/eu` fica sem resposta: a abertura fica no esqueleto (R-03, 3.2).
      await page.route("**/api/auth/eu", () => undefined);
      await page.goto("/gestao");
      await expect(page.locator("main[aria-busy='true']")).toBeVisible();
      await esperarAnimacoes(page);
      await provaDoMedidor(page);
      const medicao = await medirDourados(page);
      // O esqueleto não tem texto nem controlos: os blocos e a barra. Ler alguma
      // coisa é o guarda; o número é o que o esqueleto tem, não um limiar.
      expect(medicao.vistos, "guarda: o medidor leu o esqueleto").toBeGreaterThan(5);
      expect(
        medicao.dourados.map((d) => d.descricao),
        "nenhum dourado a abrir",
      ).toEqual([]);
    });
  });
}
