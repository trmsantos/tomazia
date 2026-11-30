# R-03 Gestão no estilo B: plano de implementação

> **Para agentes:** SUB-SKILL OBRIGATÓRIA: superpowers:subagent-driven-development (recomendado) ou superpowers:executing-plans, tarefa a tarefa. Passos com caixas (`- [ ]`).

**Objetivo:** pôr a gestão inteira no estilo B (página creme, barra de baixo flutuante bordo-noite, cartões papel, um só dourado por ecrã, Folhas em papel, esqueletos com a primitiva do R-02) sem mudar o que cada ecrã faz.
**Arquitetura:** o `:root` passa a creme e o `.superficie-escura` ganha bloco próprio; a `Folha` fica sempre papel; o `--cor-acao` do painel e do destaque passa a creme-papel, para o único preenchimento dourado fora do escuro ser o `--cor-acao-dourada`. Os ecrãs usam `Cartao`/`classesDeCartao`, `classesDeChip`, `classesDeBotao`, `TituloDoDestino` e `Esqueleto`/`RegiaoEmCarga`.
**Stack:** React + TypeScript + Vite + Tailwind 3.4, Vitest + Testing Library, Playwright + axe.
**Spec:** docs/superpowers/specs/2026-11-26-redesign-b-design.md (secções "Superfícies e forma" e "Gestão"); valores em docs/ecras/R-03.md, que manda sobre este plano (decisões D1–D5 na secção 1, tokens na 2, classes por ecrã na 3, contrastes na 4, medição na 6, foco da revisão na 8, critérios na 9).

## Restrições globais

- CSP de produção: `default-src 'none'; style-src 'self'; font-src 'self'; img-src 'self' data:`. Sem `style` inline (ESLint e `src/styles/sem-estilo-inline.test.ts`).
- Hex e `color-mix` só em `frontend/src/styles/tokens.css`. Páginas e componentes escrevem papéis e âmbitos, nunca nomes da paleta (`grep -rnE "bordo-|dourado-latao|creme-papel|creme-sombra" src/pages/gestao src/pages/AberturaDaGestao.tsx --include="*.tsx"` só encontra comentários). Nenhuma cor nova na paleta.
- Texto visível em PT-PT (regra 6). **O R-03 não traz texto visível novo** (R-03.md D4): onde a maqueta tem texto que não existe, fica o de hoje. Sem maiúsculas em etiquetas, sem emojis, sem sombras, sem desfoque, sem hover que levanta.
- Um só dourado por ecrã, medido pela **cor computada** (R-03.md 6) e pelo `data-variante="dourado"`; nenhum dourado com uma Folha aberta.
- Os controlos de cada ecrã, os nomes acessíveis, a ordem no DOM e a ordem de tabulação não mudam. Alvos 44 px; 56 px no "Aprovar" e no "Rejeitar" da fila.
- Esqueletos (ADR 0024): todos com `Esqueleto` dentro de `RegiaoEmCarga`; nenhum `bg-fio-interno` em esqueleto, nenhum spinner, nenhum texto "A carregar" nem "A abrir a gestão…". As ações mantêm o estado do `Botao`.
- Q-02: o pacote público continua ≤ 88 000 bytes (`TECTO_DO_PACOTE_PUBLICO`) e `npm run size` ≤ 100 kB. Q-03: axe sem violações sérias. Q-04: anel visível em todo o `Tab`.
- Regra 10: os guardas dos testes distinguem "não consegui medir" de "não encontrei"; em `grep` o estado 1 e o 2 leem-se à mão.
- Testes que mudam levam um comentário com "R-03" (e a decisão, por exemplo "R-03, D1") a dizer porquê, e nenhuma mudança enfraquece a prova: onde se trocava `bg-acao` por "dourado", passa a `data-variante` **e** cor computada no e2e.
- Na máquina carregada: o `build-de-producao.test.ts` e o Playwright inteiro correm só na Tarefa 10. Nas outras corre-se só o vitest do que mudou e os e2e da tarefa.
- **Não tocar:** backend, `deploy/`, `.github/`, `CLAUDE.md`, `frontend/CLAUDE.md`, `src/lib/api/` (gerado), o comportamento de cada ecrã, a página pública além do que a Tarefa 1 e a 7 dizem.

