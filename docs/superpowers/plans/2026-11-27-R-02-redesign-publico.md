# R-02 Página pública no estilo B: plano de implementação

> **Para agentes:** SUB-SKILL OBRIGATÓRIA: superpowers:subagent-driven-development (recomendado) ou superpowers:executing-plans, tarefa a tarefa. Passos com caixas (`- [ ]`).

**Objetivo:** pôr a página pública no estilo B (fundo creme, cartão de cima bordo-tomazia, chips em cápsula, um cartão por produto com o preço numa etiqueta, eventos com o bloco da data, grelha B, Visita-nos em cartões, rodapé bordo-noite) sem mudar o que cada secção faz.
**Arquitetura:** a página pública inteira passa a viver num invólucro `.superficie-creme`; cada bloco escolhe o âmbito pelos papéis do R-01 (`papel`, `destaque`, `escura`), sem tokens de cor novos. Entram dois componentes de página (`CartaoDeCima`, `Rodape`), um hook partilhado (`useMomento`), uma função pura (`diaEMesDoEvento`) e uma propriedade `superficie` na `Folha`. Os componentes de `components/ui/` do R-01 não mudam de classes, exceto a `LinhaDeProduto` (sai o pontilhado) e a `Folha` (propriedade nova).
**Stack:** React + TypeScript + Vite + Tailwind 3.4, Vitest + Testing Library, Playwright + axe.
**Spec:** docs/superpowers/specs/2026-11-26-redesign-b-design.md (secção "Página pública"); valores em docs/ecras/R-02.md, que manda sobre este plano.

## Restrições globais

- CSP de produção: `default-src 'none'; style-src 'self'; font-src 'self'; img-src 'self' data:` (`deploy/htaccess.exemplo`). Sem `style` inline (o ESLint e `src/styles/sem-estilo-inline.test.ts` recusam-no).
- Hex e `color-mix` só em `frontend/src/styles/tokens.css`. Componentes e páginas escrevem papéis (`bg-texto`, `text-sucesso`), nunca nomes da paleta. Este PR não acrescenta cores à paleta. O único papel novo é `--cor-esqueleto` (vaga final, ADR 0024): derivado do bordo-tomazia a 35 % sobre o fundo local, declarado só no `.superficie-creme` e no `.superficie-papel`.
- Texto visível em PT-PT (regra 6); sem maiúsculas em etiquetas (o mês é "nov"), sem emojis, sem sombras, sem desfoque, sem hover que levanta.
- **A ementa sem um toque (F3-02):** no 390 × 844, sem deslizar, a barra de chips e o primeiro cartão de produto veem-se inteiros (conta em `docs/ecras/R-02.md` 6; teste na Tarefa 6).
- Q-02: pacote público ≤ 88 000 bytes comprimidos (era 86 000; subido na Task 9, decisão do controlador) (`TECTO_DO_PACOTE_PUBLICO`, `frontend/src/orcamento-q02.test.ts`). Q-03: axe sem violações sérias. Q-04: alvos de 44 px e anel visível em todo o `Tab`.
- **Não tocar:** o cabeçalho continua com 61 px (`--altura-cabecalho`) e `--ancora-ementa` continua a 138 px; a ordem de tabulação continua "Saltar para a ementa", "WiFi", chips; `src/pages/gestao/**` (R-03); `:root` e `.superficie-painel` em `tokens.css`; backend, `deploy/`, `.github/`, `CLAUDE.md`, `frontend/CLAUDE.md`.
- Um só dourado por ecrã, medido pela **cor computada** e não só pelo `data-variante` (Tarefas 3 e 13).
- Regra 10: os guardas dos testes distinguem "não consegui medir" de "não encontrei".
- Testes que mudam levam um comentário com "R-02" (ou "R-01 / ADR 0023" se a razão vier do R-01) a dizer porquê.
- As quatro decisões D1–D4 de `docs/ecras/R-02.md` 1 foram tomadas pelo Tomás em 2026-11-27. Cada uma vive numa só tarefa: D1 na 12, D2 na 13, D3 na 2, D4 na 6.
- Tema futuro escolhido pelo dono (nota em `docs/ecras/R-02.md` 1): nada de hex novos nem de papéis presos a uma cor concreta da paleta. Só papéis e âmbitos que já existem, mais o `--cor-esqueleto` derivado (ADR 0024); os outros tokens novos (`--altura-capsula`, `--altura-etiqueta`, `--largura-bloco-data`) são de tamanho.
- Na máquina carregada: o `build-de-producao.test.ts` e o Playwright inteiro correm só na Tarefa 14. Nas outras tarefas corre-se só o ficheiro e2e da tarefa.

## Foco da revisão

