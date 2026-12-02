import { expect, test } from "@playwright/test";

import { TEXTOS_DA_GESTAO as TG } from "../src/testes/gestao";
import { AGORA } from "../src/testes/eventos";
import { fingirApiDeSessao } from "./apoio/gestao";
import { fingirApiDeClientes } from "./apoio/gestao-clientes";

/**
 * R-03b — o anel do título de destino depois de entrar com o teclado.
 *
 * O `<h1 tabindex="-1">` recebe o foco por programa (anúncio ao leitor de ecrã,
 * R-03 D5) e, depois de um Enter no formulário, o browser trata-o como foco de
 * teclado: o `:focus-visible` global desenha o anel. Com o padding no próprio
 * `<h1>` (e o `<h1>` em bloco, a toda a largura) o anel era um retângulo que
 * envolvia o padding e a linha toda, colado ao topo da janela a 1024. O anel
 * tem de ficar justo ao texto: o padding vive no invólucro, não dentro do anel.
 */
test.use({ viewport: { width: 1024, height: 768 } });

test("depois de entrar com o Enter, o anel do título não envolve o padding nem toca o topo", async ({
  page,
}) => {
  const sessao = await fingirApiDeSessao(page);
  await fingirApiDeClientes(page, { sessao });
  await page.clock.install({ time: AGORA });
  await page.goto("/gestao/entrar");

  await page.getByLabel(TG.etiquetaUtilizador, { exact: true }).fill("dono");
  await page.getByLabel(TG.etiquetaPassword, { exact: true }).fill("password-de-teste");
  await page.getByLabel(TG.etiquetaPassword, { exact: true }).press("Enter");

  const titulo = page.getByRole("heading", { level: 1, name: "Início" });
  await expect(titulo).toBeFocused();
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await page.screenshot({ path: process.env.CAPTURA_DO_ANEL ?? "test-results/anel-do-titulo.png" });

  const medidas = await titulo.evaluate((h1) => {
    const estilo = getComputedStyle(h1);
    const caixa = h1.getBoundingClientRect();
    const deslocamento = Number.parseFloat(estilo.outlineOffset);
    const largura = Number.parseFloat(estilo.outlineWidth);
    // O texto, medido num intervalo: a caixa real das letras.
    const intervalo = document.createRange();
    intervalo.selectNodeContents(h1);
    const texto = intervalo.getBoundingClientRect();
    const margem = deslocamento + largura;
    return {
      estiloDoAnel: estilo.outlineStyle,
      anelEmCima: caixa.top - margem,
      textoEmCima: texto.top,
      paddingVertical:
        Number.parseFloat(estilo.paddingTop) + Number.parseFloat(estilo.paddingBottom),
      larguraDoElemento: caixa.width,
      larguraDoTexto: texto.width,
      cimaDoMain: document.querySelector("main")?.getBoundingClientRect().top ?? Number.NaN,
      alturaDoElemento: caixa.height,
      alturaDoTexto: texto.height,
      margem,
    };
  });

  // O anel existe (acessibilidade): só a forma é que muda.
  expect(medidas.estiloDoAnel).not.toBe("none");
  // Sem padding dentro do anel: a caixa do h1 é a do texto (± 2 px de arredondamento).
  expect(medidas.paddingVertical).toBe(0);
  expect(medidas.alturaDoElemento).toBeLessThanOrEqual(medidas.alturaDoTexto + 2);
  // Justo ao texto na largura: não a linha toda.
  expect(medidas.larguraDoElemento).toBeLessThanOrEqual(medidas.larguraDoTexto + 2);
  // E o anel não toca o topo da janela.
  expect(medidas.anelEmCima).toBeGreaterThanOrEqual(16);
});
