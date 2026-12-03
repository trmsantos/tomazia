# P-05 Mapa que carrega ao tocar: plano de implementação

> **Para agentes:** SUB-SKILL OBRIGATÓRIA: superpowers:subagent-driven-development (recomendado) ou superpowers:executing-plans, tarefa a tarefa. Passos com caixas (`- [ ]`).

**Objetivo:** no Visita-nos, mostrar o mapa do Google só depois de a pessoa tocar em "Mostrar o mapa". Antes do toque, o Google não recebe nenhum pedido. O endereço de incorporação vem de uma chave nova em Definições, `maps_embed_url`, que o backend só aceita se for `https://www.google.com/maps/embed?pb=…`.
**Arquitetura:** não há migração, porque a tabela `definicoes` é chave/valor. O backend acrescenta a chave ao `PUT`/`GET /gestao/definicoes`, que passam de sete para oito campos, e ao `GET /info`. Valida-a uma regra só, uma expressão regular, que o frontend repete letra a letra. No público, a regra é a guarda do `src` (como o `ligacaoDoMaps` é a do `href`, F3-06a); na gestão, é a validação local. O componente novo `MapaAoTocar` vive dentro do par "Morada" do cartão dos contactos. A CSP ganha `frame-src https://www.google.com`, e só isso.
**Stack:** FastAPI + Pydantic (pytest), React + TypeScript + Tailwind (Vitest + Testing Library), Playwright + axe, Apache (`deploy/htaccess.exemplo`).
**Spec:** `docs/superpowers/specs/2026-11-30-inicial-ementa-novidades-design.md`, secções 5.3, 8, 9, 10 e 11 (ponto 2), aprovado pelo Tomás em 2026-11-30. ADR 0026. A Task 1 cria `docs/ecras/P-05.md`, com os valores visuais e o texto, e no que for visual esse ficheiro manda sobre este plano.

## Restrições globais

- **Texto visível:** usa-se «menu», nunca «ementa» (regra 6, desde 2026-11-30). Nenhum texto novo desta tarefa fala do menu, mas o guarda `textos-pt-pt.test.ts` continua a correr.
- **Antes do toque, nada do Google:** não há `<iframe>` no DOM. Também não há `preconnect`, `dns-prefetch`, `loading="lazy"` nem imagem do Google, e o `index.html` não muda. A escolha não fica guardada: nada em `localStorage`, `sessionStorage` nem cookie (ADR 0026, pontos 2 e 6). Na mesma visita, ir ao `/menu` e voltar mantém o mapa aberto, porque a P-01 deixa as duas páginas montadas. Recarregar a página volta a pedir o toque.
- **CSP:** a única mudança é acrescentar `frame-src https://www.google.com`. Não se usa `*.google.com`, `maps.google.com` nem `https:`. `X-Frame-Options`, `frame-ancestors`, `Permissions-Policy` e as outras diretivas ficam iguais. O teste da Task 3 prende as diretivas todas, uma a uma.
- **Nunca `style`:** o `<iframe>` e a caixa medem-se por classes (`aspect-[4/3]`, ADR 0008). O ESLint e `src/styles/sem-estilo-inline.test.ts` recusam `style`.
- **Sem dependências novas.** Não se usa biblioteca de URL nem de iframe.
- **A regra do endereço** é igual no backend e no frontend, letra a letra:
  ```
  ^https://www\.google\.com/maps/embed\?pb=[^&#\s\x00-\x1f\x7f-\x9f]+$
  ```
  O backend acrescenta-lhe um máximo de 1000 caracteres, e vazio quer dizer "sem mapa". Esta regra fixa o esquema, o anfitrião, o caminho e o parâmetro exatos. Por isso não há utilizador, porta, fragmento, outro parâmetro nem `pb` vazio. É mais estrita do que "um parâmetro `pb` não vazio" (desenho 8.2), de propósito: a origem exata é a mesma que a CSP abre, e o código "Incorporar um mapa" do Google só traz o `pb`. Fica no Foco da revisão, ponto 2.
- **Leitura pública:** o `GET /info` devolve o texto guardado tal como está (S-09, como o `maps_url`). Quem decide se ele chega ao `src` é o frontend, com `enderecoDoMapa`, a mesma fronteira que o `contactos.ts` já é para os `href`. Um valor que não passa na regra conta como vazio: não aparece caixa nem mensagem de erro (F3-06a, 4.4).
- **Nenhum teste fala com o Google:** todos os e2e que mostram o mapa intercetam `https://www.google.com/**` com uma página falsa. Os testes de componente correm em jsdom, que não carrega `<iframe>`.
- **Q-02:** a P-01 deixou o tecto de vigilância (`TECTO_DO_PACOTE_PUBLICO`) em 89 000 bytes, e a folga hoje é de cerca de 360. A estimativa da P-05 é **+0,6 a +0,9 kB**: o componente com o estado e o foco, cerca de 0,45 kB; `enderecoDoMapa`, cerca de 0,1 kB; os três textos, cerca de 0,15 kB. Nada disto entra no pacote da gestão, que é carregado à parte. A regra segue a decisão do Tomás de 2026-11-30 (desenho, secção 9):
  - medida ≤ 89 000: o tecto fica;
  - 89 000 < medida ≤ 90 000: o tecto passa a **90 000**, com um parágrafo "P-05" no comentário, e o PR diz a subida;
  - medida > 90 000: **parar** e reportar.

  O critério Q-02, 100 kB, não muda.
- **Regra 10 nos testes:** cada contagem de pedidos e cada "não há" tem um controlo positivo. Por exemplo, o pedido ao Google tem de chegar a 1 depois do toque, e a CSP tem de bloquear um `<iframe>` de outra origem. Sem isso, "zero pedidos" não prova nada.
- **Testes existentes:** as fixtures atuais ganham `maps_embed_url: null` (ou `""` na gestão), e o comportamento delas não muda. Os casos com mapa usam uma fixture nova (`infoComMapa`). Nenhuma asserção existente se afrouxa.
- **Não tocar:**
  - `backend/app/main.py` e `backend/app/limite_do_corpo.py`: o teto de 64 KiB chega, porque o corpo tem no máximo cerca de 3 KB;
  - a gestão dos eventos;
  - `index.html`, tokens e `components/ui/`;
  - o comportamento do horário, do telefone, do Instagram e do "Abrir no Google Maps";
  - `.github/`, `CLAUDE.md`, `frontend/CLAUDE.md`;
  - o `.htaccess` real: é do Tomás, e não está no repositório;
  - `docs/ecras/F*.md` e `docs/ecras/R-0*.md`: o que a P-05 lhes muda fica escrito no `P-05.md`.

## Foco da revisão