## Foco da revisão

É a secção 8 do `docs/ecras/R-03.md`, por esta ordem: (1) âmbito herdado por `<dialog>`/Folhas/Aviso/esqueleto no destaque — dono: Tarefa 1 e cada ecrã; (2) `:root`, `<body>` e `color-scheme` (ícones dos campos de data e hora e seta do `<select>` visíveis no papel) — dono: Tarefa 1, prova em e2e na 7 e na 8; (3) testes que fixam classes antigas (`bg-acao` como sinal de dourado; `GaleriaGestao.enviar.test.tsx` que exige o "Enviar foto" dourado) — dono: cada ecrã; (4) sobreposição da barra flutuante (85 px) sobre o "Guardar alterações", o "Aprovar" e o último cliente, a 360, 390 e 1024 — dono: Tarefa 2, prova na 8 e na 9; (5) dourados fora do `data-variante` (a ligação "Ir para a fila de fotos") — dono: Tarefa 4, prova na 9.

---

## Mapa de ficheiros

| Tarefa | Ficheiros (todos em `frontend/` salvo indicação) |
| --- | --- |
| 0 | `docs/ecras/R-03.md` |
| 1 | `src/styles/tokens.css`, `src/styles/global.css`, `tailwind.config.ts`, `src/components/ui/{Folha,Cartao,Chip,Esqueleto}.tsx`, `src/pages/publico/{FolhaWifi,FolhaEnviarFoto}.tsx`, `src/pages/gestao/TituloDoDestino.tsx` (novo), `e2e/apoio/dourados.ts` (novo, extraído de `e2e/apoio/cabecalho.ts`), `e2e/cabecalho.spec.ts`, `docs/ecras/R-01.md` 5 e 7, ADR 0024 (Consequências) |
| 2 | `src/pages/gestao/MolduraDaGestao.tsx`, `src/pages/AberturaDaGestao.tsx`, `src/pages/gestao/AppGestao.tsx`, `src/main.tsx` |
| 3 | `src/pages/gestao/Entrar.tsx` |
| 4 | `src/pages/gestao/inicio/InicioGestao.tsx`, `src/pages/gestao/Destino.tsx` |
| 5 | `src/pages/gestao/ementa/**` |
| 6 | `src/pages/gestao/galeria/**` |
| 7 | `src/pages/gestao/eventos/**`, `src/pages/publico/Eventos.tsx` (só o `export` do cartão) |
| 8 | `src/pages/gestao/definicoes/**`, `src/pages/gestao/clientes/**` |
| 9 | `e2e/gestao-dourados.spec.ts` (novo), `e2e/gestao-alvos-e-foco.spec.ts` (novo) |
| 10 | correções na tarefa dona |
| 11 | `e2e/capturas-r03.spec.ts` (novo), `docs/ecras/capturas/R-03/*.png` |

---

### Task 0: valores do ecrã (ui-ux)

**Ficheiros:** Modificar `docs/ecras/R-03.md`.
**Interfaces:** Consome `R-01.md`, `R-02.md`, `docs/ecras/capturas/redesign/b-completo.png` e `b-gestao.png`, e o código de `src/pages/gestao/`. Produz a versão confirmada do `R-03.md` que as Tarefas 1 a 11 leem.

- [ ] Confirmar ou corrigir cada tabela da secção 3 e cada contraste da secção 4 (fórmula do `R-01.md` 7), incluindo os do `--cor-esqueleto` da D3 e o `--cor-acao` creme-papel da D1.
- [ ] Confirmar a conta da barra flutuante (73 px + 12 px = 85 px) e que, a 390 × 844, o "Guardar alterações" das Definições e o "Aprovar" da fila ficam inteiros acima dela.
- [ ] Confirmar que nenhuma classe do `R-03.md` junta `font-titulo|font-seccao|font-preco` com `font-normal|medio|forte` (R-01.md 3).
- [ ] Registar no fim "Confirmado pela ui-ux em <data>" ou a lista de correções.
- [ ] Commit: `docs(ecras): ui-ux confirma os valores do R-03` (com o trailer).