1. **Âmbito herdado sem querer.** Com o invólucro creme, tudo o que não escreve o seu âmbito passa a creme: o Visualizador de fotos (`<dialog>` dentro da galeria), a ligação de salto (anel dourado por cima do cabeçalho creme, 1,72), as Folhas. Dono: Tarefa 4 (Visualizador `superficie-escura`, ligação `superficie-papel`) e Tarefa 13 (Folhas).
2. **Medidor de dourados a dizer "zero" sem ter medido.** `retangulosDourados` (`e2e/apoio/cabecalho.ts:238`) devolve `[]` quando não consegue ler o token. Até hoje o teste exigia pelo menos um (o WiFi); depois do R-02 a página tem zero dourados, e `[]` passa a ser indistinguível de "não li". Dono: Tarefa 3.
3. **Testes que comparam com `document.body`.** O `<body>` continua bordo-noite (é o mesmo `index.html` da gestão). `e2e/cabecalho.spec.ts:178` ("o fio separa mais do que o fundo") e qualquer outro que leia o fundo da página pelo `body` passam a medir a coisa errada. Dono: Tarefa 4.
4. **A âncora das categorias sem o cartão.** O scroll-spy mede `section[id^="ementa-"]` e a âncora assenta no topo da secção. Sem o `p-4` do cartão creme, o `<h3>` tem de continuar a ser a primeira coisa da secção, sem margem de cima, ou o salto pára 16 px abaixo do título. Dono: Tarefa 8.
5. **"Fechado" por omissão e salto de layout na cápsula.** A cápsula do cartão de cima só aparece com `momento !== null`; nunca a carregar, nunca no erro, nunca sem horário. O lugar fica reservado (`min-h-capsula`). Dono: Tarefa 6.
6. **O `<h1>` e os nomes acessíveis.** Um só `<h1>` (D4); o `<h3>` do evento continua a ter a data por extenso mesmo com o bloco `aria-hidden`. Dono: Tarefas 6 e 9.

---

## Mapa de ficheiros

| Ação | Caminho | Responsabilidade |
| --- | --- | --- |
| Criar | `docs/ecras/R-02.md` | Valores do ecrã (já escrito pelo arquiteto; a ui-ux confirma) |
| Modificar | `docs/ESPECIFICACAO.md` | "Ecrãs públicos" pontos 1, 5 (depois da Tarefa 6 o cartão de cima é o 2 e a ementa passa a 5) e a linha de componentes (Linha de produto sem pontilhado; cartão de cima) |
| Criar | `docs/ecras/capturas/R-02/*.png` | Capturas 390 × 844 e 1024 |
| Modificar | `frontend/e2e/apoio/cabecalho.ts` | `medirDourados` com guarda |
| Modificar | `frontend/src/App.tsx` | Invólucro creme, `CartaoDeCima`, `Rodape` |
| Modificar | `frontend/src/pages/publico/Cabecalho.tsx` | Âmbito creme, ligação de salto papel, logótipo fora do `<h1>` (D4) |
| Criar | `frontend/src/pages/publico/CartaoDeCima.tsx` (+ `.test.tsx`) | `<h1>`, frase, cápsula do estado |
| Criar | `frontend/src/pages/publico/Rodape.tsx` (+ `.test.tsx`) | Rodapé bordo-noite |
| Criar | `frontend/src/lib/horario/useMomento.ts` (+ `.test.tsx`) | Hook do momento, extraído do Visita-nos |
| Modificar | `frontend/src/pages/publico/Ementa.tsx` | Barra creme, lupa e campo B, categoria sem cartão, esqueleto |
| Modificar | `frontend/src/components/ui/LinhaDeProduto.tsx` | Cartão papel, etiqueta do preço, sem pontilhado |
| Modificar | `frontend/src/lib/formato/data-do-evento.ts` | `diaEMesDoEvento`, `MESES_CURTOS` |
| Modificar | `frontend/src/pages/publico/Eventos.tsx` | Cartão papel com o bloco da data |
| Modificar | `frontend/src/pages/publico/Galeria.tsx`, `VisualizadorDeFotos.tsx` | Grelha B; Visualizador escuro |
| Modificar | `frontend/src/pages/publico/VisitaNos.tsx` | Cartões papel, `classesDeBotao`, horas (D1) |
| Modificar | `frontend/src/components/ui/Botao.tsx` | Exporta `classesDeBotao(variante)` |
| Modificar | `frontend/src/components/ui/Folha.tsx`, `pages/publico/FolhaWifi.tsx`, `FolhaEnviarFoto.tsx` | Propriedade `superficie` (D2) |
| Modificar | `frontend/src/styles/tokens.css`, `frontend/tailwind.config.ts` | `--altura-capsula` e `minHeight.capsula`; na Task 13b `--altura-etiqueta`; na vaga final `--largura-bloco-data` e `--cor-esqueleto` |
| Modificar | testes de cada ficheiro acima e os e2e listados em cada tarefa | |

---

### Task 1: valores do ecrã (ui-ux)

**Ficheiros:** Modificar `docs/ecras/R-02.md`.
**Interfaces:** Consome `docs/ecras/R-01.md`, a captura `docs/ecras/capturas/redesign/b-completo.png` e o código de `src/pages/publico/`. Produz a versão confirmada do `R-02.md` (classes por bloco, contrastes da secção 4, orçamento vertical da secção 6) que as Tarefas 4 a 13 leem.

- [ ] Confirmar ou corrigir cada tabela da secção 3, com o contraste de cada par novo (secção 4) calculado pela fórmula do R-01.md 7.
- [ ] Refazer a conta da secção 6 com os valores finais; se a soma passar 700 px, parar e dizer porquê.
- [ ] Confirmar que nenhuma classe do `R-02.md` junta `font-titulo|font-seccao|font-preco` com `font-normal|medio|forte` (R-01.md 3).
- [ ] Registar no fim do `R-02.md` "Confirmado pela ui-ux em <data>" ou a lista de correções.
- [ ] Commit:
```
docs(ecras): valores visuais do R-02

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

### Task 2: texto novo (dominio-bar) — decisão D3

**Ficheiros:** Modificar `docs/ecras/R-02.md` (secção 5).
**Interfaces:** Produz o veredicto sobre os quatro textos da secção 5: a frase "Estarreja · café, cervejas e petiscos", "Bar da Tomazia · Estarreja", os meses curtos (jan … dez) e a junção "Sábado · A partir das 22:00".

- [ ] O dominio-bar confirma que a frase descreve o bar. **Se a recusar, o plano para aqui e pergunta-se ao Tomás**; não se escreve outra frase.
- [ ] Confirmar os meses curtos sem ponto e em minúsculas, e o dia sem zero à esquerda ("6 dez").
- [ ] Escrever o veredicto na secção 5, com a data.
- [ ] Commit:
```
docs(ecras): texto novo da página pública B confirmado

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