1. **Antes do toque, zero pedidos ao Google.** O e2e da Task 11, com a CSP de produção, conta os pedidos a `https://www.google.com/**`. Têm de ser 0 depois de a página assentar e 1 depois do toque, sem violações de CSP. O controlo positivo é um `<iframe>` para outra origem, injetado na página e bloqueado pela CSP, que tem de gerar uma violação. Responsáveis: Tasks 10 e 11.
2. **A regra do endereço.** A mesma expressão regular está em `backend/app/schemas/gestao.py` e em `frontend/src/lib/ligacoes/contactos.ts`, e o `testes/mapa-do-backend.ts` é copiado por script do teste de segurança do backend. A revisão tem de confirmar três coisas:
   - que `www.google.com.evil.pt`, `evil.pt/www.google.com`, `javascript:`, utilizador e porta são recusados, além de `&` e `#`;
   - que a regra não recusa nenhum endereço real de "Incorporar um mapa";
   - que um valor fora da regra, mesmo guardado à mão na BD, nunca chega ao `src`.

   Responsáveis: Tasks 5, 6 e 8.
3. **Os atributos do `<iframe>`.**
   - `sandbox` é exatamente `allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox`, sem `allow-top-navigation`.
   - `referrerPolicy="no-referrer"`.
   - O `title` existe e não há `loading` nem `style`.

   A Task 15 confirma com o endereço real que o mapa funciona assim. Se não funcionar, o PR diz o que mudou e porquê (ADR 0026, ponto 4). Responsável: Task 10.
4. **O contrato de oito campos.** O `PUT` recusa campos desconhecidos, por isso o backend, o `gerar-api` e o ecrã da gestão vão no mesmo PR (desenho 8.2). Colar o `<iframe …>` inteiro na gestão guarda só o `src`. Responsáveis: Tasks 6, 7 e 9.
5. **O foco e o teclado.** Depois do toque, o foco passa para o `<iframe>`. O "Abrir no Google Maps" continua na ordem de Tab, antes e depois do toque, porque é a alternativa para quem não usa o mapa (Q-03, Q-04). Responsáveis: Tasks 10 e 11.

---

## Mapa de ficheiros

| Ação | Caminho | Responsabilidade |
| --- | --- | --- |
| Criar | `docs/ecras/P-05.md` | Valores visuais da caixa, do `<iframe>` e do campo na gestão; texto; o que muda na F3-06a e na F4-05a |
| Modificar | `docs/ESPECIFICACAO.md` | Modelo de dados (`definicoes`), tabela da API (`/info`, `/gestao/definicoes`), ecrã Mais › Definições |
| Criar | `backend/tests/seguranca/test_csp_frame_src_so_o_google.py` | Prende as diretivas da CSP, com `frame-src` exatamente `https://www.google.com` |
| Modificar | `deploy/htaccess.exemplo` | `frame-src https://www.google.com` |
| Criar | `backend/tests/seguranca/test_maps_embed_url_so_aceita_o_embed_do_google.py` | A regra do endereço |
| Modificar | `backend/app/schemas/gestao.py`, `app/services/definicoes.py`, `app/routers/gestao.py`, `app/schemas/publico.py`, `app/services/publico.py`, `app/models/definicoes.py` | A chave nova (o modelo muda só na docstring) |
| Modificar | `backend/tests/apoio_gestao.py`, `tests/apoio_publico.py`, `tests/gestao/test_definicoes.py`, `tests/gestao/test_openapi_conta.py`, `tests/publico/test_info.py`, `tests/modelos/test_admins_e_definicoes.py` | Contratos de oito campos e do `/info` |
| Regenerar | `frontend/src/lib/api/gerado/esquema.ts` | `npm run gerar-api` (nunca à mão) |
| Modificar | `frontend/src/lib/api/gestao-definicoes.ts` (+ `.test.ts`) | O corpo do `PUT` chave a chave, com as oito chaves |
| Modificar | `frontend/src/testes/visita-nos.ts`, `testes/cabecalho.ts`, `testes/gestao.ts`, `e2e/apoio/gestao-definicoes.ts` | Fixtures com a chave nova; `infoComMapa`, `MAPA_DE_TESTE` |
| Criar | `frontend/src/testes/mapa-do-backend.ts` | Listas copiadas por script do teste de segurança do backend |
| Modificar | `frontend/src/lib/ligacoes/contactos.ts` (+ teste) | `enderecoDoMapa`, `extrairEnderecoDoIframe` |
| Modificar | `frontend/src/pages/gestao/definicoes/{formulario,validar-campos,textos,DefinicoesGestao}.ts(x)` (+ testes) | O campo "Mapa no site" |
| Criar | `frontend/src/pages/publico/MapaAoTocar.tsx` (+ `.test.tsx`) | A caixa e o `<iframe>` |
| Modificar | `frontend/src/pages/publico/VisitaNos.tsx`, `textos-do-visita-nos.ts` (+ testes) | Onde a caixa entra |
| Criar | `frontend/e2e/mapa.spec.ts`, `frontend/e2e/capturas-p05.spec.ts` | Pedidos, CSP, teclado, axe; capturas |
| Modificar | `frontend/e2e/gestao-definicoes.spec.ts` | Colar o código de incorporação |
| Modificar | `frontend/src/orcamento-q02.test.ts` | Só se a regra do Q-02 o pedir |
| Criar | `docs/ecras/capturas/P-05/*.png` | Capturas copiadas à mão |

**Interfaces partilhadas** (definidas nas Tasks 6 e 8, usadas nas seguintes, e que não mudam depois):

```py
# backend/app/schemas/gestao.py
LIMITE_DO_ENDERECO_DO_MAPA = 1000
PADRAO_DO_MAPA_EMBUTIDO = re.compile(
    r"https://www\.google\.com/maps/embed\?pb=[^&#\s\x00-\x1f\x7f-\x9f]+"
)  # usa-se com fullmatch
def _mapa_embutido(valor: str) -> str: ...      # "" passa; fora da regra → ValueError
EnderecoDoMapaEmbutido = Annotated[
    str, StringConstraints(max_length=LIMITE_DO_ENDERECO_DO_MAPA), AfterValidator(_mapa_embutido)
]
# DefinicoesGestao.maps_embed_url: str             (vazio = "")
# PedidoDefinicoes.maps_embed_url: EnderecoDoMapaEmbutido   (obrigatório, como os outros sete)

# backend/app/schemas/publico.py
# RespostaInfo.maps_embed_url: str | None          ("" e só espaços → null, como os outros)

# backend/app/services/publico.py
CHAVE_MAPS_EMBED_URL = "maps_embed_url"            # entra em CHAVES_PUBLICAS_DE_DEFINICOES
```

