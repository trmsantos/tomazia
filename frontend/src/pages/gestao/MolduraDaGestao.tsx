import type { ReactElement, ReactNode } from "react";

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
 */
const TEXTOS = { saltar: "Saltar para o conteúdo", navegacao: "Gestão" } as const;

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
          <p className="hidden pb-4 pl-3 font-titulo text-titulo text-texto lg:block">
            Bar da Tomazia
          </p>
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
           * O cabeçalho do telemóvel (R-03, 3.1): só o logótipo, decorativo, e
           * não fixo. Não é um `<header>`: um `banner` vazio era ruído para o
           * leitor de ecrã. A partir de 1024 o nome do bar está na coluna.
           */}
          <div aria-hidden="true" className="px-4 pt-4 lg:hidden">
            <div className="mx-auto max-w-coluna">
              <img
                src="/marca/logo-88.webp"
                srcSet="/marca/logo-44.webp 1x, /marca/logo-88.webp 2x, /marca/logo-132.webp 3x"
                alt=""
                width={44}
                height={44}
                decoding="async"
                className="block shrink-0"
              />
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
