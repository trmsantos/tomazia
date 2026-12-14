import { readFileSync } from "node:fs";
import { join } from "node:path";

import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { SETE_FOTOS } from "../src/testes/galeria";
import {
  botaoDeEnviarFoto,
  botaoEnviarUmaFoto,
  campoDeFoto,
  dialogoAberto,
  fingirAGaleria,
  fingirOEnvioDeFotos,
  gerarImagemNaPagina,
} from "./apoio/galeria";
import { cartoes, fingirEmentaFixa } from "./apoio/ementa";

// P-01, Menu (Tomás 2026-11-30): o texto visível diz «menu» e o endereço é `/menu`; os nomes internos ficam.

/**
 * A pré-visualização da foto sob a CSP **de produção**.
 *
 * O servidor de desenvolvimento não aplica CSP, por isso um `blob:` em
 * `<img src>` funcionava aqui e era bloqueado em produção
 * (`img-src 'self' data:`, ADR 0008). Este teste serve o pacote construído
 * (porta 8076, ver `playwright.config.ts`) com o cabeçalho **lido de
 * `deploy/htaccess.exemplo`**, e por isso acompanha a CSP se ela mudar.
 */
const BASE = "http://localhost:8076";

function cspDoHtaccess(): string {
  const texto = readFileSync(
    join(import.meta.dirname, "..", "..", "deploy", "htaccess.exemplo"),
    "utf8",
  );
  const linhas = texto
    .split("\n")
    .filter((linha) => /^\s*Header always set Content-Security-Policy\s+"/.test(linha));
  // Uma e só uma: se houver zero ou duas, não sabemos qual é a verdadeira.
  expect(linhas, "tem de haver exatamente uma linha de CSP no htaccess.exemplo").toHaveLength(1);
  const valor = /"([^"]+)"/.exec(linhas[0] ?? "")?.[1];
  expect(valor, "o valor da CSP tem de se conseguir ler").toBeDefined();
  return valor ?? "";
}

// P-01 (ADR 0025): a CSP aplica-se ao documento do caminho pedido; a ementa
// tem o seu (`/menu`).
async function aplicarACsp(pagina: Page, csp: string, caminho = "/"): Promise<void> {
  await pagina.route(`${BASE}${caminho}`, async (rota) => {
    const resposta = await rota.fetch();
    await rota.fulfill({
      response: resposta,
      headers: { ...resposta.headers(), "content-security-policy": csp },
    });
  });
}

test("com a CSP de produção, a pré-visualização da foto carrega e não há violações", async ({
  page,
}) => {
  const csp = cspDoHtaccess();
  const violacoes: string[] = [];
  page.on("console", (mensagem) => {
    if (/content security policy/i.test(mensagem.text())) violacoes.push(mensagem.text());
  });
  page.on("pageerror", (erro) => {
    violacoes.push(`pageerror: ${erro.message}`);
  });

  await aplicarACsp(page, csp);
  await fingirAGaleria(page, SETE_FOTOS);
  await fingirOEnvioDeFotos(page);
  const resposta = await page.goto(`${BASE}/`);
  expect(
    resposta?.headers()["content-security-policy"],
    "o cabeçalho da CSP tem de ter chegado com o documento",
  ).toBe(csp);

  // O arranque da página não pode ter violações: só depois vem o controlo.
  expect(violacoes, "o arranque da página não pode violar a CSP").toEqual([]);

  // Controlo positivo (regra 10): "sem violações" e "a CSP não foi
  // aplicada" dariam o mesmo verde. Um blob: tem de ser mesmo bloqueado.
  const blobBloqueado = await page.evaluate(
    () =>
      new Promise<boolean>((resolver) => {
        const url = URL.createObjectURL(new Blob(["x"], { type: "image/gif" }));
        const img = new Image();
        img.onerror = () => {
          resolver(img.naturalWidth === 0);
        };
        img.onload = () => {
          resolver(false);
        };
        img.src = url;
      }),
  );
  expect(blobBloqueado, "a CSP não foi aplicada: um blob: em <img> devia ser bloqueado").toBe(true);
  // A violação deste controlo é esperada; só contam as que vêm a seguir.
  await expect
    .poll(() => violacoes.some((v) => v.includes("blob:")), {
      message: "a violação do controlo (blob:) tem de aparecer na consola",
    })
    .toBe(true);
  violacoes.length = 0;

  await botaoEnviarUmaFoto(page).click();
  await expect(dialogoAberto(page)).toBeVisible();

  const imagem = await gerarImagemNaPagina(page, { largura: 3000, altura: 2000 });
  await campoDeFoto(page).setInputFiles({
    name: "foto.jpg",
    mimeType: "image/jpeg",
    buffer: imagem,
  });
  await expect(botaoDeEnviarFoto(page)).not.toHaveAttribute("aria-disabled", "true", {
    timeout: 15_000,
  });

  const previa = dialogoAberto(page).locator("img");
  await expect(previa).toBeVisible();
  await expect(previa).toHaveAttribute("src", /^data:/);
  await expect
    .poll(() => previa.evaluate((el: HTMLImageElement) => el.naturalWidth), {
      message: "a pré-visualização tem de carregar (naturalWidth > 0)",
    })
    .toBeGreaterThan(0);

  expect(violacoes, "nenhuma violação da CSP na consola").toEqual([]);
});