```ts
// frontend/src/lib/ligacoes/contactos.ts
/** O `src` do mapa, tal e qual, ou `null`. A mesma regra do backend. */
export function enderecoDoMapa(url: string | null | undefined): string | null;
/** Se o texto colado começa por `<iframe` (sem distinguir maiúsculas), devolve o valor do
 *  `src="…"` (ou `'…'`), com `&amp;` → `&`; senão devolve o texto como veio. Não valida. */
export function extrairEnderecoDoIframe(texto: string): string;

// frontend/src/pages/publico/MapaAoTocar.tsx
export const TITULO_DO_MAPA = "Mapa com a localização do Bar da Tomazia";
export const SANDBOX_DO_MAPA =
  "allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox";
export function MapaAoTocar(props: { endereco: string }): ReactElement;

// frontend/src/testes/visita-nos.ts
export const MAPA_DE_TESTE =
  "https://www.google.com/maps/embed?pb=!1m2!1s0x0%3A0x0!2sbar-de-exemplo"; // falso, sem coordenadas reais
export function infoComMapa(): Info; // infoCompleta() + maps_embed_url: MAPA_DE_TESTE
```

---

### Task 1: ecrã e texto (ui-ux; o dominio-bar valida o texto)

**Ficheiros:** Criar `docs/ecras/P-05.md`.
**Interfaces:** Lê o desenho (8.2, 8.3), `docs/ecras/F3-06a.md`, `docs/ecras/F4-05a.md`, `docs/ecras/R-02.md` (3.8) e o código de `VisitaNos.tsx` e `DefinicoesGestao.tsx`. O `P-05.md` que produz é lido pelas Tasks 9, 10 e 14.

Ponto de partida do arquiteto, que a ui-ux confirma ou corrige:

| Bloco | Proposta |
| --- | --- |
| Onde | No par "Morada" (ou "Localização", sem morada) do cartão "Morada e contactos". A ordem é a morada em texto, depois a caixa, depois o "Abrir no Google Maps" |
| Caixa (antes do toque) | `<div>` com `aspect-[4/3] w-full rounded-cartao`, uma superfície que se distinga do papel do cartão (por exemplo, `border border-fio-interno` sobre o papel; a ui-ux escolhe o token) e o conteúdo centrado com `flex flex-col items-center justify-center gap-3 p-4 text-center` |
| Dentro da caixa | A nota em `text-nota text-texto-suave` e o `Botao variante="secundario"` "Mostrar o mapa" |
| `<iframe>` (depois do toque) | `aspect-[4/3] w-full rounded-cartao border-0`, no mesmo sítio e do mesmo tamanho, para nada saltar |
| Gestão | Um campo novo por baixo do "Link do Google Maps", no painel "Morada e contactos", com a etiqueta e a ajuda do desenho 8.2 |

- [ ] **Decidir se a morada se repete dentro da caixa** (pergunta 1 ao Tomás, no fim do plano). O desenho (8.3) põe "a morada, a nota e «Mostrar o mapa»" dentro da caixa. Mas a caixa fica *a seguir* à morada, que já está escrita por cima dela, e depois do toque a caixa desaparece. Proposta: a morada fica só em texto, por cima, e a caixa leva apenas a nota e o botão. Assim, o leitor de ecrã não lê a morada duas vezes e ela não some com o toque. Se o Tomás disser outra coisa, a ui-ux escreve-o aqui.
- [ ] Hierarquia: há dois secundários seguidos, "Mostrar o mapa" e "Abrir no Google Maps". A ui-ux confirma ou diz qual muda. Continua a não haver dourado na secção (o teste "nenhum elemento da secção é dourado" de `visita-nos.spec.ts` mantém-se).
- [ ] Contrastes, pela fórmula do R-01.md 7: a nota contra a superfície da caixa (≥ 4,5), a borda da caixa contra o papel (≥ 3, se a borda for o que a distingue) e o anel de foco do "Mostrar o mapa" e do `<iframe>` focado (≥ 3).
- [ ] O foco no `<iframe>` depois do toque: a ui-ux diz se o anel global (`:focus-visible`) chega ou se o `<iframe>` precisa de uma classe de anel. O critério Q-04 é que o foco seja visível.
- [ ] Larguras: a 360 px a caixa tem 4:3 sobre a largura da coluna, e o texto da nota não pode partir o botão. A 1024 px é a coluna de 640 px.
- [ ] **Texto** (secção "Texto", validada pelo dominio-bar, Q-05):
  - público: "Mostrar o mapa"; a nota "O mapa é do Google. Ao mostrá-lo, o Google recebe o teu endereço IP e pode guardar cookies."; o `title` "Mapa com a localização do Bar da Tomazia";
  - gestão: a etiqueta "Mapa no site (endereço de incorporação)" e a ajuda "No Google Maps, num computador: Partilhar › Incorporar um mapa › Copiar HTML. Podes colar o código todo.";
  - erros propostos: "Este não é o endereço de um mapa incorporado. No Google Maps, usa Partilhar › Incorporar um mapa." e "O endereço tem no máximo 1000 caracteres."; o 422 pelo `campo` reusa "Este endereço não é válido.";
  - a linha da ligação no Mais ("WiFi, horário, morada e contactos"): proposta, não muda.

  **Se o dominio-bar recusar algum texto, para-se aqui e pergunta-se ao Tomás.**
- [ ] Escrever a secção "O que a P-05 muda noutros documentos":
  - `F3-06a.md` secção 0, ponto 4 ("Nada de mapa embutido") passa a valer só até à P-05 (ADR 0026);
  - em `F4-05a.md`, os "sete campos" passam a oito.
- [ ] Critérios verificáveis, que as Tasks 10, 11 e 14 medem:
  - a altura da caixa e a do `<iframe>` são iguais (±1 px);
  - o `top` do "Abrir no Google Maps" não muda com o toque (±1 px);
  - não há scroll horizontal a 360 px com o texto aumentado.
- [ ] Registar "Confirmado pela ui-ux em <data>" e "Texto confirmado pelo dominio-bar em <data>".
- [ ] Commit:
```
docs(ecras): valores e texto da P-05

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

### Task 2: especificação (arquiteto)

**Ficheiros:** Modificar `docs/ESPECIFICACAO.md`.

- [ ] Linha 45, `definicoes`: acrescentar `maps_embed_url` (só `https://www.google.com/maps/embed?pb=…`; ADR 0026).
- [ ] Tabela da API:
  - `GET /info` passa a "Horário, morada, contactos, WiFi, mapa embutido";
  - `GET`, `PUT /gestao/definicoes` passa a "WiFi, horário, morada, redes, mapa embutido".
- [ ] Ecrãs da gestão, Mais › Definições: acrescentar "endereço do mapa no site" depois de "link do Google Maps".
- [ ] A linha 152, sobre o Visita-nos e o mapa ao toque, já está certa e não se mexe.
- [ ] Nota de conflito: a F4-07, num PR aberto, acrescenta uma linha à tabela da API mesmo a seguir à do `/gestao/eventos`, e muda a linha "Eventos" dos ecrãs da gestão. As duas ficam ao lado das que esta task muda, e resolvem-se no fim, mantendo as linhas das duas tarefas.
- [ ] Commit:
```
docs(especificacao): maps_embed_url nas definições e no /info

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

### Task 3: teste da CSP, a falhar (qa)

**Ficheiros:** Criar `backend/tests/seguranca/test_csp_frame_src_so_o_google.py`.
**Interfaces:** Importa `_ler_texto` e `_extrair_valor_csp` de `tests/test_htaccess_exemplo.py`. Se o import entre módulos de teste não for o costume do projeto, copia-os para `tests/apoio_htaccess.py` e importa daí nos dois sítios.

- [ ] Escrever:
```py
"""A CSP só abre molduras ao Google, e nada mais muda (P-05, ADR 0026)."""

