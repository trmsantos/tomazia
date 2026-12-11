# 0031. O logótipo volta ao início, no público e na gestão

- Data: 2026-12-11
- Estado: aceite (Tomás, 2026-12-11)
- Substitui: a parte «o logótipo não é uma ligação» da D4 do R-02 (`docs/ecras/R-02.md`, «D4. Onde fica o `<h1>`»). O resto da D4 continua a valer.
- Desenho: `docs/superpowers/specs/2026-12-11-R-04-logotipo-volta-ao-inicio-design.md`

> O número 0030 está reservado para a F3-12, ainda por fazer merge.

## Contexto

A D4 do R-02 tirou o logótipo do `<h1>`, fê-lo decorativo (`alt=""`) e decidiu
que não era uma ligação. A razão era que o site tinha uma página só, e uma
ligação para o topo dessa página seria uma paragem de `Tab` sem efeito.

Desde a P-01 (ADR 0025) o menu tem página própria (`/menu`). Quem lá está
espera que o logótipo o leve à página inicial. É o padrão da web, e o «Voltar»
está no corpo da página, fora da vista assim que se desliza.

Na gestão, a coluna mostrava o texto «Bar da Tomazia» a partir de 1024 px, e o
telemóvel mostrava o logótipo, decorativo e `aria-hidden` (R-03, 3.1). O Tomás
quer o logótipo nos dois tamanhos, e a voltar ao Início da gestão.

## Decisão

### Público (`pages/publico/Cabecalho.tsx`)

- O logótipo fica dentro de um `<a href="/">` com o nome acessível «Página
  inicial».
- Só o clique simples é do site, como no «Voltar» (`eCliqueSimples`). Ctrl,
  Cmd, Shift, Alt e o botão do meio ficam com o browser e abrem a inicial onde
  a pessoa pediu.
- O que o clique faz decide o `App`, que conhece a página e o histórico:
  - **na inicial**, leva ao topo (`irAoTopo` de `lib/rota.ts`), sem
    `pushState` nem `replaceState` e sem mexer no foco. Com
    `prefers-reduced-motion: reduce` salta sem deslizar; a preferência lê-se no
    momento do clique, como na ementa;
  - **na ementa**, faz o mesmo que o «Voltar»: se a pessoa veio da inicial,
    recua com `history.back()` para onde estava, com o foco no «Ver o menu»; se
    entrou direto em `/menu`, chega à inicial pelo `navegar("/")`, no topo. Um
    logótipo que empurrasse sempre `/` deixava o recuar do browser a alternar
    entre as duas páginas.

### Gestão (`pages/gestao/MolduraDaGestao.tsx`)

- A partir de 1024 px, o texto «Bar da Tomazia» da coluna dá lugar ao
  logótipo. Fica dentro da `<nav>`, antes da lista dos destinos, alinhado com
  os ícones deles.
- No telemóvel, o logótipo do cabeçalho deixa de ser `aria-hidden`. O
  cabeçalho continua a não ser um `<header>`.
- Os dois ficam dentro de um `<a href="/gestao">` com o nome acessível «Início
  da gestão». O clique é o dos destinos da barra: só o clique simples é do
  site, passa por `navegarComGuarda` (com alterações por guardar, pergunta
  antes de sair) e, em `/gestao` exato, não faz nada. Numa subrota volta ao
  Início. Nunca leva `aria-current`: o «onde estou» é da barra.
- Há dois nós no HTML, um por largura. O outro está `display: none`, fora da
  árvore de acessibilidade e da ordem de tabulação.

### Comum

- **O nome fica no `aria-label` da ligação, e o `<img>` continua com
  `alt=""`.** É o padrão que o projeto já usa para controlos só com imagem (o
  «Abrir pesquisa» da ementa, o `rotulo` do `Botao`). Assim a imagem continua
  decorativa em todo o lado (o Entrar também a tem com `alt=""`), e o leitor de
  ecrã ouve «Página inicial, ligação» ou «Início da gestão, ligação», nunca o
  nome do bar outra vez.
- O logótipo continua a 44 × 44 (o `--alvo-toque`). A ligação mede o mesmo.
- O anel de foco é o `:focus-visible` global dos outros controlos.
  `rounded-cheio` dá-lhe a forma do círculo. Desenha-se 4 px para fora e não
  fica cortado: nenhum antepassado tem `overflow`, e a medida está em
  `e2e/logotipo-inicio.spec.ts`.
- Sem estilos inline (CSP, ADR 0008). O texto visível não muda.
- Os nomes acessíveis estão no `TEXTOS` de cada componente e, para os testes,
  em `src/testes/cabecalho.ts` (`paginaInicial`) e `src/testes/gestao.ts`
  (`inicioDaGestao`).

### O que a D4 continua a dizer

O `<h1>` da inicial é o texto «Bar da Tomazia» do cartão de cima. O logótipo
fica fora de qualquer `<h1>`, e a imagem é decorativa.

## Consequências

- A ordem de tabulação do público passa a ser: salto, logótipo, «WiFi», e
  depois o conteúdo. Na gestão: salto, logótipo (só a 1024+), os cinco
  destinos, logótipo (só abaixo de 1024), e o conteúdo.
- O pacote público cresce 110 bytes comprimidos (89 990 → 90 100), acima do
  tecto de vigilância de 90 000. O tecto sobe para 91 000 em
  `src/orcamento-q02.test.ts`, pela regra do Tomás de 2026-11-30 («o tecto sobe
  quando um PR o ultrapassa»). O critério Q-02 continua a ser 100 kB.
- Mudam os testes que fixavam a D4 antiga: `CabecalhoLogotipo.test.tsx`,
  `Cabecalho.test.tsx`, `MolduraDaGestao.test.tsx` e `e2e/logotipo.spec.ts`.

## Alternativas consideradas

1. **Ligação no logótipo (escolhida).** É o padrão que quem visita espera, e
   não acrescenta nada ao cabeçalho de 61 px.
2. **Um botão «Início» à parte.** Mais texto num cabeçalho apertado, e sem
   ganho. Posto de parte.
3. **Na ementa, empurrar sempre `/`.** Mais simples, mas cada ida e volta
   acrescentava duas entradas ao histórico, e o recuar do browser passava a
   alternar entre as duas páginas. Posto de parte a favor do mecanismo do
   «Voltar».
4. **`alt="Página inicial"` no `<img>` em vez de `aria-label` no `<a>`.** Dá
   o mesmo nome acessível, mas tornava a imagem informativa num sítio e
   decorativa nos outros. Posto de parte por coerência com o projeto.
