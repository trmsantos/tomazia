import type { MouseEvent, ReactElement, ReactNode } from "react";

import { CLASSES_DA_BARRA_DA_GESTAO, CLASSES_DO_CONTEUDO_DA_GESTAO } from "../AberturaDaGestao";
import { juntar } from "../../components/ui/juntar";
import { DESTINOS, eCliqueSimples, estaAtivo, estaExatamente, navegarComGuarda } from "./navegacao";

/**
 * A moldura da gestão (F4-01, secções 5 e 6): a navegação e o `<main>`.
 *
 * **Um só HTML, duas peles.** Abaixo de 1024 px a `<nav>` é uma barra fixa em
 * baixo com cinco colunas; a partir de 1024 é a coluna lateral de 240 px. Muda o
 * CSS, não a lista nem o `aria-label`.
 *
 * O `<nav>` vem **antes** do `<main>` nas duas larguras: quem tabula está em
 * desktop, onde o menu está à esquerda e à frente do conteúdo, e a ordem do DOM
 * é a ordem visual para quem usa teclado (5.4).
 *
 * No telemóvel a `<nav>` é a barra flutuante escura (R-03, 3.1); as classes
 * vêm de `AberturaDaGestao`, que as partilha com o esqueleto.
 *
 * O ativo é a cápsula `bg-texto text-fundo` com `aria-current` — forma,
 * preenchimento e peso, não só cor — e **nunca é dourado**: o dourado é a ação
 * do ecrã e o foco, e «onde estou» não é nenhum deles.
 *
 * O `<main>` é o mesmo nó em todos os destinos; só o conteúdo muda. Não escreve
 * o `<h1>`: é cada destino que o faz.
 *
 * O logótipo leva ao Início da gestão nas duas larguras (R-04, ADR 0031): na
 * coluna, a partir de 1024, no lugar do texto «Bar da Tomazia»; no telemóvel,
 * no cabeçalho por cima do conteúdo.
 */
const TEXTOS = {
  saltar: "Saltar para o conteúdo",
  navegacao: "Gestão",
  // R-04 (ADR 0031): o nome acessível da ligação do logótipo.
  inicioDaGestao: "Bar da Tomazia, início da gestão",
} as const;

/** O caminho do Início, o primeiro destino da barra (`navegacao.tsx`). */
const CAMINHO_DO_INICIO = "/gestao";

/**
 * O logótipo dentro de uma ligação para o Início (R-04, ADR 0031).
 *
 * O clique é o dos destinos da barra: só o clique simples é do site; passa pela
 * guarda de saída (com alterações por guardar, pergunta antes de sair); e no
 * Início exato não faz nada, nem entrada nova no histórico. Numa subrota de
 * «Mais» volta ao Início, como os outros. Nunca leva `aria-current`: o «onde
 * estou» é da barra, e dois «página atual» para o mesmo sítio seriam ruído.
 *
 * O nome está no `aria-label` e o `<img>` continua `alt=""`, o padrão do projeto
 * para controlos só com imagem (o `rotulo` do `Botao`). O nome começa pelo texto
 * que se lê no logótipo, «Bar da Tomazia» (decisão do Tomás, 2026-12-11; WCAG
 * 2.5.3): quem usa comando de voz diz o que vê. O anel é o
 * `:focus-visible` global; `rounded-cheio` dá-lhe a forma do círculo. Fica a
 * 44 × 44 (o `--alvo-toque`), sem `style` (CSP).
 */
function LogotipoParaOInicio({
  caminho,
  className,
}: {
  caminho: string;
  className: string;
}): ReactElement {
  function aoClicar(evento: MouseEvent<HTMLAnchorElement>): void {
    if (!eCliqueSimples(evento)) return;
    evento.preventDefault();
    if (caminho !== CAMINHO_DO_INICIO) navegarComGuarda(CAMINHO_DO_INICIO);
  }

  return (
    <a
      href={CAMINHO_DO_INICIO}
      aria-label={TEXTOS.inicioDaGestao}
      onClick={aoClicar}
      className={juntar("w-fit shrink-0 rounded-cheio", className)}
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
  );
}