/**
 * P-01 (ADR 0025): a ementa tem endereço próprio, e a CSP de produção tem de
 * valer lá como vale na inicial. O fallback do SPA serve `/menu` (o
 * `deploy/htaccess.exemplo` não muda) e a página arranca sem violações.
 */
test("com a CSP de produção, /menu abre sem violações e o «Ver o menu» também", async ({
  page,
}) => {
  const csp = cspDoHtaccess();
  const violacoes: string[] = [];
  page.on("console", (mensagem) => {
    if (/content security policy/i.test(mensagem.text())) violacoes.push(mensagem.text());
  });
  page.on("pageerror", (erro) => {
    violacoes.push(`pageerror: ${erro.message}`);
  });

  await aplicarACsp(page, csp, "/menu");
  await aplicarACsp(page, csp, "/");
  await fingirAGaleria(page, SETE_FOTOS);
  await fingirEmentaFixa(page);

  const resposta = await page.goto(`${BASE}/menu`);
  expect(resposta?.status(), "o fallback do SPA tem de servir /menu").toBe(200);
  expect(
    resposta?.headers()["content-security-policy"],
    "o cabeçalho da CSP tem de ter chegado com o documento de /menu",
  ).toBe(csp);
  await expect(page.getByRole("heading", { name: "Menu", level: 1 })).toBeVisible();
  await expect(cartoes(page).first(), "guarda: a ementa tem de ter chegado").toBeVisible();

  // Controlo positivo (regra 10), como no teste de cima: sem ele, "sem
  // violações" e "a CSP não foi aplicada" davam o mesmo verde.
  const blobBloqueado = await page.evaluate(
    () =>
      new Promise<boolean>((resolver) => {
        const url = URL.createObjectURL(new Blob(["x"], { type: "image/gif" }));
        const img = new Image();
        img.onerror = () => {
          resolver(img.naturalWidth === 0);
        };
        img.onload = () => {
          resolver(false);
        };
        img.src = url;
      }),
  );
  expect(blobBloqueado, "a CSP não foi aplicada: um blob: em <img> devia ser bloqueado").toBe(true);
  await expect
    .poll(() => violacoes.some((v) => v.includes("blob:")), {
      message: "a violação do controlo (blob:) tem de aparecer na consola",
    })
    .toBe(true);
  expect(
    violacoes.filter((v) => !v.includes("blob:")),
    "/menu não pode violar a CSP",
  ).toEqual([]);
  violacoes.length = 0;

  // Na inicial, tocar no «Ver o menu» também não gera violações.
  const inicial = await page.goto(`${BASE}/`);
  expect(inicial?.status(), "não consegui abrir «/»").toBe(200);
  expect(
    inicial?.headers()["content-security-policy"],
    "o cabeçalho da CSP tem de ter chegado com o documento de «/»",
  ).toBe(csp);
  const ver = page.locator("#ver-a-ementa");
  await expect(ver, "guarda: não encontrei o «Ver o menu»").toBeVisible();
  await ver.click();
  await expect(page.getByRole("heading", { name: "Menu", level: 1 })).toBeVisible();
  expect(violacoes, "o «Ver o menu» não pode gerar violações da CSP").toEqual([]);
});

/**
 * R-05 (ADR 0032): o vídeo do fundo sob a CSP **de produção**. Sem `media-src`,
 * o `default-src 'none'` bloqueava-o. O teste prova duas coisas: que o
 * `media-src 'self'` chega, e que o `.mp4` sai do build em `/assets/`, servido
 * pelo mesmo servidor.
 */
test("com a CSP de produção, o vídeo do fundo carrega e não há violações", async ({ page }) => {
  const csp = cspDoHtaccess();
  const mensagens: string[] = [];
  page.on("console", (mensagem) => {
    mensagens.push(mensagem.text());
  });
  page.on("pageerror", (erro) => {
    mensagens.push(`pageerror: ${erro.message}`);
  });

  await aplicarACsp(page, csp);
  await fingirAGaleria(page, SETE_FOTOS);
  const resposta = await page.goto(`${BASE}/`, { waitUntil: "load" });
  expect(
    resposta?.headers()["content-security-policy"],
    "o cabeçalho da CSP tem de ter chegado com o documento",
  ).toBe(csp);
  expect(csp, "guarda: a CSP lida tem de ter o media-src 'self'").toContain("media-src 'self'");

  const video = page.locator("video");
  await expect(video, "guarda: o fundo tem de ter um só <video>").toHaveCount(1);
  // O `src` só aparece depois do `load`; o ficheiro tem de estar em /assets/.
  await expect(video).toHaveAttribute("src", /^\/assets\/.+\.mp4$/, { timeout: 15_000 });
  await expect
    .poll(() => video.evaluate((el: HTMLVideoElement) => el.readyState), {
      message: "o vídeo tem de chegar a readyState >= 2 (dados do fotograma atual)",
      timeout: 15_000,
    })
    .toBeGreaterThanOrEqual(2);

  const bloqueios = mensagens.filter((m) => /content.security.policy|media-src/i.test(m));
  expect(bloqueios, "nenhuma violação da CSP, nem do media-src").toEqual([]);
});
