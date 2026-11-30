import type { ReactElement, ReactNode } from "react";

/**
 * Esqueleto e região em carga (R-02, ADR 0024).
 *
 * Onde há conteúdo a carregar, a página mostra a forma do que vem a seguir,
 * para o layout quase não saltar quando os dados chegam. As ações (o `Botao`
 * a trabalhar, «A tentar…») não são esqueletos: ficam com o estado do botão.
 *
 * Três coisas que não se mudam sem passar pelo ADR:
 *
 * 1. **Estático.** Sem brilho a passar nem pulsar: na especificação, o
 *    movimento é só resposta a ações, e esperar não é uma ação.
 * 2. **`bg-esqueleto`, e nunca a cor de ação nem a do texto.** No papel as
 *    duas são cores de marca, e o esqueleto saía em barras quase pretas —
 *    lê-se como avaria, não como espera. Também não é o fio interno (R-02):
 *    a 3,49 os blocos pesavam mais do que o cartão de cima. O
 *    `--cor-esqueleto` é declarado em todos os âmbitos (R-03, D3): a cor da
 *    marca a 35 % sobre o fundo local nos claros (1,96 no creme, 2,00 no
 *    papel) e a sombra do creme a 30 % nos escuros (2,01 no escuro, 1,98 no
 *    painel, 1,89 no destaque); os valores estão em `tokens.css`.
 * 3. **Fora da árvore de acessibilidade, sem uma palavra.** Quem ouve recebe
 *    o `aria-busy` da região; «A carregar…» é ruído, e qualquer palavra nessa
 *    altura ainda podia ser «Fechado».
 *
 * As larguras são frações e não passos da escala de espaçamento: a 32 e a 48
 * px uma barra não lê como esqueleto. As alturas são os tokens da letra que
 * vai ocupar o lugar (`--texto-*`), para acompanharem o tamanho de letra do
 * sistema (`titulo` é a barra do `<h1>` na abertura da gestão, R-03 D3.5),
 * a da etiqueta do preço (`--altura-etiqueta`) e o alvo de toque para os
 * chips. A lista é fechada de propósito:
 * uma classe que o Tailwind não gera não dá erro, desaparece, e o
 * `Esqueleto.test.tsx` passa cada uma pelo Tailwind de verdade.
 */
export type LarguraDoEsqueleto = "1/4" | "1/3" | "1/2" | "3/4" | "full";
export type AlturaDoEsqueleto = "nota" | "corpo" | "seccao" | "titulo" | "etiqueta" | "toque";

/**
 * A foto não leva altura: é a proporção (`aspect-foto`) que lha dá, como à
 * fotografia que vem ocupar o lugar. Um tipo e não uma regra escondida, para
 * uma altura passada a uma foto ser um erro de compilação e não um
 * argumento ignorado em silêncio.
 */
export type PropriedadesDoEsqueleto =
  | {
      largura: LarguraDoEsqueleto;
      altura?: AlturaDoEsqueleto;
      forma?: "barra" | "bloco" | "capsula";
    }
  | { largura: LarguraDoEsqueleto; altura?: never; forma: "foto" };

const LARGURAS = {
  "1/4": "w-1/4",
  "1/3": "w-1/3",
  "1/2": "w-1/2",
  "3/4": "w-3/4",
  full: "w-full",
} as const satisfies Record<LarguraDoEsqueleto, string>;

const ALTURAS = {
  nota: "h-[var(--texto-nota)]",
  corpo: "h-[var(--texto-corpo)]",
  seccao: "h-[var(--texto-seccao)]",
  titulo: "h-[var(--texto-titulo)]",
  etiqueta: "h-etiqueta",
  toque: "min-h-toque",
} as const satisfies Record<AlturaDoEsqueleto, string>;

const FORMAS = {
  barra: "rounded-pequeno",
  bloco: "rounded-botao",
  capsula: "rounded-cheio",
  foto: "aspect-foto rounded-pequeno",
} as const;

/** A classe da altura, ou nenhuma na foto: é a proporção que lha dá. */
function classeDaAltura(propriedades: PropriedadesDoEsqueleto): string | null {
  if (propriedades.forma === "foto") return null;
  return ALTURAS[propriedades.altura ?? "corpo"];
}

export function Esqueleto(propriedades: PropriedadesDoEsqueleto): ReactElement {
  const forma = propriedades.forma ?? "barra";
  const classes = [
    "bg-esqueleto",
    LARGURAS[propriedades.largura],
    classeDaAltura(propriedades),
    FORMAS[forma],
  ]
    .filter((classe) => classe !== null)
    .join(" ");

  return <div aria-hidden="true" className={classes} />;
}

export type PropriedadesDaRegiaoEmCarga = {
  ocupada: boolean;
  /**
   * `ul` para a grelha da galeria, cujo esqueleto é uma lista de quadrados;
   * `main` para a abertura da gestão (R-03, D3.5), que é o esqueleto da
   * moldura inteira.
   */
  como?: "div" | "ul" | "main";
  className?: string;
  children: ReactNode;
};

/**
 * A região que carrega: `aria-busy` enquanto está ocupada, e mais nada.
 *
 * Sem `role="status"` nem `aria-live` (a chegada do conteúdo não se anuncia
 * por cima do que a pessoa está a ler), sem texto próprio e sem nada
 * focável. Desocupada, não leva `aria-busy` nenhum — nem `"false"`.
 */
export function RegiaoEmCarga({
  ocupada,
  como: Elemento = "div",
  className,
  children,
}: PropriedadesDaRegiaoEmCarga): ReactElement {
  return (
    <Elemento aria-busy={ocupada ? "true" : undefined} className={className}>
      {children}
    </Elemento>
  );
}
