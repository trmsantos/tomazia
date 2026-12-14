import { useState } from "react";
import type { MouseEvent, ReactElement } from "react";

import { Botao } from "../../components/ui/Botao";
import type { Info } from "../../lib/api/publico";
import { eCliqueSimples } from "../../lib/rota";
import { FolhaWifi } from "./FolhaWifi";

/**
 * O cabeçalho fixo da página pública (`docs/ecras/F3-03.md`, secções 2 a 6).
 *
 * Duas coisas lá dentro e não cinco, porque ele custa 61 px de ecrã em todas
 * as páginas e a cada momento: o logótipo, que leva à página inicial desde a
 * R-04 (ADR 0031), e o botão "WiFi".
 *
 * **O cabeçalho não tem estados.** É o mesmo desenho nas cinco leituras do
 * `/info`: nada aparece, nada desaparece, nada se mexe para o lado depois da
 * primeira pintura (6.3). O botão está lá sempre, mesmo com o WiFi por
 * configurar, porque a pergunta tem sempre resposta do outro lado — a
 * password, ou onde a pedir (6.2, decisão do Tomás).
 *
 * **Não pede o `/info`.** Quem pede é o `App.tsx`, uma vez, ao montar: o
 * `/info` é `no-store` de propósito, a F3-06 precisa do mesmo payload, e quem
 * pede fica responsável por distinguir "não está configurado" de "não consegui
 * perguntar" — distinção que vive melhor num sítio só (secção 2).
 *
 * `fixed` e não `sticky`: o `sticky` pára no fim do seu bloco contentor, que é
 * exactamente o que faz a barra de chips despedir-se quando a ementa acaba, e
 * exactamente o que o cabeçalho **não** pode fazer. As duas posições são os
 * dois tempos de vida, e é essa a relação inteira entre as duas camadas (4.1).
 */

/** Secção 10, palavra por palavra. */
const TEXTOS = {
  saltar: "Saltar para o conteúdo",
  wifi: "WiFi",
  // R-04 (ADR 0031): o nome acessível da ligação do logótipo.
  paginaInicial: "Bar da Tomazia, página inicial",
  // R-05: o botão que pára o vídeo de fundo, e o que o devolve.
  pausar: "Pausar o vídeo de fundo",
  retomar: "Retomar o vídeo de fundo",
} as const;

/** Duas barras: «pausar». Como o «Abrir pesquisa» da ementa: SVG `aria-hidden`, a cor vem do texto. */
function IconeDePausa(): ReactElement {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-6 w-6" fill="currentColor">
      <rect x="6" y="5" width="4" height="14" rx="1" />
      <rect x="14" y="5" width="4" height="14" rx="1" />
    </svg>
  );
}

/** Um triângulo: «retomar». */
function IconeDeReproducao(): ReactElement {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-6 w-6" fill="currentColor">
      <path d="M8 5 L19 12 L8 19 Z" />
    </svg>
  );
}

/**
 * As três leituras do `/info`, e são mesmo três.
 *
 * Desenham-se em dois ecrãs (6.2) e isso é uma decisão; **um estado a ser
 * reescrito como o outro é um defeito**. A forma proibida está escrita à vista
 * em 6.5:
 *
 * ```ts
 * .catch(() => setInfo({ wifi: { rede: null, password: null }, … }))
 * ```
 *
 * Transforma "não consegui perguntar" na **afirmação** de que não há WiFi,
 * morada, telefone nem horário. Hoje não se vê a diferença; na F3-06, onde o
 * `horario: null` faz a secção "Visita-nos" sumir-se com um ar de decisão,
 * vê-se — e mal.
 */
export type EstadoDoInfo =
  { estado: "a-carregar" } | { estado: "pronto"; info: Info } | { estado: "falhou" };

/**
 * `destinoDoSalto` é o id do que a ligação "Saltar para o conteúdo" salta
 * (P-01, ADR 0025): na inicial, o `<main>`; na ementa, a lista, para passar por
 * cima do "Voltar" e dos chips.
 *
 * `aoIrParaOInicio` é o que o clique simples no logótipo faz (R-04, ADR 0031).
 * Decide o `App`, como no «Voltar» da `PaginaDaEmenta`, porque é ele quem sabe
 * em que página se está e o que há no histórico.
 *
 * `fundo` (R-05) é o estado da pausa do vídeo de fundo. Sem ele, não há botão:
 * o `App` só o passa quando o vídeo pode tocar.
 */