### Task 3: o medidor de dourados distingue "não li" de "não há" (qa)

**Ficheiros:** Modificar `frontend/e2e/apoio/cabecalho.ts` (`retangulosDourados` → `medirDourados`), `frontend/e2e/cabecalho.spec.ts:616–637`.
**Interfaces:** Produz
```ts
export type MedicaoDeDourados = {
  /** Elementos com caixa ≥ 8 × 8 que foram comparados. */
  vistos: number;
  dourados: RetanguloDourado[];
};
export async function medirDourados(pagina: Page): Promise<MedicaoDeDourados>;
// lança Error("não consegui ler --cor-dourado-latao") em vez de devolver []
export async function provaDoMedidor(pagina: Page): Promise<void>;
// acrescenta um <div> 20×20 com background var(--cor-dourado-latao) por CSSOM
// (a CSP só bloqueia o atributo style no HTML), mede, exige 1 alcançável a mais, e retira-o
```
`RetanguloDourado` ganha `dourado: boolean` (é `[data-variante="dourado"]`). O filtro do chip ativo (`aria-current="true"`) fica.

- [ ] Teste a falhar em `cabecalho.spec.ts`: "um retângulo dourado utilizável de cada vez" passa a: `provaDoMedidor(page)`; `medirDourados(page)` → `vistos > 20`; `dourados.filter(alcancavel).length <= 1`; o mesmo com a Folha aberta. Comentário: "R-02: depois do redesign a página não tem dourado nenhum; o guarda deixa de ser o WiFi e passa a ser a prova do medidor (regra 10)".
- [ ] Correr `cd frontend && npx playwright test e2e/cabecalho.spec.ts -g "dourado"` → falha (`medirDourados` não existe).
- [ ] Implementar. `if (alvo === null) return []` passa a `throw`.
- [ ] Correr → passa (hoje há um dourado, o WiFi; o teste aceita ≤ 1).
- [ ] Commit:
```
test(e2e): medidor de dourados com prova e sem zero silencioso

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

### Task 4: página creme, cabeçalho, ligação de salto, Visualizador e rodapé (qa escreve, frontend implementa)

**Ficheiros:** Modificar `frontend/src/App.tsx`, `frontend/src/pages/publico/Cabecalho.tsx` (≈ linhas 109–120 e o comentário de 154–159), `frontend/src/pages/publico/VisualizadorDeFotos.tsx:141`; Criar `frontend/src/pages/publico/Rodape.tsx`, `Rodape.test.tsx`; Teste `src/App.test.tsx`, `src/pages/publico/Cabecalho.test.tsx`, `src/pages/publico/VisualizadorDeFotos.test.tsx`, `e2e/cabecalho.spec.ts:169–192`, `e2e/ementa-acessibilidade.spec.ts:169–188`, `e2e/ementa-pixeis.spec.ts` (bloco "nenhum elemento dentro do creme", ≈ 262–309), `e2e/eventos.spec.ts:1230–1295`.
**Interfaces:** `export function Rodape(): ReactElement` (`<footer className="superficie-escura mt-8">`, texto da Tarefa 2). `App` devolve `<div className="superficie-creme min-h-dvh">` com `Cabecalho`, `<main>` e `Rodape` dentro. Classes de `docs/ecras/R-02.md` 3.1, 3.2, 3.7 (Visualizador) e 3.9.

- [ ] Testes a falhar (componente):
  - `App.test.tsx`: o primeiro filho do contentor tem `superficie-creme`; há um `contentinfo` com "Bar da Tomazia · Estarreja" e ele vem depois do `main`.
  - `Cabecalho.test.tsx`: o `<header>` tem `superficie-creme` e não `superficie-painel`; a ligação "Saltar para a ementa" tem `superficie-papel` e `rounded-botao`.
  - `VisualizadorDeFotos.test.tsx`: o `<dialog>` tem `superficie-escura`.
  - `Rodape.test.tsx`: `<footer>` com `superficie-escura`, sem ligações, sem `style`.
- [ ] Correr `cd frontend && npm test -- --run src/App.test.tsx src/pages/publico/Cabecalho.test.tsx src/pages/publico/VisualizadorDeFotos.test.tsx src/pages/publico/Rodape.test.tsx` → falham.
- [ ] Implementar. O comentário do `Cabecalho.tsx` sobre "o único retângulo dourado utilizável" passa a dizer que o "WiFi" é o principal (bordo-noite no creme). O comentário do `App.tsx` sobre "não há nada entre o cabeçalho e a ementa" fica até à Tarefa 6.
- [ ] Atualizar os e2e que deixam de medir o que diziam (comentário "R-02" em cada):
  - `cabecalho.spec.ts` "o fio separa mais do que o fundo": o fundo da página lê-se do invólucro (`#root > div`), não do `body`.
  - `ementa-acessibilidade.spec.ts` "nada dentro de um cartão creme é focável": o âmbito passa a `#lista-da-ementa :is(...)`, que serve antes e depois da Tarefa 8.
  - `ementa-pixeis.spec.ts` "nenhum elemento dentro do creme escreve o dourado": o seletor passa a `#lista-da-ementa *`. Com o invólucro, `.superficie-creme *` apanhava a `FolhaEnviarFoto` fechada, cujo principal ainda é dourado até à Tarefa 13.
  - `eventos.spec.ts` "nada na secção é dourado nem creme": o guarda deixa de ser o WiFi dourado e passa a `provaDoMedidor` ou a uma sonda equivalente (regra 10).