DIRETIVAS_ESPERADAS: dict[str, tuple[str, ...]] = {
    "default-src": ("'none'",),
    "script-src": ("'self'",),
    "style-src": ("'self'",),
    "img-src": ("'self'", "data:"),
    "font-src": ("'self'",),
    "connect-src": ("'self'",),
    "frame-src": ("https://www.google.com",),
    "form-action": ("'self'",),
    "base-uri": ("'none'",),
    "frame-ancestors": ("'none'",),
    "object-src": ("'none'",),
}

def _diretivas() -> dict[str, tuple[str, ...]]:
    valor = _extrair_valor_csp(_ler_texto())
    partes = [p.split() for p in valor.split(";") if p.strip()]
    assert partes, "Não consegui ler nenhuma diretiva da CSP: não verifiquei nada."
    nomes = [p[0].lower() for p in partes]
    assert len(nomes) == len(set(nomes)), f"diretiva repetida na CSP: {nomes}"
    return {p[0].lower(): tuple(p[1:]) for p in partes}

def test_frame_src_e_exatamente_o_google() -> None:
    assert _diretivas().get("frame-src") == ("https://www.google.com",)

def test_nenhuma_outra_diretiva_mudou() -> None:
    assert _diretivas() == DIRETIVAS_ESPERADAS

@pytest.mark.parametrize("largo", ["https:", "*.google.com", "https://*.google.com", "maps.google.com", "*"])
def test_frame_src_nao_e_largo(largo: str) -> None:
    assert largo not in _diretivas().get("frame-src", ())
```
- [ ] Correr `cd backend && uv run pytest tests/seguranca/test_csp_frame_src_so_o_google.py -q`. Têm de falhar `test_frame_src_e_exatamente_o_google` e `test_nenhuma_outra_diretiva_mudou` (ainda não há `frame-src`), e de passar `test_frame_src_nao_e_largo`.
- [ ] Commit:
```
test(seguranca): a CSP abre molduras só ao Google

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

### Task 4: `frame-src` no `htaccess.exemplo` (infra)

**Ficheiros:** Modificar `deploy/htaccess.exemplo`, só a linha 97 e o comentário por cima dela.

- [ ] Acrescentar `; frame-src https://www.google.com` a seguir a `connect-src 'self'`.
- [ ] Juntar ao comentário das linhas 90 a 96 uma frase: "`frame-src` só para o mapa do Google, que carrega ao tocar (ADR 0026). O `.htaccess` real muda-se à mão **antes** do merge da P-05."
- [ ] Correr `cd backend && uv run pytest tests/test_htaccess_exemplo.py tests/seguranca/test_csp_frame_src_so_o_google.py tests/seguranca/test_htaccess_exemplo_extensao_dupla.py tests/seguranca/test_htaccess_recusa_ficheiros_escondidos.py tests/seguranca/test_htaccess_limita_o_corpo_da_api.py -q` → passa. O `test_csp_sem_asterisco_global` continua verde.
- [ ] Commit:
```
feat(deploy): frame-src só para o mapa do Google

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

### Task 5: testes do `maps_embed_url`, a falhar (qa)

**Ficheiros:** Criar `backend/tests/seguranca/test_maps_embed_url_so_aceita_o_embed_do_google.py`. Modificar `tests/apoio_gestao.py`, `tests/apoio_publico.py`, `tests/gestao/test_definicoes.py`, `tests/gestao/test_openapi_conta.py`, `tests/publico/test_info.py` e `tests/modelos/test_admins_e_definicoes.py`.

- [ ] `apoio_gestao.py`:
  - `CORPOS_VALIDOS[("PUT", "/gestao/definicoes")]` ganha `"maps_embed_url": "https://www.google.com/maps/embed?pb=!1m2!1s0x0%3A0x0!2sbar-de-exemplo"`;
  - `CAMPOS_DAS_DEFINICOES` ganha `"maps_embed_url"`.
  - A F4-07 também mexe neste ficheiro, noutros blocos. Resolve-se no fim.
- [ ] `apoio_publico.py`: `CHAVES_INFO` e `ESCALARES_DE_INFO` ganham `"maps_embed_url"`; `DEFINICOES_FALSAS` ganha o mesmo endereço falso. O `test_info.py` "tudo a null" ganha `"maps_embed_url": None`.
- [ ] `test_openapi_conta.py`: o conjunto `sete` passa a `oito`, com `maps_embed_url`. Junta-se um teste: `RespostaInfo` tem `maps_embed_url` em `required` e o tipo aceita `null`.
- [ ] `test_definicoes.py`, com a docstring a dizer oito:
  - `CAMPOS_DE_ENDERECO` **não** muda, porque o `maps_embed_url` tem regra própria;
  - "sem nada guardado" dá `maps_embed_url == ""`;
  - `PUT` com o endereço válido → 200, `GET` devolve-o igual, `GET /info` devolve-o igual;
  - `PUT` com `""` → 200 e `/info` dá `null`;
  - `PUT` sem `maps_embed_url` → 422 `dados_invalidos` com `campo="maps_embed_url"`, e nada muda;
  - 1000 caracteres → 200 (endereço válido com `pb` preenchido até 1000); 1001 → 422.
- [ ] O ficheiro de segurança, com uma docstring que explica a regra e a liga à CSP (só a origem que o `frame-src` abre):
```py
ACEITES = [
    "https://www.google.com/maps/embed?pb=!1m2!1s0x0%3A0x0!2sbar-de-exemplo",
    "https://www.google.com/maps/embed?pb=x",
]
RECUSADOS = [
    "http://www.google.com/maps/embed?pb=x",
    "HTTPS://www.google.com/maps/embed?pb=x",
    "https://WWW.GOOGLE.COM/maps/embed?pb=x",
    "https://www.google.com.evil.pt/maps/embed?pb=x",
    "https://evil.pt/www.google.com/maps/embed?pb=x",
    "https://evil.pt/?u=https://www.google.com/maps/embed?pb=x",
    "https://maps.google.com/maps/embed?pb=x",
    "https://google.com/maps/embed?pb=x",
    "https://utilizador@www.google.com/maps/embed?pb=x",
    "https://www.google.com@evil.pt/maps/embed?pb=x",
    "https://www.google.com:443/maps/embed?pb=x",
    "https://www.google.com/maps/embed/v1/place?pb=x",
    "https://www.google.com/maps?pb=x",
    "https://www.google.com/maps/embed?q=Estarreja",
    "https://www.google.com/maps/embed?pb=",
    "https://www.google.com/maps/embed?pb=x&output=embed",
    "https://www.google.com/maps/embed?pb=x#y",
    "https://www.google.com/maps/embed?pb=a b",
    "https://www.google.com/maps/embed?pb=a\tb",
    "https://www.google.com/maps/embed?pb=a b",
    " https://www.google.com/maps/embed?pb=x",
    "https://www.google.com/maps/embed?pb=x\n",
    "javascript:alert(1)",
    "data:text/html,<script>alert(1)</script>",
    '<iframe src="https://www.google.com/maps/embed?pb=x"></iframe>',
]
```
  - `test_recusado_e_422_e_nada_muda` (parametrizado): `exigir_erro(…, 422, "dados_invalidos", campo="maps_embed_url")` e `fotografia(motor)` igual a antes.
  - `test_o_valor_recusado_nunca_volta_na_resposta`, com `javascript:MARCADOR_DE_TESTE`.
  - `test_aceite_e_guardado_tal_e_qual` (parametrizado): é o controlo positivo, como o de `test_maps_url_e_instagram_so_aceitam_https.py`.
  - `test_vazio_e_aceite_e_o_info_da_null`.
  - `test_o_maps_url_nao_ganhou_a_regra_nova`: `maps_url` com `https://maps.app.goo.gl/exemplo` continua a dar 200 (as duas regras não se misturam).