export function Cabecalho({
  info,
  destinoDoSalto,
  aoIrParaOInicio,
  fundo,
}: {
  info: EstadoDoInfo;
  destinoDoSalto: string;
  aoIrParaOInicio: () => void;
  fundo?: { pausado: boolean; aoAlternar: () => void };
}): ReactElement {
  const [folhaAberta, setFolhaAberta] = useState(false);

  function aoClicarNoLogotipo(evento: MouseEvent<HTMLAnchorElement>): void {
    if (!eCliqueSimples(evento)) return;
    evento.preventDefault();
    aoIrParaOInicio();
  }

  return (
    <>
      {/*
       * A ligação de salto vive **fora** do `<header>`, como primeiro filho do
       * corpo da página. Dentro ficava presa numa caixa de altura fixa de
       * 61 px, e ela cresce até 44 px quando recebe foco. Fora, é fixa por sua
       * conta e nada se mexe (5.3).
       *
       * Sem foco não se pinta e não ocupa lugar nenhum — mas **não** por
       * `display: none` nem por `hidden`, que a tirariam da ordem de tabulação
       * e a tornariam inútil. Fica fixa, uma altura acima do topo da janela, e
       * desce quando recebe foco. A `z-30` fica por cima do cabeçalho:
       * enquanto estiver visível tapa o nome do bar, e é o custo certo, porque
       * é lá que o olho está.
       *
       * **Com foco assenta a 16 da esquerda e a 8 do topo, e os dois números
       * são o anel.** O anel é um `outline` com afastamento: desenha-se 4 px
       * **para fora** da caixa, e no canto a 0,0 esses 4 px caíam fora da
       * janela — ficava um anel de dois lados, num controlo que é a primeira
       * paragem de `Tab` do site. Não chumbava nenhum critério de AA e era
       * por isso que passava: "mostra anel" dava verde com o defeito lá
       * dentro. Os 8 px de cima alinham ainda o topo da ligação com o do botão
       * "WiFi" (44 numa caixa de 60) e os 16 da esquerda com a aresta esquerda
       * do logótipo, que é o `px-4` da coluna (5.3).
       *
       * O desvio de 8 px é **`translate-y-2` e não `top-2`**, e a diferença
       * importa: com `top-2`, o `-translate-y-full` sobe 44 px a partir de 8 e
       * deixava 8 px da ligação dentro da janela — uma tira de papel pintada
       * por cima do cabeçalho, sem foco nenhum. A partir de `top-0` a conta
       * fecha: escondida vai de −44 a 0, com foco vai de 8 a 52.
       *
       * Com o `px-6` mede **198,98** px (de 16 a 214,98, medido na página
       * desenhada) e tapa o logótipo de 44 px, que ocupa o x de 16 a 60. Com
       * `px-4` (182,98 px) também o tapava: o `px-6` vem da F3-03, quando o
       * que havia a tapar era o nome em texto, e fica só porque mudar o
       * espaçamento não é desta tarefa.
       *
       * **Papel e não painel (R-02, 3.2).** No painel o anel é dourado, e com o
       * afastamento desenha-se por cima do cabeçalho, que passou a creme:
       * dourado contra creme dá 1,72, abaixo dos 3 do foco visível. No papel o
       * anel é o `--cor-foco` do papel (9,95 contra o creme), e a borda dos botões
       * separa a ligação do cabeçalho.
       *
       * **`:focus` e não `:focus-visible`**, ao contrário do que a 5.3 escreve.
       * A razão que a 5.3 dá para o `:focus-visible` é "não aparece a quem
       * carrega com o rato" — e aqui esse caso não existe: uma ligação que
       * está uma altura acima do topo da janela não se pode carregar com o
       * rato, porque não há lá nada em que carregar. O que existe é o caso
       * contrário: um foco que chegue por `elemento.focus()` — de script, de
       * uma extensão, de um leitor de ecrã — e que com `:focus-visible` punha
       * o foco num sítio **fora da janela**, que é a definição de ficar
       * perdido no escuro. É isso que a varredura de foco da F3-02
       * (`e2e/ementa-acessibilidade.spec.ts`) mede, e mede bem.
       */}
      <a
        href={`#${destinoDoSalto}`}
        className={
          "superficie-papel fixed left-4 top-0 z-30 -translate-y-full inline-flex min-h-toque " +
          "items-center rounded-botao border-medio border-contorno px-6 font-corpo font-forte " +
          "text-corpo text-texto focus:translate-y-2"
        }
      >
        {TEXTOS.saltar}
      </a>

      <header className="superficie-creme fixed inset-x-0 top-0 z-20 h-cabecalho border-b border-contorno-superficie">
        {/*
         * Superfície de ponta a ponta com conteúdo contido, como a barra de
         * chips: o fundo e o fio atravessam a janela, o nome e o botão vivem
         * nos mesmos 640 px da coluna. É esse alinhamento — logótipo, chips e
         * cartões na mesma coluna — que faz as duas camadas lerem como uma
         * peça só em vez de duas barras empilhadas (11).
         *
         * Creme desde o R-02 (3.2), como a página por baixo: o fio
         * `border-contorno-superficie` é o que o separa dela.
         */}
        <div className="mx-auto flex h-full max-w-coluna items-center justify-between gap-4 px-4">
          {/*
           * O logótipo (F3-08) leva à página inicial desde a R-04 (ADR 0031),
           * que substitui a parte «não é uma ligação» da D4 do R-02. A D4
           * tinha razão quando a página era uma só: uma ligação para o topo
           * dela era uma paragem de `Tab` a não fazer nada. Desde a P-01 o
           * menu tem página própria (`/menu`), e quem lá está espera que o
           * logótipo o leve à inicial.
           *
           * É um `<a href="/">` de verdade, como o «Voltar»: abre noutro
           * separador e copia-se. Só o clique simples é do site; Ctrl, Cmd, o
           * botão do meio e afins ficam com o browser. O que o clique faz
           * decide o `App` (`aoIrParaOInicio`): na inicial vai ao topo, sem
           * entrada nova no histórico; na ementa abre a inicial no topo
           * (decisão do Tomás, 2026-12-11), ao contrário do «Voltar».
           *
           * O nome está no `aria-label` da ligação e a imagem continua com
           * `alt=""`, que é o padrão do projeto para controlos só com imagem
           * (o «Abrir pesquisa» da ementa, o `rotulo` do `Botao`). O nome,
           * «Bar da Tomazia, página inicial» (decisão do Tomás, 2026-12-11),
           * começa pelo texto que se lê no logótipo: quem usa comando de voz
           * diz o que vê (WCAG 2.5.3). Continua a valer o resto da D4: o
           * logótipo fica fora de qualquer `<h1>`, e o `<h1>` é o texto «Bar
           * da Tomazia» do cartão de cima (`CartaoDeCima.tsx`).
           *
           * 44 x 44 é o `--alvo-toque`, a altura da linha: o cabeçalho continua
           * com 61 px e as âncoras da ementa não se mexem. O tamanho vem dos
           * atributos `width` e `height` e do `block shrink-0` (sem `style`, CSP e ADR 0008), e
           * reserva o lugar antes de a imagem chegar. A ligação é `block` à
           * volta dele e mede o mesmo. Sem `lazy`: está acima da dobra. Os
           * ficheiros são de `public/`, referidos por caminho e **não
           * importados**, para não entrarem no JS (Q-02).
           *
           * O anel é o `:focus-visible` global, como nos outros controlos, e
           * `rounded-cheio` dá-lhe a forma do círculo do logótipo. Desenha-se
           * 4 px para fora (2 de afastamento e 2 de espessura), e cabe: o
           * logótipo está a 8,5 px do topo e do fundo da caixa de 61 px, a 16
           * da aresta esquerda, e o `<header>` não corta nada (não tem
           * `overflow`). Medido em `e2e/logotipo-inicio.spec.ts`.
           */}
          <a
            href="/"
            aria-label={TEXTOS.paginaInicial}
            onClick={aoClicarNoLogotipo}
            className="block shrink-0 rounded-cheio"
          >
            <img
              src="/marca/logo-88.webp"
              srcSet="/marca/logo-44.webp 1x, /marca/logo-88.webp 2x, /marca/logo-132.webp 3x"
              alt=""
              width={44}
              height={44}
              decoding="async"
              className="block shrink-0"
            />
          </a>

          <div className="flex items-center gap-2">
            {/*
             * A pausa do vídeo de fundo (R-05): só ícone, 44 × 44, contornado
             * e nunca dourado (o principal da página é o «WiFi»), à esquerda
             * dele. O nome muda com o estado e o `aria-pressed` diz o mesmo
             * a quem só ouve o estado.
             */}
            {fundo !== undefined && (
              <button
                type="button"
                aria-label={fundo.pausado ? TEXTOS.retomar : TEXTOS.pausar}
                aria-pressed={fundo.pausado}
                onClick={fundo.aoAlternar}
                className={
                  "inline-flex h-toque w-toque shrink-0 items-center justify-center " +
                  "rounded-botao border-medio border-contorno text-texto"
                }
              >
                {fundo.pausado ? <IconeDeReproducao /> : <IconeDePausa />}
              </button>
            )}
            {/*
             * O "WiFi" é o principal do cabeçalho: no creme, o `--cor-acao` é
             * o bordô mais escuro, cheio, com texto creme (13,27). Deixou de ser dourado
             * no R-02 (3.2 e 3.10), e a página pública não tem dourado
             * nenhum, nem nas Folhas, que são papel. Com isso caiu o argumento
             * dos 1,35 de contraste debaixo da cortina (F3-03, 7.5).
             */}
            <Botao
              variante="principal"
              onClick={() => {
                setFolhaAberta(true);
              }}
            >
              {TEXTOS.wifi}
            </Botao>
          </div>
        </div>
      </header>

      {/*
       * A Folha é **irmã** do cabeçalho, não filha dele. Um `<dialog>` com
       * `showModal()` vai para a camada de topo de qualquer maneira; escrevê-lo
       * dentro de uma caixa fixa de 61 px com contexto de empilhamento próprio
       * é pedir um defeito que só aparece num browser (secção 2).
       */}
      <FolhaWifi
        aberta={folhaAberta}
        info={info}
        aoFechar={() => {
          setFolhaAberta(false);
        }}
      />
    </>
  );
}
