# P-01 Página inicial e ementa à parte: plano de implementação

> **Para agentes:** SUB-SKILL OBRIGATÓRIA: superpowers:subagent-driven-development (recomendado) ou superpowers:executing-plans, tarefa a tarefa. Passos com caixas (`- [ ]`).

**Objetivo:** dividir a página pública em duas, `/` (inicial: cartão de cima com "Ver a ementa", Eventos, Galeria, Visita-nos) e `/ementa` ("Voltar", `<h1>` "Ementa", chips, pesquisa e lista), com um encaminhamento próprio sem biblioteca, sem mudar o que cada secção faz.
**Arquitetura:** um módulo novo `frontend/src/lib/rota.ts` (rota pura, `navegar`, `useRota`, interceção do clique simples, estado no `history.state`) e duas páginas finas (`PaginaInicial`, `PaginaDaEmenta`) que o `App` monta à primeira visita e depois esconde com `hidden`. O `App` é dono do `/info`, do `<title>`, da posição e do foco ao mudar de página. As âncoras antigas (`/#ementa…`) corrigem-se no `main.tsx`, antes do primeiro render. A ementa continua no pacote de entrada (é a página do QR).
**Stack:** React + TypeScript + Vite + Tailwind 3.4, Vitest + Testing Library, Playwright + axe; um teste em pytest no backend.
**Spec:** `docs/superpowers/specs/2026-11-30-inicial-ementa-novidades-design.md`, secções 6 e 9 (aprovado pelo Tomás em 2026-11-30); ADR 0025. Valores visuais em `docs/ecras/P-01.md` (Task 1), que manda sobre este plano no que for visual.

## Restrições globais

- **Fora desta tarefa:** o cartão das novidades (P-04) e o mapa (P-05). No sítio do cartão das novidades, entre o cartão de cima e os Eventos, a inicial **não mostra nada** (nem espaço reservado, nem esqueleto). O Visita-nos fica **exatamente como hoje** (morada e "Abrir no Google Maps"). O rodapé fica como hoje (a P-03 acrescenta-lhe as ligações).
- Sem dependências novas (ADR 0008, 0012). Nada de `react-router` nem `wouter`.
- CSP de produção inalterada (`default-src 'none'; style-src 'self'; …`). Sem `style` inline (o ESLint e `src/styles/sem-estilo-inline.test.ts` recusam-no). Sem hex fora de `tokens.css`; sem tokens novos.
- Texto visível em PT-PT (regra 6). Textos novos, todos validados pelo dominio-bar na Task 2: "Ver a ementa", "Voltar", "Saltar para o conteúdo", `Ementa · Bar da Tomazia`.
- **A ementa fica no pacote de entrada**: nada de `import()` para a `Ementa` (o `orcamento-q02.test.ts` "o pacote medido contém mesmo a ementa" tem de continuar verde). A ementa só se **pede** (`GET /api/ementa`) quando a página dela monta.
- **Q-02:** o tecto de vigilância (`TECTO_DO_PACOTE_PUBLICO`) é 88 000 bytes e a medida do R-02 foi ~86 500. Estimativa da P-01: +0,6 a +1,0 kB. Regra (decisão do Tomás de 2026-11-30, desenho secção 9): medida ≤ 87 500 → o tecto fica; 87 500 < medida ≤ 89 000 → o tecto passa a **89 000**, com parágrafo "P-01" no comentário e a subida dita no PR; medida > 89 000 → **parar** e reportar (a estimativa era 1 kB; há peso que não devia lá estar). O limite Q-02, 100 kB, não muda.
- **A regra da F3-02 muda (ADR 0025).** "A ementa aparece sem um toque" deixa de valer. Substituem-na dois critérios medidos no browser, ambos a 390×844, `scrollY === 0`:
  1. em `/`, com a cápsula do estado em **duas linhas**, o `getBoundingClientRect().bottom` do "Ver a ementa" é ≤ 844;
  2. em `/ementa`, o fundo da barra de chips e o fundo do primeiro cartão de produto são ≤ 844 (o critério do R-02, mudado de página).
- **QR das mesas (pergunta 3 do desenho, em aberto):** esta tarefa não decide. Por omissão, um QR que aponte para `/` continua a funcionar: abre a inicial, com a ementa a um toque. Um QR para `/ementa` também funciona. O destino fixa-se na F5-01.
- Um só dourado por ecrã, medido pela cor computada (R-02): na inicial é o "Ver a ementa" (e só ele); na ementa e nas Folhas, nenhum.
- Regra 10 nos testes: cada medição tem um guarda que distingue "não encontrei" de "não há".
- Testes que mudam levam um comentário "P-01 (ADR 0025): …" a dizer porquê. Nenhuma asserção se afrouxa: um teste que já não faz sentido numa página passa para a outra ou é substituído pelo seu equivalente, escrito nesta tarefa.
- Na máquina carregada: o `build-de-producao.test.ts`, o `orcamento-q02.test.ts` e o Playwright inteiro correm só nas Tasks 12 e 13. Nas outras corre-se o ficheiro da tarefa.
- **Não tocar:** `src/pages/gestao/**` (R-03), `src/pages/gestao/navegacao.tsx` (o público não o importa), `deploy/`, `.github/`, `backend/app/`, `CLAUDE.md`, `frontend/CLAUDE.md`, `docs/ecras/F*.md` e `docs/ecras/R-0*.md` (o que a P-01 muda nelas fica escrito no `P-01.md`), tokens e componentes de `components/ui/`, a altura do cabeçalho (61 px), `--ancora-ementa` (138 px), o comportamento de cada secção (pesquisa, scroll-spy, estados, Visualizador, envio de fotos).

## Foco da revisão

1. **Duas páginas no DOM ao mesmo tempo.** Depois da primeira visita há dois `<main>`, um com `hidden`. Riscos: `id` repetidos (só o `<main>` da inicial tem `id="conteudo"`), o scroll-spy da ementa a medir uma página escondida (a `Ementa` recebe `visivel` e desliga os ouvintes), e testes que fazem `querySelector("main")` e apanham o escondido. Dono: Tasks 6 e 9.
2. **Posição e foco ao mudar de página.** A ordem tem de ser `scrollTo` e só depois `focus({ preventScroll: true })`; em StrictMode o `useLayoutEffect` corre duas vezes ao montar e não pode mexer no foco na primeira pintura; uma página montada agora vai para o topo, nunca para uma posição guardada de uma página que ainda não existia. Dono: Task 9; prova no e2e da Task 11.
3. **O `history.state` e o "Voltar".** O `history.back()` só se usa quando a entrada atual diz `de: "inicial"`. Os chips da ementa criam entradas de fragmento com `state === null`, e aí o "Voltar" tem de usar `navegar("/")` com a posição guardada. O `aoClicarLigacaoInterna` não pode intercetar `/gestao`, cliques com modificadores, o botão do meio, `target` nem `download`. Dono: Tasks 4 e 9.
4. **A ementa a ser pedida ou carregada à parte por engano.** Em `/` não há nenhum `GET /api/ementa` até ao toque; a `Ementa` continua importada estaticamente. Dono: Tasks 9, 11 e 12.
5. **Testes que perdem força na mudança.** Os e2e que passam para `/ementa` mantêm os guardas; o medidor de dourados passa de "zero" para "exatamente um, o «Ver a ementa», com `data-variante="dourado"`" e continua a exigir `provaDoMedidor` e `vistos > 20`. Dono: Task 10.

