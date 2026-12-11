# R-04 Logótipo volta ao início: desenho curto

- Data: 2026-12-11
- Aprovado pelo Tomás a 2026-12-11, em conversa.

## Porquê

Hoje o logótipo do cabeçalho público é só decorativo (R-02, D4). A razão era que a página era uma só, e uma ligação para o topo seria uma paragem de `Tab` sem efeito. Desde a P-01, o menu tem página própria (`/menu`), e quem lá está espera que o logótipo o leve à página inicial.

Na gestão, a coluna mostra o texto «Bar da Tomazia» em ecrã largo, e o telemóvel mostra o logótipo, também decorativo. O Tomás quer o logótipo nos dois tamanhos e a voltar ao Início da gestão.

## O que muda

**Público (`pages/publico/Cabecalho.tsx`)**
- O logótipo passa a ficar dentro de `<a href="/">`, com o nome acessível «Página inicial».
- O clique simples navega pela SPA, com o mecanismo da P-01. Ctrl, o botão do meio e afins ficam com o browser.
- Se a página atual já for a inicial, o clique leva ao topo, sem entrada nova no histórico e respeitando `prefers-reduced-motion`.

**Gestão (`pages/gestao/MolduraDaGestao.tsx`)**
- Em ecrã largo, o `<p>Bar da Tomazia</p>` da coluna dá lugar ao logótipo.
- No telemóvel, o logótipo que já existe deixa de ser `aria-hidden`.
- Nos dois casos, o logótipo fica dentro de `<a href="/gestao">`, com o nome acessível «Início da gestão».
- O clique passa por `navegarComGuarda`, como os outros destinos: com alterações por guardar, pergunta antes de sair. No Início exato, não faz nada.

**Comum aos dois**
- O logótipo fica a 44×44, que é o alvo de toque.
- O anel de foco é o mesmo dos outros controlos e não pode ficar cortado.
- Sem estilos inline, por causa do CSP.
- O texto visível não muda.

**Documentos**
- ADR 0031 (o 0030 é da F3-12, ainda por fazer merge): o logótipo passa a ligação e substitui a D4 do R-02.
- Entrada R-04 em `docs/TAREFAS.md`.

## Abordagens

1. **Ligação no logótipo (escolhida).** É o padrão que quem visita espera.
2. **Botão «Início» separado.** Mais texto num cabeçalho de 61 px e sem ganho nenhum. Posto de parte.

## Testes

- Testes de componente nos dois ficheiros:
  - nome acessível e `href`;
  - um clique simples navega;
  - um Ctrl+clique não é intercetado;
  - na gestão, com alterações por guardar, o clique pergunta.
- e2e de `/menu` → logótipo → `/`, e de `/gestao/eventos` → logótipo → `/gestao`.
- O axe do `@ci` continua limpo.
- Capturas 390×844 do cabeçalho público e da gestão, e a 1024 px da coluna da gestão.
