import { realpathSync } from "node:fs";
import { isAbsolute, resolve } from "node:path";

/**
 * Para onde o servidor do Vite (dev e `preview`) manda `/api/…` e de onde
 * serve `/media/…` (F3-07, Task 8b).
 *
 * Por omissão é o que o `CLAUDE.md` da raiz documenta: o uvicorn da porta
 * 8070 e a pasta `backend/var/media`. As duas variáveis existem para **medir**
 * (o Lighthouse) contra um backend semeado à parte, com a BD e o `MEDIA_DIR`
 * numa pasta temporária, sem parar nem tocar no uvicorn de quem desenvolve:
 *
 *     TOMAZIA_PORTA_DA_API=8071 TOMAZIA_MEDIA_DIR=/tmp/x/media npm run lighthouse
 *
 * Só o servidor local as lê. O build de produção não usa nenhuma das duas: em
 * produção `/api` é o Passenger e `/media` é o Apache.
 *
 * Regra 10: um valor posto mas inválido **lança**, com o nome da variável. Cair
 * em silêncio na 8070 media o backend errado e dava números de outra página.
 */
export const VARIAVEL_PORTA_DA_API = "TOMAZIA_PORTA_DA_API";
export const VARIAVEL_MEDIA_DIR = "TOMAZIA_MEDIA_DIR";
export const PORTA_DA_API_POR_OMISSAO = 8070;

type Ambiente = Record<string, string | undefined>;

/** `http://127.0.0.1:<porta>`. `127.0.0.1` e não `localhost`: ver o `vite.config.ts`. */
export function resolverAlvoDaApi(ambiente: Ambiente = process.env): string {
  const valor = ambiente[VARIAVEL_PORTA_DA_API];
  if (valor === undefined) return `http://127.0.0.1:${PORTA_DA_API_POR_OMISSAO}`;

  const porta = /^[0-9]{1,5}$/.test(valor) ? Number(valor) : Number.NaN;
  if (!(porta >= 1 && porta <= 65535)) {
    throw new Error(
      `${VARIAVEL_PORTA_DA_API} não é uma porta válida («${valor}»): tem de ser um número ` +
        "entre 1 e 65535. Tira a variável para usar a 8070.",
    );
  }
  return `http://127.0.0.1:${porta}`;
}

/** A pasta do `media/` servida em desenvolvimento e no `preview`. */
export function resolverPastaDoMedia(omissao: string, ambiente: Ambiente = process.env): string {
  const valor = ambiente[VARIAVEL_MEDIA_DIR];
  if (valor === undefined) return omissao;

  if (valor.trim() === "" || !isAbsolute(valor)) {
    throw new Error(
      `${VARIAVEL_MEDIA_DIR} tem de ser um caminho absoluto («${valor}»). Tira a variável ` +
        "para usar backend/var/media.",
    );
  }
  // O caminho **real**: a guarda do `vite.config.ts` compara o `realpath` de
  // cada ficheiro com esta pasta, e uma pasta sob ligação simbólica (no macOS,
  // `/tmp` → `/private/tmp`, `/var/folders` → `/private/var`) dava 404 a tudo.
  // Uma pasta que não existe lança: «não consegui procurar» não pode passar
  // por «não há ficheiros» (regra 10).
  try {
    return realpathSync(resolve(valor));
  } catch (erro) {
    throw new Error(
      `${VARIAVEL_MEDIA_DIR} aponta para uma pasta que não consigo abrir («${valor}»): ` +
        `${erro instanceof Error ? erro.message : String(erro)}`,
    );
  }
}