---

## Mapa de ficheiros

| Ação | Caminho | Responsabilidade |
| --- | --- | --- |
| Criar | `docs/ecras/P-01.md` | Valores visuais, orçamento vertical, contrastes, textos (ui-ux e dominio-bar) |
| Modificar | `backend/tests/test_htaccess_exemplo.py` | O fallback do SPA serve `/ementa` e as páginas futuras |
| Criar | `frontend/src/lib/rota.ts`, `rota.test.ts` | Rota pura, `navegar`, `useRota`, clique simples, estado do histórico, âncoras antigas |
| Modificar | `frontend/src/main.tsx`, `main.test.tsx` | Corrige `/#ementa…` antes do primeiro render (só no público) |
| Modificar | `frontend/src/pages/publico/Ementa.tsx`, `Ementa.test.tsx`, `lista-da-ementa.test.tsx` | `<h1>` "Ementa", categorias em `<h2>`, `visivel`, salto ao fragmento quando a ementa chega |
| Modificar | `frontend/src/pages/publico/CartaoDeCima.tsx`, `CartaoDeCima.test.tsx` | Ligação "Ver a ementa" |
| Modificar | `frontend/src/pages/publico/Cabecalho.tsx`, `Cabecalho.test.tsx` | "Saltar para o conteúdo" e destino por propriedade |
| Criar | `frontend/src/pages/publico/PaginaInicial.tsx`, `PaginaDaEmenta.tsx` (+ `.test.tsx`) | As duas páginas |
| Modificar | `frontend/src/App.tsx`, `App.test.tsx`, `App.visita-nos.test.tsx` | Montagem, título, posição, foco |
| Modificar | `frontend/src/testes/cabecalho.ts`; Criar `frontend/src/testes/rota.ts` | Textos e `id` partilhados pelos testes |
| Modificar | `frontend/e2e/apoio/ementa.ts`, `e2e/apoio/cabecalho.ts` e os e2e listados na Task 10 | Ementa em `/ementa` |
| Criar | `frontend/e2e/rota.spec.ts`, `frontend/e2e/capturas-p01.spec.ts` | Navegação, posição, âncoras, axe; capturas |
| Modificar | `frontend/src/orcamento-q02.test.ts` | Só se a regra do Q-02 o pedir |
| Criar | `docs/ecras/capturas/P-01/*.png` | Capturas copiadas à mão de `test-results/capturas/` |

**Interfaces partilhadas** (definidas na Task 4, usadas nas 5 a 11; não mudam depois):

```ts
// frontend/src/lib/rota.ts
export type Rota = { pagina: "inicial" } | { pagina: "ementa" }; // a P-03 e a P-04 acrescentam as suas
export type Pagina = Rota["pagina"];
export const CAMINHO_DA_EMENTA = "/ementa";
export const TITULO_DA_PAGINA: Readonly<Record<Pagina, string>> = {
  inicial: "Bar da Tomazia",
  ementa: "Ementa · Bar da Tomazia",
};
/** O que o site guarda no `history.state`. Nunca dados da pessoa. */
export type EstadoDoHistorico = { tomazia: 1; de?: Pagina; scrollY?: number };

export function rotaDe(pathname: string): Rota;                 // pura
export function lerEstado(valor: unknown): EstadoDoHistorico | null; // pura; forma errada → null
export function ancoraAntigaPara(local: { pathname: string; search: string; hash: string }): string | null; // pura
export function corrigirAncoraAntiga(): void;                   // replaceState se ancoraAntigaPara ≠ null
export function eCliqueSimples(evento: MouseEvent<HTMLAnchorElement>): boolean;
export function guardarPosicaoAqui(): void;                     // replaceState({ ...estado, scrollY })
export function posicaoAoSair(pagina: Pagina): number | undefined; // última posição guardada por navegar/guardarPosicaoAqui
export function navegar(destino: string, opcoes?: { substituir?: boolean; estado?: { scrollY?: number } }): void;
export function aoClicarLigacaoInterna(evento: MouseEvent<HTMLAnchorElement>): void;
export function useRota(): Rota;
export function esquecerPosicoesParaTestes(): void;             // só para os testes; limpa o mapa do módulo

// ids exportados pelas páginas
export const ID_DO_TITULO_DA_EMENTA = "titulo-ementa";          // Ementa.tsx (já é o id do título)
export const ID_DE_VER_A_EMENTA = "ver-a-ementa";               // CartaoDeCima.tsx
export const ID_DO_CONTEUDO_DA_INICIAL = "conteudo";            // PaginaInicial.tsx
// ID_DA_LISTA_DA_EMENTA = "lista-da-ementa" (lib/ementa/ancoras.ts) continua a ser o destino do salto na ementa
```

---

### Task 1: valores do ecrã (ui-ux)

**Ficheiros:** Criar `docs/ecras/P-01.md`.
**Interfaces:** Consome `docs/ecras/R-02.md` (3.3 cartão de cima, 3.4 barra, 6 orçamento), o desenho (6.5, 6.6) e o código de `src/pages/publico/`. Produz o `P-01.md` que as Tasks 6 a 9 e 14 leem.

Ponto de partida do arquiteto, que a ui-ux confirma ou corrige:

| Bloco | Classes propostas |
| --- | --- |
| "Ver a ementa" | `<a id="ver-a-ementa" href="/ementa" data-variante="dourado">` com `juntar(classesDeBotao("dourado"), "mt-4 w-full")`, último filho do `Cartao tom="destaque"`, depois do lugar da cápsula |
| Inicial, depois do cartão | as secções Eventos, Galeria e Visita-nos com as classes de hoje; nada no lugar das novidades |
| Ementa, topo | `<div className="mx-auto max-w-coluna px-4 pt-4">` com o "Voltar": `<a href="/">` com `classesDeBotao("discreto")` |
| `<h1>` "Ementa" | as classes do `<h2>` de hoje (`mx-auto max-w-coluna px-4 pb-3 pt-8 font-titulo text-titulo text-texto`), com `pt-2` em vez de `pt-8` por vir a seguir ao "Voltar" |
| Títulos de categoria | as classes do `<h3>` de hoje, num `<h2>` |

- [ ] Orçamento vertical a 390×844 (secção 6 do R-02.md como modelo), com os tokens. Proposta a confirmar: inicial = 61 + 16 + (24 + 39,1 + 4 + 19,6 + 12 + 27,6 + 16 + 44 + 24) = **287,3** px ao fundo do "Ver a ementa" (306,9 com a cápsula em duas linhas); ementa = 61 + 16 + 44 + 52,4 + 61 + 16 + 28,35 + 8 + 82,1 = **368,85** px ao fundo do primeiro produto. Se alguma das duas passar 700, parar e dizer porquê.
- [ ] Contrastes, pela fórmula do R-01.md 7: o "Ver a ementa" (preenchimento dourado contra o destaque bordo-tomazia, ≥ 3; texto `sobre-dourada` sobre o dourado, ≥ 4,5); o anel de foco do âmbito destaque contra o destaque (≥ 3); o "Voltar" discreto (`texto-suave`) contra o creme (≥ 4,5).
- [ ] Confirmar que no destaque o dourado dispensa a borda bordo-noite (desenho 6.6) ou dizer a classe que a substitui.
- [ ] Escrever no `P-01.md` uma secção "O que a P-01 muda noutros documentos": a secção 6 do `R-02.md` deixa de ser critério (substituída pelos dois critérios das Restrições globais); a regra "sem um toque" da `F3-02.md` secção 2 muda (ADR 0025).
- [ ] Registar no fim "Confirmado pela ui-ux em <data>" ou a lista de correções.
- [ ] Commit:
```
docs(ecras): valores visuais da P-01

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

### Task 2: texto novo (dominio-bar)

**Ficheiros:** Modificar `docs/ecras/P-01.md` (secção "Texto").
**Interfaces:** Produz o veredicto sobre: "Ver a ementa", "Voltar", "Saltar para o conteúdo" (substitui "Saltar para a ementa"), `Ementa · Bar da Tomazia` (separador `·` do desenho; a gestão usa `—`, e esta tarefa não os junta).

- [ ] O dominio-bar confirma cada texto (Q-05). **Se recusar algum, o plano para aqui e pergunta-se ao Tomás**; não se escreve outro texto.
- [ ] Escrever o veredicto, com a data.
- [ ] Commit:
```
docs(ecras): texto novo da P-01 confirmado

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

