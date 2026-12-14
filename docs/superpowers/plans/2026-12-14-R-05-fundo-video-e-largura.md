# R-05 Fundo com vídeo e página larga — Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** As páginas públicas (`/` e `/menu`) ganham o vídeo do site original como fundo fixo com véu bordô, um botão para o pausar, e a partir de 1024 px uma coluna de 1140 px com eventos e produtos em 3 colunas.

**Architecture:** Um `FundoEmVideo` montado uma vez no `App` público (fora dos `<main>`), com o estado da pausa num hook partilhado com o `Cabecalho`. O vídeo e o poster são `import`s (saem com hash em `/assets/`). As cores novas são tokens; a largura muda num só token (`--coluna-publica`) dentro de um `@media`.

**Tech Stack:** React + TypeScript + Vite + Tailwind (só o ponto de quebra `lg` = 1024 px), Vitest/RTL, Playwright + axe, pytest para a CSP.

**Spec:** `docs/superpowers/specs/2026-12-14-R-05-fundo-video-e-largura-design.md` (aprovado pelo Tomás a 2026-12-14). Ler antes de cada tarefa.

## Global Constraints

- Worktree `/Users/tomassantos/Desktop/tomazia-R-05`, branch `tarefa/R-05-fundo-video-e-largura`. Nunca tocar no uvicorn do Tomás em :8070 nem no vite em :5180; para dados, um backend à parte (ver Tarefa 5).
- Regras do `CLAUDE.md` (1 a 10). Em particular: sem `.env`; texto visível em PT-PT; sem dependências novas; ficheiros gerados não se editam.
- CSP: só se acrescenta `media-src 'self'`. Nenhuma outra diretiva muda.
- Sem `style` inline (`src/styles/sem-estilo-inline.test.ts`); cores só nos tokens (`src/styles/cores-so-nos-tokens.test.ts`).
- Véu: `--cor-bordo-tomazia` (`#5d1f3a`) a **85 %**. Cabeçalho e barra dos chips: `--cor-bordo-noite` a **92 %**, **sem `backdrop-filter`**.
- `--coluna-publica`: `640px`; `1140px` a partir de `min-width: 1024px`.
- Vídeo: sem `src` nem `autoplay` no primeiro render; `muted`, `loop`, `playsInline`, `preload="none"`, `aria-hidden="true"`, `poster`. O `src` só depois do `load` da janela e só se: não `prefers-reduced-motion: reduce`, não `navigator.connection.saveData === true`, não pausado.
- Textos novos, exatos: «Pausar o vídeo de fundo» e «Retomar o vídeo de fundo».
- Chave do `localStorage`: `tomazia.fundo.pausado`, valor `"1"` quando pausado; ausência = não pausado. Toda a leitura e escrita dentro de `try/catch`.
- Commits em Conventional Commits, em português, com `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **O `load` já aconteceu quando o fundo monta** (o React monta depois do `load` numa página em cache, ou num teste). Esperado: o vídeo começa na mesma (`document.readyState === "complete"`). Teste na Tarefa 2.
2. **`localStorage` que rebenta** (Safari privado, cookies bloqueados). Esperado: a página desenha, o botão pausa para a visita, nada é lançado. Teste na Tarefa 2.
3. **`play()` recusado** (poupança de energia do iOS). Esperado: fica o poster, sem rejeição por tratar nem erro visível. Teste na Tarefa 2.
4. **Ir de `/` para `/menu` e voltar.** Esperado: há um só `<video>` no documento, o mesmo, e a pausa mantém-se. Teste na Tarefa 2.
5. **Tocar num chip do menu a 1440 px.** Esperado: o título da categoria fica logo abaixo da barra dos chips, como a 390, sem ficar tapado. Teste na Tarefa 4.

---

### Task 1: Ficheiros do fundo e CSP

**Files:**
- Create: `frontend/src/assets/fundo/fundo-720.mp4` (copiar de `/private/tmp/claude-501/-Users-tomassantos-Desktop-tomazia/5ea605db-05a9-4c07-8043-ab9c35ae2fe0/scratchpad/spike/fundo-1280-700k.mp4`, 752 067 bytes, H.264 1280×720, ~700 kbit/s, 8,56 s, sem áudio)
- Create: `frontend/src/assets/fundo/fundo-720.webp` (poster)
- Modify: `deploy/htaccess.exemplo:99` (CSP)
- Modify: `backend/tests/seguranca/test_csp_frame_src_so_o_google.py` (`DIRETIVAS_ESPERADAS`)
- Create: `backend/tests/seguranca/test_csp_media_src_so_o_proprio.py`

**Interfaces:**
- Produces: `frontend/src/assets/fundo/fundo-720.mp4` e `frontend/src/assets/fundo/fundo-720.webp`, a importar na Tarefa 2.

- [ ] **Step 1: Teste da CSP que falha.** Em `test_csp_media_src_so_o_proprio.py`, usando o mesmo `_diretivas()` do teste do Google (extrair para `tests/apoio_htaccess.py` como `diretivas_da_csp() -> dict[str, tuple[str, ...]]` e usar nos dois):
  - `test_media_src_e_so_o_proprio`: `diretivas_da_csp().get("media-src") == ("'self'",)`
  - `test_media_src_nao_e_largo` parametrizado com `["*", "https:", "data:", "blob:"]`: nenhum em `media-src`.
  - Em `DIRETIVAS_ESPERADAS` acrescentar `"media-src": ("'self'",)`.
- [ ] **Step 2:** `cd backend && uv run pytest tests/seguranca -q -k csp` → FALHA (falta `media-src`).
- [ ] **Step 3:** Acrescentar `media-src 'self';` à CSP do `htaccess.exemplo`, logo a seguir a `img-src 'self' data:;`.
- [ ] **Step 4:** `uv run pytest tests/seguranca -q` → PASSA.
- [ ] **Step 5: Poster.** Um fotograma do vídeo em WebP, 1280×720, **≤ 40 960 bytes**. Fonte: `/private/tmp/claude-501/-Users-tomassantos-Desktop-tomazia/5ea605db-05a9-4c07-8043-ab9c35ae2fe0/scratchpad/tomazia-antigo/fundo.mp4.png`. Converter com o Pillow do backend: `cd backend && uv run python -I -c "..."`, com `thumbnail((1280, 720))`, `save(..., "WEBP", quality=…)`, baixando a qualidade até caber. Confirmar com `ls -l`. Copiar o `.mp4` e confirmar com `ls -l` que tem 752 067 bytes.
- [ ] **Step 6: Commit** `feat(marca): vídeo e poster do fundo, e media-src 'self' na CSP (R-05)`.

### Task 2: O fundo em vídeo e a pausa

**Files:**
- Create: `frontend/src/lib/fundo/fundo.ts`, `frontend/src/lib/fundo/fundo.test.ts`
- Create: `frontend/src/pages/publico/FundoEmVideo.tsx`, `frontend/src/pages/publico/FundoEmVideo.test.tsx`
- Create: `frontend/src/pages/publico/useFundoEmVideo.ts`
- Modify: `frontend/src/App.tsx` (monta o fundo e passa a pausa ao cabeçalho), `frontend/src/pages/publico/Cabecalho.tsx` (botão), `Cabecalho.test.tsx`, `App.test.tsx`
- Modify: `frontend/src/styles/global.css` (classes `.fundo-video` e `.fundo-video-veu`)
- Modify: `frontend/src/styles/tokens.css` (`--cor-veu`)
- Create: `frontend/e2e/fundo-video.spec.ts`

**Interfaces:**
- Consumes: os dois ficheiros da Tarefa 1.
- Produces:
  - `fundo.ts`:
    - `CHAVE_DA_PAUSA = "tomazia.fundo.pausado"`;
    - `lerPausa(): boolean`, que dá `false` se lançar;
    - `guardarPausa(pausado: boolean): void`, que engole erros; `false` remove a chave;
    - `videoPodeTocar(janela: Window): boolean`, que dá `false` com `matchMedia("(prefers-reduced-motion: reduce)").matches` ou com `navigator.connection?.saveData === true`.
  - `useFundoEmVideo(): { podeTocar: boolean; pausado: boolean; alternarPausa: () => void }`.
  - `FundoEmVideo({ ativo }: { ativo: boolean }): ReactElement`, onde `ativo = podeTocar && !pausado`.
  - `Cabecalho` ganha a prop opcional `fundo?: { pausado: boolean; aoAlternar: () => void }`. Sem ela, não há botão.
  - Token `--cor-veu: color-mix(in srgb, var(--cor-bordo-tomazia) 85%, transparent)`.

- [ ] **Step 1: Testes de `fundo.ts` que falham** (`fundo.test.ts`):
  - `lerPausa` dá `false` sem chave, `true` com `"1"`, e `false` quando `getItem` lança;
  - `guardarPausa(true)` escreve `"1"`, `guardarPausa(false)` remove a chave, e nenhum dos dois lança quando `setItem`/`removeItem` lançam;
  - `videoPodeTocar` dá `false` com reduced-motion, `false` com `saveData: true`, `true` sem os dois, e `true` sem `navigator.connection`.
- [ ] **Step 2:** `npm test -- --run src/lib/fundo` → FALHA.
- [ ] **Step 3:** Implementar `fundo.ts`.
- [ ] **Step 4:** PASSA.
- [ ] **Step 5: Testes do `FundoEmVideo` que falham** (`FundoEmVideo.test.tsx`):
  - no primeiro render há um `video` com `poster` igual ao URL importado, `muted`, `loop`, `playsInline`, `preload="none"`, `aria-hidden="true"`, **sem `src`** e sem `autoplay`, e um véu `aria-hidden`;
  - com `ativo` e `document.readyState === "loading"`: sem `src` até se disparar `load` na `window`; depois, `src` igual ao URL do `.mp4` e `play` chamado uma vez;
  - com `ativo` e `readyState === "complete"` à montagem: `src` posto logo (Review Focus 1);
  - com `ativo={false}`: nunca há `src`, mesmo depois do `load`;
  - de `ativo` para `false` com o vídeo a tocar: `pause` chamado e o `src` fica;
  - de volta a `ativo`: `play` chamado outra vez;
  - `play` que devolve `Promise.reject(new DOMException("NotAllowedError"))`: nada lança e não há rejeição por tratar (Review Focus 3). Espiar `unhandledrejection` na `window`.
- [ ] **Step 6:** Implementar o `FundoEmVideo`. O `<video>` leva `className="fundo-video"`, e o véu é um `<div className="fundo-video-veu">`. CSS em `global.css`:
  - `.fundo-video`: `position: fixed; inset: 0; width: 100%; height: 100%; object-fit: cover; z-index: -2; pointer-events: none`;
  - `.fundo-video-veu`: `position: fixed; inset: 0; background-color: var(--cor-veu); z-index: -1; pointer-events: none`.
- [ ] **Step 7:** PASSA.
- [ ] **Step 8: Testes do botão que falham** (`Cabecalho.test.tsx`):
  - sem a prop `fundo` não há botão com nome que comece por «Pausar» ou «Retomar»;
  - com `fundo={{ pausado: false, aoAlternar }}` há `button` com nome «Pausar o vídeo de fundo» e `aria-pressed="false"`, e o clique chama `aoAlternar`;
  - com `pausado: true` o nome é «Retomar o vídeo de fundo» e `aria-pressed="true"`;
  - o botão vem antes do «WiFi» na ordem do DOM.
- [ ] **Step 9:** Implementar o botão no `Cabecalho`:
  - só ícone, 44×44, contornado, nunca dourado, à esquerda do «WiFi»;
  - ícone de pausa (duas barras) ou de reprodução (triângulo), em SVG `aria-hidden`, como o ícone do «Abrir pesquisa» em `Ementa.tsx`.
  - Textos no objeto `TEXTOS` do ficheiro.
- [ ] **Step 10: Ligação no `App`** e testes em `App.test.tsx`:
  - o `App` chama `useFundoEmVideo()`, desenha `<FundoEmVideo ativo={podeTocar && !pausado} />` como primeiro filho do invólucro, fora dos `<main>`, e passa `fundo` ao `Cabecalho` só quando `podeTocar`;
  - **teste:** depois de abrir `/menu` e voltar a `/`, `document.querySelectorAll("video").length === 1`, o mesmo elemento (Review Focus 4);
  - **teste:** com `localStorage.getItem` e `setItem` a lançar, o `App` desenha, e o clique no botão muda-o para «Retomar o vídeo de fundo» (Review Focus 2).
- [ ] **Step 11: e2e** `e2e/fundo-video.spec.ts`, no servidor de desenvolvimento:
  - nenhum pedido a `/fundo-720` (qualquer extensão `.mp4`) antes de `page.waitForLoadState("load")` resolver; depois há um;
  - com `test.use({ reducedMotion: "reduce" })` não há pedido nenhum de `.mp4` e não há botão de pausa;
  - clicar «Pausar o vídeo de fundo», recarregar: o botão diz «Retomar o vídeo de fundo» e não há pedido de `.mp4`.

  Os pedidos medem-se com `page.on("request")`.
- [ ] **Step 12:** `npm run lint && npm run typecheck && npm test -- --run` e `npx playwright test e2e/fundo-video.spec.ts` → tudo verde.
- [ ] **Step 13: Commit** `feat(marca): fundo em vídeo com pausa, carregado depois da página (R-05)`.

### Task 3: Superfícies sobre o vídeo

**Files:**
- Modify: `frontend/src/styles/tokens.css` (`--cor-cabecalho-translucido`), `frontend/src/styles/global.css` (classe `.superficie-translucida`; fundo transparente do invólucro; fundo de recurso do `body`)
- Modify: `frontend/src/App.tsx` (o invólucro passa de `superficie-creme` a `superficie-escura` com fundo transparente)
- Modify: `frontend/src/pages/publico/Cabecalho.tsx` (`<header>`), `frontend/src/pages/publico/Ementa.tsx` (a barra dos chips, linha ~632), `frontend/src/pages/publico/CartaoDeCima.tsx` (contorno)
- Modify: os testes que fixam o creme no `App`, no cabeçalho ou na barra (procurar `superficie-creme` em `src/**/*.test.tsx` e `e2e/` fora da gestão)
- Create: `frontend/src/styles/fundo-contraste.test.ts`

**Interfaces:**
- Consumes: `--cor-veu` (Tarefa 2).
- Produces:
  - token `--cor-cabecalho-translucido: color-mix(in srgb, var(--cor-bordo-noite) 92%, transparent)`;
  - classe `.superficie-translucida`, com os papéis da `.superficie-escura` e `background-color: var(--cor-cabecalho-translucido)`.

- [ ] **Step 1: Teste de contraste que falha** (`fundo-contraste.test.ts`, `// @vitest-environment node`). Usar `resolver`/`lerBlocos` de `src/testes/tokens` e `sobrepor`/`contrasteDeCores` de `src/testes/contraste`, como em `papeis-por-ambito.test.ts`.
  - **Pior caso, branco por trás:** `sobrepor(bordo-tomazia, branco, 0.85)`. Contra ele, `--cor-creme-papel` ≥ 4.5 (esperado ≈ 6,48) e `--cor-creme-sombra` ≥ 4.5 (≈ 4,67). Os alfas lêem-se dos tokens, não se copiam para o teste.
  - **Mesmo pior caso para o cabeçalho:** `sobrepor(bordo-noite, branco, 0.92)`. O creme-papel, o creme-sombra e o `--cor-foco` da `.superficie-escura` ≥ 3 para o foco e ≥ 4.5 para os textos.
  - **Guarda:** o teste falha se `--cor-veu` ou `--cor-cabecalho-translucido` não existirem, porque «não encontrei» não pode passar (regra 10).
