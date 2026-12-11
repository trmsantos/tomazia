# 0031. O logótipo volta ao início, no público e na gestão

- Data: 2026-12-11
- Estado: aceite (Tomás, 2026-12-11)
- Quem decidiu o quê: são do Tomás o logótipo como ligação nos dois sítios (desenho), o destino do logótipo no `/menu` (decisão A, 2026-12-11) e os nomes acessíveis (decisão B, 2026-12-11). É do frontend, aprovado na revisão de ui-ux, pôr o nome no `aria-label` da ligação e deixar o `<img>` com `alt=""`.
- Substitui: a parte «o logótipo não é uma ligação» da D4 do R-02 (`docs/ecras/R-02.md`, «D4. Onde fica o `<h1>`»). O resto da D4 continua a valer.
- Desenho: `docs/superpowers/specs/2026-12-11-R-04-logotipo-volta-ao-inicio-design.md`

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

- O logótipo fica dentro de um `<a href="/">` com o nome acessível «Bar da
  Tomazia, página inicial» (decisão B do Tomás).
- Só o clique simples é do site, como no «Voltar» (`eCliqueSimples`). Ctrl,
  Cmd, Shift, Alt e o botão do meio ficam com o browser e abrem a inicial onde
  a pessoa pediu.
- O que o clique faz decide o `App`, que conhece a página e o histórico:
  - **na inicial**, leva ao topo (`irAoTopo` de `lib/rota.ts`), sem
    `pushState` nem `replaceState` e sem mexer no foco. Com
    `prefers-reduced-motion: reduce` salta sem deslizar; a preferência lê-se no
    momento do clique, como na ementa;
  - **na ementa**, leva sempre ao topo da inicial (decisão A do Tomás,
    2026-12-11). Empurra `/` com `scrollY: 0` pelo `navegar`, sem
    `history.back()` e sem aproveitar a posição guardada. O foco vai para o «Ver
    o menu», como em qualquer mudança de página pelo `navegar` (P-01): é o
    mesmo sítio para onde o «Voltar» o leva, e fica à vista no topo. O «Voltar»
    continua a devolver a pessoa à posição onde estava: os dois controlos fazem
    coisas diferentes de propósito.

### Gestão (`pages/gestao/MolduraDaGestao.tsx`)

- A partir de 1024 px, o texto «Bar da Tomazia» da coluna dá lugar ao
  logótipo. Fica dentro da `<nav>`, antes da lista dos destinos, alinhado com
  os ícones deles.
- No telemóvel, o logótipo do cabeçalho deixa de ser `aria-hidden`. O
  cabeçalho continua a não ser um `<header>`.
- Os dois ficam dentro de um `<a href="/gestao">` com o nome acessível «Bar da
  Tomazia, início da gestão» (decisão B do Tomás). O clique é o dos destinos da barra: só o clique simples é do
  site, passa por `navegarComGuarda` (com alterações por guardar, pergunta
  antes de sair) e, em `/gestao` exato, não faz nada. Numa subrota volta ao
  Início. Nunca leva `aria-current`: o «onde estou» é da barra.
- Há dois nós no HTML, um por largura. O outro está `display: none`, fora da
  árvore de acessibilidade e da ordem de tabulação.

### Comum

- **Os nomes começam por «Bar da Tomazia»** (decisão B do Tomás): é o texto
  que se lê no logótipo, e quem usa comando de voz diz o que vê (WCAG 2.5.3,
  rótulo no nome).
- **O nome fica no `aria-label` da ligação, e o `<img>` continua com
  `alt=""`** (escolha do frontend, aprovada na revisão de ui-ux). É o padrão
  que o projeto já usa para controlos só com imagem (o «Abrir pesquisa» da
  ementa, o `rotulo` do `Botao`). Assim a imagem continua decorativa em todo o
  lado (o Entrar também a tem com `alt=""`).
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
- Na gestão, tocar no logótipo no Início exato não faz nada, e no público, na
  inicial, leva ao topo. A diferença é de propósito: o logótipo da gestão segue
  os destinos da barra, que no destino exato não fazem nada; o do público
  segue o cabeçalho de um site, onde o logótipo na página inicial sobe ao topo.
- O anel de foco é dourado na coluna escura da gestão e bordô no creme do
  público e do cabeçalho do telemóvel da gestão, como pediu a ui-ux. É o
  `--cor-foco` de cada superfície, sem nada próprio do logótipo.
- O pacote público fica em **90 340 bytes** comprimidos com a conta do
  `orcamento-q02.test.ts` (90 230 antes da R-04, mais 110; o `size-limit` dá
  90,13 kB). Fica abaixo do tecto de vigilância de 91 000 que a F3-12 pôs, e a
  R-04 não mexe no tecto. O critério Q-02 continua a ser 100 kB.
- Mudam os testes que fixavam a D4 antiga: `CabecalhoLogotipo.test.tsx`,
  `Cabecalho.test.tsx`, `MolduraDaGestao.test.tsx` e `e2e/logotipo.spec.ts`.

## Alternativas consideradas

1. **Ligação no logótipo (escolhida).** É o padrão que quem visita espera, e
   não acrescenta nada ao cabeçalho de 61 px.
2. **Um botão «Início» à parte.** Mais texto num cabeçalho apertado, e sem
   ganho. Posto de parte.
3. **Na ementa, fazer o mesmo que o «Voltar»** (`history.back()` para a
   posição guardada). Era a primeira versão desta tarefa: não acrescentava
   entradas ao histórico. O Tomás preferiu que o logótipo leve sempre ao topo
   da inicial (decisão A, 2026-12-11), e que o «Voltar» seja o controlo que
   devolve a posição. O custo é que cada ida e volta pelo logótipo acrescenta
   uma entrada ao histórico.
4. **O nome no `alt` do `<img>` em vez de `aria-label` no `<a>`.** Dá
   o mesmo nome acessível, mas tornava a imagem informativa num sítio e
   decorativa nos outros. Posto de parte por coerência com o projeto.