### Task 3: o fallback do SPA serve `/ementa` (qa)

**Ficheiros:** Modificar `backend/tests/test_htaccess_exemplo.py`.
**Interfaces:** Nenhuma no código de produção. `deploy/htaccess.exemplo` **não muda**.

- [ ] Escrever, a seguir a `test_fallback_do_spa_exclui_api`:
```py
_CONDICAO_DE_URI = re.compile(r"RewriteCond\s+%\{REQUEST_URI\}\s+!(\S+)")


@pytest.mark.parametrize(
    "caminho", ["/ementa", "/ementa/", "/novidades/cancelar", "/privacidade"]
)
def test_fallback_do_spa_serve_as_paginas_publicas(caminho: str) -> None:
    """P-01 (ADR 0025): nenhum RewriteCond de REQUEST_URI do fallback exclui as páginas da app."""
    condicoes = _CONDICAO_DE_URI.findall(_ler_texto())
    assert condicoes, "Não encontrei nenhum RewriteCond de REQUEST_URI: não verifiquei nada."
    for padrao in condicoes:
        assert re.search(padrao, caminho) is None, f"{padrao!r} exclui {caminho} do index.html"


def test_fallback_do_spa_continua_a_excluir_api_ementa() -> None:
    """Controlo positivo: `/api/ementa` (dados) não pode cair no index.html."""
    condicoes = _CONDICAO_DE_URI.findall(_ler_texto())
    assert any(re.search(padrao, "/api/ementa") for padrao in condicoes)
```
- [ ] Correr `cd backend && uv run pytest tests/test_htaccess_exemplo.py -q` → passa (é um teste que prende o que já é verdade; prova de que prende: trocar à mão `!^/api` por `!^/` numa cópia em memória não faz parte do teste, mas o revisor confirma que o primeiro teste falharia).
- [ ] `uv run ruff check . && uv run ruff format --check . && uv run mypy app passenger_wsgi.py scripts`.
- [ ] Commit:
```
test(htaccess): o fallback do SPA serve /ementa e as páginas futuras

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

### Task 4: `lib/rota.ts` (qa escreve, frontend implementa)

**Ficheiros:** Criar `frontend/src/lib/rota.ts`, `frontend/src/lib/rota.test.ts`, `frontend/src/testes/rota.ts`.
**Interfaces:** as de "Interfaces partilhadas", exatamente. Regras:

- `rotaDe`: `"/ementa"` e `"/ementa/"` → `{ pagina: "ementa" }`; tudo o resto (incluindo `"/"`, `"/Ementa"`, `"/ementa/x"`, `"/qualquer"`, `""`) → `{ pagina: "inicial" }`.
- `lerEstado`: aceita só objetos com `tomazia === 1`; `de` tem de ser `"inicial"` ou `"ementa"` ou ausente; `scrollY` tem de ser um número finito ≥ 0 ou ausente. Qualquer outra forma (incluindo o estado da gestão, `null`, `{ tomazia: 2 }`, `{ tomazia: 1, scrollY: -1 }`, `{ tomazia: 1, scrollY: NaN }`) → `null`.
- `ancoraAntigaPara`: só com `pathname === "/"`. `#ementa` e `#lista-da-ementa` → `"/ementa" + search`; `/^#ementa-[a-z0-9-]+$/` → `"/ementa" + search + hash`; tudo o resto (`#eventos`, `#galeria`, `#visita-nos`, `#conteudo`, `""`, `#Ementa-x`) → `null`.
- `navegar(destino, opcoes)`: (1) guarda `window.scrollY` em `posicoes` para a página atual e faz `replaceState({ ...(lerEstado(history.state) ?? { tomazia: 1 }), scrollY }, "")` na entrada que deixa (salta este passo com `substituir`); (2) `pushState` (ou `replaceState` com `substituir`) de `{ tomazia: 1, de: <página atual>, ...opcoes?.estado }`; (3) `dispatchEvent(new PopStateEvent("popstate"))`, como a gestão, para um só mecanismo servir o `navegar` e o recuar.
- `guardarPosicaoAqui()`: o passo (1) do `navegar`, sozinho.
- `aoClicarLigacaoInterna(evento)`: não faz nada se `!eCliqueSimples(evento)`, `evento.defaultPrevented`, o `<a>` tem `target` diferente de `""`/`"_self"`, tem `download`, ou o `href` resolvido (`new URL(href, location.href)`) tem outra origem ou um `pathname` fora de `{"/", "/ementa", "/ementa/"}`. Senão `preventDefault()` e `navegar(pathname + search + hash)`.
- `useRota()`: `useSyncExternalStore` sobre o `popstate` com o `location.pathname` como instantâneo, e `useMemo(() => rotaDe(caminho), [caminho])` (o objeto só muda quando o caminho muda).
- `src/testes/rota.ts`: `export const TEXTOS_DA_ROTA = { verAEmenta: "Ver a ementa", voltar: "Voltar", tituloDaInicial: "Bar da Tomazia", tituloDaEmenta: "Ementa · Bar da Tomazia" } as const;` e uma função `irPara(caminho: string): void` (`history.replaceState(null, "", caminho)`) para os testes começarem num caminho.

