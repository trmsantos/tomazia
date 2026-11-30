import type { ReactElement } from "react";

import { Cartao } from "../../../components/ui/Cartao";
import { diaEMesDoEvento, formatarDataDoEvento } from "../../../lib/formato/data-do-evento";
import { TEXTOS } from "./textos";

/**
 * «Assim aparece no site» (F4-03, spec 7.5): o cartão do evento como o site público o desenha,
 * com a data escrita pela **mesma função** (`formatarDataDoEvento`), para as duas nunca
 * discordarem, e a descrição **inteira**, com as quebras de linha que o dono escreveu.
 *
 * É um bloco **de leitura**: sem foco, sem ligações, sem `aria-live` (não se anuncia a cada
 * tecla). **Sem cartaz** — a imagem só se lê na gestão e carregar megabytes por dados móveis
 * para uma pré-visualização é desperdício; se o evento tem cartaz, uma linha di-lo.
 *
 * O markup do cartão repete o de `pages/publico/Eventos.tsx` de propósito: importar o cartão de
 * lá punha a gestão a depender do desenho do público. Desde o R-03 (3.8) é o cartão do R-02
 * inteiro (o bloco da data, o nome e a linha da data no mesmo `<h3>`, a descrição em `text-texto`),
 * e quem garante que as duas cópias não se afastam é o `PreVisualizacao.test.tsx`, que compara o
 * `outerHTML` das duas.
 *
 * O invólucro `superficie-creme` é o fundo do site: a Folha é papel, e um cartão papel sobre
 * papel perdia a aresta e deixava de parecer o do site (R-03, 3.8).
 */
export function PreVisualizacao({
  titulo,
  descricao,
  inicio,
  agora,
  publicado,
  temCartaz,
}: {
  titulo: string;
  descricao: string;
  /** O instante já validado, ou `null` (sem data válida o cartão não se desenha). */
  inicio: string | null;
  agora: Date;
  publicado: boolean;
  temCartaz: boolean;
}): ReactElement | null {
  const comCartao = inicio !== null && titulo.trim() !== "";
  if (!comCartao && !temCartaz) return null;

  const data = comCartao ? formatarDataDoEvento(inicio, agora) : null;
  // O bloco lê-se em Lisboa, como a data: sem ela a gestão já mostrou o ecrã «sem Lisboa» e não
  // chega aqui (R-03, 3.8).
  const bloco = comCartao ? diaEMesDoEvento(inicio) : null;
  const texto = descricao.trim();

  return (
    <div className="flex flex-col gap-2">
      {data !== null && bloco !== null && (
        <>
          <h3 className="text-corpo font-forte text-texto">{TEXTOS.assimApareceTitulo}</h3>
          <p className="text-nota text-texto-suave">
            {publicado ? TEXTOS.legendaPublicado : TEXTOS.legendaRascunho}
          </p>
          <div className="superficie-creme rounded-cartao p-3">
            <Cartao>
              {/* O `<h3>` do `CartaoDoEvento` público, à letra (os espaços são texto: o nome
                  acessível junta-se dos filhos). */}
              <h3 className="flex items-start gap-3">
                <span
                  aria-hidden="true"
                  className="superficie-destaque flex min-h-toque w-bloco-data flex-none flex-col items-center justify-center rounded-botao px-3 py-2"
                >
                  <span className="font-preco text-seccao">{bloco.dia}</span>
                  <span className="text-nota font-medio">{bloco.mes}</span>
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-corpo font-forte text-texto">{titulo.trim()}</span>{" "}
                  <span className="mt-1 block text-nota text-texto-suave">
                    {data.grande} <span aria-hidden="true">· </span>
                    {data.pequena}
                  </span>
                </span>
              </h3>
              {texto !== "" && (
                <p className="mt-2 whitespace-pre-line text-corpo text-texto">{texto}</p>
              )}
            </Cartao>
          </div>
        </>
      )}
      {temCartaz && <p className="text-nota text-texto-suave">{TEXTOS.temCartaz}</p>}
    </div>
  );
}
