// @vitest-environment node
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer, request as pedidoHttp } from "node:http";
import type { IncomingHttpHeaders } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { gunzipSync } from "node:zlib";

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { preview } from "vite";
import type { PreviewServer } from "vite";

/**
 * O `vite preview` é o que o Lighthouse mede no CI (F3-07). Tem de servir o
 * `media/` como o desenvolvimento e comprimir com gzip como a produção.
 */
const RAIZ = resolve(import.meta.dirname, "..", "..");
const MEDIA = resolve(RAIZ, "..", "backend", "var", "media");

interface Resposta {
  estado: number;
  cabecalhos: IncomingHttpHeaders;
  corpo: Buffer;
}

function pedir(
  porta: number,
  caminho: string,
  cabecalhos: Record<string, string> = {},
): Promise<Resposta> {
  return new Promise((ok, falha) => {
    // `http.request` e não `fetch`: o `fetch` normaliza `..` e `%2e%2e` no
    // caminho e o teste das guardas deixava de enviar o que diz enviar. O
    // `fetch` também descomprime sozinho e esconde o `Content-Encoding`.
    const r = pedidoHttp(
      { host: "127.0.0.1", port: porta, path: caminho, headers: cabecalhos },
      (res) => {
        const partes: Buffer[] = [];
        res.on("data", (p: Buffer) => partes.push(p));
        res.on("end", () =>
          ok({
            estado: res.statusCode ?? 0,
            cabecalhos: res.headers,
            corpo: Buffer.concat(partes),
          }),
        );
        res.on("error", falha);
      },
    );
    r.on("error", falha);
    r.end();
  });
}

function portaLivre(): Promise<number> {
  return new Promise((ok, falha) => {
    const s = createServer();
    s.on("error", falha);
    s.listen(0, "127.0.0.1", () => {
      const { port } = s.address() as AddressInfo;
      s.close(() => ok(port));
    });
  });
}

let servidor: PreviewServer;
let porta: number;
let pasta: string;
const ficheirosCriados: string[] = [];
// Variáveis da shell que mudavam o alvo da API e a pasta do media: o teste
// assume os valores por omissão (8070 e backend/var/media).
const VARIAVEIS_DA_SHELL = ["TOMAZIA_MEDIA_DIR", "TOMAZIA_PORTA_DA_API"] as const;
const guardadas: Partial<Record<(typeof VARIAVEIS_DA_SHELL)[number], string>> = {};
const JS = `export const x = "${"abc".repeat(500)}";\n`;

beforeAll(async () => {
  for (const nome of VARIAVEIS_DA_SHELL) {
    guardadas[nome] = process.env[nome];
    delete process.env[nome];
  }
  pasta = mkdtempSync(join(tmpdir(), "tomazia-preview-"));
  // Acima de 1024 bytes, o limiar da compressão nativa do `vite preview`.
  writeFileSync(
    join(pasta, "index.html"),
    `<!doctype html><title>t</title>${"<p>x</p>".repeat(300)}`,
  );
  mkdirSync(join(pasta, "assets"));
  writeFileSync(join(pasta, "assets", "app.js"), JS);
  writeFileSync(join(pasta, "assets", "foto.webp"), Buffer.alloc(2000, 7));

  porta = await portaLivre();
  servidor = await preview({
    root: RAIZ,
    configFile: join(RAIZ, "vite.config.ts"),
    build: { outDir: pasta },
    preview: { port: porta, strictPort: true, host: "127.0.0.1" },
  });
});

afterAll(async () => {
  for (const nome of VARIAVEIS_DA_SHELL) {
    const valor = guardadas[nome];
    if (valor === undefined) delete process.env[nome];
    else process.env[nome] = valor;
  }
  await servidor?.close();
  rmSync(pasta, { recursive: true, force: true });
  for (const f of ficheirosCriados) rmSync(f, { force: true });
});

describe("media/ no preview", () => {
  it("(a) serve um .webp de backend/var/media com image/webp e nosniff", async () => {
    mkdirSync(MEDIA, { recursive: true });
    const nome = `${randomUUID()}.webp`;
    const caminho = join(MEDIA, nome);
    ficheirosCriados.push(caminho);
    writeFileSync(caminho, Buffer.from("RIFFxxxxWEBP"));
    const r = await pedir(porta, `/media/${nome}`);
    expect(r.estado).toBe(200);
    expect(r.cabecalhos["content-type"]).toBe("image/webp");
    expect(r.cabecalhos["x-content-type-options"]).toBe("nosniff");
    expect(r.corpo.toString()).toBe("RIFFxxxxWEBP");
  });

  it.each([
    "/media/../vite.config.ts",
    "/media/%2e%2e/vite.config.ts",
    "/media/..%2fvite.config.ts",
  ])("(b) %s não serve o ficheiro", async (caminho) => {
    const r = await pedir(porta, caminho);
    expect(r.corpo.toString()).not.toContain("servirMediaEmDesenvolvimento");
    expect(r.cabecalhos["content-type"] ?? "").not.toMatch(/javascript|typescript/);
  });

  it("(b) um nome com extensão fora da lista branca não é servido", async () => {
    const r = await pedir(porta, "/media/qualquer.txt");
    expect(r.cabecalhos["x-content-type-options"]).toBeUndefined();
    expect(existsSync(join(MEDIA, "qualquer.txt"))).toBe(false);
  });

  it("(c) /api/ vai para o uvicorn em 127.0.0.1:8070 e o rewrite tira o /api", () => {
    // Não se abre um servidor falso na 8070: a porta é a do uvicorn de quem
    // desenvolve, e ocupada daria uma falha que nada tem que ver com o
    // código. Verifica-se a configuração que o preview de facto resolveu.
    const proxy = servidor.config.preview.proxy as Record<
      string,
      { target: string; rewrite: (c: string) => string }
    >;
    const regra = proxy["^/api/"];
    expect(regra, "o preview tem de herdar o proxy de /api").toBeDefined();
    expect(regra?.target).toBe("http://127.0.0.1:8070");
    expect(regra?.rewrite("/api/health")).toBe("/health");
  });
});

describe("compressão no preview", () => {
  it("(d) um .js com Accept-Encoding: gzip vem em gzip e descomprime para o original", async () => {
    const r = await pedir(porta, "/assets/app.js", { "Accept-Encoding": "gzip" });
    expect(r.estado).toBe(200);
    expect(r.cabecalhos["content-encoding"]).toBe("gzip");
    expect(r.cabecalhos["content-length"]).toBeUndefined();
    expect(gunzipSync(r.corpo).toString()).toBe(JS);
  });

  it("(d) o index.html também vem em gzip", async () => {
    const r = await pedir(porta, "/", { "Accept-Encoding": "gzip, deflate, br" });
    expect(r.cabecalhos["content-encoding"]).toBe("gzip");
    expect(gunzipSync(r.corpo).toString()).toContain("<title>t</title>");
  });

  it("(d) sem Accept-Encoding vem sem compressão", async () => {
    const r = await pedir(porta, "/assets/app.js");
    expect(r.cabecalhos["content-encoding"]).toBeUndefined();
    expect(r.corpo.toString()).toBe(JS);
  });

  it("(d) um .webp nunca vem comprimido", async () => {
    const r = await pedir(porta, "/assets/foto.webp", { "Accept-Encoding": "gzip" });
    expect(r.estado).toBe(200);
    expect(r.cabecalhos["content-encoding"]).toBeUndefined();
    expect(r.corpo.equals(Buffer.alloc(2000, 7))).toBe(true);
  });
});
