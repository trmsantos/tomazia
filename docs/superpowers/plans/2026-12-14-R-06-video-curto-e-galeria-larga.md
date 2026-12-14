# R-06 Vídeo que pára sozinho, galeria larga e Visita-nos alinhado — Plano

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** O vídeo de fundo passa a 5 s sem repetição e sem botão de pausa; a galeria mostra 3 fotos de cada vez a partir de 1024 px; os cartões do Visita-nos ficam com a mesma altura.

**Architecture:** Alterações sobre a R-05. O vídeo troca de ficheiro e perde o `loop` e todo o código da pausa. A galeria ganha um `fotosVisiveis` (1 ou 3) vindo de um `matchMedia`, que muda o limite da seta «seguinte» e o texto da posição. O Visita-nos troca uma classe.

**Tech Stack:** React + TypeScript + Vite + Tailwind (só `lg` = 1024 px), Vitest/RTL, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-14-R-06-video-curto-e-galeria-larga-design.md` (aprovado pelo Tomás a 2026-12-14).

## Global Constraints

- Worktree `/Users/tomassantos/Desktop/tomazia-R-06`, branch `tarefa/R-06-video-curto-e-galeria-larga`. Nunca as portas 8070 nem 5180.
- Regras 1–10 do `CLAUDE.md`. Sem dependências novas, sem `style` inline, cores só nos tokens, texto visível em PT-PT.
- Vídeo novo: `/private/tmp/claude-501/-Users-tomassantos-Desktop-tomazia/5ea605db-05a9-4c07-8043-ab9c35ae2fe0/scratchpad/spike/fundo-1280-700k-5s.mp4`, 443 015 bytes, 5,0 s, copiado para `frontend/src/assets/fundo/fundo-5s.mp4`. O `fundo-720.mp4` sai.
- Textos da galeria exatos: «Fotos {a} a {b} de {n}.» com 2 ou mais à vista; «Foto {i} de {n}.» com uma.
- Commits em Conventional Commits, em português, com `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **Galeria com menos fotos do que as que cabem** (1 ou 2 no computador). Esperado: sem espaços estranhos, texto certo, setas desativadas. Teste na Tarefa 2.
2. **Mudar a largura da janela com a galeria a meio** (de 1440 para 390 e de volta). Esperado: o `indice` continua válido (nunca maior do que `fotos.length - fotosVisiveis`), e o texto e as setas acompanham. Teste na Tarefa 2.
3. **Fechar o Visualizador numa foto que está entre as 3 últimas, no computador.** Esperado: a faixa encosta ao fim e o texto diz «Fotos 5 a 7 de 7.», sem passar do limite. Teste na Tarefa 2.
4. **O vídeo acaba enquanto a pessoa está no `/menu` e volta à inicial.** Esperado: não recomeça nem rebenta, fica no último fotograma (há um só `<video>`). Coberto pelo teste existente do vídeo único e pelo e2e do `ended` na Tarefa 1.
5. **Uma chave `tomazia.fundo.pausado=1` antiga no browser.** Esperado: é ignorada e o vídeo toca. Teste na Tarefa 1.

---

### Task 1: Vídeo de 5 s, sem loop e sem pausa

**Files:**
- Create: `frontend/src/assets/fundo/fundo-5s.mp4`. Delete: `frontend/src/assets/fundo/fundo-720.mp4`
- Modify: `frontend/src/pages/publico/FundoEmVideo.tsx` (+ test), `frontend/src/pages/publico/useFundoEmVideo.ts`, `frontend/src/lib/fundo/fundo.ts` (+ test), `frontend/src/pages/publico/Cabecalho.tsx` (+ test), `frontend/src/App.tsx` (+ `App.test.tsx`), `frontend/e2e/fundo-video.spec.ts`, `frontend/e2e/logotipo.spec.ts` (ordem do Tab), `frontend/e2e/capturas-r05.spec.ts` (o caso «pausado» deixa de existir: apagar esse caso e a PNG `docs/ecras/capturas/R-05/390-inicial-pausado.png`), e qualquer outro teste que mencione a pausa (`grep -rn "Pausar\|Retomar\|fundo.pausado\|pausado" frontend/src frontend/e2e`).

**Interfaces:**
- Produces:
  - `useFundoEmVideo(): { podeTocar: boolean }`;
  - `FundoEmVideo({ ativo }: { ativo: boolean })`, sem mudança de assinatura;
  - `fundo.ts` exporta só `videoPodeTocar(janela: Window): boolean`;
  - o `Cabecalho` perde a prop `fundo`.

