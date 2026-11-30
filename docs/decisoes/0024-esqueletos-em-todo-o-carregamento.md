# 0024. Esqueletos em todo o carregamento de conteúdo

- Data: 2026-11-27
- Estado: proposta — pedido do Tomás de 2026-11-27, pormenores do controlador, a confirmar no PR

## Contexto

O Tomás pediu, a 2026-11-27, durante o R-02 (o pedido é dele; os pormenores
abaixo, como a etiqueta do preço, o cartaz, o cabeçalho e o tom do esqueleto,
são do controlador e confirmam-se no PR): onde há conteúdo a carregar, a
página mostra esqueletos, em vez de nada, de texto ou de spinners.

O inventário da ui-ux (`.superpowers/sdd/2026-11-27-R-02-redesign-publico/esqueletos-inventario.md`)
encontrou três situações:

- Não havia spinners. Os esqueletos que existiam (ementa, Visita-nos, Folha do
  WiFi e galeria, e sete ecrãs da gestão) eram blocos estáticos em
  `bg-fio-interno`, sem texto e com `aria-busy` na região. Cada ecrã tinha a
  sua função copiada, sem uma primitiva comum.
- Os Próximos eventos não mostravam nada enquanto carregavam. Era uma decisão
  escrita (`docs/ecras/F3-04.md` 8.1): um esqueleto prometia uma secção que, na
  maior parte dos dias, acaba por desaparecer.
- As imagens `lazy` (fotos da galeria e cartazes dos eventos) não tinham nada
  por trás. O cartaz tinha só o fio de 1 px, também por decisão escrita
  (`F3-04.md` 6.3, "um retângulo com fio, não um bloco pintado").

## Decisão

1. **Uma primitiva em `components/ui/Esqueleto.tsx`.** `<Esqueleto largura
   altura forma />` desenha uma forma em `bg-esqueleto`, sempre
   `aria-hidden` e sem texto. O `--cor-esqueleto` é um papel derivado, a cor
   da marca a 35 % sobre o fundo local, declarado no `.superficie-creme` e no
   `.superficie-papel` (repetido em cada um, porque um `var()` congela onde é
   declarado): 1,96 contra o creme e 2,00 contra o papel, mais leve que o fio
   interno (3,49 e 3,74), que pesava mais do que o cartão de cima. É
   decorativo e `aria-hidden`, por isso a 1.4.11 não se aplica. Nos âmbitos
   escuros não existe, e o Tailwind cai para o fio interno
   (`var(--cor-esqueleto, var(--cor-fio-interno))`). As larguras são frações (1/4, 1/3, 1/2, 3/4 e
   inteira), as alturas são os tokens da letra (nota, corpo, secção), a
   etiqueta do preço (`--altura-etiqueta`) e o alvo de toque, e as formas são
   barra, bloco, cápsula e foto. A altura da etiqueta acrescenta-se à lista do
   inventário da ui-ux: é o que o esqueleto do preço precisa para ter a forma
   da etiqueta real da `LinhaDeProduto` (`rounded-pequeno`, ≈ 33,5 px). A
   largura dele (1/5, `flex-none`) fica no invólucro do esqueleto, no
   `Ementa.tsx`, e não na primitiva. `<RegiaoEmCarga
   ocupada>` põe `aria-busy` na região enquanto carrega, sem `role="status"`,
   sem texto e sem nada focável. O `Cartao` ganha `escondido` para o cartão de
   um esqueleto sair da árvore de acessibilidade sem um invólucro.
2. **Os esqueletos são estáticos.** Sem brilho a passar nem pulsar: a
   especificação manda "movimento só em resposta a ações", e esperar não é uma
   ação.
3. **As ações ficam com o estado do Botão.** O `Botao` a trabalhar ("A
   tentar…", "A guardar…", "A preparar a foto…") não é um esqueleto e não
   muda. O `aria-busy` do botão não conta como esqueleto.
4. **Próximos eventos (contraria `F3-04.md` 8.1).** Enquanto carrega, a secção
   existe, com `aria-busy`, e mostra um cartão papel com o lugar do bloco da
   data e duas barras. **Não tem `<h2>`**: o título é que prometia eventos.
   Quando a resposta vem vazia, a secção desaparece, esqueleto incluído (ADR
   0015 mantido).
5. **Imagens `lazy`.** A caixa por trás de cada `<img loading="lazy">` tem
   `bg-esqueleto`, o mesmo tom dos esqueletos: aparece logo e fica tapada quando a imagem chega. Isto
   contraria a nota "não um bloco pintado" de `F3-04.md` 6.3 para o cartaz.
   O logótipo do cabeçalho e a fotografia do Visualizador ficam de fora porque
   não são `lazy`: o logótipo está acima da dobra, tem tamanho fixo e é
   decorativo (um fundo desenhava um quadrado atrás dele), e o Visualizador
   abre sobre uma foto que já se viu na grelha.
6. **Gestão no R-03.** Os sete esqueletos da gestão migram para a primitiva no
   R-03, e o texto "A abrir a gestão…" (`AberturaDaGestao.tsx`) passa a um
   esqueleto da moldura nessa altura. Até lá ficam como estão, e o
   `esqueletos()` de `testes/comum-gestao.tsx` continua a valer.

## Consequências

- `docs/ecras/F3-04.md` 8.1, a tabela de 8 e a de 6.3 remetem para este ADR. A
  especificação diz que a secção dos eventos existe enquanto carrega, e a lista
  de componentes ganha o Esqueleto.
- Quando os eventos chegam, a secção troca o esqueleto pelo título e pelos
  cartões: o salto de altura que a F3-04 aceitava continua a existir, mas é
  menor, e nos dias sem eventos passa a haver um salto para cima (a secção sai).
  Os dois acontecem abaixo de uma ementa de onze categorias, fora do ecrã.
- Há um papel de cor novo, `--cor-esqueleto`, só no creme e no papel. Um
  painel ou um destaque dentro do creme herda-o já resolvido contra o creme;
  hoje não há esqueleto em nenhum desses âmbitos, e um que apareça (a gestão
  no R-03 é escura) tem de declarar o seu ou confirmar o recurso ao fio
  interno.
  **R-03 (D3):** o `--cor-esqueleto` passa a ser declarado em todos os âmbitos
  (`:root`, creme, papel, escuro, painel e destaque): bordo-tomazia a 35 % nos
  claros e creme-sombra a 30 % nos escuros, sempre sobre o fundo local, e o
  `bg-esqueleto` do Tailwind perde o recurso ao fio interno. Os esqueletos da
  gestão (no creme, no destaque do Início e no escuro da barra) passam à
  primitiva, e o `Esqueleto` ganha a altura `titulo` e a `RegiaoEmCarga` o
  `como="main"`, para a abertura da gestão.
- **R-03 (D1):** no painel e no destaque, o `--cor-acao` passa a creme-papel
  (com texto bordo-noite), e a `Folha` é sempre papel. Um principal ou um
  Chip ativo nesses âmbitos sai creme, e o único dourado fora do escuro é o
  Botão `dourado`.
- O pacote público cresce com a primitiva e o esqueleto dos eventos. O sinal
  de revisão da Q-02 (88 000 bytes) não muda.
- Um esqueleto novo usa a primitiva. Uma largura ou altura que não esteja na
  lista acrescenta-se lá, e o `Esqueleto.test.tsx` passa-a pelo Tailwind.