- [ ] Correr `cd backend && uv run pytest tests/gestao/test_definicoes.py tests/gestao/test_openapi_conta.py tests/publico/test_info.py tests/seguranca/test_maps_embed_url_so_aceita_o_embed_do_google.py -q`. Têm de falhar os testes novos e os de contrato (o corpo de `CORPOS_VALIDOS` leva um campo que o backend ainda recusa, por isso o `PUT` válido dá 422). É de propósito, e mostra que os testes tocam o contrato.
- [ ] Commit:
```
test(definicoes): maps_embed_url só aceita o embed do Google

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

### Task 6: `maps_embed_url` no backend (backend)

**Ficheiros:** Modificar `backend/app/schemas/gestao.py`, `app/services/definicoes.py`, `app/routers/gestao.py`, `app/schemas/publico.py`, `app/services/publico.py` e `app/models/definicoes.py` (só a docstring).
**Interfaces:** as do bloco Python de "Interfaces partilhadas".

- [ ] `schemas/gestao.py`:
  - `_mapa_embutido`: `""` passa; se `PADRAO_DO_MAPA_EMBUTIDO.fullmatch(valor) is None`, dá `ValueError("o endereço tem de ser o de «Incorporar um mapa» do Google Maps")`;
  - `DefinicoesGestao` e `PedidoDefinicoes` ganham o campo a seguir a `maps_url`;
  - as docstrings dizem "oito".
  - A F4-07 muda duas linhas deste ficheiro, noutro bloco. Resolve-se no fim.
- [ ] `services/definicoes.py`: `CHAVES_DE_TEXTO` ganha `"maps_embed_url"`, e `obter_definicoes` lê-a com `""` por omissão. A docstring diz "oito".
- [ ] `routers/gestao.py`: as docstrings e a descrição do 422 dizem "oito", e acrescentam "o `maps_embed_url` só aceita `https://www.google.com/maps/embed?pb=…`".
- [ ] `schemas/publico.py`: `RespostaInfo.maps_embed_url: str | None`, com uma linha na docstring: "o frontend volta a validar antes de o pôr num `src`".
- [ ] `services/publico.py`: `CHAVE_MAPS_EMBED_URL` entra em `CHAVES_PUBLICAS_DE_DEFINICOES`, e `obter_info` usa `_texto_ou_nulo`. A docstring passa a dizer "oito chaves publicadas".
- [ ] `models/definicoes.py`: a docstring diz oito chaves.
- [ ] Correr os testes da Task 5 → passam. Depois, `uv run ruff check . && uv run ruff format --check . && uv run mypy app passenger_wsgi.py scripts && uv run pytest` → verde, com o `tests/seguranca` todo.
- [ ] `AMBIENTE=desenvolvimento uv run python -m app.openapi` produz o esquema com `maps_embed_url` em `PedidoDefinicoes`, `DefinicoesGestao` e `RespostaInfo`.
- [ ] Commit:
```
feat(definicoes): maps_embed_url no PUT /gestao/definicoes e no /info

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

### Task 7: tipos gerados e fixtures (frontend)

**Ficheiros:** Regenerar `frontend/src/lib/api/gerado/esquema.ts`. Modificar `src/lib/api/gestao-definicoes.ts` (+ `.test.ts`), `src/testes/visita-nos.ts`, `src/testes/cabecalho.ts`, `src/testes/gestao.ts`, `e2e/apoio/gestao-definicoes.ts` e todos os sítios onde o `npm run typecheck` acusar um `Info` ou um `DefinicoesGestao` sem a chave.

- [ ] `cd frontend && npm run gerar-api`. **Conflito com a F4-07:** ela também regenera este ficheiro. No fim, resolve-se voltando a correr `npm run gerar-api` sobre a junção, e nunca à mão (regra 9).
- [ ] `gestao-definicoes.test.ts`, primeiro, a falhar:
  - `SETE_CHAVES` passa a `OITO_CHAVES`, com `maps_embed_url`;
  - "o corpo tem EXATAMENTE as oito chaves";
  - `obterDefinicoes` recusa um corpo sem `maps_embed_url` string.
- [ ] `gestao-definicoes.ts`: `CAMPOS_DE_TEXTO` e o corpo do `PUT`, chave a chave, ganham `maps_embed_url`. As docstrings dizem "oito".
- [ ] Fixtures, sem mudar o comportamento de nenhum teste existente:
  - `infoVazia()`, `infoCompleta()` e `RESTO_DO_INFO` levam `maps_embed_url: null`;
  - `definicoesConfiguradas()` e `definicoesVazias()` levam `maps_embed_url: ""` (é o mesmo ficheiro da F4-07, noutro bloco);
  - em `testes/visita-nos.ts`, criar `MAPA_DE_TESTE` e `infoComMapa()`.
- [ ] Correr `npm run typecheck && npm run lint && npm test -- --run src/lib/api src/pages/gestao/definicoes src/pages/publico` → verde. O ecrã da gestão ainda não mostra o campo, mas o `PUT` já envia o `""` que veio do `GET`.
- [ ] Commit:
```
chore(api): tipos com maps_embed_url

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

### Task 8: `enderecoDoMapa` e `extrairEnderecoDoIframe` (o qa escreve os testes, o frontend implementa)

**Ficheiros:** Criar `frontend/src/testes/mapa-do-backend.ts`. Modificar `frontend/src/lib/ligacoes/contactos.ts` e o teste dele.
**Interfaces:** as de `contactos.ts` em "Interfaces partilhadas".