- [ ] Correr `npm test -- --run src/App.test.tsx src/pages/publico` → passa; `npx playwright test e2e/cabecalho.spec.ts e2e/ementa-acessibilidade.spec.ts e2e/ementa-pixeis.spec.ts e2e/eventos.spec.ts e2e/galeria.spec.ts` → passa.
- [ ] Commit:
```
feat(publico): página creme, cabeçalho creme e rodapé

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

### Task 5: o momento do horário num hook partilhado (frontend)

**Ficheiros:** Criar `frontend/src/lib/horario/useMomento.ts`, `useMomento.test.tsx`; Modificar `frontend/src/pages/publico/VisitaNos.tsx` (≈ linhas 180–243: sai a função local).
**Interfaces:** `export function useMomento(horario: NonNullable<Info["horario"]> | null): EstadoDoHorario | null`. Com `horario === null` devolve `null` e não agenda nada. O resto é o comportamento de hoje: um só `setTimeout` até à próxima mudança, recalcula em `visibilitychange` e `pageshow`, limpa ao desmontar, `null` sem Lisboa.

- [ ] Teste a falhar `useMomento.test.tsx` (com `renderHook` e relógio falso, como `VisitaNos.relogio.test.tsx`): devolve `null` com `horario` `null` e não chama `setTimeout`; devolve `aberto` às 18:00 de uma quinta com 17:00–02:00; muda para `fechado` às 02:00 sem `setInterval`; limpa o temporizador ao desmontar.
- [ ] Correr `npm test -- --run src/lib/horario/useMomento.test.tsx` → falha (não existe).
- [ ] Mover a função do `VisitaNos.tsx` para o ficheiro novo e aceitar `null`; o `VisitaNos` importa-a.
- [ ] Correr `npm test -- --run src/lib/horario src/pages/publico/VisitaNos` → passa (os `VisitaNos.*.test.tsx` não mudam: é uma mudança de sítio).
- [ ] Commit:
```
refactor(horario): useMomento partilhado entre o Visita-nos e o cartão de cima

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

### Task 6: cartão de cima e o `<h1>` (qa escreve, frontend implementa) — decisão D4

**Ficheiros:** Criar `frontend/src/pages/publico/CartaoDeCima.tsx`, `CartaoDeCima.test.tsx`; Modificar `frontend/src/App.tsx`, `frontend/src/pages/publico/Cabecalho.tsx:142–152`, `frontend/src/styles/tokens.css` (`--altura-capsula`), `frontend/tailwind.config.ts` (`minHeight.capsula`), `docs/ESPECIFICACAO.md` ("Ecrãs públicos", ponto 1, e um ponto novo entre o 1 e o 2 para o cartão de cima); Teste `src/pages/publico/CabecalhoLogotipo.test.tsx`, `src/App.test.tsx`, `e2e/logotipo.spec.ts:70–90`, `e2e/cabecalho.spec.ts:115` (primeira pintura).
**Interfaces:**
```ts
export function CartaoDeCima({ info }: { info: EstadoDoInfo }): ReactElement;
const TEXTOS = { nome: "Bar da Tomazia", frase: "Estarreja · café e bar" } as const; // corrigida em 2026-11-27 (decisão do Tomás, Tarefa 2)
```
Classes de `docs/ecras/R-02.md` 3.3. Usa `Cartao tom="destaque"`, `useMomento` e `textoDaLinhaDoMomento`. O `App` põe-no como primeiro filho do `<main>`.

**D4 (decidida pelo Tomás, 2026-11-27):** o `<h1>` é o texto "Bar da Tomazia" do cartão; o logótipo do cabeçalho fica com `alt=""` e sai do `<h1>`. Substitui a decisão da F3-08 "o logótipo substitui o texto" (escrito em `docs/ecras/R-02.md` 1).

- [ ] Testes a falhar:
  - `CartaoDeCima.test.tsx`: `heading` de nível 1 "Bar da Tomazia" dentro de `.superficie-destaque`; a frase da Tarefa 2; sem `style`; nos estados `a-carregar`, `falhou`, `pronto` com `horario: null` não há cápsula e o lugar `.min-h-capsula` existe; com relógio às 18:00 de quinta e 17:00–02:00, a cápsula diz "Aberto até às 02:00" e tem `text-sucesso`; às 03:00 diz "Fechado · …" e tem `text-texto` e não `text-sucesso`; a cápsula não tem `role="status"` nem `aria-live`.
  - `CabecalhoLogotipo.test.tsx` (comentário "R-02, D4: substitui a F3-08"): o `<img>` tem `alt=""`, `width`/`height` 44, o `srcset` de hoje, e não está dentro de um `<h1>`; o cabeçalho não tem `<h1>`.
  - `App.test.tsx`: um só `<h1>`, nome "Bar da Tomazia", e vem antes do `<h2> Ementa` (o teste "de 1 a 3 sem saltar" já o cobre).
  - `e2e/logotipo.spec.ts`: os testes "um só <h1>" e "o <h1> não tem texto" passam a "um só <h1>, com texto «Bar da Tomazia», no cartão de cima" e "o logótipo é decorativo".
  - `e2e/cabecalho.spec.ts` (ao lado do teste da linha 115), a 390 × 844 e sem deslizar: `barra.getBoundingClientRect().bottom <= 844` e o primeiro `#lista-da-ementa section li` tem `bottom <= 844`. Guarda: a barra e o produto existem (contagem > 0) antes de medir.
  - `e2e/cabecalho.spec.ts`, a 360 × 740: o `<h1>` tem altura ≤ 1,5 × a sua `line-height` (uma linha).
