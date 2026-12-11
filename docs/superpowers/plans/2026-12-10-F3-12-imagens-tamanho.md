# F3-12 Imagens no tamanho em que se mostram — plano

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Cada foto aprovada e cada cartaz ganham versões a 480, 640 e 960 px de largura. O cartaz e a galeria do público pedem a versão certa com `srcset`/`sizes`, e o Q-01 volta a bloquear o merge se a mediana do LCP ficar ≤ 2500 ms.

**Architecture:** As versões são ficheiros com nome derivado do original (`<nome sem .webp>-<largura>.webp`), na mesma pasta que ele, sem colunas nem migração. O backend cria-as, move-as e apaga-as junto com o original, num módulo novo de disco. Um script cria as que faltam no servidor. O frontend deriva o `srcset` do nome do ficheiro e, se uma versão falhar, volta ao original.

**Tech Stack:** FastAPI, Pillow, pytest; React, TS, Vitest, Playwright; Lighthouse CI.

**Spec:** `docs/superpowers/specs/2026-12-10-F3-12-imagens-tamanho-design.md` (aprovado pelo Tomás a 2026-12-10)

## Global Constraints

- Larguras das versões: **480, 640, 960** px. Uma versão nunca amplia: se o original for mais estreito, fica com a largura dele.
- Nome: `<nome sem .webp>-<largura>.webp`, na mesma pasta que o original. Só há versões de nomes do padrão da app: `^[0-9a-f]{32}\.webp$` (fotos) e `^cartaz-[0-9a-f]{32}\.webp$` (cartazes), sempre com `fullmatch`.
- As versões saem em WebP com `QUALIDADE_WEBP` (82) e sem metadados nenhuns (EXIF, XMP, ICC). Os píxeis vão por `Image.frombytes`, como no `recodificar`.
- S-03: uma versão de uma foto pendente ou rejeitada nunca está em `MEDIA_DIR`. Uma versão nunca fica em disco depois de o original ser eliminado.
- A falta de uma versão nunca é um erro para o público: o frontend volta ao original.
- **Regra 10 do CLAUDE.md:** `FileNotFoundError` («já não estava») e qualquer outro `OSError` («não consegui») nunca dão o mesmo resultado. O primeiro é silêncio, o segundo é `registo.error` com o nome e o erro.
- Nada muda no contrato da API. `frontend/src/lib/api/` nunca se edita à mão.
- Sem dependências novas e sem migrações.
- Texto visível em pt-PT. Comentários e docstrings em português, na densidade do código à volta.
- Commits em Conventional Commits, em português, a terminar com `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Cada falha de segurança fechada ganha um teste em `backend/tests/seguranca/`.

## Review Focus

1. **A aprovação falha depois de as versões estarem escritas:** nenhuma versão pode ficar em `MEDIA_DIR`. Teste na Task 2: `test_versoes_de_pendente_nunca_ficam_em_media.py`.
2. **Um ficheiro em `MEDIA_DIR` que não é WebP, ou que é uma ligação simbólica, com nome do padrão:** o script não o segue e não o descodifica. Conta-o como falha e continua. Teste na Task 4.
3. **Uma versão em 404 antes de o script correr:** o cartaz e a foto continuam visíveis, a partir do original. e2e na Task 5.
4. **Um cartaz partilhado por «Duplicar»:** apagar o órfão do evento A não pode apagar as versões que o evento B ainda usa. Teste na Task 3.
5. **Uma imagem mais estreita do que 480 px:** as três versões existem e nenhuma é ampliada. Teste na Task 1.

---

### Task 1: as versões em memória (`app/services/imagens.py`)

**Files:**
- Modify: `backend/app/services/imagens.py`, com um parágrafo **F3-12 (ADR 0030)** no docstring do módulo
- Test: `backend/tests/fotos/test_versoes.py`
- Test: `backend/tests/seguranca/test_versoes_sem_metadados.py`

**Interfaces:**
- Produces:
  - `LARGURAS_DAS_VERSOES: tuple[int, ...] = (480, 640, 960)`
  - `PADRAO_NOME_COM_VERSOES = re.compile(r"(?:cartaz-)?[0-9a-f]{32}\.webp")`, sempre usado com `fullmatch`
  - `nomes_das_versoes(nome: str) -> dict[int, str]`: largura → nome; `{}` se o nome não bater com o padrão
  - `gerar_versoes(webp: bytes) -> dict[int, bytes]`: largura → bytes. Levanta `ImagemInvalida` se a entrada não for WEBP, se algum lado passar de `LADO_MAIOR_MAXIMO` ou se estiver truncada.

- [ ] **Step 1: Write the failing tests**

`test_versoes.py`, com a entrada a vir sempre de `recodificar` sobre uma imagem de ruído:

- `test_nomes_das_versoes_de_uma_foto`: `nomes_das_versoes("ab…(32 hex).webp") == {480: "<hex>-480.webp", 640: "<hex>-640.webp", 960: "<hex>-960.webp"}`
- `test_nomes_das_versoes_de_um_cartaz`: o mesmo com o prefixo `cartaz-`.
- `test_nomes_fora_do_padrao_nao_tem_versoes`: `{}` para `"fados.jpg"`, `"CARTAZ-….webp"`, `"<hex>.webp\n"`, `"<hex>-480.webp"` e `"../<hex>.webp"`.
- `test_gerar_versoes_tem_as_tres_larguras`: com um original de 1600×1200, devolve as chaves `{480, 640, 960}`. Cada uma abre como `WEBP` com `size[0] == chave`, e a altura mantém a proporção (±1 px).
- `test_versao_nunca_amplia`: com um original de 300×400, as três versões têm `size == (300, 400)`.
- `test_gerar_versoes_recusa_o_que_nao_e_webp`: um PNG válido levanta `ImagemInvalida`, e `b"lixo"` também.
- `test_gerar_versoes_recusa_acima_do_lado_maximo`: um WebP de 2001×10 levanta `ImagemInvalida`.

`tests/seguranca/test_versoes_sem_metadados.py`: um WebP com EXIF, XMP e `icc_profile`, gravado à mão com o Pillow. Em cada versão, `Image.open(...).info` não tem nenhuma das chaves `exif`, `xmp` nem `icc_profile`.

- [ ] **Step 2: Run them and see them fail**

Run (em `backend/`): `uv run pytest tests/fotos/test_versoes.py tests/seguranca/test_versoes_sem_metadados.py -q`
Expected: FAIL com `AttributeError`/`ImportError` (as funções não existem).

- [ ] **Step 3: Implement**

`gerar_versoes`:
- abre com `Image.open` e verifica `format == "WEBP"` e os dois lados ≤ `LADO_MAIOR_MAXIMO` antes do `load()`;
- `OSError` e `UnidentifiedImageError` dão `ImagemInvalida`;
- para cada largura, a largura real é `min(largura, original)` e a altura é proporcional;
- reduz com `resize(..., Image.Resampling.LANCZOS)`;
- reconstrói os píxeis com `frombytes` sobre `convert("RGB")` e grava com `QUALIDADE_WEBP`.

Nunca escreve em disco.

- [ ] **Step 4: Run them and see them pass**, mais `uv run pytest tests/fotos tests/seguranca -q`, `uv run ruff check . && uv run ruff format --check .` e `uv run mypy app passenger_wsgi.py scripts`.

- [ ] **Step 5: Commit**: `feat(imagens): versões a 480, 640 e 960 px`

### Task 2: versões no ciclo de vida das fotos

**Files:**
- Create: `backend/app/services/versoes.py`, para as operações em disco
- Modify: `backend/app/services/fotos.py` (`_escrever_em_pendentes`/`registar_envio`, `aprovar`, `rejeitar`, `eliminar_aprovada`) e o docstring «A ordem de escrita»
- Test: `backend/tests/fotos/test_versoes_das_fotos.py`
- Test: `backend/tests/seguranca/test_versoes_de_pendente_nunca_ficam_em_media.py`

**Interfaces:**
- Consumes: `imagens.gerar_versoes` e `imagens.nomes_das_versoes` (Task 1)
- Produces, em `app/services/versoes.py`:
  - `escrever_versoes(pasta: Path, nome: str, webp: bytes) -> None`: grava cada versão de forma atómica (`.tmp-<uuid>` + `os.replace`, como em `_escrever_em_pendentes`). **Nunca levanta**: um `ImagemInvalida` ou um `OSError` vão para `registo.error` e as versões que ficaram a meio são apagadas.
  - `mover_versoes(origem: Path, destino: Path, nome: str) -> None`: `os.replace` de cada versão. Nunca levanta; `FileNotFoundError` é silêncio e qualquer outro `OSError` é `registo.error`.
  - `apagar_versoes(pasta: Path, nome: str) -> list[OSError]`: `unlink` de cada versão. Ignora `FileNotFoundError` e devolve os outros erros, para quem chama decidir.

- [ ] **Step 1: Write the failing tests**

`test_versoes_das_fotos.py` usa os helpers de `tests/apoio_fotos.py` e as fixtures de `tests/fotos/conftest.py`:
- `test_envio_grava_as_versoes_em_pendentes`: depois de um `POST /fotos` válido, existem as três versões em `pendentes_dir` e nenhuma em `media_dir`.
- `test_aprovar_move_as_versoes_para_media`: depois de aprovar, as três estão em `media_dir` e nenhuma em `pendentes_dir`.
- `test_aprovar_sem_versoes_continua_a_aprovar`: com as versões apagadas à mão antes, aprovar dá 200 e a foto fica `aprovada`.
- `test_rejeitar_apaga_as_versoes`: nenhuma versão fica em pasta nenhuma.
- `test_eliminar_aprovada_apaga_as_versoes`: nenhuma versão fica em `media_dir`.
- `test_eliminar_aprovada_com_versao_que_nao_se_apaga_falha_e_mantem_a_linha`: `Path.unlink` falha com `PermissionError` só para um nome `-480.webp`. A resposta é `500 foto_nao_eliminada`, a linha continua e o original continua em `media_dir`.
- `test_envio_com_versoes_que_falham_continua_a_aceitar`: `imagens.gerar_versoes` (no módulo `imagens`, que o `versoes` importa como módulo) faz monkeypatch para levantar `ImagemInvalida`. O envio dá o sucesso de sempre, fica um `registo.error` (`caplog`) e não há versão nenhuma em disco.

`test_versoes_de_pendente_nunca_ficam_em_media.py` (S-03):
- **(a)** o `UPDATE` do `aprovar` rebenta, com o mesmo truque de `test_aprovar_nao_engole_erros_de_ficheiro.py`: nenhuma versão em `media_dir`, e as três continuam em `pendentes_dir`;
- **(b)** a aprovação perde a corrida (409): o mesmo resultado;
- **(c)** o `commit` rebenta: o mesmo resultado.

- [ ] **Step 2: Run them and see them fail**: `uv run pytest tests/fotos/test_versoes_das_fotos.py tests/seguranca/test_versoes_de_pendente_nunca_ficam_em_media.py -q`

- [ ] **Step 3: Implement**

| Operação | O que muda |
|---|---|
| Envio | `escrever_versoes` em `pendentes_dir` logo a seguir ao original. Se o `INSERT` falhar, o `except` que já apaga o original apaga também as versões, com `apagar_versoes`. |
| `aprovar` | `mover_versoes(pendentes_dir, media_dir, nome)` **só depois** do `commit` com sucesso, nunca antes. |
| `rejeitar` | `apagar_versoes` nas duas pastas, no sítio onde já se apaga o original. |
| `eliminar_aprovada` | `apagar_versoes(media_dir, nome)` **antes** do `unlink` do original e com a transação aberta. Se devolver erros: `rollback`, `registo.error` e `500 foto_nao_eliminada`, igual ao `OSError` do original. |

Atualizar o docstring «A ordem de escrita» com estas regras.

- [ ] **Step 4: Run them and see them pass**, mais `uv run pytest -q` (a bateria inteira), o ruff e o mypy.

- [ ] **Step 5: Commit**: `feat(fotos): versões pequenas acompanham a foto da fila à galeria`

### Task 3: versões do cartaz e do seeder

**Files:**
- Modify: `backend/app/services/cartazes.py` (`guardar_cartaz`, `apagar_se_orfao` e o docstring)
- Modify: `backend/tests/semear_dados_falsos.py` (`_escrever_imagem`)
- Test: `backend/tests/gestao/test_cartaz_versoes.py`
- Test: `backend/tests/seguranca/test_cartaz_versoes_so_apaga_o_que_e_dele.py`
- Modify: `backend/tests/test_semear_dados_falsos.py`

**Interfaces:**
- Consumes: `versoes.escrever_versoes` e `versoes.apagar_versoes` (Task 2); `imagens.nomes_das_versoes` (Task 1)

- [ ] **Step 1: Write the failing tests**

`test_cartaz_versoes.py`:
- `test_guardar_cartaz_grava_as_versoes`: depois do `PUT …/cartaz`, as três versões do nome novo estão em `media_dir`.
- `test_trocar_o_cartaz_apaga_as_versoes_do_antigo`
- `test_retirar_o_cartaz_apaga_as_versoes`
- `test_eliminar_o_evento_apaga_as_versoes`
- `test_cartaz_partilhado_mantem_as_versoes`: «Duplicar» e depois trocar o cartaz do original. As versões do nome partilhado ficam, porque o outro evento ainda o usa.
- `test_cartaz_que_falha_no_update_nao_deixa_versoes`: o 409 de `_mudar_imagem` (o mesmo cenário de `test_cartaz.py`). Nem o ficheiro novo nem as versões dele ficam em disco.

`test_cartaz_versoes_so_apaga_o_que_e_dele.py`: com uma versão do órfão substituída por uma ligação simbólica para um ficheiro fora de `media_dir`, `apagar_se_orfao` não apaga o alvo da ligação. Em vez de `apagar_versoes`, há uma guarda `os.lstat` + `S_ISREG` por versão, como a que já existe para o original.

`test_semear_dados_falsos.py`: depois de semear, cada imagem semeada tem as três versões em `media_dir`.

- [ ] **Step 2: Run them and see them fail**

- [ ] **Step 3: Implement**

| Onde | O que muda |
|---|---|
| `guardar_cartaz` | `escrever_versoes(media_dir, novo.name, recodificada)` a seguir a `_escrever_em_media`. No `except BaseException` que já apaga o novo, apaga também as versões. |
| `apagar_se_orfao` | Depois de decidir que o nome é órfão, apaga cada versão com a mesma guarda `lstat`/regular/symlink e o mesmo registo do original. Nunca levanta. |
| Seeder | `_escrever_imagem` grava também as versões, com `versoes.escrever_versoes`. |

- [ ] **Step 4: Run them and see them pass**, mais `uv run pytest -q`, o ruff e o mypy.

- [ ] **Step 5: Commit**: `feat(cartazes): versões pequenas do cartaz; o seeder também as grava`

### Task 4: script que cria as versões que faltam

**Files:**
- Create: `backend/scripts/gerar_versoes.py`
- Test: `backend/tests/test_gerar_versoes.py`

**Interfaces:**
- Consumes: `imagens.PADRAO_NOME_COM_VERSOES`, `imagens.gerar_versoes`, `imagens.nomes_das_versoes` e `versoes.escrever_versoes`
- Produces: `principal(argv: list[str] | None = None) -> int`.

Os estados de saída são estes:

| Estado | Significado |
|---|---|
| `0` | Tudo em dia |
| `1` | Algumas imagens falharam |
| `2` | Não consegui ler o `MEDIA_DIR` |
| `3` | Recusou correr: falta o `AMBIENTE` ou a configuração não carrega |

O docstring segue o modelo de `scripts/criar_admin.py`, com a forma de correr:

```bash
AMBIENTE=producao python scripts/gerar_versoes.py
```

Também diz que se corre uma vez depois do deploy da F3-12 e que se pode repetir sem estragar nada.

- [ ] **Step 1: Write the failing tests**, em processo e com `media_dir` em `tmp_path` através das definições, como em `test_criar_admin.py`/`test_backup.py`:
- `test_cria_as_versoes_que_faltam`: uma foto e um cartaz sem versões. O estado é 0, as seis versões existem e o `stdout` diz «6 criadas».
- `test_segunda_corrida_nao_reescreve`: o `st_mtime_ns` das versões não muda, o estado é 0 e o `stdout` diz «0 criadas».
- `test_ignora_nomes_fora_do_padrao`: `fados.jpg`, `<hex>-480.webp` (uma versão não ganha versões) e `.tmp-x` não são tocados nem contados.
- `test_ficheiro_que_nao_e_webp_conta_como_falha`: um `<hex>.webp` com bytes PNG dá estado 1, o nome aparece no `stderr` e as outras imagens são tratadas na mesma.
- `test_ligacao_simbolica_nao_e_seguida`: um `<hex>.webp` que é symlink para fora é contado como falha (estado 1) e não ganha versões.
- `test_pasta_que_nao_se_le`: um `media_dir` inexistente dá estado 2, com uma mensagem em pt-PT no `stderr`. Não pode ser o mesmo estado de «nada para fazer» (regra 10).
- `test_versao_que_existe_mas_nao_e_regular`: uma diretoria com o nome de uma versão dá falha e estado 1. Não pode contar como «já existia».

- [ ] **Step 2: Run them and see them fail**

- [ ] **Step 3: Implement**

O script percorre `os.scandir(media_dir)`. Usa `lstat` para aceitar só ficheiros regulares cujo nome bata com `fullmatch`.

Uma versão conta como em falta só se o `lstat` dela der `FileNotFoundError`. Qualquer outro erro, ou um tipo que não seja ficheiro regular, conta como falha.

Lê o original, gera as versões em falta com `gerar_versoes` e grava-as de forma atómica. Aqui **não** usa o `escrever_versoes`, que engole erros: o script precisa de os contar.

No fim escreve uma linha com as criadas, as que já existiam e as que falharam.

- [ ] **Step 4: Run them and see them pass**, mais o ruff, o mypy (`scripts` está no comando) e `uv run pytest tests/seguranca/test_integracao_pacote_deploy.py -q`. O script vai em `api/scripts/` pelo `deploy.sh` que já existe.

- [ ] **Step 5: Commit**: `feat(scripts): gerar_versoes cria as versões das imagens que já existem`

### Task 5: frontend com `srcset`, `sizes` e volta ao original

**Files:**
- Create: `frontend/src/lib/imagens.ts`
- Test: `frontend/src/lib/imagens.test.ts`
- Modify: `frontend/src/pages/publico/Eventos.tsx` (o `<img>` do `CartaoDoEvento`)
- Modify: `frontend/src/pages/publico/Galeria.tsx` (o `<img>` da foto do slide)
- Test: os testes de componente que já existem para os dois, junto deles
- Test: `frontend/e2e/imagens-no-tamanho.spec.ts`

**Interfaces:**
- Produces:
  - `LARGURAS_DAS_VERSOES = [480, 640, 960] as const`
  - `srcsetDe(ficheiro: string): string | undefined`. Para nomes que batem **inteiros** com `^(?:cartaz-)?[0-9a-f]{32}\.webp$`, devolve `"/media/<base>-480.webp 480w, /media/<base>-640.webp 640w, /media/<base>-960.webp 960w"`. Para qualquer outro nome, `undefined`.

- [ ] **Step 1: Write the failing tests**

`imagens.test.ts`:
- uma foto e um cartaz dão a string exata acima;
- `"fados.jpg"`, `"<hex>.WEBP"`, `"<hex>-480.webp"`, `"x/<hex>.webp"` e `""` dão `undefined`.

Testes de componente:
- o cartaz e a foto da galeria têm `srcset === srcsetDe(nome)` e um `sizes` não vazio;
- um `fireEvent.error` no `<img>` deixa o `src` no original e **tira** o `srcset`, e o cartão continua com imagem;
- um segundo `error` leva ao estado de falha de hoje: o cartaz desaparece, a foto fica com a caixa neutra e o `aria-label`;
- um nome legado (`fados.jpg`) não tem `srcset`, e o primeiro `error` já leva ao estado de falha.

`e2e/imagens-no-tamanho.spec.ts` (sem `@ci`, porque precisa de `deviceScaleFactor`):
- a API vem dos mesmos `fingir*` do `qualidade.spec.ts` e o `/media/**` é intercetado por `page.route`, com respostas WebP da largura que o nome pede (gerar no teste com um canvas ou guardar três fixtures pequenas em `e2e/`);
- **390×844, DPR 1:** o `currentSrc` do cartaz termina em `-480.webp`, e a largura da versão escolhida é ≤ 2 × o `clientWidth` (o critério da TAREFAS);
- **412×823, DPR 1,75:** o `currentSrc` do cartaz termina em `-640.webp`;
- **as versões a responder 404:** o cartaz e a primeira foto da galeria ficam visíveis, com `naturalWidth > 0` e o `currentSrc` no original.

- [ ] **Step 2: Run them and see them fail**: `npm test -- --run src/lib/imagens.test.ts` e os testes de componente; `npx playwright test e2e/imagens-no-tamanho.spec.ts`.

- [ ] **Step 3: Implement**

Os dois `<img>` ganham `srcSet={versaoFalhou ? undefined : srcsetDe(nome)}` e um `sizes` medido no layout real.

Para medir, usar o Playwright a 390 px e a 1024 px e ler o `clientWidth` do `<img>`. Escrever o `sizes` com media queries dos breakpoints do Tailwind que o layout já usa, e pôr as medidas num comentário.

O `onError` passa por dois estados: o primeiro erro com `srcset` tira o `srcset`, e o segundo erro (ou o primeiro, sem `srcset`) é a falha que já existe.

O cartaz prioritário mantém `fetchpriority="high"` e o resto dos atributos.

- [ ] **Step 4: Run them and see them pass**, mais `npm run lint && npm run typecheck && npm test -- --run`, `npx playwright test --grep @ci` (o axe e as capturas não podem mudar) e `npx playwright test e2e/gestao-fotos.spec.ts e2e/rota.spec.ts`.

- [ ] **Step 5: Commit**: `feat(publico): cartaz e galeria pedem a versão do tamanho do ecrã`

### Task 6: medir, ADR 0030 e o Q-01 a bloquear

**Files:**
- Create: `docs/decisoes/0030-versoes-das-imagens-por-nome-derivado.md`
- Modify: `docs/decisoes/0029-qualidade-no-ci-axe-capturas-e-lighthouse.md` (uma linha no ponto 9 a apontar para o resultado da F3-12)
- Modify: `docs/TAREFAS.md`, na entrada da F3-12: «Faz» sem a migração, com referência ao ADR 0030
- Modify, só se a mediana ≤ 2500 ms: `frontend/lighthouserc.json` (`"warn"` → `"error"`) e `frontend/src/qualidade/lighthouserc.test.ts` (espera `"error"`, com o comentário atualizado)

- [ ] **Step 1: Medir localmente.** Num backend à parte, com uma BD e um media temporários (`TOMAZIA_PORTA_DA_API`, `TOMAZIA_MEDIA_DIR`; ver `frontend/alvos-locais.ts` e os comandos do `CLAUDE.md`), sem tocar no uvicorn do Tomás em `:8070`:
  1. semear;
  2. fazer o build com `VITE_URL_PUBLICA=https://new.bardatomazia.pt`;
  3. correr `npm run lighthouse`;
  4. anotar a mediana do LCP e o `currentSrc` do elemento LCP.

  Não correr ao mesmo tempo que o Playwright.

- [ ] **Step 2: ADR 0030.** Formato do 0029. Fica registado:
  - **Contexto:** os números da F3-07.
  - **Decisão:**
    - nomes derivados;
    - as três larguras e o cálculo do DPR 1,75;
    - o ciclo de vida;
    - o script;
    - a volta ao original no frontend.
  - **Alternativas rejeitadas:** colunas na BD e redimensionar no pedido.
  - **Consequência para o deploy:** o Tomás corre `gerar_versoes.py` uma vez.
  - **A mediana medida.**

- [ ] **Step 3:** Se a mediana local for ≤ 2500 ms, passar o assert a `"error"` e atualizar o teste. Se não, deixar `"warn"` e escrever no ADR o número e a causa que sobra, sem mexer no perfil de medição (ADR 0029, ponto 5).

- [ ] **Step 4:** Correr `npm test -- --run src/qualidade` e `/verificar` inteiro.

- [ ] **Step 5: Commit**: `docs(imagens): ADR 0030 e Q-01 medido com as versões`