- [ ] Testes a falhar em `rota.test.ts` (com `afterEach`: `irPara("/")`, `esquecerPosicoesParaTestes()`, `vi.restoreAllMocks()`):
  - tabela do `rotaDe` com os 7 caminhos acima;
  - tabela do `lerEstado` com as 6 formas recusadas acima e duas aceites (`{ tomazia: 1 }`, `{ tomazia: 1, de: "inicial", scrollY: 120 }`);
  - tabela do `ancoraAntigaPara`: `("/", "", "#ementa")` → `"/ementa"`; `("/", "?x=1", "#lista-da-ementa")` → `"/ementa?x=1"`; `("/", "", "#ementa-cafes")` → `"/ementa#ementa-cafes"`; `("/", "", "#ementa-categoria-7")` → `"/ementa#ementa-categoria-7"`; `("/", "", "#eventos")` → `null`; `("/gestao", "", "#ementa")` → `null`; `("/", "", "#ementa-Café")` → `null`;
  - `navegar("/ementa")` a partir de `/` com `scrollY = 640` (definido com `Object.defineProperty(window, "scrollY", …)`): `replaceState` chamado primeiro com `{ tomazia: 1, scrollY: 640 }`, depois `pushState` com `{ tomazia: 1, de: "inicial" }` e `"/ementa"`; dispara um `popstate`; `posicaoAoSair("inicial") === 640`;
  - `navegar("/", { substituir: true })`: não chama `pushState`;
  - `aoClicarLigacaoInterna` num `<a href="/ementa">` com clique simples: `defaultPrevented === true` e `location.pathname === "/ementa"`; e **não interceta** (sem `preventDefault`, sem `pushState`) em cada um destes 9 casos: `ctrlKey`, `metaKey`, `shiftKey`, `altKey`, `button: 1`, `target="_blank"`, `download`, `href="/gestao"`, `href="https://exemplo.pt/ementa"`; e `href="#lista-da-ementa"` também não;
  - `useRota` num componente de teste: começa em `"inicial"`, passa a `"ementa"` depois de `navegar("/ementa")`, volta a `"inicial"` depois de `history.pushState(null, "", "/")` + `popstate`; e o ouvinte sai ao desmontar (`removeEventListener` chamado com `"popstate"`).
- [ ] Correr `cd frontend && npm test -- --run src/lib/rota.test.ts` → falha (o módulo não existe).
- [ ] Implementar (~60 linhas de código, mais comentários). `eCliqueSimples` é uma cópia da da gestão, não uma importação (a gestão é outro pacote).
- [ ] Correr → passa; `npm run lint && npm run typecheck`.
- [ ] Commit:
```
feat(rota): encaminhamento público sem biblioteca

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

### Task 5: as âncoras antigas passam a `/ementa` (qa escreve, frontend implementa)

**Ficheiros:** Modificar `frontend/src/main.tsx`, `frontend/src/main.test.tsx`.
**Interfaces:** No `main.tsx`, depois de calcular `abreAGestao` e antes do `createRoot(...).render`: `if (!abreAGestao) corrigirAncoraAntiga();`. O `corrigirAncoraAntiga` faz `history.replaceState({ tomazia: 1 }, "", novo)` (nunca `pushState`: o recuar não pode voltar a `/#ementa`).

- [ ] Testes a falhar em `main.test.tsx`, no `describe` do público (comentário "P-01 (ADR 0025): o site novo ainda não foi partilhado, isto é proteção barata"): a arrancar em `/#ementa-cafes`, depois do import do `main.tsx`, `location.pathname + location.hash === "/ementa#ementa-cafes"` e `replaceState` foi chamado uma vez e `pushState` nenhuma; em `/#ementa` fica `"/ementa"` sem fragmento; em `/#eventos` não há `replaceState`; em `/gestao#ementa` não há `replaceState` e abre a gestão.
- [ ] Correr `npm test -- --run src/main.test.tsx` → falha.
- [ ] Implementar.
- [ ] Correr → passa.
- [ ] Commit:
```
feat(rota): endereços com #ementa passam a /ementa

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

### Task 6: a ementa como página (qa escreve, frontend implementa)

**Ficheiros:** Modificar `frontend/src/pages/publico/Ementa.tsx`, `Ementa.test.tsx` (linhas ≈ 310, 316, 360, 741, 805), `lista-da-ementa.test.tsx`, `frontend/src/testes/ementa.ts` se lá houver o nível do título.
**Interfaces:**
```ts
export const ID_DO_TITULO_DA_EMENTA = "titulo-ementa";
export function Ementa({ visivel = true }: { visivel?: boolean }): ReactElement;
```
- O `<h2 id="titulo-ementa" tabIndex={-1}>` passa a `<h1>` com o mesmo `id`, `ref` e `tabIndex`, e as classes do `P-01.md`. O `aria-labelledby` da `<section id="ementa">` continua a apontar para ele.
- `CartaoDeCategoria`: `<h3>` → `<h2>`, mesmo `id`, mesmas classes, continua primeiro filho da `section`.
- `visivel === false`: os efeitos do scroll-spy e dos ouvintes da barra não se ligam (as dependências passam a `[comChips && visivel, …]`). Os pedidos, a pesquisa e o estado não mudam.
- **Salto ao fragmento quando a ementa chega:** na primeira vez que o estado passa a `pronta`, se `location.hash` começa por `#ementa-` e `document.getElementById(hash.slice(1))` existe dentro da `section#ementa`, chamar `scrollIntoView({ block: "start" })` nele (o `scroll-padding-top: var(--ancora-ementa)` do `html` faz o resto). Uma vez só (um `useRef<boolean>`); um fragmento desconhecido não faz nada.

- [ ] Testes a falhar (comentário "P-01 (ADR 0025): a ementa é uma página, o título dela é o `<h1>`"):
  - `Ementa.test.tsx`: `getByRole("heading", { level: 1, name: "Ementa" })` existe e tem `tabindex="-1"` e `id="titulo-ementa"`; as categorias são `level: 2` ("Cafés" incluído) e não há nenhum `level: 3`; o teste de ≈ 805 passa a falar de `<h2>`; o foco depois de "Tentar outra vez" vai para o `<h1>` (≈ 741).
  - `Ementa.test.tsx`, novo: com `visivel={false}`, `window.addEventListener` nunca é chamado com `"scroll"`; com `visivel` por omissão é chamado.
  - `Ementa.test.tsx`, novo: com `irPara("/ementa#ementa-cafes")` e a ementa de teste, depois de pronta, `scrollIntoView` foi chamado uma vez, com `{ block: "start" }`, e `this` é a `section#ementa-cafes` (se o jsdom não tiver `Element.prototype.scrollIntoView`, o teste define-o com `vi.fn()` e repõe-no no fim); com `#ementa-nao-existe` não é chamado; com `#eventos` não é chamado.
  - `lista-da-ementa.test.tsx`: sem mudança de asserções (o `id` continua nos quatro estados); só o comentário que fala do `<h2>`.
- [ ] Correr `npm test -- --run src/pages/publico/Ementa.test.tsx src/pages/publico/lista-da-ementa.test.tsx` → falham.
- [ ] Implementar.
- [ ] Correr → passa. (O `App.test.tsx` fica vermelho até à Task 9: é esperado e não se corrige aqui.)
- [ ] Commit:
```
feat(ementa): título da página em <h1> e categorias em <h2>

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

### Task 7: "Ver a ementa" no cartão de cima (qa escreve, frontend implementa)

**Ficheiros:** Modificar `frontend/src/pages/publico/CartaoDeCima.tsx`, `CartaoDeCima.test.tsx`.
**Interfaces:** `export const ID_DE_VER_A_EMENTA = "ver-a-ementa";`. A assinatura do `CartaoDeCima` não muda. A ligação: `<a id={ID_DE_VER_A_EMENTA} href={CAMINHO_DA_EMENTA} data-variante="dourado" className={…P-01.md…} onClick={aoClicarLigacaoInterna}>Ver a ementa</a>`. É `<a>` e não `<Botao>`: é uma navegação, e um `<button>` dentro de `<a>` é HTML inválido. O `data-variante` é o que o medidor de dourados do e2e lê.

- [ ] Testes a falhar em `CartaoDeCima.test.tsx` (comentário "P-01 (ADR 0025)"): `getByRole("link", { name: "Ver a ementa" })` com `href="/ementa"`, `id="ver-a-ementa"`, `data-variante="dourado"`, todas as classes de `classesDeBotao("dourado")` e `w-full`, dentro de `.superficie-destaque`, depois do lugar `.min-h-capsula`; existe nos estados `a-carregar`, `falhou` e `pronto` (não depende do `/info`); sem `style`; clicar com `fireEvent.click(ligacao, { button: 0 })` muda `location.pathname` para `"/ementa"`.
- [ ] Correr `npm test -- --run src/pages/publico/CartaoDeCima.test.tsx src/pages/publico/CartaoDeCima.sem-lisboa.test.tsx` → falha.
- [ ] Implementar; atualizar o comentário do componente (o cartão tem o `<h1>`, a frase, a cápsula e a ação dourada da inicial).
- [ ] Correr → passa.
- [ ] Commit:
```
feat(publico): "Ver a ementa" no cartão de cima

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