- [ ] Correr `npm test -- --run src/pages/publico/CartaoDeCima.test.tsx src/pages/publico/CabecalhoLogotipo.test.tsx src/App.test.tsx` → falham.
- [ ] Implementar; atualizar o comentário do `App.tsx` (a ligação de salto passa por cima do cartão de cima, e é para isso que existe) e a especificação.
- [ ] Correr `npm test -- --run src/pages/publico src/App.test.tsx src/styles` → passa; `npx playwright test e2e/logotipo.spec.ts e2e/cabecalho.spec.ts` → passa.
- [ ] Commit:
```
feat(publico): cartão de cima com o nome do bar e o estado

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

### Task 7: barra de chips e pesquisa em cápsula (qa escreve, frontend implementa)

**Ficheiros:** Modificar `frontend/src/pages/publico/Ementa.tsx` (≈ linhas 612–714); Teste `src/pages/publico/Ementa.test.tsx`.
**Interfaces:** Classes de `docs/ecras/R-02.md` 3.4. A barra continua com `id="barra-da-ementa"`, `h-barra` e `sticky top-cabecalho`.

- [ ] Testes a falhar em `Ementa.test.tsx`: a barra tem `superficie-creme` e não `superficie-painel`; a lupa tem `rounded-cheio` e `bg-controlo`; o campo de pesquisa tem `rounded-campo` e `bg-controlo`; nenhum elemento da barra tem `rounded-pequeno` (comentário: R-02).
- [ ] Correr `npm test -- --run src/pages/publico/Ementa.test.tsx` → falham.
- [ ] Implementar.
- [ ] Correr → passa; `npx playwright test e2e/ementa.spec.ts e2e/ementa-acessibilidade.spec.ts` → passa (alvos de 44 px e anel bordo-tomazia na barra creme).
- [ ] Commit:
```
feat(ementa): barra de categorias e pesquisa no estilo B

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

### Task 8: um cartão por produto, sem pontilhado (qa escreve, frontend implementa)

**Ficheiros:** Modificar `frontend/src/components/ui/LinhaDeProduto.tsx`, `frontend/src/pages/publico/Ementa.tsx` (`CartaoDeCategoria`, `EsqueletoDeCartao`, lista ≈ 804–811), `docs/ESPECIFICACAO.md` (linha de componentes, "Linha de produto (nome, pontilhado, preço, até ao R-02)" → "Linha de produto (cartão papel com nome, descrição e preço numa etiqueta)"; "Ecrãs públicos" ponto 5 (era o 4 antes da Tarefa 6; os chips são o 4 e não se tocam) → "um cartão por produto, com nome, descrição opcional e o preço numa etiqueta; títulos de categoria por cima"); Teste `src/components/ui/LinhaDeProduto.test.tsx` (≈ 180–220), `src/pages/publico/Ementa.test.tsx:209`, `src/pages/publico/lista-da-ementa.test.tsx`, `e2e/ementa-pixeis.spec.ts` ("a aresta do cartão", ≈ 320–345; o varrimento "12.9", ≈ 164–250), `e2e/capturas-ementa.spec.ts:39–45`, `src/demonstracao/PaginaDemonstracao.tsx` se fixar o pontilhado.
**Interfaces:** `PropriedadesDaLinhaDeProduto` não muda (`nome`, `precoCent`, `descricao?`). O elemento raiz passa a `<Cartao como="li">`. Classes de `docs/ecras/R-02.md` 3.5.

- [ ] Testes a falhar:
  - `LinhaDeProduto.test.tsx` (comentário "R-02 / ADR 0023, decisão 6: o pontilhado sai"): a raiz é `<li>` com `superficie-papel` e `rounded-cartao`; nenhum descendente tem `border-dotted`; o preço tem `font-preco`, `bg-texto`, `text-fundo`, `rounded-pequeno`, e não tem `font-forte` nem `bg-acao`; sem preço válido não há etiqueta; nada é focável.
  - `Ementa.test.tsx`: a `section` da categoria não tem classes `superficie-*` nem `rounded-*`; o `<h3>` tem `font-seccao` e é o primeiro filho da `section`; a lista das categorias tem `gap-6`.
  - `e2e/ementa-pixeis.spec.ts` "a aresta do cartão": mede o `borderBottomColor` do primeiro cartão de produto contra `--cor-contorno-superficie` do papel, e o `borderTopWidth` é 0. O varrimento de píxeis "12.9" passa a varrer `#lista-da-ementa .superficie-papel` com guarda de contagem > 0.
  - `e2e/capturas-ementa.spec.ts`: sai a vigilância do pontilhado; o teste guarda a captura da ementa em cartões.
