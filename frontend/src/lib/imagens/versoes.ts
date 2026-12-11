/**
 * As versões pequenas de uma imagem pública (F3-12, ADR 0030).
 *
 * O backend grava, ao lado de cada original `<nome>.webp`, as versões
 * `<nome sem .webp>-480.webp`, `-640.webp` e `-960.webp`. Os nomes derivam-se do
 * original, por isso o contrato da API não mudou e o frontend não sabe se elas
 * existem: quem usa este `srcset` tem de voltar ao original quando a versão
 * falha (o `onError` do cartaz e da foto do slide).
 *
 * Só há versões de nomes do padrão da app, o mesmo `fullmatch` do backend
 * (`app/services/imagens.py`). As imagens importadas do site antigo (F2-08),
 * como `fados.jpg`, ficam só com o original: um padrão mais largo punha o
 * browser a pedir ficheiros que nunca existiram, e a pagar um 404 por imagem.
 */

/** As larguras das versões, em px. 640 é a que serve o telemóvel do Lighthouse (DPR 1,75). */
export const LARGURAS_DAS_VERSOES = [480, 640, 960] as const;

/** Uma foto (`uuid4().hex`) ou um cartaz (`cartaz-` + o mesmo), o nome inteiro. */
const NOME_DA_APP = /^((?:cartaz-)?[0-9a-f]{32})\.webp$/;

/** O `srcset` das três versões, ou `undefined` para um nome que não as tem. */
export function srcsetDe(ficheiro: string): string | undefined {
  const base = NOME_DA_APP.exec(ficheiro)?.[1];
  if (base === undefined) return undefined;
  return LARGURAS_DAS_VERSOES.map(
    (largura) => `/media/${base}-${String(largura)}.webp ${String(largura)}w`,
  ).join(", ");
}