- [ ] **Step 2:** FALHA (falta o token do cabeçalho).
- [ ] **Step 3: Implementar.**
  - **Invólucro do `App`:** `superficie-escura` + `bg-transparent`. A ordem das classes tem de deixar o transparente ganhar; se não ganhar, criar uma classe `.fundo-transparente` em `global.css` depois das superfícies.
  - **`body`:** fundo de recurso `var(--cor-bordo-noite)`, só no público. O `body` é partilhado com a gestão, por isso faz-se por uma classe que o `App` põe e tira no `document.body`, num `useEffect`. Teste: a gestão não fica com ela.
  - **`<header>` e barra dos chips:** `superficie-translucida`, sem `backdrop-filter`, com o mesmo fio `border-contorno-superficie`.
  - **Cartão de cima:** `border border-contorno-superficie`, 1 px creme-sombra.
  - **Comentários:** atualizar os que dizem «creme desde o R-02» no `Cabecalho` e no `App`.
- [ ] **Step 4:** `npm test -- --run` → PASSA. Nos testes que mudaram por fixarem o creme, o commit explica a razão.
- [ ] **Step 5:** `npx playwright test --grep @ci` → o axe continua limpo.
- [ ] **Step 6: Commit** `feat(marca): cabeçalho, chips e títulos sobre o vídeo (R-05)`.