- [ ] Correr `npm test -- --run src/components/ui/LinhaDeProduto.test.tsx src/pages/publico` → falham.
- [ ] Implementar; tirar o comentário sobre o pontilhado do `LinhaDeProduto.tsx` e escrever o da etiqueta invertida (R-02.md 3.5). Não remover `--cor-pontilhado` nem `minWidth.fio` (R-02.md 3.5).
- [ ] Correr `npm test -- --run src/components/ui src/pages/publico src/styles` → passa; `npx playwright test e2e/ementa.spec.ts e2e/ementa-pixeis.spec.ts e2e/ementa-estados.spec.ts` → passa (a coluna dos preços "12.6" continua a alinhar, agora entre etiquetas).
- [ ] Commit:
```
feat(ementa): um cartão por produto com o preço numa etiqueta

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

### Task 9: eventos com o bloco da data (qa escreve, frontend implementa)

**Ficheiros:** Modificar `frontend/src/lib/formato/data-do-evento.ts`, `frontend/src/pages/publico/Eventos.tsx` (`CartaoDoEvento`, `prepararCartoes`); Teste `src/lib/formato/data-do-evento.test.ts`, `src/pages/publico/Eventos.test.tsx`, `e2e/eventos.spec.ts` (nomes acessíveis e a letra da data, R-01 Tarefa 12).
**Interfaces:**
```ts
export const MESES_CURTOS = ["jan","fev","mar","abr","mai","jun","jul","ago","set","out","nov","dez"] as const;
/** O dia do mês (sem zero à esquerda) e o mês curto, em Lisboa. Lança RangeError sem Lisboa. */
export function diaEMesDoEvento(inicio: string): { dia: string; mes: (typeof MESES_CURTOS)[number] };
```
`CartaoDeEvento` ganha `bloco: { dia: string; mes: string }`, calculado dentro do `try` de `prepararCartoes`. Classes de `docs/ecras/R-02.md` 3.6.

- [ ] Testes a falhar:
  - `data-do-evento.test.ts`: `diaEMesDoEvento("2026-11-29T22:00:00Z")` → `{dia: "29", mes: "nov"}`; um início às 23:30 UTC de 31 de março que em Lisboa já é 1 de abril → `{dia: "1", mes: "abr"}`; os doze meses; com o `Intl` sem `Europe/Lisbon` (como `VisitaNos.sem-lisboa.test.tsx`) lança `RangeError`.
  - `Eventos.test.tsx` (comentário "R-02"): cada cartão é `<li>` com `superficie-papel`; dentro do `<h3>` há um bloco `aria-hidden="true"` com `superficie-destaque` e `rounded-botao` com o dia e o mês; para um evento daqui a três dias (relógio preso), o nome acessível do `<h3>` é exatamente "<nome> <data.grande> <data.pequena>" (o separador ` · ` e o bloco são `aria-hidden`, e o dia do bloco não aparece no nome); sem Lisboa, a secção mostra o erro de hoje (não rebenta).
  - `e2e/eventos.spec.ts`: os nomes acessíveis esperados mudam de ordem (nome primeiro) e o teste da letra mede o dia do bloco em Bricolage.
- [ ] Correr `npm test -- --run src/lib/formato/data-do-evento.test.ts src/pages/publico/Eventos.test.tsx` → falham.
- [ ] Implementar.
- [ ] Correr → passa; `npx playwright test e2e/eventos.spec.ts` → passa.
- [ ] Commit:
```
feat(eventos): cartões papel com o bloco da data

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

### Task 10: grelha da galeria no estilo B (qa escreve, frontend implementa)

**Ficheiros:** Modificar `frontend/src/pages/publico/Galeria.tsx` (≈ linhas 84, 90, 117, 247); Teste `src/pages/publico/Galeria.test.tsx`.
**Interfaces:** Classes de `docs/ecras/R-02.md` 3.7. Sem mudança de comportamento: o "Enviar uma foto" fica acima da grelha (a F3-10 decide), "Ver mais fotos" igual.

- [ ] Testes a falhar em `Galeria.test.tsx`: a grelha e o esqueleto têm `gap-2` e não `gap-1`; o botão de cada foto tem `rounded-pequeno`.
- [ ] Correr `npm test -- --run src/pages/publico/Galeria.test.tsx` → falham.
- [ ] Implementar.
- [ ] Correr → passa; `npx playwright test e2e/galeria.spec.ts` → passa (anel de foco à volta da foto sobre creme).
- [ ] Commit:
```
feat(galeria): grelha no estilo B

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

### Task 11: Visita-nos em cartões papel (qa escreve, frontend implementa)

**Ficheiros:** Modificar `frontend/src/components/ui/Botao.tsx` (exporta `classesDeBotao`), `frontend/src/pages/publico/VisitaNos.tsx` (constantes `CARTAO` e `COMO_BOTAO_SECUNDARIO`, `CartaoDoHorario`, `CartaoDosContactos`, `Esqueleto`); Teste `src/components/ui/Botao.test.tsx`, `src/pages/publico/VisitaNos.test.tsx:131–146, 396–416, 488, 734–747`, `e2e/visita-nos.spec.ts:333`.
**Interfaces:** `export function classesDeBotao(variante: VarianteDeBotao): string` devolve `juntar(BASE, PELA_VARIANTE[variante])`; o `Botao` passa a usá-la. Classes de `docs/ecras/R-02.md` 3.8. A tabela do horário não muda nesta tarefa (as horas são a Tarefa 12).

- [ ] Testes a falhar:
  - `Botao.test.tsx`: `classesDeBotao("secundario")` contém `rounded-botao`, `border-medio`, `border-contorno`; o `className` do `<button>` secundário é igual a `classesDeBotao("secundario")` (uma só fonte).
  - `VisitaNos.test.tsx` (comentário "R-02"): "dois cartões, ambos superficie-painel" passa a "ambos superficie-papel"; os `<h3>` têm `font-seccao` e não `font-forte`; com o momento aberto há um ponto `aria-hidden` com `bg-sucesso`, e fechado não há; "Abrir no Google Maps" tem as classes de `classesDeBotao("secundario")`.
  - `e2e/visita-nos.spec.ts:333`: os cartões medem-se por `.superficie-papel`.
- [ ] Correr `npm test -- --run src/components/ui/Botao.test.tsx src/pages/publico/VisitaNos.test.tsx` → falham.
- [ ] Implementar.
- [ ] Correr `npm test -- --run src/components/ui src/pages/publico` → passa; `npx playwright test e2e/visita-nos.spec.ts` → passa.
- [ ] Commit:
```
feat(visita-nos): cartões papel e o botão do mapa igual ao secundário

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

