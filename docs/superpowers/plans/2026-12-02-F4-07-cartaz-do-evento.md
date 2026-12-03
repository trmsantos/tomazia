# F4-07 Cartaz do evento: plano de implementação

> **Para agentes:** SUB-SKILL OBRIGATÓRIA: superpowers:subagent-driven-development (recomendado) ou superpowers:executing-plans, tarefa a tarefa. Passos com caixas (`- [ ]`).

**Objetivo:** o dono põe o cartaz ao criar o evento, e envia, troca e retira o cartaz ao editá-lo, na folha do evento da gestão; o backend valida e recodifica a imagem com o pipeline das fotos (F2-06) e guarda-a em `media/`, de onde o cartão público (inicial, P-01) já a mostra.
**Arquitetura:** duas rotas novas no router de gestão, `PUT` e `DELETE /gestao/eventos/{id}/cartaz`; um serviço novo `app/services/cartazes.py` que chama `imagens.recodificar(…, lado_maior=LADO_MAIOR_DO_CARTAZ)`, escreve `cartaz-<uuid>.webp` em `MEDIA_DIR` e só apaga o antigo depois do `commit`, se for dele e se mais nenhum evento o usar. O `LimiteDoCorpo` passa a ter um teto por caminho para esta rota. No frontend, uma secção «Cartaz» na `FolhaDoEvento`: ao criar, o cartaz escolhido fica no telemóvel e envia-se a seguir ao `POST` do evento, sem estado pendente no servidor; ao editar, as ações são imediatas, com uma folha empilhada para retirar.
**Stack:** FastAPI, SQLAlchemy 2, Pillow, pytest; React + TypeScript + Vite + Tailwind 3.4, Vitest + Testing Library, Playwright + axe.
**Spec:** ADR 0028 (aceite pelo Tomás a 2026-12-02, com o cartaz ao criar), `docs/TAREFAS.md` F4-07, F2-06 e F4-03. Valores visuais e textos em `docs/ecras/F4-07.md` (Task 1), que manda sobre este plano no que for visual.

## Restrições globais

- **Decidido pelo Tomás a 2026-12-02 (ADR 0028):** lado maior 1600 px; o cartaz põe-se **logo ao criar o evento**; corte 3:2 no público e na pré-visualização da folha; os ficheiros do site antigo ficam, a app só apaga os `cartaz-…` que criou.
- **Ao criar, nada de estado pendente no servidor.** A API são só as duas rotas do cartaz; a sequência `POST` do evento → `PUT …/cartaz` vive no frontend (Task 11). Nenhuma rota nova para «cartaz antes do evento».
- **Sem migração.** `eventos.imagem` (`String(64)`, anulável, `CHECK ck_eventos_imagem_sem_caminho`) chega: `cartaz-` + 32 hex + `.webp` = 44 carateres. Se alguém achar que precisa de uma coluna nova, parar e perguntar (regra 7).
- **Sem dependências novas** (regra 8). Pillow já existe; o frontend reaproveita `lib/imagens/reduzir.ts`.
- **O pipeline das fotos não muda de comportamento.** `recodificar(origem)` sem o argumento novo devolve os **mesmos bytes** que hoje (teste na Task 3). Nenhum teste existente de `tests/seguranca/` sobre imagens se altera.
- **Os números do upload são os das fotos e ficam presos uns aos outros:** 8 MiB no ficheiro, 8 MiB + 64 KiB (8 454 144) no corpo, igual ao `LimitRequestBody` do `htaccess.exemplo`. Uma constante só, importada; nunca o número escrito duas vezes.
- **O código que apaga ficheiros só apaga `^cartaz-[0-9a-f]{32}\.webp$`**, dentro de `MEDIA_DIR`, que não seja ligação simbólica e que nenhum evento use depois do `commit`. Nunca uma foto da galeria, nunca um nome importado.
- **Regra 10** em todo o código de ficheiros: `FileNotFoundError` («já não estava») e outro `OSError` («não consegui») nunca dão o mesmo resultado; o `rowcount` de um `UPDATE` condicional é lido, não presumido.
- **CSP de produção inalterada** (`img-src 'self' data:`; sem `blob:`). A pré-visualização do ficheiro escolhido usa `FileReader.readAsDataURL`, como a `FolhaEnviarFotoDoDono`. O cartaz atual mostra-se de `/media/<imagem>`.
- **Texto visível em PT-PT** (regra 6), todo validado pelo dominio-bar na Task 1 (Q-05). Retirar pede confirmação numa folha com «Tem a certeza?». Nenhuma `mensagem` do backend aparece no ecrã: o frontend mapeia o `erro` para a sua frase, como no resto da F4-03.
- **Um só dourado por ecrã; nenhum dourado com uma Folha aberta** (R-03). Os botões do cartaz são `discreto`/`secundario`; o retirar confirma com a variante de perigo que a `FolhaEliminarEvento` já usa.
- **Q-02:** nada do público muda; o pacote público não pode crescer. A secção nova vive no pedaço da gestão.
- Na máquina carregada: o `build-de-producao.test.ts`, o `orcamento-q02.test.ts` e o Playwright inteiro só na Task 12. Nas outras, o ficheiro da tarefa.
- Commits em Conventional Commits, em português, todos com o trailer `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Testes que mudam levam um comentário «F4-07 (ADR 0028): …» a dizer porquê. Nenhuma asserção se afrouxa.
- **Não tocar:** `deploy/` (o `htaccess.exemplo` já deixa passar 8 454 144 bytes em `/api`), `.github/`, `CLAUDE.md`, `frontend/CLAUDE.md`, `src/lib/api/gerado/` (só pelo `npm run gerar-api`), `backend/requirements.txt`, o `CartaoDoEvento` público e o `--cartaz-proporcao`, a `PreVisualizacao` (continua sem imagem; a linha «tem cartaz» passa a refletir o estado novo), `components/ui/` (a `Folha` com «×» inerte é da F4-10), o `POST /fotos` além de mover a verificação do `Content-Length` (Task 5), o importador da F2-08, o «Duplicar» (continua a copiar o nome).

## Foco da revisão

1. **O teto do corpo antes da autenticação** (revisor-seguranca). O `LimiteDoCorpo` passa de isenções exatas a tetos por caminho. Riscos: um padrão que apanhe mais do que `/gestao/eventos/<n>/cartaz` (sufixos, `//`, `%2F`, barra final, o prefixo `/api`), a contagem desligada nesse caminho, e uma rota que leia o corpo antes do `exigir_admin`. Prova: um `PUT` sem sessão com 8 MiB responde `401` sem a app ler o corpo; o mesmo corpo noutra rota de gestão continua `413`. Dono: Task 5.
2. **Apagar o ficheiro certo e só esse.** Cartaz partilhado por um «Duplicar»; nome importado; nome de foto da galeria posto na coluna por SQL; ligação simbólica com o nome certo; `unlink` a falhar. Dono: Task 4.
3. **A ordem disco/BD.** Ficheiro novo antes do `UPDATE`; `UPDATE` condicional com `IS` (não `=`, que falha com `NULL`); ficheiro novo apagado em `rowcount == 0` e em falha do `commit`; antigo só depois do `commit`. Dono: Task 4.
4. **A folha com duas coisas a acontecer, ao editar.** Ações do cartaz imediatas dentro de um formulário que só grava em «Guardar alterações»: um cartaz já enviado não conta como alteração para a guarda de saída, um cartaz escolhido e ainda não enviado conta; enviar não reinicia os campos escritos; um `401` a meio leva ao login como as outras ações. Dono: Tasks 9 e 10.
5. **Criar com cartaz: dois pedidos, um evento.** O `POST` correu bem e o `PUT` falhou: o evento fica criado, a folha passa ao modo editar **desse** evento com os campos como estavam, o cartaz ainda na pré-visualização e o erro à vista; «Guardar» passa a ser `PATCH` e nunca um segundo `POST`. Um duplo toque em «Publicar» faz um `POST` só. O `POST` sem resposta nunca reenvia e não envia o cartaz. A guarda de saída conta o cartaz escolhido. Prova: testes contam os `POST` (um) em cada ramo; e2e da Task 12. Dono: Task 11.
6. **Os ajudantes dos testes parametrizados.** `PUT …/cartaz` é a primeira mutação de gestão com corpo multipart: `tests/apoio_gestao.py` tem de a classificar à parte, de forma explícita, e os testes que mandam corpos JSON a todas as mutações não podem saltá-la em silêncio. Dono: Task 6.