### Task 8: "Saltar para o conteúdo" (qa escreve, frontend implementa)

**Ficheiros:** Modificar `frontend/src/pages/publico/Cabecalho.tsx`, `Cabecalho.test.tsx` (≈ 300–375), `frontend/src/testes/cabecalho.ts`.
**Interfaces:** `export function Cabecalho({ info, destinoDoSalto }: { info: EstadoDoInfo; destinoDoSalto: string }): ReactElement;` com `href={`#${destinoDoSalto}`}`. `TEXTOS.saltar = "Saltar para o conteúdo"`. Em `src/testes/cabecalho.ts`: `TEXTOS_DO_WIFI.saltar = "Saltar para o conteúdo"`; `ID_DO_DESTINO_DO_SALTO` continua `"lista-da-ementa"` (o destino na ementa); acrescenta `ID_DO_DESTINO_DO_SALTO_NA_INICIAL = "conteudo"`.

**Decisão do plano (destino do salto):** na inicial, o `<main id="conteudo">`; na ementa, continua `#lista-da-ementa`. O desenho (6.5) dizia "o `<main>` da página à vista"; na ementa isso pôs a pessoa antes do "Voltar" e dos chips, que são as doze paragens que a ligação existe para saltar (F3-03, 5.2). A frase é a mesma nas duas.

- [ ] Testes a falhar em `Cabecalho.test.tsx` (comentário "P-01"): com `destinoDoSalto="lista-da-ementa"` o `href` é `#lista-da-ementa`; com `destinoDoSalto="conteudo"` é `#conteudo`; o nome é "Saltar para o conteúdo"; os testes de "primeira paragem", "fora do cabeçalho" e "não escondida" ficam com o `describe` renomeado.
- [ ] Correr `npm test -- --run src/pages/publico/Cabecalho.test.tsx src/pages/publico/CabecalhoLogotipo.test.tsx` → falham.
- [ ] Implementar. O `App` passa `destinoDoSalto={ID_DA_LISTA_DA_EMENTA}` até à Task 9.
- [ ] Correr → passa.
- [ ] Commit:
```
feat(cabecalho): "Saltar para o conteúdo", com o destino de cada página

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

### Task 9: as duas páginas, o título, a posição e o foco (qa escreve, frontend implementa)

**Ficheiros:** Criar `frontend/src/pages/publico/PaginaInicial.tsx`, `PaginaDaEmenta.tsx`, `PaginaDaEmenta.test.tsx`; Modificar `frontend/src/App.tsx`, `App.test.tsx`, `App.visita-nos.test.tsx` (≈ 117–170).
**Interfaces:**
```ts
export const ID_DO_CONTEUDO_DA_INICIAL = "conteudo";
export function PaginaInicial(p: { escondida: boolean; info: EstadoDaSeccao; aoTentarOutraVez: () => Promise<void> }): ReactElement;
// <main id="conteudo" hidden={escondida} className="pt-cabecalho"> CartaoDeCima, Eventos, Galeria, VisitaNos </main>
export function PaginaDaEmenta(p: { escondida: boolean; aoVoltar: () => void }): ReactElement;
// <main hidden={escondida} className="pt-cabecalho"> <div …><a href="/" onClick=…>Voltar</a></div> <Ementa visivel={!escondida} /> </main>
```
O `onClick` do "Voltar": se `eCliqueSimples(evento)`, `preventDefault()` e `aoVoltar()`; senão deixa o browser.

`App` (comentários do `App.tsx` que falam de "a ementa aparece sem um toque" e da ordem cartão → ementa → eventos reescrevem-se segundo o ADR 0025):
```tsx
<div className="superficie-creme min-h-dvh">
  <Cabecalho info={info} destinoDoSalto={rota.pagina === "ementa" ? ID_DA_LISTA_DA_EMENTA : ID_DO_CONTEUDO_DA_INICIAL} />
  {montadas.inicial && <PaginaInicial escondida={rota.pagina !== "inicial"} … />}
  {montadas.ementa && <PaginaDaEmenta escondida={rota.pagina !== "ementa"} aoVoltar={voltar} />}
  <Rodape />
</div>
```
- `montadas`: `useState(() => ({ inicial: rota.pagina === "inicial", ementa: rota.pagina === "ementa" }))`; durante o render, `if (!montadas[rota.pagina]) setMontadas({ ...montadas, [rota.pagina]: true })` (o padrão do React para ajustar estado a uma mudança de entrada). Uma página nunca desmonta.
- `voltar()`: `if (lerEstado(history.state)?.de === "inicial") { guardarPosicaoAqui(); history.back(); } else { navegar("/", { estado: { scrollY: posicaoAoSair("inicial") ?? 0 } }); }`.
- `useEffect` ao montar: `history.scrollRestoration = "manual"`; ao desmontar repõe o valor anterior.
- `useLayoutEffect([rota.pagina])`, por esta ordem: (1) `document.title = TITULO_DA_PAGINA[rota.pagina]`; (2) `const anterior = paginaAnterior.current; paginaAnterior.current = rota.pagina; const jaEstavaMontada = montadaAntes.current[rota.pagina]; montadaAntes.current[rota.pagina] = true;` (3) `if (anterior === null || anterior === rota.pagina) return;` (primeira pintura e a segunda corrida do StrictMode: não mexe na posição nem no foco); (4) `window.scrollTo({ top: jaEstavaMontada ? (lerEstado(history.state)?.scrollY ?? 0) : 0, behavior: "instant" })`; (5) foco com `{ preventScroll: true }`: na ementa, `#titulo-ementa`; na inicial vinda da ementa, `#ver-a-ementa`.
- `useEffect` com um ouvinte de `popstate` para os fragmentos **dentro** da mesma página (os chips): se `rotaDe(location.pathname).pagina === paginaAnterior.current` e `location.hash !== ""`, `document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView({ block: "start" })`. É o que repõe o recuar entre chips, que o `scrollRestoration = "manual"` tirou ao browser. Uma mudança de página não passa por aqui (o ouvinte corre antes do render, e a página ainda é a anterior).

