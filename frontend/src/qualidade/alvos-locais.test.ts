// @vitest-environment node
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, sep } from "node:path";
import { describe, expect, it } from "vitest";

import {
  VARIAVEL_MEDIA_DIR,
  VARIAVEL_PORTA_DA_API,
  resolverAlvoDaApi,
  resolverPastaDoMedia,
} from "../../alvos-locais";

const OMISSAO = "/qualquer/backend/var/media";

describe("alvo da API do servidor local (F3-07, Task 8b)", () => {
  it("sem variável é o uvicorn da 8070", () => {
    expect(resolverAlvoDaApi({})).toBe("http://127.0.0.1:8070");
  });

  it("com a variável usa a porta dada, sempre em 127.0.0.1", () => {
    expect(resolverAlvoDaApi({ [VARIAVEL_PORTA_DA_API]: "8071" })).toBe("http://127.0.0.1:8071");
  });

  it.each(["", "abc", "0", "65536", "80 71", "8071.5", "-1", "http://x:8071"])(
    "um valor inválido («%s») lança com o nome da variável, não cai na 8070",
    (valor) => {
      expect(() => resolverAlvoDaApi({ [VARIAVEL_PORTA_DA_API]: valor })).toThrow(
        VARIAVEL_PORTA_DA_API,
      );
    },
  );
});

describe("pasta do media/ do servidor local (F3-07, Task 8b)", () => {
  it("sem variável é a de omissão", () => {
    expect(resolverPastaDoMedia(OMISSAO, {})).toBe(OMISSAO);
  });

  it("com um caminho absoluto devolve o caminho real, já normalizado", () => {
    const base = mkdtempSync(join(tmpdir(), "tomazia-media-"));
    try {
      mkdirSync(join(base, "media"));
      expect(resolverPastaDoMedia(OMISSAO, { [VARIAVEL_MEDIA_DIR]: `${base}/./media/` })).toBe(
        realpathSync(join(base, "media")),
      );
    } finally {
      rmSync(base, { recursive: true, force: true });
    }
  });

  it("por uma ligação simbólica devolve a pasta real, e um ficheiro lá dentro passa a guarda", () => {
    // No macOS o `/tmp` aponta para `/private/tmp` e o `mkdtemp` usa
    // `/var/folders` → `/private/var`. A guarda do `vite.config.ts` compara o
    // `realpath` do ficheiro com esta pasta: se ela viesse tal como foi
    // escrita, tudo dava 404 sem aviso.
    const base = mkdtempSync(join(tmpdir(), "tomazia-media-"));
    try {
      const real = join(base, "real");
      mkdirSync(real);
      writeFileSync(join(real, "foto.webp"), "x");
      const ligacao = join(base, "ligacao");
      symlinkSync(real, ligacao);

      const pasta = resolverPastaDoMedia(OMISSAO, { [VARIAVEL_MEDIA_DIR]: ligacao });
      expect(pasta).toBe(realpathSync(real));
      // A mesma comparação que o `middlewareDoMedia` faz depois do `realpathSync` do ficheiro.
      expect(realpathSync(join(ligacao, "foto.webp")).startsWith(pasta + sep)).toBe(true);
    } finally {
      rmSync(base, { recursive: true, force: true });
    }
  });

  it("uma pasta que não existe lança com o nome da variável, não serve 404 a tudo", () => {
    expect(() =>
      resolverPastaDoMedia(OMISSAO, { [VARIAVEL_MEDIA_DIR]: "/nao/existe/tomazia-media" }),
    ).toThrow(VARIAVEL_MEDIA_DIR);
  });

  it.each(["", "  ", "var/media", "./media"])(
    "um caminho vazio ou relativo («%s») lança com o nome da variável",
    (valor) => {
      expect(() => resolverPastaDoMedia(OMISSAO, { [VARIAVEL_MEDIA_DIR]: valor })).toThrow(
        VARIAVEL_MEDIA_DIR,
      );
    },
  );
});