---

## Mapa de ficheiros

| Ação | Caminho | Responsabilidade |
| --- | --- | --- |
| Criar | `docs/ecras/F4-07.md` | Valores visuais, estados, textos (ui-ux e dominio-bar) |
| Modificar | `backend/app/services/imagens.py` | `recodificar(…, *, lado_maior=LADO_MAIOR_MAXIMO)` |
| Criar | `backend/app/services/cartazes.py` | Guardar, retirar, apagar o órfão |
| Modificar | `backend/app/services/eventos.py` | `eliminar_evento` apaga o cartaz órfão depois do `commit` |
| Criar | `backend/app/envio.py` | `Content-Length` obrigatório e a leitura do `ficheiro` do multipart, partilhados com `POST /fotos` |
| Modificar | `backend/app/routers/fotos.py` | Passa a importar de `app/envio.py`; os nomes de hoje ficam como sinónimos |
| Modificar | `backend/app/limite_do_corpo.py` | Teto por caminho |
| Modificar | `backend/app/routers/gestao.py` | As duas rotas, OpenAPI multipart |
| Modificar | `backend/app/schemas/gestao.py` | Comentário de `EventoGestao.imagem` |
| Criar | `backend/tests/gestao/test_cartaz.py` | Comportamento |
| Criar | `backend/tests/seguranca/test_cartaz_*.py` | Segurança (lista na Task 2) |
| Modificar | `backend/tests/apoio_gestao.py`, `tests/seguranca/test_s04_gestao_exige_sessao.py`, `tests/seguranca/test_s06_novas_rotas_de_gestao.py` | Rotas novas classificadas |
| Gerar | `frontend/src/lib/api/gerado/` | `npm run gerar-api` |
| Modificar | `frontend/src/lib/api/gestao-eventos.ts`, `gestao-eventos.test.ts` | `enviarCartaz`, `retirarCartaz` |
| Criar | `frontend/src/pages/gestao/eventos/CartazDoEvento.tsx` (+ `.test.tsx`) | A secção do cartaz |
| Criar | `frontend/src/pages/gestao/eventos/FolhaRetirarCartaz.tsx` | A confirmação |
| Modificar | `frontend/src/pages/gestao/eventos/FolhaDoEvento.tsx`, `EventosGestao.tsx`, `textos.ts`, `textos.test.ts` | Integração, aviso, textos, a sequência de criar com cartaz |
| Modificar | `frontend/src/pages/gestao/eventos/formulario.ts`, `formulario.test.ts` | `haAlteracoes` conta o cartaz escolhido |
| Criar | `frontend/src/pages/gestao/eventos/EventosGestao.criar-com-cartaz.test.tsx` | Criar com cartaz, nos três ramos |
| Criar | `frontend/src/pages/gestao/eventos/EventosGestao.cartaz.test.tsx` | Integração na lista e na folha |
| Modificar | `frontend/e2e/apoio/gestao-eventos.ts`, `frontend/src/testes/eventos.ts` | API fingida com cartaz; imagem de teste |
| Criar | `frontend/e2e/gestao-eventos-cartaz.spec.ts`, `frontend/e2e/capturas-f407.spec.ts` | Ponta a ponta, axe, capturas |
| Criar | `docs/ecras/capturas/F4-07/*.png` | Capturas 390×844 |
| Modificar | `docs/ESPECIFICACAO.md`, `docs/TAREFAS.md` | API, parágrafo «Cartaz», nota da F4-07 |

**Interfaces partilhadas** (Tasks 3 a 6 no backend, 8 a 10 no frontend; não mudam depois):