### Task 1: base — âmbitos, tokens e componentes partilhados (qa escreve, frontend implementa) — D1, D2, D3, D5

**Ficheiros e testes:** os da Tarefa 1 do `R-03.md` 7, e os tokens e classes do `R-03.md` 2.
**Interfaces (produz):**
```ts
// Cartao.tsx
export function classesDeCartao(tom: "papel" | "destaque"): string; // sem espaçamento (R-03.md D5)
// Chip.tsx
export function classesDeChip(ativo: boolean): string;              // as classes do R-01.md 6.3
// Esqueleto.tsx
type AlturaDoEsqueleto = "nota" | "corpo" | "seccao" | "titulo" | "toque" | "etiqueta"; // + "titulo"
export function RegiaoEmCarga(p: { ocupada: boolean; como?: "div" | "main"; className?: string; children: ReactNode }): ReactElement;
// Folha.tsx: sai a propriedade `superficie`; o painel escreve sempre `superficie-papel`.
// pages/gestao/TituloDoDestino.tsx
export function TituloDoDestino(p: { children: ReactNode }): ReactElement; // <h1 tabIndex={-1}> com as classes de R-03.md D5
// e2e/apoio/dourados.ts: medirDourados, provaDoMedidor, medirNaFolha (movidos sem mudança de comportamento)
```

- [ ] Testes a falhar:
  - `papeis-por-ambito.test.ts`: `--cor-esqueleto` declarado em `:root` e nos cinco âmbitos, com os valores da tabela da D3 (duas casas) e abaixo do fio interno; um valor que não se resolve falha (regra 10). Sai o ciclo que exigia a ausência. `--cor-acao` do painel e do destaque resolve para creme-papel e o `--cor-texto-sobre-acao` para bordo-noite. O `:root` resolve os papéis do creme e o `.superficie-escura` declara todos os papéis do escuro.
  - `base-global.test.ts`: `color-scheme` `light` em `:root`, creme e papel; `dark` em escuro, painel e destaque.
  - `Folha.test.tsx`: o painel tem `superficie-papel` sem propriedade; a propriedade não existe no tipo (`// @ts-expect-error`).
  - `Cartao.test.tsx`, `Chip.test.tsx`: `classesDeCartao`/`classesDeChip` devolvem exatamente as classes do `R-03.md` D5 e o `Cartao`/`Chip` continua a dar o mesmo resultado.
  - `Esqueleto.test.tsx`: altura `titulo` passa pelo Tailwind real (sentinela como as outras); `RegiaoEmCarga como="main"` dá `<main aria-busy="true">` sem `role`.
  - `TituloDoDestino.test.tsx`: `heading` nível 1, `tabIndex=-1`, as classes.
  - `e2e/componentes.spec.ts`: o principal no painel e no destaque é creme pela cor computada.
- [ ] Correr os vitest acima → falham.
- [ ] Implementar. Tirar `superficie="papel"` às duas Folhas públicas. Extrair os medidores para `e2e/apoio/dourados.ts` e importar em `e2e/cabecalho.spec.ts`.
- [ ] Procurar testes que esperem `body` bordo-noite ou `color-scheme: dark` no `:root` (`grep -rn` em `src` e `e2e`, estado lido à mão) e corrigi-los com comentário "R-03, D2".
- [ ] Notas no `R-01.md` 5 e 7 e nas Consequências do ADR 0024 (esqueleto em todos os âmbitos; ação creme-papel no painel e no destaque).
- [ ] `npm run lint && npm run typecheck && npm test -- --run src/styles src/components src/pages/publico` → passa; `npx playwright test e2e/componentes.spec.ts e2e/cabecalho.spec.ts` → passa.
- [ ] Commits (podem ser dois): `feat(design): creme no :root, folha em papel e esqueleto em todos os âmbitos` e `refactor(ui): classes de cartão e de chip exportadas e título do destino`.