- [ ] Testes a falhar:
  - `PaginaDaEmenta.test.tsx`: o "Voltar" é `link` com `href="/"` e vem antes do `<h1>` "Ementa"; clique simples chama `aoVoltar` uma vez e faz `preventDefault`; `ctrlKey` não chama; `escondida` põe `hidden` no `<main>`.
  - `App.test.tsx` (comentário "P-01 (ADR 0025)"), com `irPara(…)` no início de cada teste e `irPara("/")` + `esquecerPosicoesParaTestes()` no `afterEach`:
    - "mostra o nome do bar, uma vez só" fica, em `/`, sem a parte do `<h2> Ementa`;
    - "a ementa aparece sem nenhum toque" é **substituído** por "em `/`, a ementa não se pede e está a um toque": `obterEmenta` não foi chamado; `getByRole("link", { name: "Ver a ementa" })` existe dentro do `<main>`; não há `#ementa` no documento;
    - "em `/ementa`, só a ementa monta": um `<main>`, `obterEmenta` chamado uma vez, `obterEventos` e `obterGaleria` nunca, `document.title === "Ementa · Bar da Tomazia"`, o foco **não** está no `<h1>` (primeira pintura);
    - "Ver a ementa abre a ementa": em `/`, clicar → `location.pathname === "/ementa"`, título `Ementa · Bar da Tomazia`, `document.activeElement` é o `<h1>` "Ementa", o `<main id="conteudo">` está no DOM com `hidden`, `obterEmenta` uma vez;
    - "Voltar devolve a inicial sem pedir outra vez": continuar o anterior; clicar "Voltar" → (`waitFor`) `location.pathname === "/"`, título `Bar da Tomazia`, foco no `#ver-a-ementa`, `obterEventos`, `obterGaleria` e `obterInfo` com o mesmo número de chamadas de antes; clicar "Ver a ementa" outra vez → `obterEmenta` continua com uma chamada;
    - "entrar direto em /ementa e Voltar": `irPara("/ementa")`, "Voltar" → `pushState` chamado com `"/"` (e `history.back` não), a inicial monta, `window.scrollTo` chamado com `top: 0`;
    - "os títulos vão de 1 a 3 sem saltar" corre nas duas páginas: em `/` e em `/ementa` (no `/ementa`, `h1` Ementa → `h2` categorias; os títulos dentro de `[hidden]` não contam, com guarda de que o filtro viu pelo menos um);
    - os dois testes "R-02:" ficam, em `/`.
  - `App.visita-nos.test.tsx`: "os <h2> vão Ementa, Eventos, Galeria, Visita-nos" passa a "Eventos, Galeria, Visita-nos" (em `/`); "a página fica com dois <h2>" passa a um (`galeria`); os comentários dizem P-01.
- [ ] Correr `npm test -- --run src/App.test.tsx src/App.visita-nos.test.tsx src/pages/publico/PaginaDaEmenta.test.tsx` → falham.
- [ ] Implementar.
- [ ] Correr `npm test -- --run src/App.test.tsx src/App.visita-nos.test.tsx src/main.test.tsx src/lib src/pages/publico src/styles` → passa; `npm run lint && npm run typecheck`.
- [ ] Commit:
```
feat(publico): inicial e ementa em páginas próprias

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

### Task 10: os e2e existentes passam a `/ementa` (qa)

**Ficheiros e mudanças** (cada uma com comentário "P-01 (ADR 0025): …"):

| Ficheiro | Mudança |
| --- | --- |
| `e2e/apoio/ementa.ts` | `abrirAEmenta(pagina, caminho: "/" \| "/ementa" = "/ementa")`: `goto(caminho)`; espera o `heading` de nível 1 "Ementa" em `/ementa` e "Bar da Tomazia" em `/`. A mensagem do guarda diz o caminho. |
| `e2e/apoio/cabecalho.ts` | `abrirAPaginaPublica(pagina, info = INFO_COM_WIFI, caminho: "/" \| "/ementa" = "/ementa")`; `tituloDaEmenta` passa a `level: 1`. |
| `e2e/cabecalho.spec.ts` ≈ 121 | "o `<h2> Ementa` vê-se inteiro" → "o `<h1> Ementa` vê-se inteiro", em `/ementa`. |
| `e2e/cabecalho.spec.ts` ≈ 152 | O teste R-02 passa a "P-01: em `/ementa`, a barra e o primeiro produto cabem nos 844 px"; o guarda da cápsula sai (não há cartão de cima) e entra o guarda `getByRole("link", { name: "Voltar" })` com contagem 1. |
| `e2e/cabecalho.spec.ts`, novo | "P-01: na inicial, o «Ver a ementa» cabe nos 844 px, mesmo com a cápsula em duas linhas": em `/`, com um horário só à quinta, `17:00–20:00` (os outros dias vazios, na forma do ADR 0011, construído a partir do `horarioPadrao()`), e o relógio preso em `2026-11-05T21:00:00Z` (quinta, 21:00 em Lisboa). Guardas: viewport 390×844, `scrollY === 0`, a cápsula diz exatamente `LINHAS_DO_MOMENTO.fechadoAbreNaProximaQuinta` de `src/testes/visita-nos.ts` («Fechado · Abre na próxima quinta às 17:00», a frase mais comprida), e `linhas = round(altura da cápsula sem padding / line-height)` está em {1, 2} (fora disso, "não consegui medir"). Asserção: `bottom do #ver-a-ementa + (linhas === 1 ? line-height : 0) ≤ 844`, ou seja, cabe também no caso de a frase partir. |
| `e2e/cabecalho.spec.ts` ≈ 688 | "R-02, D2: nenhum dourado utilizável" → "P-01: um dourado na inicial, nenhum na ementa nem nas Folhas": em `/` (com a galeria fingida), `provaDoMedidor`, `vistos > 20`, **exatamente 1** utilizável, com `dourado === true` e `descricao` a conter "Ver a ementa"; nas duas Folhas, 0 (a cortina tapa o "Ver a ementa"); depois `goto("/ementa")`, `provaDoMedidor`, `vistos > 20`, 0. |
| `e2e/cabecalho.spec.ts`, novo | "P-01: na inicial o salto vai para o `<main>`": em `/`, `#conteudo` existe uma vez, é um `<main>` sem `hidden`, e o `href` da ligação de salto é `#conteudo`. Os testes do salto que já existem correm em `/ementa` e não mudam de asserção. |
| `e2e/logotipo.spec.ts` | Os testes do `<h1>` e do cartão de cima (≈ 75–124) passam `"/"`. A ordem de tabulação (≈ 138) passa a 4 paragens em `/ementa`: `a|Saltar para o conteúdo|false`, `button|WiFi|false`, `a|Voltar|false`, e o primeiro chip focado. |
| `e2e/eventos.spec.ts` ≈ 337 | "abaixo do último cartão da ementa" → "o título dos eventos está abaixo do cartão de cima": mede o `bottom` do `.superficie-destaque` do cartão contra o `y` do título dos eventos (mesma tolerância `PIXEL`). |
| `e2e/eventos.spec.ts` ≈ 359 | "a chegada dos eventos não mexe com quem está a ler a ementa" → "a chegada dos eventos não mexe no cartão de cima": eventos com `atrasoMs: 3000`, mede o `#ver-a-ementa` antes e depois; `|Δy| ≤ PIXEL` e `scrollY` igual. |
| `e2e/capturas-eventos.spec.ts` ≈ 111 | "a junção das duas secções" → "a junção do cartão de cima com os eventos", captura `390-cartao-para-eventos`. |
| `e2e/capturas-r02.spec.ts` | `abrirTudo(pagina, caminho = "/")`; as capturas `390-ementa` e `pesquisa` abrem `/ementa`. "esqueletos": em `/` espera **3** pedidos agarrados (eventos, galeria, info) e exige 0 pedidos a `/api/ementa`; uma segunda captura `R-02-390-esqueletos-ementa` em `/ementa` com 2 (ementa, info). |
| `e2e/capturas-ementa.spec.ts` ≈ 58, `e2e/ementa-acessibilidade.spec.ts` ≈ 85, `e2e/ementa-estados.spec.ts` ≈ 52 e 71 | `goto("/")` → `goto("/ementa")`. |
| `e2e/csp-producao.spec.ts`, novo teste | Sob a CSP de produção: `goto(`${BASE}/ementa`)` responde 200 com o cabeçalho da CSP igual; o `<h1>` "Ementa" aparece; o controlo do `blob:` como no teste de cima; 0 violações. E em `${BASE}/`, clicar "Ver a ementa" não gera violações. |