- [ ] `testes/mapa-do-backend.ts`: `MAPA_ACEITES_PELO_BACKEND` e `MAPA_RECUSADOS_PELO_BACKEND`, **copiadas por script** de `ACEITES` e `RECUSADOS` do ficheiro de segurança da Task 5, no molde de `testes/links-do-backend.ts`. Um teste lê o ficheiro Python e confere que o número de entradas é o mesmo. Se não conseguir ler o ficheiro, falha com a razão (regra 10).
- [ ] Testes de `enderecoDoMapa`, a falhar:
  - cada aceite devolve-se igual, byte a byte;
  - cada recusado dá `null`;
  - `null`, `undefined` e `""` dão `null`;
  - um valor com `﻿` dá `null`.
- [ ] Testes de `extrairEnderecoDoIframe`:
  - o `<iframe src="URL" width="600" …></iframe>` de "Incorporar um mapa" (com um `pb` falso) dá `URL`;
  - `<IFRAME SRC='URL'>` também;
  - `&amp;` passa a `&` (o resultado é depois recusado pela regra, como deve ser);
  - um texto que não começa por `<iframe` devolve-se igual, sem aparar (aparar é com o `completarTextos`);
  - `<iframe>` sem `src` devolve-se igual, e a validação recusa-o.
- [ ] Implementar: `const MAPA_EMBUTIDO = /^https:\/\/www\.google\.com\/maps\/embed\?pb=[^&#\s\x00-\x1f\x7f-\x9f]+$/;`. O comentário diz que a regra é a mesma de `backend/app/schemas/gestao.py` e que este é o guarda do `src`.
- [ ] `npm test -- --run src/lib/ligacoes src/pages/gestao/definicoes/validar-campos.test.ts` → verde.
- [ ] Commit:
```
feat(contactos): a regra do endereço do mapa embutido

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

### Task 9: o campo "Mapa no site" na gestão (o qa escreve os testes, o frontend implementa)

**Ficheiros:** Modificar `frontend/src/pages/gestao/definicoes/formulario.ts`, `validar-campos.ts`, `textos.ts` e `DefinicoesGestao.tsx`, e os testes `formulario.test.ts`, `validar-campos.test.ts`, `textos.test.ts`, `DefinicoesGestao.test.tsx` e `DefinicoesGestao.guardar.test.tsx`.

- [ ] Testes primeiro, a falhar:
  - `formulario.test.ts`:
    - `formularioDaApi` traz `maps_embed_url`;
    - `completarTextos` apara e extrai o `src` de um `<iframe …>` colado, e **não** aplica o `normalizarLink`: `www.google.com/maps/embed?pb=x` fica sem `https://` à frente e é recusado;
    - `corpoDoPut` tem as oito chaves.
  - `validar-campos.test.ts`, com `validarMapaEmbutido(valor)`:
    - `""` dá `undefined`;
    - cada `MAPA_RECUSADOS_PELO_BACKEND` dá `TEXTOS.erroMapa`, menos os que passam de 1000 pontos de código, que dão `TEXTOS.erroMapaLongo`;
    - cada `MAPA_ACEITES_PELO_BACKEND` dá `undefined`;
    - conta pontos de código, não `.length`.
  - `textos.test.ts`: as chaves novas existem (`etiquetaMapa`, `ajudaMapa`, `erroMapa`, `erroMapaLongo`), `ERRO_422_POR_CAMPO.maps_embed_url` existe, e `erroMapa` é diferente de `erroLinkEsquema`.
  - `DefinicoesGestao.test.tsx`:
    - o campo "Mapa no site (endereço de incorporação)" está por baixo do "Link do Google Maps" e tem a ajuda ligada por `aria-describedby`;
    - `eInstalacaoNova` só é verdade com `maps_embed_url === ""`.
  - `DefinicoesGestao.guardar.test.tsx`:
    - colar `<iframe src="MAPA_DE_TESTE" …></iframe>` e guardar → o `PUT` leva `maps_embed_url: MAPA_DE_TESTE`, e o campo passa a mostrar só o endereço;
    - um endereço recusado → erro junto do campo, foco nele e nenhum `PUT`;
    - 422 com `campo: "maps_embed_url"` → `ERRO_422_POR_CAMPO.maps_embed_url` junto do campo;
    - o primeiro erro, pela ordem, vem depois do `maps_url`.
- [ ] Implementar:
  - `CampoDeTexto`, `IDS_DOS_CAMPOS` (`maps_embed_url: "campo-mapa-no-site"`) e `primeiroIdComErro`: `[..., "maps_url", "maps_embed_url"]`;
  - `completarTextos`: `maps_embed_url: extrairEnderecoDoIframe(f.maps_embed_url.trim())`;
  - `validarMapaEmbutido` em `validar-campos.ts`, que usa `enderecoDoMapa` (uma só regra) e o limite de 1000;
  - os textos, com a redação que o dominio-bar validou na Task 1;
  - o campo, com `inputMode: "url"`, `autoCapitalize: "none"` e `spellCheck: false`.
- [ ] `npm test -- --run src/pages/gestao/definicoes src/lib/api` → verde.
- [ ] Commit:
```
feat(gestao): endereço do mapa no site nas Definições

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

### Task 10: a caixa e o `<iframe>` no Visita-nos (o qa escreve os testes, o frontend implementa)

**Ficheiros:** Criar `frontend/src/pages/publico/MapaAoTocar.tsx` e `MapaAoTocar.test.tsx`. Modificar `VisitaNos.tsx`, `VisitaNos.test.tsx`, `textos-do-visita-nos.ts` e o teste dele.

- [ ] `MapaAoTocar.test.tsx` (desenho 8.4), a falhar:
  1. Sem toque, `container.querySelector("iframe")` é `null`. A nota e o botão "Mostrar o mapa" estão lá, e não há nenhum `<link>` nem `<img>` com `google` no DOM.
  2. Depois de `userEvent.click("Mostrar o mapa")` aparece um só `<iframe>` com:
     - `getAttribute("src") === MAPA_DE_TESTE`;
     - `title === TITULO_DO_MAPA`;
     - `getAttribute("referrerpolicy") === "no-referrer"`;
     - `getAttribute("sandbox") === SANDBOX_DO_MAPA`, que não contém `allow-top-navigation`;
     - sem os atributos `loading`, `style` e `allow`.
  3. Depois do toque, o botão já não está no DOM e `document.activeElement` é o `<iframe>`.
  4. Mostrar não escreve nada: `vi.spyOn(Storage.prototype, "setItem")` não é chamado, e `document.cookie` fica igual.
  5. Montar de novo (um `unmount` e outro `render`) volta a mostrar a caixa, porque a escolha não fica guardada.
  6. A caixa e o `<iframe>` têm a classe `aspect-[4/3]`, e nenhum dos dois tem `style`.
- [ ] `VisitaNos.test.tsx`, com os casos novos ligados à tabela do desenho 8.3:
  - morada e mapa → a morada em texto, a caixa e o "Abrir no Google Maps", por esta ordem no DOM;
  - sem morada e com mapa → o par chama-se "Localização" e tem a caixa;
  - com morada e sem mapa → como hoje, sem caixa;
  - sem morada nem mapa, mas com telefone → como hoje;
  - `maps_embed_url` fora da regra (`https://evil.example.test/maps/embed?pb=x`) → sem caixa e sem frase de erro;
  - a carregar e falhou → sem caixa;
  - só o mapa (tudo o resto `null`) → a secção existe, porque `temContactos` conta o mapa;
  - o "Abrir no Google Maps" existe antes e depois do toque.
  - Os testes atuais do `VisitaNos` passam sem mudar, porque `infoCompleta()` tem `maps_embed_url: null`.