### Task 2: moldura e abertura (qa escreve, frontend implementa)

**Ficheiros e testes:** os da Tarefa 2 do `R-03.md` 7; valores no 3.1 e no 3.2.
**Interfaces:** `AberturaDaGestao({ comBarra }: { comBarra: boolean })` — o `CarregadorDaGestao` passa `comBarra` falso em `/gestao/entrar`. Consome `RegiaoEmCarga como="main"`, `Esqueleto altura="titulo"`.

- [ ] Testes a falhar: os da Tarefa 2 do `R-03.md` 7 (sem "A abrir a gestão…" nem `role="status"`; `main[aria-busy]` sem texto, sem botões, sem ligações; a barra flutuante com `.barra-flutuante-da-gestao`, cantos e o ativo `bg-texto text-fundo` com `aria-current`; coluna a 1024). No e2e: altura do `<nav>` igual a `--altura-barra-gestao`; cinco alvos de 44 px; o `<main>` desconta `--ocupacao-barra-gestao`; o anel de foco do separador ativo é dourado sobre a barra (cor computada do `outline`).
- [ ] Implementar com as classes do 3.1 e do 3.2.
- [ ] `npm test -- --run src/pages/gestao src/main.test.tsx src/pages/AberturaDaGestao* src/orcamento-q02.test.ts` → passa (Q-02 abaixo de 88 000; se não, parar e dizer quanto); `npx playwright test e2e/gestao.spec.ts e2e/gestao-sessao*.spec.ts` → passa.
- [ ] Commit: `feat(gestao): moldura com barra flutuante e abertura em esqueleto`.

### Task 3: Entrar (qa escreve, frontend implementa)

**Valores:** `R-03.md` 3.3. Texto de hoje (pergunta 1 da secção 10 fica em aberto).
- [ ] Testes a falhar: `Entrar.test.tsx` — a faixa é `superficie-destaque`, o formulário é um cartão papel por cima (`relative`), o "Entrar" tem `data-variante="dourado"` e é o único; os textos e os nomes acessíveis de hoje. E2e do login: foco visível em cada campo, 44 px, axe, um só dourado pela cor computada.
- [ ] Implementar; `npm test -- --run src/pages/gestao/Entrar.test.tsx` e o e2e do login → passa.
- [ ] Commit: `feat(gestao): entrar no estilo B`.

### Task 4: Início e Mais (qa escreve, frontend implementa)

**Valores:** `R-03.md` 3.4 e 3.5; esqueleto do Início na tabela da D3.4.
- [ ] Testes a falhar: os da Tarefa 4 do `R-03.md` 7; a ligação "Ir para a fila de fotos" usa `classesDeBotao("dourado")` **e** tem `data-variante="dourado"`; o "Ver o arquivo" usa `classesDeBotao`; o esqueleto do destaque usa `bg-esqueleto` e resolve contra o bordo-tomazia (e2e: contraste do esqueleto contra o fundo do cartão < 2,5); o Mais é um cartão agrupado com a ordem e o "Sair" de hoje; os `<h1>` vêm do `TituloDoDestino`.
- [ ] Implementar; vitest de `inicio/` e do Mais, `npx playwright test e2e/gestao-inicio.spec.ts` → passa.
- [ ] Commit: `feat(gestao): início e mais no estilo B`.

### Task 5: Ementa (qa escreve, frontend implementa)

**Valores:** `R-03.md` 3.6; esqueleto na D3.4. Controlos da F4-02 iguais (D4).
- [ ] Testes a falhar: os da Tarefa 5 do `R-03.md` 7 (chips por `classesDeChip`, produtos em cartões papel, esqueleto pela primitiva, barra de ordenar colada acima da barra flutuante, 44 px, 1024).
- [ ] Implementar; vitest de `ementa/`, `npx playwright test e2e/gestao-ementa.spec.ts` → passa.
- [ ] Commit: `feat(gestao): ementa no estilo B`.