```py
# backend/app/services/imagens.py
def recodificar(origem: bytes, *, lado_maior: int = LADO_MAIOR_MAXIMO) -> bytes: ...
# `lado_maior` substitui LADO_MAIOR_MAXIMO no draft() e no thumbnail(); nada mais muda.

# backend/app/envio.py
MARGEM_MULTIPART_BYTES = 64 * 1024
LIMITE_DE_BYTES_DA_IMAGEM = 8 * 1024 * 1024
LIMITE_CONTENT_LENGTH_DA_IMAGEM = LIMITE_DE_BYTES_DA_IMAGEM + MARGEM_MULTIPART_BYTES  # 8 454 144
def verificar_content_length(request: Request) -> None          # 411 / 413, como hoje em fotos.py
async def ler_ficheiro(request: Request, campo: str = "ficheiro") -> bytes  # 422 sem o campo; 413 acima de 8 MiB

# backend/app/services/cartazes.py
LADO_MAIOR_DO_CARTAZ = 1600                                  # ADR 0028, Tomás 2026-12-02
PADRAO_NOME_DO_CARTAZ = re.compile(r"^cartaz-[0-9a-f]{32}\.webp$")
MENSAGEM_CARTAZ_INVALIDO: str; MENSAGEM_CARTAZ_DEMASIADO_GRANDE: str
MENSAGEM_CARTAZ_MUDOU: str; MENSAGEM_CARTAZ_NAO_GUARDADO: str   # textos do dominio-bar (Task 1)
def guardar_cartaz(sessao: Session, id_evento: int, conteudo: bytes) -> EventoGestao
def retirar_cartaz(sessao: Session, id_evento: int) -> EventoGestao
def apagar_se_orfao(sessao: Session, nome: str | None) -> None   # depois do commit; nunca levanta; regista

# backend/app/limite_do_corpo.py
TETOS_POR_CAMINHO: tuple[tuple[re.Pattern[str], int], ...] = (
    (re.compile(r"^/gestao/eventos/[0-9]+/cartaz$"), LIMITE_CONTENT_LENGTH_DA_IMAGEM),
)
```

| Rota | Corpo | `200` | Erros (`{erro, mensagem}`) |
| --- | --- | --- | --- |
| `PUT /gestao/eventos/{id}/cartaz` | `multipart/form-data`, campo `ficheiro` | `EventoGestao` com a `imagem` nova | `400 imagem_invalida`, `400 imagem_demasiado_grande`, `401`, `403` (sem `X-Tomazia`), `404 evento_inexistente`, `409 cartaz_mudou`, `411 tamanho_do_pedido_em_falta`, `413 ficheiro_grande_demais` / `corpo_demasiado_grande`, `422 dados_invalidos`, `500 cartaz_nao_guardado` |
| `DELETE /gestao/eventos/{id}/cartaz` | nenhum | `EventoGestao` com `imagem: null` (também se já não tinha) | `401`, `403`, `404 evento_inexistente`, `409 cartaz_mudou` |

```ts
// frontend/src/lib/api/gestao-eventos.ts
const CAMINHO_CARTAZ = "/gestao/eventos/{id}/cartaz" satisfies keyof paths;
export function enviarCartaz(id: number, imagem: Blob, opcoes?: OpcoesDePedido): Promise<EventoGestao>;
export function retirarCartaz(id: number, opcoes?: OpcoesDePedido): Promise<EventoGestao>;
// Como as outras: nunca repetem; um corpo que não se sabe ler é ErroDaApi de estado 200.

// frontend/src/pages/gestao/eventos/CartazDoEvento.tsx
/** O ficheiro escolhido e ainda não enviado: o resultado do `reduzir()` e a pré-visualização em `data:`. */
export type CartazEscolhido = { imagem: Blob; previsualizacao: string };
export function CartazDoEvento(props: {
  /** `null` ao criar: só escolhe e pré-visualiza, nunca pede nada. */
  evento: EventoGestao | null;
  /** Controlado pela folha, para sobreviver à passagem de criar a editar. */
  escolhido: CartazEscolhido | null;
  aoEscolher: (escolhido: CartazEscolhido | null) => void;
  /** O erro do `PUT` que falhou depois do `POST` (Task 11); `null` nos outros casos. */
  erroInicial: string | null;
  aoMudar: (atualizado: EventoGestao, aviso: "enviado" | "trocado" | "retirado") => void;
  aoPerderSessao: () => void;
}): ReactElement;

// frontend/src/pages/gestao/eventos/FolhaDoEvento.tsx
export type ModoDaFolha =
  | { tipo: "criar" }
  | {
      tipo: "editar";
      evento: EventoGestao;
      /** Só quando se chega aqui de um criar cujo cartaz falhou. */
      cartazPorEnviar?: { escolhido: CartazEscolhido; erro: string };
    };
// aoCriar passa a receber o cartaz escolhido e pode devolver um resultado novo:
aoCriar: (novo: NovoEvento, cartaz: Blob | null) => Promise<ResultadoDaFolha>;
// ResultadoDaFolha ganha
//   | { tipo: "criado-sem-cartaz"; evento: EventoGestao; erro: string }
// e o EventosGestao, ao recebê-lo, põe a folha em { tipo: "editar", evento, cartazPorEnviar }.

// frontend/src/pages/gestao/eventos/formulario.ts
export function haAlteracoes(estado: EstadoDoFormulario, aberto: EventoGestao | null, cartazEscolhido: boolean): boolean;

// frontend/src/pages/gestao/eventos/FolhaRetirarCartaz.tsx
export function FolhaRetirarCartaz(props: {
  aberta: boolean; ocupado: boolean; erro: string | null;
  aoConfirmar: () => void; aoCancelar: () => void;
}): ReactElement;
```

---

### Task 1: valores do ecrã e textos (ui-ux, dominio-bar)

**Ficheiros:** Criar `docs/ecras/F4-07.md`.
**Interfaces:** Consome `docs/ecras/F4-03.md` (7, a folha), `docs/ecras/R-03.md` (folhas e dourados), `docs/ecras/F4-04.md` (envio de foto do dono) e o ADR 0028. Produz o que as Tasks 9 a 11 leem.

Ponto de partida do arquiteto, que a ui-ux confirma ou corrige:

