// @vitest-environment node
import { resolve } from "node:path";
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

  it("com um caminho absoluto usa-o, normalizado", () => {
    expect(resolverPastaDoMedia(OMISSAO, { [VARIAVEL_MEDIA_DIR]: "/tmp/medir/./media/" })).toBe(
      resolve("/tmp/medir/media"),
    );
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