- [ ] `textos-do-visita-nos.ts`: `mostrarOMapa`, `notaDoMapa` e `tituloDoMapa`, com a redação da Task 1. O teste dos textos acompanha.
- [ ] Implementar `MapaAoTocar`:
  - `useState(false)`;
  - um `ref` no `<iframe>` e `useEffect(() => { if (mostrado) ref.current?.focus(); }, [mostrado])`;
  - as classes do `P-05.md`;
  - o `title` do `<iframe>` vem de `TEXTOS.tituloDoMapa`, e o `TITULO_DO_MAPA` exportado é a mesma constante.
- [ ] Em `VisitaNos.tsx`:
  - `Contactos` ganha `mapa: string | null = enderecoDoMapa(info.maps_embed_url)`;
  - o par aparece com `morada !== null || maps !== null || mapa !== null`;
  - o `MapaAoTocar` fica entre a morada e o "Abrir no Google Maps", com `mt-3` quando há morada.
- [ ] Na docstring do `VisitaNos`, a frase "Não pede nada à rede" passa a "Não pede nada à rede antes do toque no mapa".
- [ ] `npm test -- --run src/pages/publico` → verde. Depois, `npm run lint && npm run typecheck`.
- [ ] Commit:
```
feat(publico): mapa do Google que só carrega ao tocar

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

### Task 11: e2e (qa)

**Ficheiros:** Criar `frontend/e2e/mapa.spec.ts`. Modificar `frontend/e2e/gestao-definicoes.spec.ts`.
**Interfaces:**
- `fingirInfoFixo(page, infoComMapa())`, `fingirEmentaFixa`, `fingirAGaleria(SETE_FOTOS)`, `abrirComVisitaNos`, `focarPorTeclado` e a função de axe do `visita-nos.spec.ts`;
- `contarOGoogle(page)`: faz `page.route("https://www.google.com/**", …)`, responde `200 text/html` com `<!doctype html><title>mapa falso</title><p>mapa falso</p>` e devolve `{ pedidos: () => number }`.

- [ ] Com o servidor de desenvolvimento, a 390×844:
  1. "Zero pedidos ao Google antes do toque". Abrir `/` com `infoComMapa()`, esperar o "Mostrar o mapa" visível e o `networkidle`, e deslizar até ao Visita-nos. Os pedidos são 0 e há 0 `iframe`. Depois do clique: 1 pedido, um `iframe` cujo `contentFrame()` tem o texto "mapa falso" (é o controlo positivo: a interceção funcionou), e o foco está no `iframe`.
  2. "Nada salta". Medir o `boundingBox` da caixa e o do "Abrir no Google Maps", tocar, e medir o do `iframe` e o do "Abrir". As alturas são iguais (±1) e o `y` do "Abrir" também (±1). Guarda: a altura da caixa tem de ser > 100.
  3. "Tab". Focar o último elemento antes do par com `focarPorTeclado`, e depois: Tab vai para "Mostrar o mapa", Tab para o "Abrir no Google Maps", Shift+Tab volta. Depois do toque, o foco está no `iframe` e o "Abrir" continua focável.
  4. "Q-04". O "Mostrar o mapa", focado por teclado, tem ≥ 44×44 e um anel com contraste ≥ 3 contra a caixa. O `iframe` focado tem anel visível, conforme o critério do `P-05.md`.
  5. "Q-03". O axe não encontra violações `serious` nem `critical` em `/` antes e depois do toque. O axe não entra no `iframe` falso, e assim deve ser.
  6. "Sem mapa, como hoje". Com `infoCompleta()`, há 0 "Mostrar o mapa" e 0 pedidos ao Google, e o teste de Tab que já existe no `visita-nos.spec.ts` continua verde sem mudar.
  7. "Recarregar volta a pedir o toque". Tocar e fazer `page.reload()`: 0 `iframe` e a contagem de pedidos não sobe.
  8. "Ir ao menu e voltar mantém o mapa". Tocar, "Ver o menu", "Voltar": o `iframe` continua lá. Fica escrito como comportamento aceite na Restrição global "Antes do toque".
- [ ] Com o pacote de produção e a CSP de produção (porta 8076, `aplicarACsp` como no `csp-producao.spec.ts`):
  9. "Sob a CSP de produção, o mapa carrega ao tocar e mais nada".
     - O cabeçalho da CSP chegou com o documento, e é igual ao do `htaccess.exemplo`.
     - Antes do toque, 0 pedidos ao Google e 0 violações.
     - **Controlo positivo:** o `page.evaluate` injeta um `<iframe src="https://evil.example.test/">`, intercetado com uma página falsa. Tem de aparecer uma violação de `frame-src` na consola e 0 pedidos a essa origem. Sem isto, "sem violações" e "a CSP não foi aplicada" dariam o mesmo verde. Depois retira-se o `<iframe>` e limpam-se as violações.
     - Depois do toque, 1 pedido ao Google, o `contentFrame()` com "mapa falso" e 0 violações.
- [ ] `gestao-definicoes.spec.ts`: colar no campo novo o código `<iframe src="MAPA_DE_TESTE" width="600" height="450" style="border:0;" allowfullscreen="" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe>` e guardar. O `PUT` intercetado leva só o endereço. O código traz `style=` como texto dentro de um valor de campo, por isso não é uma violação. O guarda diz isso no comentário.
- [ ] Correr `cd frontend && npx playwright test e2e/mapa.spec.ts e2e/visita-nos.spec.ts e2e/csp-producao.spec.ts e2e/gestao-definicoes.spec.ts` → passa. **Se o 1 ou o 9 passarem antes de a Task 10 estar feita, estão a medir mal**, e corrigem-se antes de seguir.
- [ ] Commit:
```
test(e2e): o mapa só pede ao Google depois do toque

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

### Task 12: Q-02 (frontend)

**Ficheiros:** Modificar `frontend/src/orcamento-q02.test.ts`, só se a regra o pedir.

- [ ] Correr `cd frontend && VITE_URL_PUBLICA=https://new.bardatomazia.pt npm run build && npm run size` e `npm test -- --run src/orcamento-q02.test.ts`. Copiar a medida para a descrição do PR, com a de antes, que se mede na `main`.
- [ ] Aplicar a regra das Restrições globais. Se o tecto subir para 90 000, acrescentar ao comentário de `TECTO_DO_PACOTE_PUBLICO` um parágrafo `**90 000 bytes (P-05, ADR 0026).**` com:
  - a medida antes e depois;
  - o que entrou: `MapaAoTocar`, `enderecoDoMapa` e três textos;
  - "Decisão do Tomás de 2026-11-30: o tecto sobe quando um PR o ultrapassa".