### Task 12: as horas do horário (frontend) — decisão D1

**Ficheiros:** Modificar `frontend/src/pages/publico/VisitaNos.tsx:285, 371, 375`; Teste `src/pages/publico/VisitaNos.test.tsx`.
**Interfaces:** Nenhuma nova.

**D1 (decidida pelo Tomás, 2026-11-27):** aceita-se como está. Sai o `tabular-nums` das horas e do telefone; as horas ficam em DM Sans e o dia de hoje continua destacado pelo peso.

- [ ] Testes a falhar em `VisitaNos.test.tsx` (comentário "R-02, D1: o DM Sans não tem tnum, R-01.md 6.8"): nenhum elemento da secção tem `tabular-nums` (varredura das classes, com guarda de que a tabela e o telefone foram encontrados); a linha de hoje continua com `aria-current="date"` e `font-forte` no dia e nas horas, e as outras com `font-normal`.
- [ ] Correr `npm test -- --run src/pages/publico/VisitaNos.test.tsx` → falha.
- [ ] Implementar.
- [ ] Correr → passa.
- [ ] Commit:
```
fix(visita-nos): tirar o tabular-nums que o DM Sans não cumpre

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

### Task 13: Folhas públicas e um só dourado por ecrã (qa escreve, frontend implementa) — decisão D2

**Ficheiros:** Modificar `frontend/src/components/ui/Folha.tsx` (≈ 102–110), `frontend/src/pages/publico/FolhaWifi.tsx`, `frontend/src/pages/publico/FolhaEnviarFoto.tsx`; Teste `src/components/ui/Folha.test.tsx`, `src/pages/publico/FolhaWifi.test.tsx`, `src/pages/publico/FolhaEnviarFoto.test.tsx`, `e2e/cabecalho.spec.ts` (teste da Tarefa 3), `e2e/galeria.spec.ts` (Folha de enviar foto aberta).
**Interfaces (D2, decidida pelo Tomás em 2026-11-27, opção b):** `Folha` ganha `superficie?: "painel" | "papel"` (omissão `"painel"`); a classe do painel passa a ser `superficie-${superficie}`, por um mapa fixo (`{ painel: "superficie-painel", papel: "superficie-papel" }`) e não por interpolação, para o Tailwind ver as duas. `FolhaWifi` e `FolhaEnviarFoto` passam `superficie="papel"`. As folhas da gestão ficam no painel e são do R-03; `tokens.css` não muda.

- [ ] Testes a falhar:
  - `Folha.test.tsx`: sem a propriedade, o painel tem `superficie-painel`; com `superficie="papel"`, tem `superficie-papel` e não `superficie-painel`.
  - `FolhaWifi.test.tsx` e `FolhaEnviarFoto.test.tsx`: o painel da Folha tem `superficie-papel`; o "Copiar password" e o "Enviar foto" são `data-variante="principal"`.
  - `e2e/cabecalho.spec.ts` (o teste da Tarefa 3, comentário "R-02, D2"): na página, com a Folha do WiFi aberta e com a Folha de enviar foto aberta, `provaDoMedidor`, `vistos > 20`, alcançáveis ≤ 1, **e todo o dourado alcançável tem `dourado === true`** (`[data-variante="dourado"]`). Na página pública de hoje o número esperado é 0.
  - axe sem violações sérias com cada Folha aberta (Q-03).
- [ ] Correr `npm test -- --run src/components/ui/Folha.test.tsx src/pages/publico/FolhaWifi.test.tsx src/pages/publico/FolhaEnviarFoto.test.tsx` → falham.
- [ ] Implementar.
- [ ] Correr `npm test -- --run src/components/ui src/pages/publico` → passa; `npx playwright test e2e/cabecalho.spec.ts e2e/galeria.spec.ts` → passa.
- [ ] Commit:
```
feat(folha): Folhas públicas no papel e um só dourado medido pela cor

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

### Task 13b: esqueletos em todo o carregamento público (frontend) — ADR 0024

Pedido do Tomás (2026-11-27): onde há conteúdo a carregar, aparecem esqueletos, em vez de nada, de texto ou de spinners. As ações (o Botão a trabalhar, "A tentar…") ficam como estão. O inventário e as decisões estão em `.superpowers/sdd/2026-11-27-R-02-redesign-publico/esqueletos-inventario.md`, que tem prioridade sobre o que aqui se resume.

**Ficheiros:** Criar `frontend/src/components/ui/Esqueleto.tsx` e `Esqueleto.test.tsx`, e `docs/decisoes/0024-esqueletos-em-todo-o-carregamento.md`. Modificar `pages/publico/Ementa.tsx` (`EsqueletoDeCartao`, barra), `VisitaNos.tsx`, `FolhaWifi.tsx`, `Galeria.tsx`, `Eventos.tsx` (≈312, `return null` a carregar) e as caixas das imagens lazy (`Galeria`, `Eventos`, `Cabecalho`). Atualizar `docs/ecras/F3-04.md` 8.1 (remete para o ADR), `docs/ESPECIFICACAO.md` (Eventos: a secção existe enquanto carrega; a lista de componentes ganha "Esqueleto") e `docs/ecras/R-01.md:387` (nota a remeter para o ADR).
**Interfaces:**
```ts
export function Esqueleto(p: { largura: "1/4"|"1/3"|"1/2"|"3/4"|"full"; altura?: "nota"|"corpo"|"seccao"|"toque"; forma?: "barra"|"bloco"|"capsula"|"foto" }): ReactElement; // aria-hidden, bg-fio-interno, estático
export function RegiaoEmCarga(p: { ocupada: boolean; children: ReactNode; className?: string }): ReactElement; // aria-busy, sem role="status", sem texto
```