### Task 4: Página larga a partir de 1024 px

**Files:**
- Modify: `frontend/src/styles/tokens.css` (`--coluna-publica` dentro de `@media (min-width: 1024px)`)
- Modify:
  - `frontend/src/pages/publico/Eventos.tsx:511` (a `<ul>`);
  - `frontend/src/pages/publico/Ementa.tsx` (as duas `<ul className="mt-2 flex flex-col gap-2">` do `CartaoDeCategoria`);
  - `frontend/src/pages/publico/VisitaNos.tsx:95`;
  - `frontend/src/pages/publico/CartaoDeCima.tsx:79`;
  - `frontend/src/pages/publico/Galeria.tsx:418`.
- Create: `frontend/e2e/pagina-larga.spec.ts`

**Interfaces:**
- Consumes: nada das tarefas anteriores.
- Produces: nada novo; só classes `lg:`.

- [ ] **Step 1: e2e que falha** (`pagina-larga.spec.ts`), com os dados fingidos dos apoios existentes (`e2e/apoio/ementa`, `e2e/apoio/galeria` e o equivalente dos eventos com 3 eventos).
  - **A 1440×900:**
    - a caixa `max-w-coluna` do cabeçalho e a `<ul>` dos eventos medem 1140 px de largura;
    - os 3 cartões dos eventos têm o mesmo `y` do topo e `x` crescentes;
    - no `/menu`, os 3 primeiros produtos de uma categoria com ≥ 3 produtos têm o mesmo `y`;
    - os dois cartões do Visita-nos têm o mesmo `y`;
    - o «Ver o menu» é mais estreito do que metade da coluna;
    - na galeria, a distância horizontal entre cada seta e a foto é ≤ 24 px;
    - tocar no chip da 3.ª categoria deixa o `<h2>` dessa categoria com o topo entre o fundo da barra dos chips e esse fundo + 48 px (Review Focus 5).
  - **A 390×844:** os cartões dos eventos empilham-se (`y` crescentes, o mesmo `x`) e a `<ul>` dos eventos mede 390 px (com 16 px de margem interior de cada lado), como hoje.