- [ ] Fazer as mudanças da tabela.
- [ ] Correr, um a um: `cd frontend && npx playwright test e2e/cabecalho.spec.ts e2e/logotipo.spec.ts e2e/eventos.spec.ts e2e/ementa.spec.ts e2e/ementa-acessibilidade.spec.ts e2e/ementa-estados.spec.ts e2e/ementa-pixeis.spec.ts e2e/csp-producao.spec.ts e2e/galeria.spec.ts e2e/visita-nos.spec.ts` → passa.
- [ ] Para qualquer falha fora da tabela, a regra é: um teste sobre a ementa, os chips ou a pesquisa passa para `/ementa`; um teste sobre o cartão de cima, os eventos, a galeria ou o Visita-nos fica em `/`; **nenhuma asserção se afrouxa**. O que não couber em nenhuma das duas, parar e reportar ao controlador com o nome do teste.
- [ ] Commit:
```
test(e2e): a ementa passa para /ementa

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

### Task 11: e2e da navegação (qa)

**Ficheiros:** Criar `frontend/e2e/rota.spec.ts`.
**Interfaces:** Usa `fingirEmentaFixa`, `fingirInfoFixo`, `fingirEventosFixos(TRES_EVENTOS)`, `fingirAGaleria(SETE_FOTOS)` e conta pedidos com um contador por rota (`page.on("request")` filtrado por `/api/ementa`, `/api/eventos`, `/api/galeria`).

- [ ] Testes (todos a 390×844):
  1. "em `/`, a ementa não se pede até ao toque": abrir `/`, esperar o título "Próximos eventos" e `networkidle`; pedidos a `/api/ementa` = 0; clicar "Ver a ementa" → URL termina em `/ementa`, `document.title` = `Ementa · Bar da Tomazia`, o `<h1>` "Ementa" está focado, pedidos a `/api/ementa` = 1.
  2. "o recuar do browser devolve a mesma posição": abrir `/`; deslocar até o `#visita-nos` ficar no topo (`scrollIntoView` por `evaluate`); ler `y = scrollY` com guarda `y > 300`; disparar o "Ver a ementa" com `locator.evaluate(el => el.click())` (um clique que não desloca a página); esperar `/ementa`; deslocar a ementa 500 px; `page.goBack()` → URL termina em `/`, `|scrollY − y| ≤ 1`, foco no `#ver-a-ementa`, `document.title === "Bar da Tomazia"`, pedidos a eventos e galeria iguais aos de antes, nenhum `[aria-busy="true"]` na inicial.
  3. "o «Voltar» faz o mesmo": como o 2, mas com clique em "Voltar" em vez de `goBack()`; e depois `goBack()` não volta à ementa por cima de uma entrada duplicada (`page.goForward()` vai para `/ementa`).
  4. "entrar direto em `/ementa` e tocar em «Voltar»": `goto("/ementa")`, pedidos a eventos = 0; "Voltar" → `/`, `scrollY === 0`, o `<h1>` "Bar da Tomazia" visível, pedidos a eventos = 1.
  5. "as âncoras antigas": `goto("/#ementa-<slug da 2.ª categoria de EMENTA_DE_TESTE>")` → URL termina em `/ementa#ementa-<slug>`; quando a ementa chega, o topo da secção fica a `--ancora-ementa` (138 px) do topo da janela, ±2 px; `goto("/#ementa")` → URL termina em `/ementa` sem fragmento.
  6. "recuar entre chips": em `/ementa`, clicar o 2.º chip, depois o 4.º; `goBack()` → a secção da 2.ª categoria a 138 ± 2 px do topo.
  7. "um caminho desconhecido abre a inicial": `goto("/qualquer-coisa")` → `<h1>` "Bar da Tomazia", título `Bar da Tomazia`.
  8. "Q-03 nas duas páginas": axe sem violações `serious` nem `critical` em `/` e em `/ementa` (a mesma função do `ementa-acessibilidade.spec.ts`), e de novo em `/` depois de ir e voltar (as duas páginas montadas, uma `hidden`).
  9. "Q-04 nos dois controlos novos": o "Ver a ementa" e o "Voltar", focados por teclado (`focarPorTeclado`), têm altura e largura ≥ 44 px, `outlineStyle` diferente de `none` e anel com contraste ≥ 3 contra o fundo do âmbito em que estão (destaque e creme), pela função `contraste` que o `cabecalho.spec.ts` já usa.
- [ ] Correr `npx playwright test e2e/rota.spec.ts` → passa. Estes testes escrevem-se contra o comportamento do desenho (secção 6) e não contra o código; se algum passar à primeira sem a Task 9 feita (por exemplo, corrido no commit da Task 8), está a medir mal e corrige-se antes de seguir.
- [ ] Commit:
```
test(e2e): navegação entre a inicial e a ementa

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

### Task 12: Q-02 (frontend)

**Ficheiros:** Modificar `frontend/src/orcamento-q02.test.ts` só se a regra o pedir.

- [ ] `cd frontend && VITE_URL_PUBLICA=https://new.bardatomazia.pt npm run build && npm run size` e `npm test -- --run src/orcamento-q02.test.ts`; copiar a linha `Q-02: … kB comprimidos` para a descrição do PR.
- [ ] Aplicar a regra das Restrições globais. Se o tecto subir para 89 000, acrescentar ao comentário de `TECTO_DO_PACOTE_PUBLICO` um parágrafo `**89 000 bytes (P-01).**` com a medida antes e depois, o que entrou (`lib/rota.ts`, as duas páginas, o "Ver a ementa", o "Voltar") e "decisão do Tomás de 2026-11-30: o tecto sobe quando um PR o ultrapassa".
- [ ] Confirmar à mão que o teste "o pacote medido contém mesmo a ementa" passou (a `Ementa` continua no pacote de entrada).
- [ ] Commit, só se houve mudança:
```
test(orcamento): tecto do Q-02 com a medida da P-01

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

### Task 13: `/verificar` completo (qa)

**Ficheiros:** nenhum novo; corrige o que falhar na tarefa dona.

- [ ] Correr `/verificar` (backend: ruff, mypy, pytest; frontend: lint, typecheck, `npm test -- --run`, `VITE_URL_PUBLICA=https://new.bardatomazia.pt npm run build`, `npm run size`, `npx playwright test`).
- [ ] Confirmar à mão, com o estado de saída lido e não deixado cair num `if` (regra 10: no `grep`, 1 é "não encontrei" e 2 é "não consegui procurar"):
  - `grep -rn "Saltar para a ementa" frontend/src frontend/e2e` → estado 1;
  - `grep -rn "react-router\|wouter" frontend/package.json` → estado 1;
  - `grep -rnE "import\\(.*Ementa" frontend/src` → estado 1;
  - `grep -rn "<h3" frontend/src/pages/publico/Ementa.tsx` → estado 1.