- [ ] Testes a falhar:
  - `Esqueleto.test.tsx`:
    - `aria-hidden`, sem `style`, sem animação (nenhuma classe `animate-*`);
    - cada largura, altura e forma dá uma classe que existe;
    - `RegiaoEmCarga` tem `aria-busy="true"` só quando está ocupada e não leva `role` nem texto.
  - `Eventos.test.tsx`: a carregar, a secção tem `aria-busy` e um cartão em esqueleto, sem `<h2>`. Quando a resposta vem vazia, a secção desaparece (ADR 0015 mantido).
  - Imagens: a caixa de cada `<img loading="lazy">` tem `bg-fio-interno`.
  - Os testes de esqueleto que já existem (Ementa, Visita-nos, Folha do WiFi, Galeria) e `testes/comum-gestao.tsx` `esqueletos()` continuam verdes.
- [ ] Implementar e migrar os quatro esqueletos públicos para a primitiva. No cartão de produto da Ementa, o preço passa a cápsula `w-1/5`. Escrever o ADR 0024 e atualizar os docs.
- [ ] Correr `npm test -- --run src/components/ui src/pages/publico src/testes` e `npx playwright test e2e/eventos.spec.ts e2e/galeria*.spec.ts` → passa.
- [ ] Commit:
```
feat(publico): esqueletos em todo o carregamento de conteúdo

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

### Task 14: `/verificar` completo (qa)

**Ficheiros:** nenhum novo; corrige o que falhar na tarefa dona.

- [ ] Correr `/verificar` (lint, typecheck, `npm test -- --run`, `VITE_URL_PUBLICA=https://novo.bardatomazia.pt npm run build`, `npm run size`, `npx playwright test`, e o backend inteiro).
- [ ] Confirmar à mão: `orcamento-q02` ≤ 88 000 bytes e `npm run size` ≤ 100 kB; `grep -rn "superficie-painel" frontend/src/pages/publico` só encontra comentários (estado de saída e linhas lidos à mão, regra 10: 1 é "não encontrei", 2 é "não consegui procurar"); `grep -rn "border-dotted" frontend/src/components/ui/LinhaDeProduto.tsx` com estado 1; `grep -rnE "bordo-|dourado-latao|creme-papel|creme-sombra" frontend/src/pages/publico --include="*.tsx"` sem classes (só comentários).
- [ ] Commit, só se houve correções:
```
fix(publico): correções do /verificar do R-02

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

### Task 15: capturas a 390 × 844 e a 1024 (frontend gera, ui-ux revê)

**Ficheiros:** Modificar `frontend/e2e/capturas-cabecalho.spec.ts`, `capturas-ementa.spec.ts`, `capturas-eventos.spec.ts`, `capturas-galeria.spec.ts`, `capturas-visita-nos.spec.ts`, `capturas-logotipo.spec.ts` (destino e tamanhos); Criar `docs/ecras/capturas/R-02/*.png`.
**Interfaces:** Cada spec de capturas passa a escrever, além do que já escreve, em `docs/ecras/capturas/R-02/`: `390-topo.png` (primeira pintura, sem deslizar: cabeçalho, cartão de cima, barra, primeiro produto), `390-ementa.png`, `390-pesquisa.png`, `390-eventos.png`, `390-galeria.png`, `390-visita-nos.png`, `390-rodape.png`, `390-folha-wifi.png`, `390-folha-enviar-foto.png`, `390-foco-salto.png` (a ligação de salto com foco sobre o cabeçalho creme), `1024-topo.png`, `1024-pagina.png` (página inteira), `1024-folha-wifi.png`.

- [ ] `cd frontend && npx playwright test e2e/capturas-*.spec.ts --grep-invert gestao` → passa e escreve as capturas.
- [ ] Confirmar que cada PNG tem mais de 0 bytes e foi escrita nesta corrida (data de modificação depois do início da corrida).
- [ ] A ui-ux revê contra `docs/ecras/R-02.md` e a maqueta `b-completo.png`, e dá APROVADO ou a lista de correções. O dominio-bar revê o texto visível nas capturas (Q-05).
- [ ] Commit:
```
docs(ecras): capturas da página pública no estilo B

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

**Ordem:** 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9 → 10 → 11 → 12 → 13 → 14 → 15. A 2 tem de vir antes da 4 (texto do rodapé) e da 6 (frase). A 5 vem antes da 6. As 7, 8, 9, 10 e 11 não dependem umas das outras e podem trocar; a 12 depende da 11 (mesmo ficheiro). A 13 depende da 3. Não há contrato de backend.

**Não tocar:** `src/pages/gestao/**`; a altura do cabeçalho e as âncoras (`--altura-cabecalho`, `--altura-barra-chips`, `--ancora-ementa`); a ordem de tabulação; o `:root` de `tokens.css` e o `color-scheme` (R-03); `.superficie-painel`; o comportamento de cada secção (pesquisa, scroll-spy, estados de carregamento e erro, Visualizador, envio de fotos); o lugar do "Enviar uma foto" (F3-10); atalhos (F3-09); backend, `deploy/`, `.github/`, `CLAUDE.md`, `frontend/CLAUDE.md`, `docs/ecras/F*.md` (as decisões que o R-02 substitui ficam escritas no `R-02.md`).