- [ ] **Step 1: Testes que falham.**
  - **`FundoEmVideo.test.tsx`:** o `<video>` não tem o atributo `loop`, e o `src` aponta para o `fundo-5s`.
  - **`App.test.tsx`:**
    - nenhum botão cujo nome comece por «Pausar» ou «Retomar»;
    - com `localStorage.setItem("tomazia.fundo.pausado", "1")` antes do render e `readyState` `complete`, o `<video>` recebe o `src` (Review Focus 5).
  - **e2e `fundo-video.spec.ts`:**
    - o pedido é de um `.mp4` cujo caminho contém `fundo-5s`;
    - depois de começar, encurtar com `video.currentTime = video.duration - 0.2`, e `expect.poll` dá `ended === true` e `paused === true` em ≤ 3 s;
    - não há botão de pausa;
    - o caso «pausar e recarregar» é apagado.
- [ ] **Step 2:** Correr e ver a FALHA.
- [ ] **Step 3: Implementar.**
  - Copiar o vídeo novo e apagar o antigo.
  - Tirar o `loop`.
  - Tirar a pausa: o `App` passa `ativo={podeTocar}` e não passa `fundo` ao `Cabecalho`.
  - Apagar o código morto: `lerPausa`, `guardarPausa`, `CHAVE_DA_PAUSA`, o botão e os textos, e os testes deles.
  - Atualizar a ordem do Tab em `logotipo.spec.ts` para salto → logótipo → WiFi → …, sem a pausa.
- [ ] **Step 4:** `npm run lint && npm run typecheck && npm test -- --run`, depois `npx playwright test e2e/fundo-video.spec.ts e2e/logotipo.spec.ts e2e/cabecalho.spec.ts e2e/ementa-acessibilidade.spec.ts e2e/csp-producao.spec.ts e2e/capturas-r05.spec.ts`. Tudo verde.
- [ ] **Step 5: Commit** `feat(marca): vídeo de fundo de 5 s que pára sozinho, sem botão de pausa (R-06)`.

### Task 2: Galeria com 3 fotos a partir de 1024 px

**Files:**
- Modify: `frontend/src/pages/publico/Galeria.tsx` (+ `Galeria.test.tsx`)
- Modify/Create: `frontend/e2e/pagina-larga.spec.ts` (casos da galeria) e, se for preciso, `frontend/e2e/galeria-slide.spec.ts`

**Interfaces:**
- Produces, dentro de `Galeria.tsx`:
  - `fotosVisiveis: 1 | 3`, de `matchMedia("(min-width: 1024px)")` com ouvinte de `change`. Sem `matchMedia`, vale 1.
  - Uma função pura exportada para teste: `textoDaPosicao(indice: number, visiveis: number, total: number): string`.

- [ ] **Step 1: Testes que falham.**
  - **Unitários de `textoDaPosicao`:**
    - `(0, 3, 7)` → «Fotos 1 a 3 de 7.»
    - `(4, 3, 7)` → «Fotos 5 a 7 de 7.»
    - `(0, 3, 2)` → «Fotos 1 a 2 de 2.»
    - `(0, 3, 1)` → «Foto 1 de 1.»
    - `(2, 1, 7)` → «Foto 3 de 7.»
  - **`Galeria.test.tsx`,** com `matchMedia` a dizer que é computador:
    - com 7 fotos, a «Foto seguinte» fica desativada em `indice` 4;
    - com 2 fotos, as duas setas ficam desativadas;
    - **Review Focus 2:** trocar o `matchMedia` de computador para telemóvel com `indice` 4 deixa-o em 4 («Foto 5 de 7.»); voltar ao computador com `indice` 6 limita-o a 4 («Fotos 5 a 7 de 7.»).
    - **Review Focus 3:** fechar o Visualizador na foto 7 (`indice` 6), no computador, dá «Fotos 5 a 7 de 7.».
  - **e2e em `pagina-larga.spec.ts`:**
    - **a 1440×900 com 7 fotos:**
      - 3 `<li>` visíveis com o mesmo `y` e larguras iguais, ±1 px;
      - a largura da faixa é ≥ a largura da coluna − 2×(largura da seta + espaço) − 2 px;
      - os três textos dos critérios;
    - **com 2 fotos:** «Fotos 1 a 2 de 2.» e as duas setas desativadas (Review Focus 1);
    - **a 390:** «Foto 1 de 7.».
  - O teste antigo da R-05 «setas a ≤ 24 px da foto» passa a «setas encostadas à faixa», com a mesma tolerância.