### Task 6: Galeria (qa escreve, frontend implementa)

**Valores:** `R-03.md` 3.7; esqueletos da fila e das fotos no site na D3.4.
- [ ] Testes a falhar: os da Tarefa 6 do `R-03.md` 7. O `GaleriaGestao.enviar.test.tsx` passa a exigir que o "Enviar foto" da Folha seja **principal bordo-noite** e não dourado, com o comentário "R-03, D1: nenhuma Folha tem dourado". "Aprovar" e "Rejeitar" com 56 px; "Aprovar" é o único dourado do ecrã.
- [ ] Implementar; vitest de `galeria/`, `npx playwright test e2e/gestao-fotos*.spec.ts` → passa.
- [ ] Commit: `feat(gestao): galeria no estilo B`.

### Task 7: Eventos e pré-visualização (qa escreve, frontend implementa)

**Valores:** `R-03.md` 3.8. A `PreVisualizacao` usa o cartão público exportado de `pages/publico/Eventos.tsx` (o mesmo `<h3>`, a mesma descrição, o bloco da data); a página pública não muda de aspeto.
- [ ] Testes a falhar: os da Tarefa 7 do `R-03.md` 7; novo `PreVisualizacao.test.tsx` (igual ao público para o mesmo evento, incluindo o rascunho sem data sem bloco); passados esbatidos no bloco da data e não no cartão (D4). E2e: com a Folha do evento aberta, o ícone do `type="date"`/`type="time"` tem `color-scheme: light` computado e zero dourados (`medirNaFolha`).
- [ ] Implementar; vitest de `eventos/` e `src/pages/publico/Eventos.test.tsx`, `npx playwright test e2e/gestao-eventos.spec.ts e2e/eventos*.spec.ts` → passa.
- [ ] Commit: `feat(gestao): eventos no estilo B e pré-visualização igual à página`.

### Task 8: Definições e Clientes (qa escreve, frontend implementa)

**Valores:** `R-03.md` 3.9 e 3.10; esqueletos na D3.4.
- [ ] Testes a falhar: os da Tarefa 8 do `R-03.md` 7; a barra de guardar das Definições fica inteira acima da barra flutuante a 360 e 390 e em baixo a 1024 (e2e, `getBoundingClientRect`); a seta do `<select>` e o `type="time"` com `color-scheme: light`.
- [ ] Implementar; vitest de `definicoes/` e `clientes/`, `npx playwright test e2e/gestao-definicoes.spec.ts e2e/gestao-clientes.spec.ts` → passa.
- [ ] Commit: `feat(gestao): definições e clientes no estilo B`.

### Task 9: medição transversal (qa)

**Ficheiros:** Criar `e2e/gestao-dourados.spec.ts` e `e2e/gestao-alvos-e-foco.spec.ts`. Consome `e2e/apoio/dourados.ts`.
- [ ] `gestao-dourados.spec.ts` (R-03.md 6), a 390 e a 1024, em cada ecrã (Entrar, Início com e sem fotos, Ementa, Galeria, Eventos, Mais, Definições, Clientes): no máximo um dourado pela cor computada, e cada um tem `[data-variante="dourado"]`; com cada Folha aberta, zero (`medirNaFolha`). Guarda do `provaDoMedidor` antes de cada "zero".
- [ ] `gestao-alvos-e-foco.spec.ts`: todos os focáveis de cada ecrã ≥ 44 × 44 (56 no "Aprovar" e no "Rejeitar"); `Tab` por cada ecrã com o anel visível (outline com largura > 0 e contraste ≥ 3 contra o fundo local); axe sem violações sérias em cada ecrã e com cada Folha aberta.
- [ ] Se algum falhar, corrigir na tarefa dona (código do ecrã), não no teste.
- [ ] `npx playwright test e2e/gestao-dourados.spec.ts e2e/gestao-alvos-e-foco.spec.ts` → passa.
- [ ] Commit: `test(gestao): um só dourado, alvos e foco em todos os ecrãs`.

