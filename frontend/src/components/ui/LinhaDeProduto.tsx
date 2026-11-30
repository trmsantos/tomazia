import type { ReactElement } from "react";

import { formatarPreco } from "../../lib/formato/preco";
import { Cartao } from "./Cartao";

/**
 * Linha de produto (secção 6 de `docs/ecras/F3-02.md`, na forma de
 * `docs/ecras/R-02.md` 3.5).
 *
 * Um cartão papel por produto: o nome e a descrição à esquerda, o preço numa
 * etiqueta à direita. É o oitavo componente da lista da especificação.
 *
 * **Nada nele é clicável**, e isso é uma decisão de desenho e de teclado ao
 * mesmo tempo: 140 produtos clicáveis seriam 140 paragens de tabulação antes
 * da secção seguinte. Os únicos controlos da ementa são os chips e a lupa.
 *
 * A **etiqueta é invertida** (`bg-texto text-fundo`) e não `bg-acao`: o preço
 * não é uma ação, e num âmbito escuro o `bg-acao` seria dourado — cada preço
 * um dourado concorrente com os botões. No papel dá bordô-noite com texto
 * papel. O raio é o das etiquetas (`rounded-pequeno`). O `font-preco` já traz
 * a Bricolage 700 com algarismos tabulares (R-01 6.8), por isso não leva
 * `font-forte` nem `tabular-nums` ao lado; a etiqueta nunca encolhe nem parte.
 *
 * A coluna do texto tem `min-w-0`: sem ele, um item de flex recusa-se a
 * encolher abaixo do seu conteúdo e um nome longo empurra a etiqueta para fora
 * do cartão. O nome parte por dentro dela (`break-words`).
 *
 * As cores são papéis e nunca nomes da paleta. A descrição não usa
 * `text-texto-suave` de propósito: no creme e no papel esse papel resolve para
 * a cor da marca, e o texto menos importante do cartão ficaria com a cor mais
 * carregada. Recua por tamanho.
 */
export type PropriedadesDaLinhaDeProduto = {
  nome: string;
  /** Inteiro em cêntimos. Um valor impossível deixa o cartão só com o nome. */
  precoCent: number;
  descricao?: string | null;
};

export function LinhaDeProduto({
  nome,
  precoCent,
  descricao,
}: PropriedadesDaLinhaDeProduto): ReactElement {
  const preco = formatarPreco(precoCent);
  const temDescricao = descricao !== undefined && descricao !== null && descricao !== "";

  return (
    <Cartao como="li">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="break-words text-corpo font-forte text-texto">{nome}</p>
          {temDescricao && <p className="mt-1 text-nota text-texto">{descricao}</p>}
        </div>
        {/* Sem preço válido não há etiqueta: uma cápsula escura vazia é um
            defeito visível, e "NaN €" é pior do que nada (6.1). */}
        {preco !== "" && (
          <span className="flex-none whitespace-nowrap rounded-pequeno bg-texto px-2 py-1 text-corpo font-preco text-fundo">
            {preco}
          </span>
        )}
      </div>
    </Cartao>
  );
}