| Estado da secção «Cartaz» (só ao editar, depois da descrição e antes da pré-visualização) | Conteúdo |
| --- | --- |
| Sem cartaz | Linha «Sem cartaz.» e botão «Escolher cartaz» (um `<input type="file" accept="image/jpeg,image/png,image/webp">` com etiqueta de botão, 44 px) |
| Escolhido, por enviar | Pré-visualização numa caixa `aspect-cartaz object-cover` (o mesmo corte do cartão público, ADR 0028); «Enviar cartaz» e «Escolher outro» |
| A enviar | «Enviar cartaz» no estado ocupado do `Botao`; os outros botões da secção inertes; sem spinner (ADR 0024) |
| Com cartaz | A imagem de `/media/<imagem>` na mesma caixa, com `bg-esqueleto` enquanto chega; «Trocar cartaz» e «Retirar cartaz» |
| Cartaz que não carrega (404 em `/media/`) | «Não consegui mostrar o cartaz.» e os mesmos dois botões |
| Erro | Linha de erro junto da secção (`role="alert"`), com a frase do erro |
| Criar evento | «Escolher cartaz» e a pré-visualização como nos estados acima, **sem** «Enviar cartaz»: o cartaz vai com «Publicar» ou «Guardar rascunho» (ADR 0028, «Pôr o cartaz ao criar»); «Escolher outro» e «Tirar o cartaz» (este sem confirmação: nada saiu do telemóvel) |
| Criado, cartaz falhou | A folha já em modo editar, com o título de editar; a pré-visualização do cartaz escolhido, o erro do cartaz por cima dela e «Enviar cartaz» para tentar de novo; o aviso de que o evento ficou guardado |
| Folha «Retirar cartaz» (empilhada) | Título «Retirar o cartaz?», texto «Tem a certeza? O cartaz deixa de aparecer no site.», «Retirar cartaz» (perigo) e «Cancelar» (foco inicial) |