- [ ] Commit, só se houve correções:
```
fix(publico): correções do /verificar da P-01

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

### Task 14: capturas a 390×844 e a 1024 (frontend gera, ui-ux revê)

**Ficheiros:** Criar `frontend/e2e/capturas-p01.spec.ts`; Criar `docs/ecras/capturas/P-01/*.png` (cópia à mão).
**Interfaces:** O mesmo molde do `capturas-r02.spec.ts`: `test.use({ locale: "pt-PT", channel: "chromium", launchOptions: { args: ["--lang=pt-PT"] } })`, relógio preso em `2026-11-03T23:00:00Z` ("Aberto até às 02:00"), dados falsos de sempre, e `guardar("P-01-<nome>", …)` de `e2e/apoio/capturas.ts`, que escreve em `test-results/capturas/` e confirma que a imagem é desta corrida.

Capturas:
- 390×844: `P-01-390-inicial-topo` (primeira pintura de `/`: cabeçalho, cartão com "Ver a ementa"), `P-01-390-inicial-capsula-2-linhas` (o caso alto da Task 10), `P-01-390-inicial-pagina` (`fullPage`), `P-01-390-ver-a-ementa-foco` (com `capturarComAnel`), `P-01-390-ementa-topo` (primeira pintura de `/ementa`: "Voltar", `<h1>`, barra, primeiro produto), `P-01-390-ementa-voltar-foco`, `P-01-390-ementa-pesquisa`, `P-01-390-salto-foco-inicial`.
- 1024×768 (`viewport`, `isMobile: false`, `hasTouch: false`): `P-01-1024-inicial-topo`, `P-01-1024-inicial-pagina`, `P-01-1024-ementa-topo`.

- [ ] `cd frontend && npx playwright test e2e/capturas-p01.spec.ts` → passa e escreve as 11 imagens.
- [ ] Copiar à mão `frontend/test-results/capturas/P-01-*.png` para `docs/ecras/capturas/P-01/`, sem o prefixo `P-01-`; confirmar que são 11 e que cada uma tem mais de 0 bytes.
- [ ] A ui-ux revê contra o `docs/ecras/P-01.md` e dá APROVADO ou a lista de correções. O dominio-bar revê o texto visível (Q-05).
- [ ] Commit:
```
docs(ecras): capturas da inicial e da ementa à parte

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

---

**Ordem:** 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9 → 10 → 11 → 12 → 13 → 14. A 2 vem antes das 7, 8 e 9 (textos). A 3 não depende de nada e pode correr em paralelo com qualquer outra. A 4 vem antes das 5, 7 e 9. As 6, 7 e 8 não dependem umas das outras. A 9 depende das 4 a 8. A 10 e a 11 dependem da 9. Não há contrato de backend novo (o único teste de backend é a Task 3).

**Não tocar:** o `frontend/index.html` (o `<title>` fica `Bar da Tomazia` e os `og:` não mudam: quem gera pré-visualizações não corre JavaScript); o cartão das novidades (P-04); o mapa e o Visita-nos (P-05); o rodapé (P-03); `src/pages/gestao/**`; o comportamento de cada secção; `--altura-cabecalho`, `--altura-barra-chips`, `--ancora-ementa`; tokens e `components/ui/`; `deploy/`, `.github/`, `backend/app/`, `CLAUDE.md`, `frontend/CLAUDE.md`, `docs/ecras/F*.md`, `docs/ecras/R-0*.md`. A `docs/ESPECIFICACAO.md` já foi acertada no commit da aprovação (2026-11-30); se a implementação a contradisser, para-se e pergunta-se, não se muda a especificação para bater com o código.

### Task 15: juntar o R-03, "Menu" em vez de "ementa" e o "Voltar" alinhado (frontend; dominio-bar e ui-ux revêm)

**Decidido pelo Tomás em 2026-11-30:**
1. O PR #99 (R-03) entrou na `main`. Junta-se ao branch e resolvem-se os conflitos. A revisão final da P-01 descreveu a resolução:
   - `e2e/apoio/cabecalho.ts`: fica a remoção do medidor (passou para `apoio/dourados.ts`). Mantêm-se o `cartaoDeCimaDaInicial`, o `import type { Locator }`, o `caminho` do `abrirAPaginaPublica`, o `tituloDaEmenta` de nível 1 e o `ID_DO_DESTINO_DO_SALTO_NA_INICIAL`.
   - `e2e/cabecalho.spec.ts`: usa-se o `medirNaFolha(page, ecra, principal, medirAqui)` de `apoio/dourados.ts`. Ficam o `medirAqui(ecra, esperados = 0)` e o `medirAqui("inicial", 1)`, e a medição em `/ementa` com o guarda dos `cartoes`.
   - `apoio/dourados.ts`: o comentário "a página pública não tem dourado nenhum" passa a dizer "um, o «Ver o menu», na inicial (P-01)".
   - Corre-se o Q-02 depois da junção. Se passar os 89 000 bytes, o tecto sobe com um comentário a dizer quanto e porquê.
2. **"Ementa" passa a "Menu" em todo o texto visível**, no público e na gestão:
   - botão "Ver o menu";
   - `<h1>` "Menu";
   - `<title>` "Menu · Bar da Tomazia";
   - na gestão, o separador da barra, o `<h1>` e os textos que dizem "ementa";
   - os nomes acessíveis.
   O endereço público passa a `/menu`. O `/ementa` e as âncoras antigas `#ementa*` vão para `/menu` com `replaceState`. O fallback do SPA (htaccess) serve o `/menu`, com teste. Os nomes internos (ficheiros, componentes, `/api/ementa`, tabelas, ids como `lista-da-ementa`) **não mudam**. A regra 6 do `CLAUDE.md` passa a: "menu" (nunca "ementa", "cardápio"), "ficheiro", "eliminar", "Tem a certeza?". O guarda `textos-pt-pt.test.ts` acompanha a regra: "ementa" passa a palavra proibida no texto visível. Os ADR, a ESPECIFICACAO, o TAREFAS e o P-01.md levam uma nota: "o Tomás mudou «ementa» para «menu» em 2026-11-30".
3. **"Voltar" alinhado com o título:** `-ml-3` (ui-ux, sugestão 1). A 360 px o anel continua a caber.
4. Corrigir o comentário de `Eventos.tsx` ~411-421, que ainda fala de "`<h2> Ementa`", do "`pb-8` da ementa" e de "quem está a ler a ementa".

- [ ] Fazer o merge e resolver os conflitos. Correr o lint, o typecheck e o vitest.
- [ ] Testes a falhar primeiro para o `/menu`, para o redirecionamento do `/ementa` e para os textos novos.
- [ ] Implementar e atualizar os testes e e2e que procuram "Ementa", "Ver a ementa" ou `/ementa`, cada um com o comentário "P-01, Menu (Tomás 2026-11-30)".
- [ ] O dominio-bar valida "Ver o menu", "Menu" e "Menu · Bar da Tomazia" e os textos da gestão.
- [ ] Refazer as capturas da P-01 (e do R-03 onde aparecer "Ementa").
- [ ] `/verificar` completo: vitest, Playwright inteiro, backend, build, size e Q-02.