- [ ] Confirmar no `dist/` que o `extrairEnderecoDoIframe` e os textos da gestão **não** estão no pacote de entrada, só no da gestão. Faz-se com um `grep -c "Incorporar um mapa"` nos `.js` de entrada, a dar 0. O estado de saída lê-se à mão (regra 10): 1 é o esperado, e 2 falha.
- [ ] Commit, só se houve mudança:
```
test(orcamento): tecto do Q-02 com a medida da P-05

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

### Task 13: `/verificar` completo (qa)

**Ficheiros:** nenhum ficheiro novo. O que falhar corrige-se na task de que é.

- [ ] Correr `/verificar` com tudo: no backend, ruff, mypy e pytest; no frontend, lint, typecheck, vitest, build, size e Playwright inteiro.
- [ ] Confirmar à mão, lendo o estado de saída de cada um (regra 10: 1 é "não encontrei", 2 é "não consegui procurar"):
  - `grep -rn "preconnect\|dns-prefetch" frontend/index.html frontend/src` → estado 1;
  - `grep -rn "loading=\"lazy\"" frontend/src/pages/publico/MapaAoTocar.tsx` → estado 1;
  - `grep -rn "allow-top-navigation" frontend/src --include=*.tsx`, com `--include` entre aspas no zsh → só aparece nos testes que provam a ausência;
  - `grep -n "frame-src" deploy/htaccess.exemplo` → exatamente uma linha.
- [ ] Commit, só se houve correções:
```
fix(publico): correções do /verificar da P-05

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

### Task 14: capturas 390×844 e 1024 (o frontend gera, a ui-ux revê)

**Ficheiros:** Criar `frontend/e2e/capturas-p05.spec.ts` e `docs/ecras/capturas/P-05/*.png`.
**Interfaces:** O molde é o do `capturas-p01.spec.ts`: locale `pt-PT`, o relógio preso, `guardar("P-05-<nome>", …)`, e sempre `contarOGoogle(page)`, para o `iframe` mostrar a página falsa e nunca o Google.

- [ ] 390×844:
  - `P-05-390-visita-nos-antes` (o cartão dos contactos com a caixa);
  - `P-05-390-visita-nos-depois` (o `iframe` com a página falsa, que mostra só o lugar e o tamanho; o mapa real vê-se na Task 15);
  - `P-05-390-mostrar-foco` (com `capturarComAnel`);
  - `P-05-390-so-mapa` (sem morada, "Localização");
  - `P-05-390-gestao-campo` (as Definições com o campo e a ajuda);
  - `P-05-390-gestao-erro` (o erro do endereço).
- [ ] 360: `P-05-360-visita-nos-antes`.
- [ ] 1024×768: `P-05-1024-visita-nos-antes` e `P-05-1024-visita-nos-depois`.
- [ ] Correr `npx playwright test e2e/capturas-p05.spec.ts`. Copiar à mão as 9 para `docs/ecras/capturas/P-05/`, sem o prefixo, e confirmar que são 9 e que nenhuma tem 0 bytes.
- [ ] A ui-ux revê contra o `P-05.md` e dá APROVADO ou a lista de correções. O dominio-bar revê o texto (Q-05).
- [ ] Commit:
```
docs(ecras): capturas do mapa ao tocar

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

### Task 15: à mão, pelo Tomás (nenhum agente)

O desenho, secção 11, ponto 2, e o ADR 0026, ponto 4.

- [ ] **Antes do merge:** acrescentar `frame-src https://www.google.com` à linha da CSP do `.htaccess` real, igual à do `htaccess.exemplo`.
- [ ] **Antes do merge, recomendado (pergunta 2):** com o `npm run dev` e a API local, colar nas Definições de desenvolvimento o endereço de incorporação real da ficha do bar, tocar em "Mostrar o mapa" e confirmar que o mapa aparece com `referrerPolicy="no-referrer"` e com o `sandbox`.
  - Se o Google recusar sem `Referer`, muda-se para `strict-origin`.
  - Se o `sandbox` partir alguma coisa, larga-se só o que for preciso.

  O PR regista o que se viu, e o teste da Task 10 muda com isso. No `new.<domínio>` repete-se depois do deploy.
- [ ] **Depois do merge:** colar o endereço em Mais › Definições, em produção, ou pedir ao dono que o faça.
- [ ] **P-03:** a política de privacidade fala do mapa do Google. Fica registado aqui, mas é a P-03 que o faz.

---

**Ordem:**
- A Task 1 vem primeiro; sem o texto validado, as Tasks 9 e 10 não fecham. A 2 pode correr em paralelo com qualquer outra.
- A 3 vem antes da 4.
- A 5 vem antes da 6, e a 6 antes da 7: **o backend vem antes do frontend**, porque o contrato é novo.
- A 8 vem antes da 9 e da 10. A 9 e a 10 não dependem uma da outra.
- A 11 depende da 4 e da 10 (e da 9, na parte da gestão).
- Depois, por esta ordem: 12, 13, 14. A 15 é do Tomás, antes do merge.

**Conflitos com a F4-07**, um PR aberto e ainda sem merge. Resolvem-se no fim, depois de ela entrar na `main`:
- `frontend/src/lib/api/gerado/esquema.ts`: volta-se a correr `npm run gerar-api` sobre a junção, nunca à mão;
- `backend/app/schemas/gestao.py`, `backend/app/routers/gestao.py`, `backend/tests/apoio_gestao.py` e `frontend/src/testes/gestao.ts`: blocos diferentes, espera-se uma junção automática ou trivial;
- `docs/ESPECIFICACAO.md`: as linhas vizinhas da tabela da API e dos ecrãs da gestão ficam com as duas.

Esta tarefa não toca em `backend/app/main.py`, `limite_do_corpo.py`, na gestão dos eventos nem em `e2e/apoio/gestao-eventos.ts`.

**Não tocar:** o que está em "Não tocar" nas Restrições globais. Se a implementação contradisser a `ESPECIFICACAO.md` acertada na Task 2 ou o ADR 0026, para-se e pergunta-se ao Tomás. A especificação não muda para bater com o código.

## Perguntas ao Tomás que mudam o que se constrói

1. **A morada repete-se dentro da caixa?** O desenho, em 8.3, põe a morada dentro da caixa, mas a caixa fica por baixo da morada já escrita e desaparece com o toque. **Recomendação:** não se repete. A caixa leva só a nota e "Mostrar o mapa", e a morada fica em texto, por cima, antes e depois do toque.
2. **Experimentas o endereço real antes do merge?** O `referrerPolicy="no-referrer"` e o `sandbox` só se provam com o Google a sério, e nenhum agente fala com ele. Se o problema só aparecer no `new.<domínio>`, a correção já precisa de outro PR. **Recomendação:** experimentar no teu browser, com o servidor de desenvolvimento, antes do merge (Task 15), e o PR regista o resultado.