- [ ] Medidas, classes e contrastes de cada estado, a 390×844 e a 1024×768; a caixa da pré-visualização igual à do `CartaoDoEvento`.
- [ ] O foco: depois de criar com o cartaz a falhar, no erro do cartaz (ou no «Enviar cartaz», se a ui-ux preferir); depois de enviar, no «Trocar cartaz»; depois de retirar, no «Escolher cartaz»; ao fechar a folha de retirar sem retirar, de volta ao «Retirar cartaz».
- [ ] Textos, todos para o dominio-bar validar (Q-05): os da tabela acima; os avisos «Cartaz enviado», «Cartaz trocado», «Cartaz retirado»; os erros: imagem que não serve, imagem grande demais (8 MB), imagem com píxeis a mais, o cartaz mudou entretanto, não houve resposta («Não sei se o cartaz ficou guardado. Recarrega a página para ver.»), falha do servidor; ao criar: o evento ficou guardado mas o cartaz não, e o evento ficou por confirmar (sem resposta ao `POST`) com o cartaz por juntar; e as quatro `MENSAGEM_CARTAZ_*` do backend. Sem «upload» nem «WebP»; o «8 MB» segue o que as fotos já dizem.
- [ ] **Se o dominio-bar recusar algum texto, o plano para aqui e pergunta-se ao Tomás.**
- [ ] Registar no fim «Confirmado pela ui-ux e pelo dominio-bar em <data>» ou a lista de correções.
- [ ] Commit: `docs(ecras): valores e textos da F4-07`, com o trailer `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

### Task 2: os testes do backend, a vermelho (qa)

**Ficheiros:** Criar `backend/tests/gestao/test_cartaz.py`; criar em `backend/tests/seguranca/`:

| Ficheiro | Prova |
| --- | --- |
| `test_cartaz_recusa_o_que_nao_e_imagem.py` | **O «Feito quando».** `.php` declarado `image/jpeg`, GIF, texto, ficheiro vazio, WebP truncado → `400 imagem_invalida`; a lista de `MEDIA_DIR` (incluindo `.tmp-*`) igual antes e depois; `eventos.imagem` não muda (S-01 no cartaz) |
| `test_cartaz_e_webp_novo_sem_metadados.py` | JPEG com PHP colado → aceite, o ficheiro guardado é WebP e não contém `<?php` (S-02); JPEG com GPS → sem EXIF; JPEG com `Orientation=6` → saída rodada |
| `test_cartaz_limite_de_pixeis.py` | Acima de 30 MP e acima do orçamento sem `draft` → `400 imagem_demasiado_grande`, nada escrito (S-11) |
| `test_cartaz_corpo_sem_sessao_nao_e_lido.py` | `PUT` sem cookie com 8 MiB → `401`, e um `receive` espiado mostra que a app não leu o corpo; o mesmo corpo em `PATCH /gestao/eventos/{id}` → `413`; `PUT` com `Content-Length` acima de 8 454 144 → `413`; sem `Content-Length` → `411`; `Content-Length` que mente para baixo → `413` pela contagem; `/gestao/eventos/1/cartaz/x`, `/gestao/eventos/1/cartazes` e `/gestao/eventos/a/cartaz` mantêm o teto de 64 KiB |
| `test_cartaz_so_apaga_o_que_e_dele.py` | Trocar ou retirar quando a coluna tem um nome importado (`fados.jpg`), um nome de foto da galeria (`<32 hex>.webp`) ou um `cartaz-…` que é ligação simbólica → o ficheiro antigo fica no disco |
| `test_cartaz_partilhado_nao_e_apagado.py` | Evento e o seu duplicado com o mesmo cartaz: retirar de um, trocar no outro e eliminar o primeiro → o ficheiro só desaparece quando nenhum o usa |
| `test_cartaz_falhas_de_disco.py` | `os.replace` a falhar → `500 cartaz_nao_guardado` no envelope, sem `.tmp-*` e sem `imagem` mudada; `commit` a falhar → ficheiro novo apagado; `unlink` do antigo com `PermissionError` → `200`, registo `error`, antigo fica; `FileNotFoundError` → `200` sem registo de erro (regra 10: os dois casos distinguem-se no registo) |

**Interfaces:** Consome as do mapa. Usa os geradores de `tests/apoio_fotos.py` (`jpeg_valido`, `png_valido`, `webp_valido`, `gif_valido`, `jpeg_com_php_colado`, `jpeg_com_gps`, `jpeg_truncado`) e o cenário de `tests/apoio_gestao.py` (`ID_EVT_PUBLICADO`, que já tem imagem).

`test_cartaz.py`, no mínimo:
- [ ] `PUT` com PNG 3000×2000 → `200`, `imagem` bate com `PADRAO_NOME_DO_CARTAZ`, ficheiro em `MEDIA_DIR` é WebP com lado maior 1600; `GET /eventos` devolve o mesmo nome (a metade backend do «Feito quando»).
- [ ] Trocar: nome novo diferente; o antigo `cartaz-…` desapareceu; `Cache-Control: no-store`.
- [ ] Retirar: `imagem: null`; ficheiro apagado; retirar outra vez → `200` igual.
- [ ] `404 evento_inexistente` nos dois métodos com um id que não existe; nada escrito.
- [ ] `422 dados_invalidos` sem o campo `ficheiro`, e com `ficheiro` como texto.
- [ ] `409 cartaz_mudou`: simular a corrida mudando a `imagem` entre a leitura e o `UPDATE` (monkeypatch do serviço); o ficheiro novo não fica no disco.
- [ ] Eliminar um evento com `cartaz-…` apaga o ficheiro; com nome importado não apaga.
- [ ] Duplicar um evento com cartaz dá o mesmo nome (comportamento de hoje, preso).
- [ ] `PATCH` com `imagem` continua `422`.
- [ ] O `Content-Type` e o nome do ficheiro do cliente não mudam nada (um PNG enviado como `x.php`, `application/x-php` → `200`, `.webp`).

- [ ] Correr: `uv run pytest tests/gestao/test_cartaz.py tests/seguranca -k cartaz` — tudo vermelho pelas razões certas (rota inexistente → `404`/`405`, não erro de importação nos testes).
- [ ] Commit: `test(eventos): cartaz do evento, a vermelho`.

### Task 3: `recodificar` com `lado_maior` (backend)

**Ficheiros:** Modificar `backend/app/services/imagens.py`; criar `backend/tests/fotos/test_recodificar_lado_maior.py`.

- [ ] Teste primeiro: para um JPEG, um PNG e um WebP de `tests/apoio_fotos.py`, `recodificar(x)` é **igual byte a byte** a `recodificar(x, lado_maior=LADO_MAIOR_MAXIMO)`, e o SHA-256 da saída de hoje fica escrito no teste (calcular na `main` antes de mudar). Com `lado_maior=1600`, um 4000×3000 sai 1600×1200; um 800×600 sai 800×600 (nunca aumenta).
- [ ] `lado_maior` só de palavra-chave, `> 0` e `<= LADO_MAIOR_MAXIMO` (um `ValueError` fora disso; o chamador é código nosso). Substitui a constante no `draft()` e no `thumbnail()`. O orçamento sem `draft` e o limite de píxeis não mudam.
- [ ] Acrescentar ao docstring do módulo um parágrafo «F4-07 (ADR 0028)».
- [ ] `uv run pytest tests/fotos tests/seguranca` verde; `uv run mypy app`.
- [ ] Commit: `feat(imagens): lado maior por chamada, para o cartaz`.

### Task 4: o serviço dos cartazes (backend)

**Ficheiros:** Criar `backend/app/services/cartazes.py`; modificar `backend/app/services/eventos.py` (`eliminar_evento`).

- [ ] `guardar_cartaz`, pela ordem do ADR 0028: `recodificar(conteudo, lado_maior=LADO_MAIOR_DO_CARTAZ)` → `ImagemInvalida`/`ImagemComDemasiadosPixeis` viram `ErroDaApi(400, …)` antes de tocar em disco; ler `antigo = evento.imagem` (`404` se não existe); escrever `.tmp-<uuid>` em `MEDIA_DIR` (`mkdir(parents=True, exist_ok=True)`) e `os.replace` para `cartaz-<uuid>.webp` (um `OSError` → apagar o temporário com `missing_ok=True` e `ErroDaApi(500, "cartaz_nao_guardado", …)`); `UPDATE … WHERE id = :id AND imagem IS NOT DISTINCT FROM :antigo` (`Evento.imagem.is_not_distinct_from(antigo)`, que em SQLite é `IS`); `rowcount == 0` → apagar o novo, `rollback`, reler e responder `404` ou `409 cartaz_mudou`; `commit` (falha → apagar o novo, `rollback`, o erro sobe); `apagar_se_orfao(sessao, antigo)`; devolver o `EventoGestao` relido.
- [ ] `retirar_cartaz`: igual sem ficheiro novo; `antigo is None` → devolve o evento sem `UPDATE`.
- [ ] `apagar_se_orfao`: `None` ou fora de `PADRAO_NOME_DO_CARTAZ` → nada; `SELECT count(*) FROM eventos WHERE imagem = :nome` > 0 → nada; ligação simbólica → nada e `registo.warning`; `unlink()`; `FileNotFoundError` → nada; outro `OSError` → `registo.error` com o nome e o erro. Nunca levanta.
- [ ] `eliminar_evento`: ler a `imagem` antes do `DELETE`; depois do `commit`, `apagar_se_orfao`.
- [ ] Docstring do módulo com a ordem de escrita, no estilo do de `app/services/fotos.py`.
- [ ] Os testes do serviço da Task 2 (`so_apaga`, `partilhado`, `falhas_de_disco`) passam chamando o serviço; as rotas ainda não existem.
- [ ] Commit: `feat(eventos): serviço do cartaz com o pipeline das fotos`.

### Task 5: o envio multipart partilhado e o teto por caminho (backend)

**Ficheiros:** Criar `backend/app/envio.py`; modificar `backend/app/routers/fotos.py`, `backend/app/limite_do_corpo.py`.

- [ ] Mover `_verificar_content_length` e as constantes do teto para `app/envio.py`. `app/routers/fotos.py` importa-as e mantém os nomes `LIMITE_CONTENT_LENGTH`, `MARGEM_MULTIPART_BYTES` e `_verificar_content_length` como sinónimos: `test_htaccess_limita_o_corpo_da_api.py` e `test_content_length_acima_do_limite_e_413.py` importam-nos de lá e **não mudam**. `services/fotos.LIMITE_DE_BYTES_DO_FICHEIRO` passa a ser `envio.LIMITE_DE_BYTES_DA_IMAGEM`.
- [ ] `ler_ficheiro`: `async with request.form(max_part_size=LIMITE_CONTENT_LENGTH_DA_IMAGEM)`, `isinstance(…, starlette.datastructures.UploadFile)` (não a do FastAPI; ver o comentário em `fotos.py`), `422` sem ele, `413` se `len(conteudo) > LIMITE_DE_BYTES_DA_IMAGEM`. O `POST /fotos` **não** passa a usá-la nesta tarefa (tem o campo-isco no meio); fica para quem mexer nele.
- [ ] `LimiteDoCorpo`: `CAMINHOS_ISENTOS` fica (`/fotos`); acrescentar `TETOS_POR_CAMINHO` e escolher o teto por `fullmatch` sobre `caminho_sem_prefixo(escopo)` **sem** `rstrip("/")` para este padrão. O teto escolhido vale para o `Content-Length` e para a contagem. Atualizar o docstring do módulo.
- [ ] `uv run pytest tests/seguranca -k "corpo or content_length or multipart or htaccess"` verde, e `test_cartaz_corpo_sem_sessao_nao_e_lido.py` verde na parte do middleware.
- [ ] Commit: `feat(api): teto do corpo por caminho para o cartaz`.

### Task 6: as rotas, o OpenAPI e os conjuntos dos testes de segurança (backend)

**Ficheiros:** Modificar `backend/app/routers/gestao.py`, `backend/app/schemas/gestao.py`, `backend/tests/apoio_gestao.py`, `backend/tests/seguranca/test_s04_gestao_exige_sessao.py`, `backend/tests/seguranca/test_s06_novas_rotas_de_gestao.py` (e outros que a lista gerada apanhe).

- [ ] `PUT /eventos/{id}/cartaz`: `async def`, recebe o `Request` em bruto, `dependencies=[Depends(verificar_content_length)]` na rota (o `exigir_admin` do router corre antes), lê com `ler_ficheiro`, chama `guardar_cartaz`. `openapi_extra` com o esquema `multipart/form-data` (`ficheiro: string, format: binary`), no molde de `_ESQUEMA_DO_CORPO` de `fotos.py`. `responses` com todos os códigos da tabela.
- [ ] `DELETE /eventos/{id}/cartaz`: `def`, chama `retirar_cartaz`.
- [ ] `EventoGestao.imagem`: o comentário passa a «Nome de ficheiro em `media/`; escreve-se só por `PUT`/`DELETE …/cartaz` (F4-07)».
- [ ] `tests/apoio_gestao.py`: um conjunto novo `MUTACOES_MULTIPART = frozenset({("PUT", "/gestao/eventos/{id}/cartaz")})`, e `corpo_valido` falha com mensagem clara se lhe pedirem o corpo de uma; cada teste parametrizado que manda JSON a todas as mutações lida com ela **por nome** (salta com razão escrita ou manda um multipart válido), nunca por omissão. Correr `uv run pytest tests/seguranca` e tratar cada falha nova assim.
- [ ] S-04: as duas rotas entram em `METODOS_DE_GESTAO_POR_CAMINHO`. S-06: idem.
- [ ] `uv run pytest` inteiro verde; `uv run ruff check . && uv run ruff format --check .`; `uv run mypy app passenger_wsgi.py scripts`; `AMBIENTE=desenvolvimento uv run python -m app.openapi` sem erro.
- [ ] Commit: `feat(eventos): PUT e DELETE do cartaz na gestão`.

### Task 7: tipos gerados (frontend)

**Ficheiros:** Gerar `frontend/src/lib/api/gerado/`.

- [ ] `npm run gerar-api` (o backend da Task 6 no mesmo worktree). Nunca editar à mão (regra 9).
- [ ] `npm run typecheck` e `npm test -- --run src/lib/api` verdes (o `esquema-gerado.test.ts` e o `gerador.test.ts` dizem se o gerado está em dia).
- [ ] Commit: `chore(api): tipos gerados com as rotas do cartaz`.

### Task 8: `enviarCartaz` e `retirarCartaz` (qa, frontend)

**Ficheiros:** Modificar `frontend/src/lib/api/gestao-eventos.ts`, `gestao-eventos.test.ts`.

- [ ] Testes primeiro: `PUT` para `/api/gestao/eventos/7/cartaz` com `FormData` só com `ficheiro`, `X-Tomazia: 1`, sem `Content-Type` posto à mão; `DELETE` sem corpo; `200` com `EventoGestao` válido → devolve-o; corpo que não se lê → `ErroDaApi` de estado 200; `estado === null` não repete (conta os pedidos: um).
- [ ] O docstring «a superfície é exatamente estas cinco funções» passa a sete, com a F4-07; o teste que prende a superfície acompanha.
- [ ] Commit: `feat(gestao): API do cartaz no cliente`.

### Task 9: a secção «Cartaz» e a folha de retirar (qa, frontend)

**Ficheiros:** Criar `frontend/src/pages/gestao/eventos/CartazDoEvento.tsx`, `CartazDoEvento.test.tsx`, `FolhaRetirarCartaz.tsx`; modificar `textos.ts`, `textos.test.ts`.

- [ ] Testes primeiro, um por estado da Task 1, mais: com `evento === null` a secção só escolhe, pré-visualiza e chama `aoEscolher`, e **nunca** faz pedido nenhum; com `erroInicial` mostra o erro e «Enviar cartaz» com o `escolhido` que recebeu; escolher um ficheiro chama `reduzir()` e mostra a pré-visualização em `data:` (nunca `blob:`); `reduzir()` a dizer que não é imagem → erro junto da secção e **nenhum** pedido; `enviarCartaz` com o resultado do `reduzir()`; `400 imagem_invalida`, `400 imagem_demasiado_grande`, `413`, `409`, `500` e sem resposta → a frase da Task 1 para cada um, nunca a `mensagem` do backend; `401` → `aoPerderSessao` e mais nada; enquanto o pedido está no ar, um segundo toque não faz um segundo pedido; retirar abre a folha com «Tem a certeza?», «Cancelar» não faz pedido nenhum e devolve o foco; o foco depois de cada ação como na Task 1; a imagem de `/media/` que falha mostra a linha da Task 1.
- [ ] Implementar com o `Botao`, a `Folha` e as classes que a Task 1 fixar. O `<input type="file">` com nome acessível «Escolher cartaz»; `accept` como na Task 1.
- [ ] Textos em `textos.ts` (os da Task 1, letra a letra); `textos.test.ts` cobre-os (sem «cardápio», «arquivo», «deletar», «upload»).
- [ ] `npm run lint && npm run typecheck && npm test -- --run src/pages/gestao/eventos`.
- [ ] Commit: `feat(gestao): secção do cartaz na folha do evento`.

### Task 10: integração na folha e na lista (qa, frontend)

**Ficheiros:** Modificar `FolhaDoEvento.tsx`, `EventosGestao.tsx`; criar `EventosGestao.cartaz.test.tsx`.

- [ ] Testes primeiro: no modo editar a secção aparece entre a descrição e a pré-visualização; enviar atualiza o evento na lista certa (próximos, rascunhos ou arquivo) **sem** fechar a folha nem perder o que se escreveu no título; o aviso «Cartaz enviado/trocado/retirado» aparece; a guarda de saída não pergunta nada por um cartaz já enviado, pergunta por um cartaz escolhido e não enviado, e continua a perguntar se o título mudou; a `PreVisualizacao` passa a dizer que há cartaz logo a seguir a enviar; um `404 evento_inexistente` no cartaz fecha a folha e recarrega a lista, como no `PATCH`.
- [ ] `haAlteracoes` ganha o terceiro argumento (teste em `formulario.test.ts`). `FolhaDoEvento` guarda o `escolhido` e recebe `aoMudarCartaz(evento, aviso)`, que passa à secção. O `aberto` do `Formulario` passa a ler a `imagem` do evento atualizado sem mudar a `key` (a `key` é o id: não se remonta).
- [ ] O cabeçalho do `FolhaDoEvento.tsx` («O cartaz só se lê») e o do `gestao-eventos.ts` acompanham.
- [ ] `npm test -- --run src/pages/gestao/eventos` verde; os testes existentes da F4-03 passam sem mudar (se algum mudar, comentário «F4-07 (ADR 0028)»).
- [ ] Commit: `feat(gestao): o cartaz atualiza a folha e a lista dos eventos`.

### Task 11: criar com cartaz (qa, frontend)

**Ficheiros:** Modificar `FolhaDoEvento.tsx`, `EventosGestao.tsx`, `textos.ts`; criar `EventosGestao.criar-com-cartaz.test.tsx`.
**Interfaces:** `ModoDaFolha` com `cartazPorEnviar`, `aoCriar(novo, cartaz)`, `ResultadoDaFolha` com `criado-sem-cartaz` (mapa acima).

A sequência (ADR 0028, «Pôr o cartaz ao criar»), no `aoCriar` do `EventosGestao`:

1. `criarEvento(novo)`. Falhou → o que a F4-03 já faz (erros nos campos, sem resposta nunca reenvia). Sem resposta e com cartaz escolhido, a linha diz também que o cartaz ficou por juntar.
2. Sem cartaz → o que a F4-03 já faz.
3. Com cartaz → `enviarCartaz(evento.id, cartaz)`. Correu bem → recarrega a lista, fecha a folha, aviso de hoje.
4. Falhou com `401` → `aoPerderSessao()` (o evento existe; o cartaz junta-se depois).
5. Falhou com outro erro ou sem resposta → recarrega a lista e devolve `{ tipo: "criado-sem-cartaz", evento, erro }`; o `EventosGestao` põe a folha em `{ tipo: "editar", evento, cartazPorEnviar: { escolhido, erro } }`.

- [ ] Testes primeiro, cada um a contar os pedidos por método e caminho:
  - criar com cartaz, tudo bem → um `POST`, um `PUT` para o id devolvido, com o `Blob` do `reduzir()`; a folha fecha; o evento na lista tem `imagem`;
  - o `PUT` responde `400 imagem_invalida` → um `POST`, um `PUT`; a folha continua aberta, com o título de editar, os campos com o que se escreveu, a pré-visualização do cartaz escolhido, o erro do cartaz e «Enviar cartaz»; o evento está na lista (rascunhos ou próximos, conforme o botão);
  - a seguir, tocar em «Enviar cartaz» → mais um `PUT` e **nenhum** `POST`; tocar em «Guardar alterações» sem mudar nada → nenhum `POST`;
  - o `PUT` sem resposta → igual ao `400`, com a frase de «não sei se ficou guardado»;
  - o `PUT` com `401` → `aoPerderSessao`, um `POST`, um `PUT`;
  - o `POST` sem resposta → nenhum `PUT`, nenhum segundo `POST`, a linha diz o que se encontrou e que o cartaz ficou por juntar;
  - **duplo toque** em «Publicar» (dois `click` seguidos, antes de o `POST` resolver) → um `POST` só, um `PUT` só;
  - fechar a folha de criar com só um cartaz escolhido → a pergunta de sair aparece; responder «sair» → nenhum pedido;
  - abrir «Criar» outra vez depois de fechar → sem cartaz escolhido (nada herdado da abertura anterior).
- [ ] Implementar. O `escolhido` vive na `FolhaDoEvento` e recomeça a cada abertura **exceto** na passagem de criar para editar, em que chega pelo `cartazPorEnviar`. O `Formulario` remonta (a `key` passa de `criar` a `editar-<id>`) e enche-se a partir do evento devolvido pelo `POST`, que é o que o dono escreveu.
- [ ] Os botões de criar ficam ocupados do `POST` até ao fim do `PUT`; um segundo toque não faz nada (guarda num `ref`, não só no estado, para dois `click` no mesmo tique).
- [ ] `npm test -- --run src/pages/gestao/eventos` verde.
- [ ] Commit: `feat(gestao): pôr o cartaz ao criar o evento`.

### Task 12: ponta a ponta, axe e capturas (qa, frontend, ui-ux)

**Ficheiros:** Modificar `frontend/e2e/apoio/gestao-eventos.ts` (o servidor fingido aceita `PUT`/`DELETE …/cartaz`, guarda o nome no estado partilhado com `/api/eventos` e serve `/media/cartaz-*.webp` com uma imagem de teste), `frontend/src/testes/eventos.ts`; criar `frontend/e2e/gestao-eventos-cartaz.spec.ts`, `frontend/e2e/capturas-f407.spec.ts`, `docs/ecras/capturas/F4-07/*.png`.

- [ ] **O «Feito quando» no browser**, a 390×844 com toque: entrar, abrir um evento publicado, escolher um PNG (`setInputFiles` com `buffer`), ver a pré-visualização, «Enviar cartaz» → o pedido é `PUT` multipart com `X-Tomazia` (contar: um); abrir `/` e ver no cartão do evento a `<img>` com `src="/media/cartaz-…webp"`, `alt` igual ao título, e `naturalWidth > 0`.
- [ ] **Criar com cartaz:** «Criar evento», preencher, escolher um PNG, ver a pré-visualização com o corte 3:2, «Publicar» → um `POST` e um `PUT` → abrir `/` e ver o cartão do evento novo com a `<img>` do cartaz (`naturalWidth > 0`).
- [ ] **Criar com cartaz que o servidor recusa** (o servidor fingido responde `400 imagem_invalida` ao `PUT`): o evento aparece na lista e em `/` (sem cartaz), a folha continua aberta em modo editar com o erro à vista e o cartaz na pré-visualização; «Enviar cartaz» com o servidor já a aceitar → `/` com o cartaz. Um `POST` só em todo o teste.
- [ ] **Duplo toque:** `dblclick` em «Publicar» com o servidor fingido a atrasar o `POST` → um `POST`, um evento na lista.
- [ ] Um ficheiro de texto com nome `.jpg` → erro na secção, **zero** pedidos ao `…/cartaz`.
- [ ] O servidor fingido a responder `400 imagem_invalida` → a frase da Task 1.
- [ ] Retirar: «Retirar cartaz» → folha com «Tem a certeza?» → confirmar → `DELETE` (um) → `/` sem `<img>` no cartão.
- [ ] axe sem violações sérias em cada estado e com a folha de retirar aberta (Q-03); `Tab` por todos os controlos novos com anel visível e alvos ≥ 44 px (Q-04); nenhum dourado com a folha aberta (`medirNaFolha`, com `provaDoMedidor`).
- [ ] CSP de produção: com `servir-com-csp.ts`, escolher e pré-visualizar não dá violação nenhuma (`securitypolicyviolation` contado: zero).
- [ ] Capturas 390×844: folha de criar com cartaz escolhido, folha depois de criar com o cartaz recusado, folha sem cartaz, com pré-visualização, a enviar, com cartaz, com erro, folha «Retirar o cartaz?», e a inicial com o cartão do evento com cartaz. Copiar à mão de `test-results/capturas/` para `docs/ecras/capturas/F4-07/`. A ui-ux confirma-as contra o `F4-07.md`.
- [ ] Agora sim, o pesado: `npx playwright test`, `npm test -- --run` (com `build-de-producao.test.ts` e `orcamento-q02.test.ts`), `VITE_URL_PUBLICA=https://new.bardatomazia.pt npm run build`, `npm run size`. O pacote público não cresce.
- [ ] Commit: `test(e2e): cartaz do evento de ponta a ponta e capturas`.

### Task 13: documentação e verificação final (arquiteto, qa)

**Ficheiros:** Modificar `docs/ESPECIFICACAO.md`, `docs/TAREFAS.md`, `docs/decisoes/0028-…md`.

- [ ] Especificação: na tabela da API, a linha `PUT`, `DELETE /gestao/eventos/{id}/cartaz` («Enviar, trocar e retirar o cartaz; ADR 0028», Admin); a seguir ao parágrafo «Fotos:», um parágrafo «Cartaz:» (mesmo pipeline, lado maior 1600, `media/cartaz-<uuid>.webp`, o antigo apagado depois do `commit` só se for da app e mais nenhum evento o usar); no ecrã Eventos da gestão, «pôr o cartaz ao criar; enviar, trocar e retirar o cartaz» nas ações.
- [ ] `TAREFAS.md`, F4-07: «Plano: `docs/superpowers/plans/2026-12-02-F4-07-cartaz-do-evento.md`; ADR 0028.»
- [ ] `/verificar` verde; `backend/tests/seguranca` verde.
- [ ] `/pronto-para-merge`: revisor-codigo, **revisor-seguranca** (obrigatório) e ui-ux com APROVADO. O PR leva as capturas 390×844 e a linha «sem dependências novas».
- [ ] Commit: `docs(especificacao): cartaz do evento (ADR 0028)`.

## Ordem dos agentes

ui-ux e dominio-bar (Task 1) → qa (Task 2) → backend (Tasks 3 a 6) → frontend (Task 7) → qa e frontend (Tasks 8 a 11, testes primeiro em cada uma; a 11 depois da 10, porque usa a secção já integrada) → qa, frontend e ui-ux (Task 12) → arquiteto e qa (Task 13) → revisores. O backend acaba antes do frontend começar: há contrato novo, e os tipos saem do OpenAPI dele.

## Fora desta tarefa

- Mostrar cartazes verticais inteiros no público (decidido: corte 3:2).
- `Cache-Control` para `media/` no `htaccess.exemplo` (o ADR 0022 já o deixou de fora; os nomes novos são imutáveis, por isso seria seguro, mas é `deploy/` e mantém-se à mão).
- Limpar os ficheiros importados do site antigo que deixem de ser usados (decidido: ficam).
- Passar o `POST /fotos` a usar o `ler_ficheiro` de `app/envio.py`.
- O «×» inerte durante um pedido (F4-10).