### Task 10: `/verificar` completo (qa)

- [ ] Correr lint, typecheck, `npm test -- --run`, `VITE_URL_PUBLICA=https://new.bardatomazia.pt npm run build`, `npm run size`, `npx playwright test` inteiro e o backend inteiro.
- [ ] Confirmar à mão (estado do `grep` lido, regra 10): nenhum `bg-fio-interno` em `src/pages/gestao` nem em `AberturaDaGestao.tsx` fora de comentários; nenhum "A carregar" nem "A abrir a gestão" em `src`; nenhum nome da paleta em classes da gestão; Q-02 ≤ 88 000.
- [ ] Commit, só se houve correções: `fix(gestao): correções do /verificar do R-03`.

### Task 11: capturas a 390 × 844 e a 1024 (frontend gera, ui-ux revê)

**Ficheiros:** Criar `e2e/capturas-r03.spec.ts` (usa `guardar("R-03-<nome>", …)` para `test-results`, como o R-02, com `locale: "pt-PT"`); os PNG copiam-se à mão para `docs/ecras/capturas/R-03/`.
**Lista:** a abrir, Entrar, Início (com e sem fotos), Ementa (e a ordenar, e a Folha do produto), Galeria (com fila e a Folha de rejeitar), Eventos (e a Folha com a pré-visualização), Mais, Definições, Clientes, a 390 × 844; e a 1024: Início, Ementa, Galeria, Eventos.
- [ ] Gerar e copiar; confirmar que cada PNG tem mais de 0 bytes e é desta corrida.
- [ ] A ui-ux revê contra o `R-03.md` e as maquetas e dá APROVADO ou a lista de correções.
- [ ] Commit: `docs(ecras): capturas da gestão no estilo B`.

**Ordem:** 0 → 1 → 2, depois 3 a 8 por qualquer ordem, depois 9 → 10 → 11. Não há contrato de backend.

### Task 12: respostas do Tomás às perguntas do R-03.md 10 e da ui-ux (2026-11-30)

**Decidido pelo Tomás em 2026-11-30:**
1. Entrar: o título passa a "Gestão do Bar da Tomazia" (no lugar de "Entrar na gestão"). A frase da maqueta não entra.
2. Início: a data de hoje no cabeçalho (como na maqueta, "Quinta, 26 de novembro", no fuso de Lisboa) e números grandes nos dois cartões pequenos (próximos eventos; novos registos nos últimos 7 dias).
3. Galeria: fica "Fotos à espera (N)" como hoje.
4. Mais: Clientes antes de Definições; "Sair" em texto `perigo` (ligação/botão de texto, sem fundo), com 44 px.
5. Eventos passados: só o bloco da data esbatido (como está).
6. Ementa da gestão: lupa no campo de pesquisa, igual à da ementa pública (`aria-hidden`, sem mudar o nome acessível).
7. Eventos: o Interruptor "Publicado" alinhado à direita, como o "Disponível" da Ementa.

- [ ] Testes a falhar primeiro (vitest e e2e dos ecrãs tocados); o texto novo passa pelo `textos-pt-pt.test.ts` e pelo dominio-bar.
- [ ] Atualizar `docs/ecras/R-03.md` (secção 10 passa a "Respondidas" com as decisões; 3.3, 3.4, 3.5, 3.6, 3.8).
- [ ] Refazer as capturas afetadas (`390-entrar`, `390-inicio`, `390-inicio-sem-fotos`, `390-mais`, `390-ementa`, `390-eventos`, `1024-inicio`, `1024-ementa`, `1024-eventos`).
- [ ] `npm run lint && npm run typecheck && npm test -- --run`, os e2e dos ecrãs tocados, `gestao-dourados`, `gestao-alvos-e-foco`, `capturas-r03`; Q-02.
- [ ] Commits pequenos por ecrã.