- [ ] **Step 2:** `npx playwright test e2e/pagina-larga.spec.ts` → FALHA.
- [ ] **Step 3: Implementar.**
  - **Token:** `@media (min-width: 1024px) { :root { --coluna-publica: 1140px; } }` no `tokens.css`, ao lado da definição atual, com o comentário a citar o ADR 0032.
  - **Eventos e produtos:** acrescentar `lg:grid lg:grid-cols-3 lg:items-start`. O `flex flex-col` fica para o telemóvel; o projeto não tem `md:`.
  - **Visita-nos:** `lg:grid lg:grid-cols-2 lg:items-start`.
  - **Cartão de cima:** no «Ver o menu», `lg:w-auto lg:px-12`, ficando o `w-full` abaixo de 1024.
  - **Galeria:** a linha das setas e da foto passa a ter, a partir de `lg`, a largura da foto (`max-w-folha`) mais as duas setas e os espaços, centrada (`lg:mx-auto lg:w-fit` ou equivalente). As setas ficam encostadas à foto.
- [ ] **Step 4:** PASSA. Correr também `npx playwright test e2e/galeria-slide.spec.ts e2e/eventos.spec.ts e2e/ementa.spec.ts e2e/visita-nos.spec.ts` → verde.
- [ ] **Step 5:** `npm test -- --run` → verde. Se algum teste de componente fixar `max-w-coluna`=640 ou a ausência de grelha, atualizá-lo com a razão no commit.
- [ ] **Step 6: Commit** `feat(publico): coluna de 1140 px e grelhas a partir de 1024 px (R-05)`.