- [ ] **Step 2:** FALHA.
- [ ] **Step 3: Implementar.**
  - A partir de `lg`, o item passa a `lg:basis-[calc((100%-2*var(--espaco))/3)]` ou equivalente com tokens: três por faixa, com o `gap` atual.
  - O item fica `lg:snap-start`. A faixa perde o `lg:max-w-folha` e passa a `lg:flex-1`. A linha das setas perde o `lg:w-fit` e ocupa a coluna.
  - O `irPara(destino)` limita o destino a `0 … max(0, total - fotosVisiveis)` e desloca a faixa para o início da foto `destino`.
  - Quando o `fotosVisiveis` muda, o `indice` é limitado da mesma forma.
  - O ouvinte de `scroll`, que hoje deduz o `indice` pelo centro, passa a deduzir pela foto mais perto da borda esquerda quando `fotosVisiveis > 1`.
  - Tudo sem `style` inline. Se o `calc` com tokens não sair limpo em classes Tailwind, criar uma classe em `global.css` que use os tokens de espaçamento.
- [ ] **Step 4:** `npm run lint && npm run typecheck && npm test -- --run`, depois `npx playwright test e2e/pagina-larga.spec.ts e2e/galeria.spec.ts e2e/galeria-slide.spec.ts e2e/imagens-no-tamanho.spec.ts`. Verde. Se o `sizes` das fotos da galeria (`SIZES_DA_FOTO`) mentir a 1440, corrigi-lo pela largura medida e confirmar o `imagens-no-tamanho`.
- [ ] **Step 5: Commit** `feat(publico): galeria com três fotos de cada vez a partir de 1024 px (R-06)`.

### Task 3: Visita-nos alinhado, capturas e documentação

**Files:**
- Modify: `frontend/src/pages/publico/VisitaNos.tsx` (a grelha), `frontend/e2e/pagina-larga.spec.ts` (alturas)
- Create: `frontend/e2e/capturas-r06.spec.ts`, `docs/ecras/capturas/R-06/*.png`, `docs/decisoes/0033-video-de-cinco-segundos-e-galeria-larga.md`
- Modify:
  - `docs/decisoes/0032-fundo-em-video-e-pagina-larga.md` e `docs/decisoes/0021-galeria-em-slide-por-toque.md` (nota no topo);
  - `docs/ESPECIFICACAO.md` (a linha do vídeo e o ponto 6 da galeria);
  - `docs/TAREFAS.md` (a entrada R-06, depois da R-05, e a lista da ordem).

- [ ] **Step 1: e2e que falha.** A 1440×900, os dois cartões do Visita-nos têm a mesma altura (±1 px). O teste do cartão sozinho da R-05 continua.
- [ ] **Step 2:** No `VisitaNos.tsx`, trocar `lg:items-start` por `lg:items-stretch`. Correr `npx playwright test e2e/pagina-larga.spec.ts e2e/visita-nos.spec.ts` e ver verde.
- [ ] **Step 3: Capturas** (`capturas-r06.spec.ts`, no padrão do `capturas-r05.spec.ts`, com o `.mp4` abortado para ficar o poster):
  - `1440-galeria.png`;
  - `1440-visita-nos.png`;
  - `390-inicial.png`.

  Ver cada imagem antes do commit.
- [ ] **Step 4: Documentação.**
  - **ADR 0033:** Contexto (as palavras do Tomás), Decisão, Consequências e Alternativas (as três da pausa e as duas da galeria), com:
    - o tamanho do vídeo (443 015 B) e a linha do script;
    - a WCAG 2.2.2 pela exceção dos 5 s;
    - a medição do Q-02.
  - **Notas** no topo do 0032 e do 0021.
  - **Especificação e TAREFAS,** como no desenho.
- [ ] **Step 5:** `/verificar` completo, todos os passos, e `npx playwright test --grep @ci`. Verde.
- [ ] **Step 6: Commit** `docs(marca): ADR 0033, especificação, R-06 e capturas` (e o `fix(publico)` do Visita-nos num commit à parte ou no mesmo, à escolha).
