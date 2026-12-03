/**
 * As listas do embed do Google Maps do backend, **copiadas por script** (não
 * escritas de memória) de `backend/tests/seguranca/test_maps_embed_url_so_aceita_o_embed_do_google.py`
 * (P-05): `ACEITES` e `RECUSADOS`. Os caracteres invisíveis (`\u00a0`, `\ufeff`,
 * `é`, tabulação, quebra de linha) vão escapados, para sobreviverem ao editor.
 * `enderecoDoMapa` tem de aceitar e recusar exatamente o que o backend aceita e
 * recusa. `src/lib/ligacoes/contactos.test.ts` confere, lendo o ficheiro do
 * backend, que o número de entradas ainda é este.
 *
 * Só para testes; nada em produção o importa.
 */

/** O ficheiro de origem, relativo à raiz do repositório. */
export const FICHEIRO_DE_ORIGEM_DO_MAPA =
  "backend/tests/seguranca/test_maps_embed_url_so_aceita_o_embed_do_google.py";

/** `ACEITES`: o backend guarda cada uma tal e qual. */
export const MAPA_ACEITES_PELO_BACKEND: readonly string[] = [
  "https://www.google.com/maps/embed?pb=!1m2!1s0x0%3A0x0!2sbar-de-exemplo",
  "https://www.google.com/maps/embed?pb=x",
];

/** `RECUSADOS`: o backend responde 422 a cada uma. */
export const MAPA_RECUSADOS_PELO_BACKEND: readonly string[] = [
  "http://www.google.com/maps/embed?pb=x",
  "HTTPS://www.google.com/maps/embed?pb=x",
  "https://WWW.GOOGLE.COM/maps/embed?pb=x",
  "https://www.google.com.evil.pt/maps/embed?pb=x",
  "https://evil.pt/www.google.com/maps/embed?pb=x",
  "https://evil.pt/?u=https://www.google.com/maps/embed?pb=x",
  "https://maps.google.com/maps/embed?pb=x",
  "https://google.com/maps/embed?pb=x",
  "https://utilizador@www.google.com/maps/embed?pb=x",
  "https://www.google.com@evil.pt/maps/embed?pb=x",
  "https://www.google.com:443/maps/embed?pb=x",
  "https://www.google.com/maps/embed/v1/place?pb=x",
  "https://www.google.com/maps?pb=x",
  "https://www.google.com/maps/embed?q=Estarreja",
  "https://www.google.com/maps/embed?pb=",
  "https://www.google.com/maps/embed?pb=x&output=embed",
  "https://www.google.com/maps/embed?pb=x#y",
  "https://www.google.com/maps/embed?pb=a b",
  "https://www.google.com/maps/embed?pb=a\tb",
  "https://www.google.com/maps/embed?pb=a\u00a0b",
  "https://www.google.com/maps/embed?pb=a\ufeffb",
  "https://www.google.com/maps/embed?pb=caf\u00e9",
  " https://www.google.com/maps/embed?pb=x",
  "https://www.google.com/maps/embed?pb=x\n",
  "javascript:alert(1)",
  "data:text/html,<script>alert(1)</script>",
  '<iframe src="https://www.google.com/maps/embed?pb=x"></iframe>',
];