### Task 5: CSP de produção, medições, capturas e documentação

**Files:**
- Modify: `frontend/e2e/csp-producao.spec.ts` (caso novo)
- Create: `frontend/e2e/capturas-r05.spec.ts`, `docs/ecras/capturas/R-05/*.png`
- Create: `docs/decisoes/0032-fundo-em-video-e-pagina-larga.md`
- Modify:
  - `docs/decisoes/0020-abertura-com-logotipo-e-fotografia-do-bar.md` (`Estado: substituído pelo 0032`);
  - `docs/ESPECIFICACAO.md`, linhas 137, 138 e 153;
  - `docs/TAREFAS.md` (entrada R-05, depois da F3-07c).

**Interfaces:**
- Consumes: tudo o que está acima.

- [ ] **Step 1: Teste na CSP de produção** (`csp-producao.spec.ts`, porta 8076). Abrir `/`, esperar o `load` e depois `video.readyState >= 2` ou o evento `loadeddata` (timeout 15 s). Nenhuma mensagem de consola com `Content-Security-Policy` ou `media-src`. Prova que o `media-src 'self'` chega e que o `.mp4` sai do build em `/assets/`.
- [ ] **Step 2:** `npx playwright test e2e/csp-producao.spec.ts` → verde.
- [ ] **Step 3: Capturas** (`capturas-r05.spec.ts`), com `reducedMotion: "reduce"` para ficar o poster, que é determinístico:
  - `/` e `/menu` a 390×844 e a 1440×900;
  - `/` a 390×844 com o fundo pausado: sem reduced-motion e com `tomazia.fundo.pausado=1` no `localStorage` antes de carregar.

  Gravar em `docs/ecras/capturas/R-05/`. Ver cada imagem antes do commit.