export function MolduraDaGestao({
  caminho,
  children,
}: {
  caminho: string;
  children: ReactNode;
}): ReactElement {
  return (
    <>
      {/*
       * Mesma receita do «Saltar para o conteúdo» do público (F3-03): fixa, uma altura acima
       * do topo, e desce com `:focus`. Fora da grelha, para não ocupar uma
       * célula dela.
       */}
      <a
        href="#conteudo"
        className={
          "superficie-papel fixed left-4 top-0 z-30 -translate-y-full inline-flex min-h-toque " +
          "items-center rounded-botao border-medio border-contorno px-6 font-corpo font-forte text-corpo text-texto " +
          "focus:translate-y-2"
        }
      >
        {TEXTOS.saltar}
      </a>

      <div className="lg:grid lg:grid-cols-gestao">
        <nav aria-label={TEXTOS.navegacao} className={CLASSES_DA_BARRA_DA_GESTAO}>
          {/*
           * R-04: o logótipo no lugar do texto «Bar da Tomazia». O `ml-3` alinha
           * a aresta dele com os ícones dos destinos (o `px-3` das ligações), e
           * o `mb-4` é o `pb-4` do texto que lá estava. Só a partir de 1024: na
           * barra do telemóvel não há lugar, e o logótipo está no cabeçalho.
           */}
          <LogotipoParaOInicio caminho={caminho} className="hidden lg:mb-4 lg:ml-3 lg:block" />
          <ul className="grid h-full grid-cols-5 gap-1 lg:flex lg:h-auto lg:flex-col lg:gap-1">
            {DESTINOS.map((destino) => {
              const ativo = estaAtivo(destino, caminho);
              // Numa subrota (`/gestao/mais/definicoes`) o destino continua ativo,
              // mas tocar nele volta ao pai.
              const exato = estaExatamente(destino, caminho);
              return (
                <li key={destino.caminho} className="lg:w-full">
                  <a
                    href={destino.caminho}
                    aria-current={ativo ? "page" : undefined}
                    onClick={(evento) => {
                      if (!eCliqueSimples(evento)) return;
                      evento.preventDefault();
                      // Tocar no destino exato outra vez não faz nada: nem entrada
                      // nova no histórico, nem recarregar, nem deslocar. Numa
                      // subrota, volta ao pai. Passa pela guarda de saída: com
                      // alterações por guardar, pergunta.
                      if (!exato) navegarComGuarda(destino.caminho);
                    }}
                    className={juntar(
                      "flex h-full flex-col items-center justify-center gap-1 rounded-botao py-1 text-nota",
                      "transition-transform duration-curta ease-curva active:translate-y-premido",
                      "lg:h-auto lg:min-h-toque lg:flex-row lg:justify-start lg:gap-3 lg:px-3 lg:text-corpo",
                      ativo ? "bg-texto font-forte text-fundo" : "text-texto-suave",
                    )}
                  >
                    {destino.icone}
                    {destino.rotulo}
                  </a>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="min-w-0">
          {/*
           * O cabeçalho do telemóvel (R-03, 3.1): só o logótipo, e não fixo. Não
           * é um `<header>`: um `banner` só com uma ligação era ruído para o
           * leitor de ecrã. Deixou de ser `aria-hidden` na R-04 (ADR 0031): o
           * logótipo é a ligação para o Início. A partir de 1024 está na coluna.
           *
           * O anel (4 px para fora) cabe: o `pt-4` dá 16 px por cima e o `px-4`
           * 16 à esquerda, e nenhum antepassado tem `overflow`.
           */}
          <div className="px-4 pt-4 lg:hidden">
            <div className="mx-auto max-w-coluna">
              <LogotipoParaOInicio caminho={caminho} className="block" />
            </div>
          </div>

          <main id="conteudo" tabIndex={-1} className={CLASSES_DO_CONTEUDO_DA_GESTAO}>
            {children}
          </main>
        </div>
      </div>
    </>
  );
}