- [ ] **Step 4: Q-02.** `VITE_URL_PUBLICA=https://new.bardatomazia.pt npm run build && npm run size`: dentro do orçamento e do teto de 91 000. Confirmar que nenhum `.js` do build contém bytes do vídeo: o maior `.js` não cresce mais de 1 KB em relação à `main`.
- [ ] **Step 5: Q-01, a mesma máquina e a mesma sessão.**
  - Backend à parte, semeado em pastas temporárias, na porta 8071, como no `CLAUDE.md`:
    - `AMBIENTE=desenvolvimento`
    - `DATA_DIR=<tmp>/bd`
    - `MEDIA_DIR=<tmp>/media`
    - `BASE_DADOS_URL=sqlite:///<tmp>/bd/x.db`
    - `alembic upgrade head`, depois `python -m tests.semear_dados_falsos` e depois `uvicorn --port 8071`.
  - Correr `TOMAZIA_PORTA_DA_API=8071 TOMAZIA_MEDIA_DIR=<tmp>/media npm run lighthouse` três vezes neste branch e três vezes num worktree temporário da `main`, que se apaga no fim.
  - Anotar a mediana do LCP de cada lado e o elemento do LCP.
  - **Critério:** a mediana do branch não fica acima da mediana da `main`.
  - **Se ficar acima:** aplicar a mitigação. O `<video>` não aceita `fetchpriority`, por isso o `poster` passa a ser posto pelo efeito, depois do primeiro desenho, e não na marcação. Medir outra vez. Os números todos vão para o ADR.
  - Não correr ao mesmo tempo que o Playwright.
- [ ] **Step 6: ADR 0032**, no formato dos anteriores (Contexto, Decisão, Consequências, Alternativas). Tem de dizer:
  - substitui o 0020;
  - as razões do Tomás;
  - os 752 067 bytes e o comando de conversão (o script Swift do AVFoundation: H.264 Main, 1280×720, 700 000 bit/s, keyframe a cada 50, `shouldOptimizeForNetworkUse`), para se repetir com um vídeo novo;
  - o poster e o tamanho dele;
  - o véu a 85 % e porquê (4,01 contra 4,67);
  - a pausa (WCAG 2.2.2);
  - a coluna de 1140;
  - as medições do Q-01 e do Q-02;
  - a verificação manual depois do deploy (`curl -I -H "Range: bytes=0-1" <url do .mp4>` → `206` com `Content-Type: video/mp4`, e o vídeo a mexer num iPhone);
  - a origem do vídeo, que o Tomás confirma.
- [ ] **Step 7: Especificação.**
  - A linha 137 passa a «Coluna pública até 640 px no telemóvel; 1140 px a partir de 1024 px (ADR 0032)».
  - A linha 138 passa a dizer que o fundo das páginas públicas é um vídeo com véu bordô, que não descarrega com movimento reduzido ou poupança de dados, e que se pode pausar (ADR 0032).
  - O ponto 3 dos ecrãs públicos deixa de dizer «sem vídeo».
  - A lista do que «fica de fora» mantém o «desfoque de vidro».
- [ ] **Step 8: TAREFAS.md**, entrada R-05 no formato da R-04:
  - Decidido pelo Tomás em 2026-12-14;
  - Agentes: frontend, qa, ui-ux, revisor-seguranca (CSP);
  - ADR 0032;
  - Desenho;
  - Depende de;
  - Porquê;
  - Faz;
  - Medido;
  - Feito quando.
- [ ] **Step 9:** `/verificar` completo → todos os passos ok.
- [ ] **Step 10: Commit** `docs(marca): ADR 0032, especificação, R-05 e capturas`.
