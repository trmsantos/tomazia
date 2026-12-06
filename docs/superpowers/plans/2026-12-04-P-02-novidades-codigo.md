# P-02 Novidades com código por email: plano de implementação

> **Para agentes:** SUB-SKILL OBRIGATÓRIA: superpowers:subagent-driven-development (recomendado) ou superpowers:executing-plans, tarefa a tarefa. Passos com caixas (`- [ ]`).

**Objetivo:** três rotas públicas, `POST /novidades`, `POST /novidades/confirmar` e `POST /novidades/cancelar`, que só escrevem em `clientes` depois de a pessoa escrever o código de 6 dígitos que lhe chegou por email. O envio é por SMTP com a biblioteca padrão. Os limites contam tentativas antes do envio. O contrato fica gerado para a P-04.
**Arquitetura:** duas tabelas novas (`inscricoes_pendentes`, `tentativas_de_novidades`) e um índice único sobre `lower(email)` em `clientes`, numa migração que só acrescenta. Há um módulo de envio, `app/email.py`, com três enviadores: SMTP, pasta e memória (este só nos testes). A entrada valida-se no serviço, e não no Pydantic, porque cada campo tem a sua frase (desenho 7.11): o esquema declara os tipos, e o serviço decide o 422 e o 409. Os limites seguem o padrão do ADR 0018: uma leitura barata, um `INSERT` com `commit` e uma recontagem com `>`. A confirmação é atómica por `DELETE` condicional, como a moderação de fotos.
**Stack:** FastAPI + Pydantic v2 + SQLAlchemy 2 + Alembic (pytest), `smtplib`, `email` e `hmac` da biblioteca padrão. No frontend, só `npm run gerar-api`.
**Spec:** `docs/superpowers/specs/2026-11-30-inicial-ementa-novidades-design.md`, secções 4, 7, 9, 10 e 11 (ponto 1), aprovado pelo Tomás em 2026-11-30. ADR 0027. Decisões do Tomás de 2026-12-04, no fim deste plano, que mandam sobre o desenho onde forem diferentes.

## Restrições globais

- **Regras do `CLAUDE.md`:**
  - nunca ler, criar nem alterar um `.env` nem o `bd_teste.db`. O `backend/.env.example` é o único ficheiro de ambiente que se toca;
  - nunca falar com o servidor nem com o SMTP real;
  - migrações só acrescentam;
  - sem dependências novas, nem de desenvolvimento: o servidor SMTP falso dos testes faz-se sobre `socketserver`;
  - `frontend/src/lib/api/` e `backend/requirements.txt` nunca se editam à mão.
- **Nenhum email real sai dos testes nem do desenvolvimento.** Nos testes, uma fixture `autouse` troca o enviador por memória, e outra faz rebentar a construção de `smtplib.SMTP` e de `smtplib.SMTP_SSL`. Em desenvolvimento, `EMAIL_ENVIO=pasta` é a omissão.
- **Certificado SMTP sempre verificado:** `ssl.create_default_context()`. Nunca `_create_unverified_context`, `check_hostname = False` nem `CERT_NONE`.
- **Nada em claro nos registos nem na BD:** o código, o email, o token e a password SMTP. Na BD ficam só `hmac` (etiquetas `b"codigo.v1"` e `b"email.v1"`) e o `ip_hash` de sempre (`b"ip.v1"`). Uma exceção do `smtplib` pode trazer o endereço (`SMTPRecipientsRefused`). Por isso o `ErroDeEnvio` leva só o nome da classe e levanta-se `from None`, e nenhum código desta tarefa usa `logger.exception`.
- **O nome escrito no formulário nunca entra num email** (desenho, secção 4).
- **Regra 10:**
  - "não há pendente" e "a consulta falhou" nunca dão o mesmo resultado. Um erro da BD é um `500`, nunca um `400` nem um `204`;
  - "não enviei" nunca é "enviei": uma falha de SMTP no pedido de código é `503` e apaga o pendente;
  - todo o teste de "nada foi enviado" ou de "nada foi escrito" tem um controlo positivo no mesmo ficheiro.
- **Texto visível:** as frases do desenho 7.11 ficam letra a letra. As frases novas desta tarefa (Task 1) passam pelo dominio-bar. Usa-se «menu», nunca «ementa» (regra 6), mas nenhum texto desta tarefa fala do menu.
- **Limites, em constantes de `app/services/novidades.py`** (nunca no `.env`):

  | Limite | Valor |
  | --- | --- |
  | Códigos por IP | 20 por hora |
  | Códigos por email | 3 por hora e 6 por 24 horas |
  | Emails no total | **50 por hora** (decidido pelo Tomás em 2026-12-04; ver a decisão A) |
  | Validade do código | 15 minutos |
  | Tentativas por código | 5; à quinta errada o pendente apaga-se |
  | Confirmações por IP | 30 por hora |
  | As linhas de `tentativas_de_novidades` | apagam-se ao fim de 24 horas |

- **O `.env` do servidor é do Tomás.** Os valores de `mail.bardatomazia.pt`, da porta 465 e de `newsletter@bardatomazia.pt` entram só no `backend/.env.example` e nos documentos. A password nunca entra em lado nenhum do repositório.
- **Não tocar:**
  - o `frontend/` fora de `frontend/src/lib/api/gerado/esquema.ts`, que se regenera. O cartão é da P-04 e a privacidade é da P-03;
  - `deploy/`, `.github/`, `CLAUDE.md`;
  - `app/limite_do_corpo.py`: os 64 KiB chegam;
  - `tentativas_de_envio` e o limite das fotos. Só o `hash_do_ip` passa a usar um auxiliar partilhado, e o comportamento fica igual.

## Foco da revisão

1. **O mesmo email escrito de formas diferentes.** " Ana@Exemplo.PT", "ana@exemplo.pt" e um "joão@…" em NFD são a mesma pessoa:
   - para o limite por email;
   - para o pendente;
   - para "já inscrito";
   - para o índice `lower(email)`.

   Testes: Task 6 (normalização) e Task 7 (S-08 com a variante em maiúsculas de um cliente existente).
2. **O SMTP falha de três maneiras** (o servidor recusa o destinatário, a ligação é recusada e um certificado inválido): o resultado é `503`, sem pendente e sem o endereço no registo. Testes: Task 5 (`EnviadorSmtp` contra o servidor falso) e Task 7 (`503` com `caplog`).
3. **Um consentimento que não é `true`** (`"true"`, `1` ou ausente) dá `422` e nunca é aceite. O Pydantic, em modo lax, converte `"true"` em `True`, por isso o campo é `StrictBool`. Teste: Task 7.
4. **Duplo toque em "Confirmar".** O segundo pedido, com o mesmo código certo, dá `400` e há um cliente só. Não pode dar `200` por o email já estar inscrito, porque isso respondia a quem adivinha se um email é cliente. A P-04 tem de desligar o botão durante o pedido. Teste: Task 9.
5. **Um `.env` de produção incompleto ou com o marcador.** O `SMTP_PASSWORD` igual ao marcador do `.env.example`, um `URL_PUBLICA` em `http://` ou com barra no fim, um obrigatório vazio ou `EMAIL_ENVIO=pasta` recusam arrancar, com a frase a nomear a variável. Um `SEGREDO_SESSAO` mau continua a ser o primeiro erro dito. Teste: Task 4.

---

## Mapa de ficheiros

| Ação | Caminho | Responsabilidade |
| --- | --- | --- |
| Modificar | `docs/superpowers/specs/2026-11-30-inicial-ementa-novidades-design.md`, `docs/TAREFAS.md`, `docs/ESPECIFICACAO.md`, `docs/decisoes/0027-…md` | Decisões de 2026-12-04, P-06, contrato e S-08 |
| Modificar | `backend/tests/apoio_esquema.py`, `tests/test_apoio_esquema.py` | `indices()` com `index_xinfo` |
| Criar | `backend/app/models/novidades.py` | `InscricaoPendente`, `TentativaDeNovidades` |
| Modificar | `backend/app/models/clientes.py`, `app/models/__init__.py` | Índice `ux_clientes_email_minusculas`; exportar os modelos |
| Criar | `backend/migrations/versions/<rev>_novidades_com_codigo.py` | Duas tabelas e o índice |
| Modificar | `backend/tests/test_migracao_inicial.py`, `tests/modelos/conftest.py`, `tests/apoio_http.py` | Tabelas, restrições e omissões esperadas |
| Modificar | `backend/app/config.py`, `backend/.env.example`, `tests/conftest.py`, `tests/test_config.py` | Variáveis de email e validador de produção |
| Modificar | os testes que arrancam em produção (Task 4) | Ganham as variáveis de email falsas |
| Criar | `backend/app/email.py` | `Mensagem`, `ErroDeEnvio`, enviadores |
| Criar | `backend/tests/apoio_email.py`, `tests/test_email.py` | Memória, SMTP proibido, servidor SMTP falso |
| Modificar | `backend/app/services/limites.py` | `hmac_com_etiqueta` (o `hash_do_ip` passa a usá-lo) |
| Criar | `backend/app/services/novidades_entrada.py` | Nome, email, telemóvel, consentimento, termos |
| Criar | `backend/app/schemas/novidades.py`, `app/services/novidades.py`, `app/routers/novidades.py` | Contrato, fluxo e rotas |
| Modificar | `backend/app/main.py` | Montar o router |
| Modificar | `backend/app/routers/gestao.py` | Limpeza preguiçosa em `GET /gestao/clientes` e `GET /gestao/resumo` |
| Modificar | `backend/app/schemas/erros.py` | Docstring: `segundos_em_falta` também nos `429` das fotos e das novidades |
| Modificar | `backend/tests/apoio_publico.py` | `CONTRATO_PUBLICO` com as três rotas |
| Criar | `backend/tests/apoio_novidades.py`, `tests/novidades/{__init__,conftest}.py` e `test_*.py` | Comportamento |
| Criar | `backend/tests/seguranca/test_*.py` (lista em cada task) | Secção 10 do desenho |
| Regenerar | `frontend/src/lib/api/gerado/esquema.ts` | `npm run gerar-api` |

## Interfaces partilhadas

Definidas nas Tasks 3 a 9 e usadas nas seguintes. Não mudam depois.

```py
# app/config.py — Definicoes ganha (omissões de desenvolvimento):
email_envio: Literal["smtp", "pasta"] = "pasta"
smtp_servidor: str = ""
smtp_porta: int = 465
smtp_seguranca: Literal["ssl", "starttls"] = "ssl"
smtp_utilizador: str = ""
smtp_password: SecretStr = SecretStr("")
email_remetente: str = ""
url_publica: str = ""
@property
def emails_dir(self) -> Path: ...                  # data_dir / "emails"
SMTP_PASSWORD_PLACEHOLDER_ENV_EXAMPLE = "<password-da-caixa-newsletter>"

# app/email.py
TIMEOUT_SMTP_SEGUNDOS = 10
class Mensagem(NamedTuple):
    para: str
    assunto: str
    corpo: str                                     # texto simples
class ErroDeEnvio(Exception): ...                  # str() nunca leva o endereço
class Enviador(Protocol):
    def enviar(self, mensagem: Mensagem) -> None: ...   # levanta ErroDeEnvio
def construir_mensagem(mensagem: Mensagem, remetente: str) -> EmailMessage: ...
class EnviadorSmtp:
    def __init__(self, *, servidor: str, porta: int, seguranca: Literal["ssl", "starttls"],
                 utilizador: str, password: SecretStr, remetente: str) -> None: ...
class EnviadorParaPasta:
    def __init__(self, pasta: Path, remetente: str) -> None: ...
def construir_enviador(definicoes: Definicoes) -> Enviador: ...
def obter_enviador() -> Enviador: ...              # return construir_enviador(obter_definicoes())

# app/models/novidades.py
TIPO_CODIGO = "codigo"; TIPO_CONFIRMACAO = "confirmacao"; TIPO_BOAS_VINDAS = "boas_vindas"
class InscricaoPendente(Base): ...                 # "inscricoes_pendentes", colunas do desenho 7.4
class TentativaDeNovidades(Base): ...              # "tentativas_de_novidades"

# app/services/limites.py
def hmac_com_etiqueta(etiqueta: bytes, valor: str) -> str: ...   # hex, chave derivada do segredo_sessao

# app/schemas/novidades.py
VERSAO_DOS_TERMOS = "2026-12-04"
class PedidoNovidades(BaseModel):                  # extra="forbid"
    nome: str
    email: str
    telemovel: str | None = None
    consentimento: Annotated[StrictBool, WithJsonSchema({"type": "boolean", "enum": [True]})]
    versao_termos: Annotated[str, WithJsonSchema({"type": "string", "enum": [VERSAO_DOS_TERMOS]})]
    website: str = ""
class RespostaNovidades(BaseModel):
    estado: Literal["codigo_enviado"] = "codigo_enviado"
class PedidoConfirmar(BaseModel):                  # extra="forbid"
    email: str
    codigo: Annotated[str, StringConstraints(pattern=r"^[0-9]{6}$")]
class RespostaConfirmar(BaseModel):
    estado: Literal["inscrito"] = "inscrito"
class PedidoCancelar(BaseModel):                   # extra="forbid"
    token: Annotated[str, StringConstraints(min_length=32, max_length=64)]

# app/services/novidades_entrada.py
@dataclass(frozen=True)
class Inscricao:
    nome: str; email: str; telemovel: str | None; versao_termos: str
def normalizar_nome(valor: str) -> str: ...                     # 422 campo "nome"
def normalizar_email(valor: str) -> str: ...                    # 422 campo "email"
def normalizar_telemovel(valor: str | None) -> str | None: ...  # 422 campo "telemovel"
def validar_pedido(pedido: PedidoNovidades) -> Inscricao: ...
# ordem: nome → email → telemovel → consentimento (422) → versao_termos (409)

# app/services/novidades.py (os limites, as frases e os textos dos emails ficam aqui)
def hash_do_email(email: str) -> str: ...
def hash_do_codigo(codigo: str) -> str: ...
def ligacao_de_cancelar(token: str) -> str: ...    # f"{url_publica}/novidades/cancelar#{token}"
def limpar_expirados(sessao: Session, agora: datetime) -> None: ...
def pedir_codigo(sessao: Session, pedido: PedidoNovidades, ip_hash: str,
                 enviador: Enviador, agora: datetime) -> None: ...  # 422/409/429/503
def confirmar(sessao: Session, pedido: PedidoConfirmar, ip_hash: str,
              enviador: Enviador, agora: datetime) -> None: ...     # 400/429
def cancelar(sessao: Session, token: str) -> None: ...

# app/routers/novidades.py: chama agora_utc() pelo nome do módulo e passa-o ao serviço
router = APIRouter(tags=["novidades"])
```

```py
# tests/apoio_email.py
class EnviadorEmMemoria:  mensagens: list[Mensagem]; falhar: bool   # falhar → ErroDeEnvio("falha simulada")
class SmtpProibidoNosTestes(AssertionError): ...    # AssertionError: o EnviadorSmtp não a engole
SMTP_ORIGINAL = smtplib.SMTP; SMTP_SSL_ORIGINAL = smtplib.SMTP_SSL   # capturados à importação
class ServidorSmtpFalso: ...    # contexto; 127.0.0.1, porta 0; .logins, .remetentes, .destinatarios, .dados, .recusar_destinatario
AMBIENTE_DE_EMAIL_DE_PRODUCAO: dict[str, str]       # valores falsos em exemplo.invalid
LINHAS_DE_EMAIL_DE_PRODUCAO: str                    # o mesmo, como linhas de um .env

# tests/conftest.py (autouse)
def emails_enviados(monkeypatch) -> EnviadorEmMemoria    # troca app.email.construir_enviador
def _smtp_proibido(monkeypatch) -> None                  # smtplib.SMTP / SMTP_SSL rebentam

# tests/apoio_novidades.py
CORPO_VALIDO: dict[str, object]   # nome "Ana Teste", email "ana@exemplo.pt", telemovel "912 345 678", consentimento True, versao_termos VERSAO_DOS_TERMOS, website ""
def pedir_codigo(cliente: TestClient, **mudancas: object) -> httpx.Response
def confirmar(cliente: TestClient, email: str, codigo: str) -> httpx.Response
def cancelar(cliente: TestClient, token: str) -> httpx.Response
def codigo_do_ultimo_email(emails: EnviadorEmMemoria) -> str      # rebenta se não houver exatamente um código
def token_do_ultimo_email(emails: EnviadorEmMemoria) -> str
def semear_tentativas(sessao: Session, *, tipo: str, quantas: int, ip_hash: str,
                      email_hash: str | None, criada_em: datetime) -> None
def contar(motor: Engine, tabela: str) -> int
MODULOS_COM_RELOGIO_NOVIDADES = ("app.routers.novidades",)
def fixar_relogio_novidades(monkeypatch, instante: datetime) -> RelogioFixo   # o padrão de fixar_relogio_fotos
```

---

### Task 1: decisões de 2026-12-04, P-06 e especificação (arquiteto; o dominio-bar valida as frases novas)

**Ficheiros:**
- Modificar: `docs/superpowers/specs/2026-11-30-inicial-ementa-novidades-design.md`
- Modificar: `docs/TAREFAS.md`
- Modificar: `docs/ESPECIFICACAO.md`
- Modificar: `docs/decisoes/0027-novidades-confirmadas-por-codigo-enviado-por-email.md`

**Interfaces:** produz as frases que a Task 6, a 8 e a 9 põem nas constantes.

- [ ] **Desenho:**
  - 7.3: "60 por hora" passa a "50 por hora (decidido pelo Tomás em 2026-12-04)", com a nota "conta todos os emails que o site envia: códigos, «já inscrito» e boas-vindas; as boas-vindas nunca se recusam, mas contam" (decisão A);
  - 7.8: "o limite global de 60" passa a 50;
  - 3: "Enviar newsletters…" ganha "o envio pela gestão é a P-06 (decisão do Tomás de 2026-12-04), com desenho e ADR próprios";
  - 11, ponto 1: a caixa é `newsletter@bardatomazia.pt`, o servidor `mail.bardatomazia.pt`, a porta 465 com SSL implícito, e o utilizador é o endereço completo;
  - 12, P-02: sai o parágrafo "Bloqueada, só no merge…";
  - 13: as perguntas 4 e 5 saem de "Em aberto" e passam a "Decidido pelo Tomás em 2026-12-04", com os valores acima e o limite de 50 por hora.
- [ ] **`TAREFAS.md`:**
  - P-02: a linha "Bloqueada…" passa a "Perguntas 4 e 5 respondidas pelo Tomás em 2026-12-04", com os mesmos valores. O "Manual antes do merge" fica;
  - acrescenta "Plano: `docs/superpowers/plans/2026-12-04-P-02-novidades-codigo.md`";
  - o parágrafo "P-01 a P-05 vêm do desenho…" deixa de dizer que a 4 e a 5 bloqueiam.
- [ ] **`TAREFAS.md`, a P-06 nova, logo a seguir à P-04:**

```
### P-06 Enviar novidades pela gestão

- **Decidido pelo Tomás em 2026-12-04.** Fora da P-02. Precisa de desenho próprio e de um ADR antes de começar: até lá, a especificação continua a pôr o envio de novidades fora da v1.
- **Depende de:** P-02 e P-04.
- **Faz:** o dono escreve uma novidade na gestão, vê a pré-visualização e envia um teste para si próprio. Depois envia a todos os inscritos confirmados, em lotes que respeitam os 50 emails por hora, por uma tarefa cron do cPanel, e vê o progresso do envio. Cada email leva a ligação para cancelar.
```

  Na lista 2 da ordem, depois da P-04: "→ P-06 Enviar novidades pela gestão (depois do desenho próprio; onde entra é do Tomás)".
- [ ] **`ESPECIFICACAO.md`:**
  - modelo de dados: `clientes` diz "email (único; também único em minúsculas, `ux_clientes_email_minusculas`)";
  - linhas novas `inscricoes_pendentes` (os campos do desenho 7.4) e `tentativas_de_novidades` (`id`, `tipo` em `codigo`, `confirmacao` ou `boas_vindas`, `ip_hash`, `email_hash`, `criada_em`; apagadas ao fim de 24 h; ADR 0027);
  - API: a linha passa a "`POST /novidades`, `POST /novidades/confirmar`, `POST /novidades/cancelar` | Pedir o código (`202` igual para todos), confirmar o código, cancelar por token (ADR 0027) | Público, com limites";
  - S-08: "`POST /novidades` e `POST /novidades/confirmar` com o email de outra pessoa".
- [ ] **ADR 0027:** uma linha "Nota de 2026-12-04" por baixo da "Nota da aprovação":

  > O limite total passa de 60 a 50 emails por hora, e conta todos os emails do site. O remetente é `newsletter@bardatomazia.pt`, por `mail.bardatomazia.pt`:465 com SSL. O envio pela gestão é a P-06. Estes são pormenores que a nota da aprovação já admitia, e por isso não há ADR novo.
- [ ] **Frases novas, para o dominio-bar validar** (Q-05). Se o dominio-bar recusar alguma, **para-se aqui e pergunta-se ao Tomás**.
  - `429`, por IP: "Já foram pedidos muitos códigos a partir desta rede. Tenta outra vez daqui a pouco."
  - `429`, por email: "Já pediste vários códigos. Tenta outra vez daqui a pouco." (é a do desenho)
  - `429`, total: "Estamos a receber muitos pedidos neste momento. Tenta outra vez daqui a pouco."
  - `429`, confirmações: "Já tentaste confirmar muitas vezes. Tenta outra vez daqui a pouco."
  - Nome longo: "O nome tem no máximo 80 caracteres."
- [ ] Commit:
```
docs(novidades): decisões de 2026-12-04, P-06 e contrato na especificação

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

### Task 2: `indices()` com `index_xinfo` (qa, backend)

**Ficheiros:** Modificar `backend/tests/apoio_esquema.py` e `backend/tests/test_apoio_esquema.py`.
**Interfaces:**
- Produz `indices()`. Cada coluna é descrita assim:
  - o nome, mais ` COLLATE <x>` se a collation não for `BINARY`, mais ` DESC` se for descendente;
  - num índice de expressão, `expr:<texto do item no sql>`, com os espaços colapsados.
- Os quatro testes atuais de `TestIndices` não mudam.

- [ ] Escrever em `TestIndices`:

```py
def test_distingue_a_expressao(self, tmp_path):
    baixo = self._criar_indice(tmp_path / "l.db", "CREATE UNIQUE INDEX ix_produtos_x ON produtos (lower(a))")
    alto = self._criar_indice(tmp_path / "u.db", "CREATE UNIQUE INDEX ix_produtos_x ON produtos (upper(a))")
    assert apoio_esquema.indices(baixo) != apoio_esquema.indices(alto)
    assert apoio_esquema.indices(baixo) == {("ix_produtos_x", "produtos", 1, 0, ("expr:lower(a)",))}

def test_varias_expressoes_e_colunas_por_ordem(self, tmp_path): ...
    # "(a+b, lower(a), b)" → ("expr:a+b", "expr:lower(a)", "b")

def test_distingue_a_collation_e_a_ordem(self, tmp_path): ...
    # "(a COLLATE NOCASE)" → ("a COLLATE NOCASE",); "(a DESC)" → ("a DESC",); "(a)" → ("a",)

def test_partial_com_parenteses_no_where(self, tmp_path): ...
    # "(lower(a)) WHERE (b > 0)" → ("expr:lower(a)",) e parcial 1

def test_rebenta_com_coluna_sem_nome_que_nao_sabe_explicar(self) -> None:
    with pytest.raises(RuntimeError, match="cid -1"):
        apoio_esquema._descrever_coluna_do_indice(cid=-1, nome=None, descendente=0, collation="BINARY", item_do_sql="x")
```

- [ ] Correr `cd backend && uv run pytest tests/test_apoio_esquema.py -q`. Os testes novos falham: hoje sai `"<expressão>"`, e a função auxiliar não existe.
- [ ] Implementar em `apoio_esquema.py`:
  - `_itens_do_indice(sql: str) -> list[str]`: vai do primeiro `(` até ao `)` que o fecha, contando a profundidade e ignorando o que está entre aspas, e parte nas vírgulas de profundidade 0;
  - `_descrever_coluna_do_indice(*, cid: int, nome: str | None, descendente: int, collation: str, item_do_sql: str | None) -> str`. Com `cid == -2` dá `expr:` mais o item. Com `nome` presente, usa o nome e os sufixos. Em qualquer outro caso levanta `RuntimeError`, com o `cid` na mensagem;
  - `indices()` lê `PRAGMA index_xinfo` só com `key = 1` e lê o `sql` do índice em `sqlite_master` só quando aparece um `cid == -2`;
  - a docstring de `indices()` perde o parágrafo "O que isto ainda não compara: a collation", e a de `esquema_normalizado` também.
- [ ] Correr `uv run pytest tests/test_apoio_esquema.py tests/test_migracao_inicial.py -q`, que passa.
- [ ] Commit: `test(esquema): índices comparados com index_xinfo, expressões e collation` + `Co-Authored-By`.

### Task 3: tabelas novas, índice em minúsculas e migração (backend)

**Ficheiros:**
- Criar: `backend/app/models/novidades.py` e `backend/migrations/versions/<rev>_novidades_com_codigo.py`
- Modificar: `app/models/clientes.py`, `app/models/__init__.py`, `tests/test_migracao_inicial.py`, `tests/modelos/conftest.py`, `tests/apoio_http.py`
- Criar: `tests/modelos/test_novidades.py`

**Interfaces:** produz `InscricaoPendente`, `TentativaDeNovidades` e as constantes `TIPO_*`. As colunas são as do desenho 7.4, com três acrescentos:
- `tentativas_falhadas` com `server_default="0"`;
- o `tipo` aceita também `boas_vindas` (decisão A);
- índices em `tentativas_de_novidades.ip_hash`, `.email_hash` e `.criada_em`.

Nomes pela convenção de `app/db.py`:
- `ck_inscricoes_pendentes_tentativas_falhadas_nao_negativas`;
- `ck_tentativas_de_novidades_tipo_valido`;
- `uq_inscricoes_pendentes_email`.

- [ ] Testes em `tests/test_migracao_inicial.py`:
  - `TABELAS_ESPERADAS` ganha as duas tabelas;
  - `RESTRICOES_ESPERADAS` ganha `pk_inscricoes_pendentes`, `pk_tentativas_de_novidades`, `uq_inscricoes_pendentes_email` e os dois `ck_` acima;
  - os valores por omissão ganham `inscricoes_pendentes.criada_em: CURRENT_TIMESTAMP`, `inscricoes_pendentes.tentativas_falhadas: 0` e `tentativas_de_novidades.criada_em: CURRENT_TIMESTAMP`.

  As listas de tabelas de `tests/modelos/conftest.py` e `tests/apoio_http.py` ganham as duas.
- [ ] Testes novos:

```py
# tests/test_migracao_inicial.py
def test_upgrade_desde_a_revisao_anterior_mantem_os_dados(tmp_path):
    # alembic upgrade 949af696a406; INSERT em clientes (2 linhas com emails distintos),
    # categorias e produtos; alembic upgrade head → 0; as linhas estão iguais;
    # ("ux_clientes_email_minusculas", "clientes", 1, 0, ("expr:lower(email)",)) em apoio_esquema.indices(bd)

def test_o_indice_em_minusculas_recusa_o_mesmo_email_com_maiusculas(tmp_path):
    # BD em head; INSERT "ana@exemplo.pt" passa; INSERT "Ana@Exemplo.pt" (outro token) → sqlite3.IntegrityError

# tests/modelos/test_novidades.py (sobre o `motor` das duas origens)
# tentativas_falhadas = -1 → IntegrityError; tipo "outro" → IntegrityError;
# dois pendentes com o mesmo email → IntegrityError; tipo "boas_vindas" é aceite
```

- [ ] Correr os testes acima, que falham porque os modelos não existem.
- [ ] Escrever `app/models/novidades.py` (com a docstring a explicar porque é que estas linhas se apagam ao fim de 24 h, ao contrário do ADR 0018) e o índice em `clientes.py`:

  `Index("ux_clientes_email_minusculas", func.lower(Cliente.email), unique=True)`, a seguir à classe, com um comentário: "rede para um `INSERT` que não passe pela normalização; ADR 0027".

  Exportar os modelos em `__init__.py`, que passa a dizer "dez tabelas".
- [ ] Gerar a migração numa BD descartável dentro de `backend/var/`:

```bash
cd backend && mkdir -p var
BASE_DADOS_URL=sqlite:///./var/p02-autogenerate.db AMBIENTE=desenvolvimento uv run alembic upgrade head
BASE_DADOS_URL=sqlite:///./var/p02-autogenerate.db AMBIENTE=desenvolvimento uv run alembic revision --autogenerate -m "novidades com codigo"
rm var/p02-autogenerate.db*
```

  Correções à mão, como na `949af696a406`:
  - o `import app.models.tipos`;
  - se o autogenerate saltar o índice de expressão, `op.create_index("ux_clientes_email_minusculas", "clientes", [sa.text("lower(email)")], unique=True)`;
  - o `downgrade` larga o índice e as duas tabelas;
  - uma docstring com "migração aditiva (regra 7); não há clientes em produção, por isso o índice único não pode falhar ao ser criado (ADR 0027)".
- [ ] Correr `uv run pytest tests/test_migracao_inicial.py tests/modelos tests/test_apoio_esquema.py -q`, que passa. Inclui `test_o_esquema_da_migracao_e_o_dos_modelos_sao_o_mesmo`, que agora compara a expressão.
- [ ] Commit: `feat(novidades): tabelas de pendentes e tentativas, email único em minúsculas` + `Co-Authored-By`.

### Task 4: configuração do email e validador de produção (backend)

**Ficheiros:**
- Modificar: `backend/app/config.py`, `backend/.env.example`, `tests/conftest.py`, `tests/test_config.py`
- Criar: `tests/apoio_email.py` (só as duas constantes de produção) e `tests/seguranca/test_arranque_producao_exige_email.py`
- Modificar: os testes que arrancam em produção e esperam sucesso. O implementador encontra-os a correr a bateria. São, pelo menos:
  - `test_config.py::test_producao_com_segredo_sessao_proprio_arranca`;
  - `seguranca/test_arranque_producao.py::test_segredo_com_exatamente_32_caracteres_e_aceite_em_producao`;
  - `seguranca/test_arranque_passenger.py::test_producao_com_segredo_forte_arranca_e_health_responde_200` e os outros `.env` com segredo forte desse ficheiro;
  - `seguranca/test_documentacao_desligada_em_producao.py`;
  - `test_passenger_wsgi.py`.

**Interfaces:** os campos de `Definicoes` do bloco partilhado. O validador `_exigir_email_em_producao` (`mode="after"`) fica **definido depois** de `_impedir_segredo_omissao_em_producao`.

- [ ] Escrever `tests/apoio_email.py`, com `AMBIENTE_DE_EMAIL_DE_PRODUCAO`:

```py
{"EMAIL_ENVIO": "smtp", "SMTP_SERVIDOR": "mail.exemplo.invalid",
 "SMTP_PORTA": "465", "SMTP_SEGURANCA": "ssl",
 "SMTP_UTILIZADOR": "novidades@exemplo.invalid",
 "SMTP_PASSWORD": "password-de-teste-nunca-usada",
 "EMAIL_REMETENTE": "novidades@exemplo.invalid",
 "URL_PUBLICA": "https://exemplo.invalid"}
```

  O `LINHAS_DE_EMAIL_DE_PRODUCAO` é derivado deste dicionário.
- [ ] Escrever `test_arranque_producao_exige_email.py`. Cada caso põe `AMBIENTE=producao`, um `SEGREDO_SESSAO` de 48 caracteres e `AMBIENTE_DE_EMAIL_DE_PRODUCAO`, e muda uma coisa só:
  - `test_com_tudo_arranca`, o controlo positivo: `obter_definicoes()` não levanta;
  - `test_falta_uma_obrigatoria_rebenta_e_diz_qual`, parametrizado sobre `SMTP_SERVIDOR`, `SMTP_UTILIZADOR`, `SMTP_PASSWORD`, `EMAIL_REMETENTE` e `URL_PUBLICA`. Com `""` ou sem a variável, dá `pydantic.ValidationError`, e o nome da variável está em `str(erro)`;
  - `test_email_envio_pasta_rebenta`: `"EMAIL_ENVIO" in str(erro)`;
  - `test_url_publica_tem_de_ser_https_sem_barra`, parametrizado sobre `http://exemplo.invalid`, `https://exemplo.invalid/`, `https://exemplo.invalid/caminho` e `exemplo.invalid`;
  - `test_password_igual_ao_marcador_do_env_example_rebenta`, com `"<password-da-caixa-newsletter>"` e `"password-da-caixa-newsletter"`;
  - `test_segredo_mau_continua_a_ser_o_primeiro_erro`: com um segredo curto **e** sem `SMTP_*`, `"SEGREDO_SESSAO" in str(erro)`;
  - `test_a_password_nao_aparece_no_repr`: `"password-de-teste-nunca-usada" not in repr(obter_definicoes())`;
  - `test_criar_app_rebenta_sem_smtp_em_producao`: reimporta `app.main`, como o `test_arranque_producao.py`.
- [ ] Em `tests/test_config.py`:
  - em desenvolvimento, as omissões são `email_envio == "pasta"`, `smtp_porta == 465`, `smtp_seguranca == "ssl"`, `url_publica == ""` e `emails_dir == data_dir / "emails"`;
  - `test_env_example_tem_as_variaveis_de_email` lê `backend/.env.example` e tem as oito chaves. O `SMTP_PASSWORD` é exatamente `SMTP_PASSWORD_PLACEHOLDER_ENV_EXAMPLE`.
- [ ] Correr os dois ficheiros, que falham.
- [ ] Implementar em `config.py`:
  - os campos;
  - `emails_dir`;
  - o validador, que só atua em `producao`. Recusa `email_envio != "smtp"`, cada obrigatório vazio depois de `strip()`, a password igual ao marcador (normalizada com `_normalizar_segredo_para_comparacao`) e um `URL_PUBLICA` que, pelo `urlsplit`, não seja `https` com `netloc` e sem caminho, query nem fragmento. Junta **todas** as falhas numa frase em PT-PT que nomeia as variáveis e aponta para o `backend/.env.example`.
- [ ] `tests/conftest.py`: o `VARIAVEIS_DE_DEFINICOES` ganha as oito variáveis.
- [ ] `backend/.env.example`, num bloco comentado sobre as novidades (ADR 0027):

```
EMAIL_ENVIO=smtp
SMTP_SERVIDOR=mail.bardatomazia.pt
SMTP_PORTA=465
SMTP_SEGURANCA=ssl
SMTP_UTILIZADOR=newsletter@bardatomazia.pt
SMTP_PASSWORD=<password-da-caixa-newsletter>
EMAIL_REMETENTE=newsletter@bardatomazia.pt
URL_PUBLICA=https://new.bardatomazia.pt
```

  O bloco explica:
  - que a password é a da caixa criada no cPanel;
  - que o `URL_PUBLICA` muda para `https://bardatomazia.pt` na F5-02;
  - que sem estas linhas a app recusa arrancar.

  O cabeçalho do ficheiro, que diz "nunca leva valores verdadeiros", passa a "nunca leva segredos; os endereços do servidor de email e da caixa são públicos e foram decididos pelo Tomás em 2026-12-04".
- [ ] Correr `uv run pytest -q` e, em cada teste que arrancava em produção com sucesso e agora rebenta, acrescentar `AMBIENTE_DE_EMAIL_DE_PRODUCAO`, ou `LINHAS_DE_EMAIL_DE_PRODUCAO` nos `.env` escritos à mão. Nenhum teste de recusa se mexe, nenhuma asserção se afrouxa, e a bateria inteira fica verde.
- [ ] Commit: `feat(config): email das novidades e recusa de arranque sem SMTP em produção` + `Co-Authored-By`.

### Task 5: `app/email.py` e a rede dos testes (backend, qa)

**Ficheiros:**
- Criar: `backend/app/email.py`, `tests/test_email.py`, `tests/seguranca/test_smtp_real_proibido_nos_testes.py`, `tests/seguranca/test_smtp_verifica_o_certificado.py`, `tests/seguranca/test_cabecalhos_do_email_recusam_quebras_de_linha.py`
- Modificar: `tests/apoio_email.py` e `tests/conftest.py`

**Interfaces:** `app/email.py` e `tests/apoio_email.py` do bloco partilhado.
- O `EnviadorSmtp` usa sempre `smtplib.SMTP` e `smtplib.SMTP_SSL` **pelo módulo** (`smtplib.SMTP(...)`), nunca com `from smtplib import`: é o que deixa a fixture trocá-los.
- O `ssl`:
  ```py
  with smtplib.SMTP_SSL(servidor, porta, timeout=TIMEOUT_SMTP_SEGUNDOS, context=ssl.create_default_context()) as ligacao:
      ...
  ```
- O `starttls`: `smtplib.SMTP(servidor, porta, timeout=…)` e depois `ligacao.starttls(context=…)`.
- A seguir, nos dois, `login(utilizador, password.get_secret_value())` e `send_message(construir_mensagem(...))`.
- Apanha `(smtplib.SMTPException, OSError)` e faz `raise ErroDeEnvio(type(erro).__name__) from None`.
- O `construir_mensagem` usa `EmailMessage(policy=email.policy.SMTP)` e põe só `From`, `To`, `Subject`, `Date` (`email.utils.format_datetime` em UTC) e `Message-ID` (`make_msgid(domain=<domínio do remetente>)`). O corpo vai por `set_content(corpo)`, em texto simples UTF-8.
- O `EnviadorParaPasta` escreve `<pasta>/<AAAAMMDDTHHMMSS>-<uuid4>.eml`, cria a pasta e transforma um `OSError` em `ErroDeEnvio`.
- O `construir_enviador`: `pasta` dá `EnviadorParaPasta(definicoes.emails_dir, …)` e `smtp` dá `EnviadorSmtp(...)`.

- [ ] Em `tests/apoio_email.py`:
  - `EnviadorEmMemoria`;
  - `SmtpProibidoNosTestes`;
  - `SMTP_ORIGINAL` e `SMTP_SSL_ORIGINAL`;
  - `ServidorSmtpFalso`: `socketserver.ThreadingTCPServer(("127.0.0.1", 0))` numa thread. Responde a `EHLO`, anunciando `AUTH PLAIN` e `STARTTLS`, e também a `AUTH PLAIN` (235), `MAIL`, `RCPT` (250, ou 550 com `recusar_destinatario`), `DATA`, `RSET` e `QUIT`. Grava o que recebe;
  - `construir_enviador_real = app.email.construir_enviador`, capturado à importação.

  Em `tests/conftest.py`, as duas fixtures `autouse` do bloco partilhado.
- [ ] Testes em `tests/test_email.py`:
  - `test_construir_mensagem_so_tem_os_cinco_cabecalhos`: `sorted(m.keys()) == ["Date", "From", "Message-ID", "Subject", "To"]`, `m.get_content_type() == "text/plain"` e um assunto com "ó" a ir e voltar igual;
  - `test_message_id_usa_o_dominio_do_remetente`;
  - `test_pasta_escreve_um_eml_legivel` (em `tmp_path`): um ficheiro, `To` e corpo iguais;
  - `test_pasta_sem_permissao_e_erro_de_envio`;
  - `test_construir_enviador_pasta_e_smtp`, com o `construir_enviador_real`;
  - `test_smtp_starttls_fala_com_o_servidor_falso`. Repõe o `smtplib.SMTP` original com `monkeypatch` e troca o `smtplib.SMTP.starttls` por um gravador que guarda o `context` e o `self.timeout`. Verifica `logins == [(utilizador, password)]`, o remetente, `destinatarios == ["ana@exemplo.pt"]`, o `Subject` nos dados, `timeout == 10` e o contexto verificado;
  - `test_destinatario_recusado_e_erro_de_envio_sem_o_endereco`: `"ana@exemplo.pt" not in str(erro)` e `erro.__cause__ is None`;
  - `test_ligacao_recusada_e_erro_de_envio`, contra uma porta fechada em `127.0.0.1`.
- [ ] Testes de segurança:
  - `test_smtp_real_proibido_nos_testes.py`:
    - `smtplib.SMTP("127.0.0.1", 25)` e `smtplib.SMTP_SSL(...)` levantam `SmtpProibidoNosTestes`;
    - `EnviadorSmtp(...).enviar(m)` também, e não `ErroDeEnvio`: o enviador não engole a rede;
    - controlo positivo: `app.email.obter_enviador()` é a instância de `emails_enviados`.
  - `test_smtp_verifica_o_certificado.py`:
    - com um `SMTP_SSL` falso que grava os argumentos, `context.check_hostname is True`, `context.verify_mode == ssl.CERT_REQUIRED` e `timeout == 10`;
    - um teste estático: o texto de `app/email.py` não tem `_create_unverified_context`, `check_hostname = False` nem `CERT_NONE`.
  - `test_cabecalhos_do_email_recusam_quebras_de_linha.py`: `construir_mensagem(Mensagem("ana@exemplo.pt\r\nBcc: x@exemplo.pt", "a", "b"), r)` levanta `ValueError`, e o mesmo com `\n` no assunto. O controlo é o endereço limpo, que passa.
- [ ] Correr, com o resultado FAIL porque `app.email` não existe.
- [ ] Implementar `app/email.py`, com uma docstring que diga:
  - porque não há biblioteca;
  - porque não há `BackgroundTasks` (a2wsgi; regra 10);
  - porque se levanta `from None`.
- [ ] Correr `uv run pytest tests/test_email.py tests/seguranca -q && uv run mypy app passenger_wsgi.py scripts`, que passa.
- [ ] Commit: `feat(email): envio por SMTP com certificado verificado, pasta em desenvolvimento` + `Co-Authored-By`.

### Task 6: entrada das novidades (backend)

**Ficheiros:**
- Criar: `backend/app/schemas/novidades.py`, `app/services/novidades_entrada.py`, `tests/novidades/__init__.py`, `tests/novidades/conftest.py` (como `tests/publico/conftest.py`, mais as fixtures de `apoio_auth` que forem precisas), `tests/novidades/test_entrada.py`

**Interfaces:**
- `app/schemas/novidades.py` e `novidades_entrada.py`, como no bloco partilhado.
- As frases ficam em constantes:
  - `MENSAGEM_NOME_EM_FALTA = "Escreve o teu nome."`;
  - `MENSAGEM_NOME_LONGO`, a frase da Task 1;
  - `MENSAGEM_EMAIL_INVALIDO = "Este email não parece completo. Confirma se está bem escrito."`;
  - `MENSAGEM_TELEMOVEL_INVALIDO = "O telemóvel tem de ter 9 dígitos e começar por 91, 92, 93 ou 96."`;
  - `MENSAGEM_SEM_CONSENTIMENTO = "Para te inscreveres, marca a caixa do consentimento."`;
  - `MENSAGEM_TERMOS_DESATUALIZADOS = "Os termos mudaram entretanto. Recarrega a página e tenta outra vez."`.
- Os códigos de erro são `dados_invalidos` (422, com `campo`) e `termos_desatualizados` (409).

- [ ] Testes puros em `test_entrada.py`:

```py
@pytest.mark.parametrize("entrada,esperado", [
    ("ana@exemplo.pt", "ana@exemplo.pt"), ("  Ana@Exemplo.PT ", "ana@exemplo.pt"),
    ("joão@exemplo.pt", "joão@exemplo.pt"),   # NFD → NFC
])
def test_email_normalizado(entrada, esperado): assert normalizar_email(entrada) == esperado

@pytest.mark.parametrize("entrada", [
    "", "ana", "ana@", "@exemplo.pt", "ana@exemplo", "a@b@exemplo.pt", "ana @exemplo.pt",
    "ana@exemplo.pt\r\nBcc: x@y.pt", "ana@exem\u0000plo.pt", "a" * 65 + "@exemplo.pt",
    "a@" + "b" * 250 + ".pt",
])
def test_email_recusado(entrada):
    with pytest.raises(ErroDaApi) as e: normalizar_email(entrada)
    assert (e.value.estado, e.value.codigo, e.value.campo, e.value.mensagem) == (422, "dados_invalidos", "email", MENSAGEM_EMAIL_INVALIDO)

# telemóvel: "912345678", "912 345 678", "91.234.5678", "912-345-678", "+351912345678",
#   "00351 912 345 678" → "912345678"; None, "", "   " → None
# recusados: "952345678", "91234567", "9123456789", "+44912345678", "abc" → 422 campo "telemovel"
# nome: "  Ana  " → "Ana"; "", "   " → MENSAGEM_NOME_EM_FALTA; "a" * 81 → MENSAGEM_NOME_LONGO; "a" * 80 passa
# validar_pedido: a ordem dos erros (nome mau e email mau → campo "nome");
#   consentimento False → 422 campo "consentimento" com MENSAGEM_SEM_CONSENTIMENTO;
#   versao_termos "2020-01-01" com tudo o resto certo → 409 termos_desatualizados, sem campo
```

- [ ] Correr: FAIL (não há módulo).
- [ ] Implementar. O email segue o desenho 7.6:
  - `unicodedata.normalize("NFC", v).strip().lower()`;
  - recusa um carácter com `isspace()` ou de categoria `C*`, um número de `@` diferente de 1, uma parte local vazia ou com mais de 64, um domínio vazio ou sem ponto, e um total acima de 254.

  O telemóvel segue o desenho 7.7 (`^9[1236][0-9]{7}$`). O nome é aparado e tem de 1 a 80 caracteres.
- [ ] Correr `uv run pytest tests/novidades/test_entrada.py -q`, que passa.
- [ ] Commit: `feat(novidades): normalização do nome, email e telemóvel` + `Co-Authored-By`.

### Task 7: `POST /novidades` (backend; ainda sem limites)

**Ficheiros:**
- Criar: `backend/app/services/novidades.py`, `app/routers/novidades.py`, `tests/apoio_novidades.py`, `tests/novidades/test_pedir_codigo.py`, `tests/seguranca/test_s08_novidades_nao_mudam_registo_existente.py`, `tests/seguranca/test_email_das_novidades_sem_o_nome.py`, `tests/seguranca/test_email_com_quebra_de_linha_e_422.py`
- Modificar: `app/main.py`, `app/services/limites.py`, `tests/apoio_publico.py`

**Interfaces:**
- `hmac_com_etiqueta`. O `hash_do_ip` passa a ser `hmac_com_etiqueta(ETIQUETA_DO_SEGREDO, ip)`, e `test_hash_do_ip_usa_chave.py` fica verde sem mudar.
- `hash_do_email`, `hash_do_codigo`, `ligacao_de_cancelar`, `limpar_expirados` e `pedir_codigo`.
- `CONTRATO_PUBLICO["/novidades"] = ContratoDeRota(cache="no-store", metodos=frozenset({"POST"}))`.
- O fluxo de `pedir_codigo`:
  1. **Isco.** Com `website != ""`, devolve sem gravar nem enviar. A Task 8 acrescenta a contagem do IP.
  2. **Validação.** `inscricao = validar_pedido(pedido)`.
  3. **Já inscrito.** Se há um cliente com `email == inscricao.email`, envia o email «já inscrito» com o token dele. Se o envio falhar, `503`. Não há pendente.
  4. **Pendente novo.** Senão, numa só transação, `DELETE` do pendente desse email e `INSERT` de um novo, com:
     - `codigo = f"{secrets.randbelow(10**6):06d}"`;
     - `codigo_hash`;
     - `consentimento_em = agora`;
     - `expira_em = agora + 15 min`;
     - `tentativas_falhadas = 0`.

     Faz `commit` e depois envia o código.
  5. **Falha do envio.** Faz `DELETE … WHERE id = ? AND codigo_hash = ?`, `commit`, `logger.warning("envio do código falhou: %s", erro)` (o `str` do `ErroDeEnvio` é só a classe) e levanta `ErroDaApi(503, "envio_de_email_falhou", MENSAGEM_ENVIO_FALHOU)`.
- O router:
  - importa `from app.services import novidades as servico` e `from app.models.tipos import agora_utc`. São esses nomes que os testes trocam (`fixar_relogio_novidades`, e o `servico.limpar_expirados` da Task 9);
  - `@router.post("/novidades", status_code=202, response_model=RespostaNovidades, responses={409, 429, 503 → RespostaDeErro})`;
  - `Cache-Control: no-store`;
  - `ip_hash = hash_do_ip(ip_do_cliente(request) or "")`;
  - `enviador: Annotated[Enviador, Depends(obter_enviador)]`;
  - chama `servico.limpar_expirados(sessao, agora)` antes de `pedir_codigo`.
- Textos fixos (desenho 7.11), com `{codigo}` e `{ligacao}`:
  - `ASSUNTO_DO_CODIGO = "O teu código do Bar da Tomazia: {codigo}"`;
  - `CORPO_DO_CODIGO = "O teu código é {codigo}. Escreve-o no site do Bar da Tomazia para acabar a inscrição nas novidades. Serve durante 15 minutos. Se não foste tu que pediste, ignora este email: sem o código, ninguém fica inscrito com o teu endereço."`;
  - `ASSUNTO_JA_INSCRITO` e `CORPO_JA_INSCRITO`, e `ASSUNTO_DE_BOAS_VINDAS` e `CORPO_DE_BOAS_VINDAS`, letra a letra do desenho;
  - `MENSAGEM_ENVIO_FALHOU = "Não conseguimos enviar o email agora. Tenta outra vez daqui a pouco."`.
- O `limpar_expirados` apaga os pendentes com `expira_em <= agora` e as tentativas com `criada_em <= agora - 24 h`, e faz `commit`.

- [ ] Testes em `test_pedir_codigo.py`, com o relógio fixo em `T0 = datetime(2026, 12, 4, 21, 0, tzinfo=UTC)`:
  - `test_email_novo_202_guarda_o_pendente_e_envia_o_codigo`:
    - a resposta é `202`, com `json() == {"estado": "codigo_enviado"}` e `cache-control == "no-store"`;
    - há um pendente, com o email normalizado e o telemóvel `"912345678"`;
    - `expira_em == T0 + 15 min`, `consentimento_em == T0` e `tentativas_falhadas == 0`;
    - houve um email, para `"ana@exemplo.pt"`, com o assunto e o corpo exatos e o código extraído;
    - `codigo_hash == hash_do_codigo(codigo) != codigo`.
  - `test_segundo_pedido_substitui_o_pendente_e_o_codigo_antigo`: um pendente só, com o nome novo, o `codigo_hash` diferente e as tentativas a 0.
  - `test_email_ja_inscrito_recebe_o_aviso_sem_pendente`:
    - semeia um cliente com o token `T`;
    - o `content` é igual, byte a byte, ao de um pedido para `"rui@exemplo.pt"` (não inscrito) feito antes no mesmo teste;
    - há zero pendentes;
    - o assunto é `ASSUNTO_JA_INSCRITO` e o corpo tem `ligacao_de_cancelar(T)`.
  - `test_isco_preenchido_202_igual_sem_guardar_nem_enviar`: o `content` é igual ao do caminho feliz, e há 0 pendentes e 0 emails. O controlo é o mesmo corpo sem isco, que guarda e envia.
  - `test_campo_invalido_422_com_a_frase_e_nada_feito`, parametrizado sobre o nome, o email, o telemóvel e o consentimento `False`: `json() == {"erro": "dados_invalidos", "mensagem": <frase>, "campo": <campo>}`, 0 pendentes e 0 emails.
  - `test_consentimento_que_nao_e_booleano_verdadeiro_e_422`, parametrizado sobre `"true"`, `1` e o campo ausente: `422` com `campo == "consentimento"` (Foco da revisão, ponto 3).
  - `test_termos_antigos_409`: `{"erro": "termos_desatualizados", "mensagem": MENSAGEM_TERMOS_DESATUALIZADOS}`.
  - `test_campo_desconhecido_422`: `{"apelido": "x"}` dá `422` com `campo == "apelido"`.
  - `test_falha_do_envio_503_sem_pendente_e_sem_o_email_no_registo`:
    - `emails_enviados.falhar = True`;
    - a resposta é `503 envio_de_email_falhou`, com a frase;
    - há 0 pendentes;
    - `"ana@exemplo.pt" not in caplog.text`, e há uma linha `WARNING` (o controlo de que se registou alguma coisa).
  - `test_pendente_expirado_e_apagado_no_pedido_seguinte`: com o relógio em T0 + 16 min, um pedido para outro email deixa só o pendente novo.
- [ ] Testes de segurança:
  - `test_s08_novidades_nao_mudam_registo_existente.py`:
    - o cliente Ana existe;
    - um `POST /novidades` com `" ANA@Exemplo.PT "`, outro nome e outro telemóvel dá `202`;
    - a linha de `clientes` fica igual (`fotografia(motor)["clientes"]`);
    - há 0 pendentes;
    - o corpo é igual ao de um email novo.

    A Task 9 junta a parte do confirmar.
  - `test_email_das_novidades_sem_o_nome.py`: com o nome `"Ganha um iPhone em http://spam.exemplo"`, nem o código nem o «já inscrito» têm o nome, `"http://spam"` ou `"iPhone"` no assunto nem no corpo. O controlo é que houve emails enviados.
  - `test_email_com_quebra_de_linha_e_422.py`: com `"ana@exemplo.pt\r\nBcc: x@exemplo.pt"` e `"ana@exemplo.pt\nBcc: x@exemplo.pt"`, a resposta é `422` com `campo == "email"`, há 0 pendentes e 0 emails. O controlo é `"ana@exemplo.pt"`, que dá `202` e envia.
- [ ] Correr: FAIL.
- [ ] Implementar e montar o router em `main.py`, com `aplicacao.include_router(novidades.router)` a seguir ao das fotos.
- [ ] Correr `uv run pytest tests/novidades tests/seguranca tests/publico -q`, que passa. Inclui `test_a_tabela_tem_exatamente_as_rotas_publicas_da_app`.
- [ ] Commit: `feat(novidades): pedir o código por email` + `Co-Authored-By`.

### Task 8: limites do `POST /novidades` (backend)

**Ficheiros:**
- Modificar: `backend/app/services/novidades.py`
- Criar: `tests/novidades/test_limites_do_codigo.py`, `tests/seguranca/test_limites_das_novidades_nao_escrevem_nem_enviam.py`, `tests/seguranca/test_hashes_das_novidades_nunca_em_claro.py`

**Interfaces:**
- Constantes:
  - `CODIGOS_POR_IP_POR_HORA = 20`;
  - `CODIGOS_POR_EMAIL_POR_HORA = 3`;
  - `CODIGOS_POR_EMAIL_POR_DIA = 6`;
  - `EMAILS_POR_HORA = 50`;
  - `MENSAGEM_LIMITE_DO_IP`, `MENSAGEM_LIMITE_DO_EMAIL` e `MENSAGEM_LIMITE_TOTAL`, as frases da Task 1.
- O que cada limite conta (`tipo` e `criada_em > agora - janela`):
  - **IP:** `tipo='codigo'` e o `ip_hash`, com ou sem email. O isco conta.
  - **Email:** `tipo='codigo'` e o `email_hash`.
  - **Total:** `(tipo='codigo' AND email_hash IS NOT NULL) OR tipo='boas_vindas'`. Ver a decisão A.
- O fluxo, a seguir à validação (e no isco, só com o limite do IP):
  1. Leitura barata dos limites. Se algum já está cheio, `429` sem escrever nada.
  2. `INSERT` da tentativa, com `ip_hash` e `email_hash` (`None` no isco), e `commit`.
  3. Recontagem com `>`. Se passar, `429`, e a tentativa fica gasta (ADR 0018).
- O `429` é `ErroDaApi(429, "limite_de_codigos_excedido", <frase do limite que espera mais>, extra={"segundos_em_falta": s}, cabecalhos={"Retry-After": str(s)})`. O `s` é o `ceil(mais_antiga_na_janela + janela - agora)`, com um mínimo de 1. Em empate, a ordem é email, IP, total.
- O «já inscrito» conta para o limite do email como qualquer outro pedido.

- [ ] Testes, com o relógio fixo e as tentativas semeadas com `semear_tentativas`:
  - `test_vinte_e_um_pedido_do_mesmo_ip_e_429`:
    - 20 linhas `codigo` do `hash_do_ip("testclient")` em T0 − 10 min, cada uma com outro email;
    - o pedido dá `429`, com `{"erro": "limite_de_codigos_excedido", "mensagem": MENSAGEM_LIMITE_DO_IP, "segundos_em_falta": 3000}` e `Retry-After == "3000"`.
  - `test_quarto_codigo_do_mesmo_email_na_hora_e_429`:
    - três pedidos reais dão `202`, e o quarto dá `429` com `MENSAGEM_LIMITE_DO_EMAIL`;
    - em T0 + 1 h + 1 s, o pedido volta a dar `202`.
  - `test_setimo_codigo_do_mesmo_email_em_24h_e_429`: 6 linhas do `email_hash` espalhadas por 20 h. O pedido dá `429`, e `segundos_em_falta` vem da janela de 24 h.
  - `test_total_conta_boas_vindas_e_codigos_com_email`: 49 linhas `boas_vindas` de outro IP. Um pedido dá `202`, e o seguinte, com outro email, dá `429` com `MENSAGEM_LIMITE_TOTAL`.
  - `test_isco_conta_para_o_ip_mas_nao_para_o_total`:
    - 50 linhas `codigo` com `email_hash=None`, de outro IP: o pedido legítimo dá `202`;
    - 20 pedidos com isco do mesmo IP: o seguinte dá `429` por IP.
  - `test_ja_inscrito_conta_para_o_email_e_o_429_e_igual`: o cliente existe. Depois de três pedidos, o quarto dá um `json()` igual ao do quarto pedido de um email não inscrito.
  - `test_espera_maior_ganha`: o email está cheio com uma espera de 10 min, e o IP com uma de 50 min. O `segundos_em_falta` é o do IP e a frase também.
  - `test_tentativas_com_mais_de_24h_sao_apagadas`.
- [ ] Testes de segurança:
  - `test_limites_das_novidades_nao_escrevem_nem_enviam.py`: com cada um dos quatro baldes cheio, a contagem de `tentativas_de_novidades` é igual antes e depois, não há pendente e o número de `emails_enviados.mensagens` não muda. O controlo positivo: o mesmo pedido, com o balde a um da vaga, escreve e envia.
  - `test_hashes_das_novidades_nunca_em_claro.py`:
    - `email_hash == hash_do_email("ana@exemplo.pt")` e não contém `"ana"`;
    - o `codigo_hash` não é o código;
    - `hash_do_email` muda com o `SEGREDO_SESSAO`.
- [ ] Correr: FAIL.
- [ ] Implementar, com uma função de contagem e uma de espera parametrizadas pelo filtro e pela janela, no padrão de `app/services/limites.py`.
- [ ] Correr `uv run pytest tests/novidades tests/seguranca -q`, que passa.
- [ ] Commit: `feat(novidades): limites por IP, por email e no total, contados antes do envio` + `Co-Authored-By`.

### Task 9: `POST /novidades/confirmar` (backend)

**Ficheiros:**
- Modificar: `app/services/novidades.py`, `app/routers/novidades.py`, `tests/apoio_publico.py` (`/novidades/confirmar`), `tests/seguranca/test_s08_novidades_nao_mudam_registo_existente.py` e `test_email_das_novidades_sem_o_nome.py` (a parte das boas-vindas)
- Criar: `tests/novidades/test_confirmar.py`, `tests/seguranca/test_confirmar_responde_igual_aos_quatro_casos.py`, `tests/seguranca/test_quinta_tentativa_apaga_o_pendente.py`, `tests/seguranca/test_pendente_expirado_nao_confirma.py`

**Interfaces:**
- Constantes:
  - `CONFIRMACOES_POR_IP_POR_HORA = 30`;
  - `TENTATIVAS_POR_CODIGO = 5`;
  - `MENSAGEM_CODIGO_INVALIDO = "Este código não serve. Confirma se o escreveste bem ou pede outro."`;
  - `MENSAGEM_LIMITE_DE_CONFIRMACOES`.
- O router: `@router.post("/novidades/confirmar", response_model=RespostaConfirmar, responses={400, 429})`, com `no-store` e a limpeza antes de tudo.
- O fluxo de `confirmar`:
  1. `email = normalizar_email(pedido.email)`.
  2. O limite de confirmações do IP, no padrão da Task 8 (leitura barata, `INSERT` da linha `confirmacao` com `commit`, recontagem). Os `429` têm o mesmo código de erro.
  3. Lê o pendente com `email == ?`, `expira_em > agora` e `tentativas_falhadas < 5`. Se não houver, `400`.
  4. Compara com `hmac.compare_digest(hash_do_codigo(pedido.codigo), linha.codigo_hash)`. Se não bater:
     - `UPDATE … SET tentativas_falhadas = tentativas_falhadas + 1 WHERE id = ? AND tentativas_falhadas < 5`;
     - `DELETE … WHERE id = ? AND tentativas_falhadas >= 5`;
     - `commit`, e `400`.
  5. Se bater, `DELETE … WHERE id = ? AND codigo_hash = ? AND expira_em > ? AND tentativas_falhadas < 5`. Se apagar 0 linhas, perdeu a corrida, e é `400`.
  6. Se o email já está em `clientes`, faz `commit` e acaba sem email (S-08).
  7. Senão, `INSERT` em `clientes` com o nome, o email, o telemóvel, `versao_termos` e `consentimento_em` do pendente, e `token_cancelar = secrets.token_urlsafe(32)`. Na mesma transação, a linha `boas_vindas` (o `ip_hash` e o `email_hash`). Depois, `commit`.
  8. Envia as boas-vindas. Um `ErroDeEnvio` só dá `logger.warning("envio das boas-vindas falhou: %s", erro)`, e a resposta continua a ser `200`.

  Um erro da BD em qualquer passo propaga-se e dá `500`.

- [ ] Testes em `test_confirmar.py`:
  - `test_codigo_certo_inscreve_e_envia_as_boas_vindas`:
    - pede em T0 e confirma em T0 + 5 min;
    - a resposta é `200 {"estado": "inscrito"}`, com `no-store`;
    - o cliente fica com os dados do pendente, `consentimento_em == T0`, `criado_em == T0 + 5 min` e `len(token_cancelar) == 43`;
    - há 0 pendentes;
    - o último email é o das boas-vindas, para o email certo, com o corpo exato e `ligacao_de_cancelar(token)`;
    - há uma linha `boas_vindas`.
  - `test_email_do_confirmar_e_normalizado`: com `"  ANA@exemplo.pt"`, dá `200`.
  - `test_codigo_errado_400_e_conta`: `{"erro": "codigo_invalido", "mensagem": MENSAGEM_CODIGO_INVALIDO}`, e `tentativas_falhadas == 1`.
  - `test_segunda_confirmacao_com_o_mesmo_codigo_e_400_e_ha_um_cliente` (Foco da revisão, ponto 4).
  - `test_codigo_anterior_deixa_de_servir_depois_de_pedir_outro`: o código antigo dá `400`, e o novo dá `200`.
  - `test_codigo_que_nao_tem_seis_digitos_e_422`, com `"12345"`, `"12345a"` e `"1234567"`: `campo == "codigo"`, e as tentativas do pendente não mudam.
  - `test_falha_das_boas_vindas_200_e_inscrito`: `emails_enviados.falhar = True` depois de pedir. O cliente existe, e o `caplog` tem um `WARNING` sem o email nem o token.
  - `test_trigesima_primeira_confirmacao_do_ip_e_429`: com 30 linhas `confirmacao` semeadas, `429` com `MENSAGEM_LIMITE_DE_CONFIRMACOES`, e as `tentativas_falhadas` do pendente não mudam.
- [ ] Testes de segurança:
  - `test_confirmar_responde_igual_aos_quatro_casos.py`. Os quatro casos têm `status_code` e `content` iguais aos do primeiro:
    - sem pendente;
    - expirado, com o relógio em `T0 + 15 min` exatos;
    - código errado;
    - tentativas esgotadas (`tentativas_falhadas = 5`, escrito à mão).

    O controlo é o código certo noutro email, que dá `200`.
  - `test_quinta_tentativa_apaga_o_pendente.py`: quatro erradas deixam o pendente com 4. A quinta apaga-o. A sexta, com o código certo, dá `400` e não há cliente.
  - `test_pendente_expirado_nao_confirma.py`: com `monkeypatch.setattr(servico, "limpar_expirados", lambda *_: None)` e o relógio em T0 + 16 min, o confirmar dá `400` e o pendente **continua** na tabela. Prova que a guarda é a consulta. O controlo: em T0 + 14 min, o mesmo código dá `200`.
  - Em `test_s08_…`, `test_confirmar_com_o_email_de_um_cliente_nao_o_muda`:
    - semeia um cliente Ana e, à mão, um pendente para o email dela com `hash_do_codigo("123456")`;
    - o confirmar dá `200`;
    - a linha da Ana fica igual, o pendente apagado, e não há boas-vindas.
  - Em `test_email_das_novidades_sem_o_nome.py`: as boas-vindas também não têm o nome.
- [ ] Correr: FAIL.
- [ ] Implementar.
- [ ] Correr `uv run pytest tests/novidades tests/seguranca tests/publico -q`, que passa.
- [ ] Commit: `feat(novidades): confirmar o código, com tentativas e boas-vindas` + `Co-Authored-By`.

### Task 10: `POST /novidades/cancelar`, S-06 e os registos (backend)

**Ficheiros:**
- Modificar: `app/services/novidades.py`, `app/routers/novidades.py`, `tests/apoio_publico.py` (`/novidades/cancelar`)
- Criar: `tests/novidades/test_cancelar.py`, `tests/seguranca/test_s06_rotas_de_novidades.py`, `tests/seguranca/test_registos_das_novidades_sem_dados_pessoais.py`

**Interfaces:** `@router.post("/novidades/cancelar", status_code=204, response_class=Response)`, com `no-store`. `cancelar` faz `DELETE FROM clientes WHERE token_cancelar = ?` e `commit`. O resultado é `204` quer tenha apagado quer não.

- [ ] Testes em `test_cancelar.py`:
  - `test_token_das_boas_vindas_cancela`: pede, confirma, tira o token do último email e cancela. Dá `204`, com `content == b""`, e há 0 clientes.
  - `test_segunda_vez_e_204`.
  - `test_token_desconhecido_e_204_e_nada_muda`: com `"x" * 43`, os outros clientes ficam iguais.
  - `test_token_curto_ou_longo_e_422`, com 31 e 65 caracteres.
  - `test_falha_da_bd_e_500_nunca_204`: com um `TestClient(criar_app(), raise_server_exceptions=False)` e `Session.execute` trocado por uma função que levanta `OperationalError`, a resposta é `500`. O controlo é o mesmo pedido sem a troca, que dá `204`.
- [ ] Testes de segurança:
  - `test_s06_rotas_de_novidades.py`:
    - `test_a_app_real_declara_as_tres_rotas`, com `rotas_declaradas(criar_app())`;
    - parametrizado sobre as três rotas, com um corpo válido e sem `X-Tomazia`: `403 cabecalho_x_tomazia_em_falta`, `fotografia(motor)` igual, 0 linhas nas duas tabelas novas e 0 emails.
  - `test_registos_das_novidades_sem_dados_pessoais.py`:
    - com `caplog.set_level(logging.DEBUG)`, corre pedir, confirmar, cancelar, um envio que falha (`falhar=True`) e umas boas-vindas que falham;
    - nem o código, nem o email, nem o token, nem `"password-de-teste-nunca-usada"` (posto em `SMTP_PASSWORD`) estão em `caplog.text`;
    - o controlo é que `caplog.records` tem pelo menos as duas linhas `WARNING`.
- [ ] Correr: FAIL.
- [ ] Implementar.
- [ ] Correr `uv run pytest tests/novidades tests/seguranca tests/publico -q`, que passa.
- [ ] Commit: `feat(novidades): cancelar por token e S-06 nas rotas novas` + `Co-Authored-By`.

### Task 11: a gestão arruma e nunca mostra pendentes (backend)

**Ficheiros:**
- Modificar: `app/routers/gestao.py` (`listar_clientes`, `obter_resumo`), `tests/seguranca/test_clientes_nunca_expoem_token_cancelar.py`
- Criar: `tests/gestao/test_limpeza_das_novidades.py`

**Interfaces:** as duas rotas chamam `servico_novidades.limpar_expirados(sessao, agora_utc())` antes de lerem. O CSV não muda.

- [ ] Testes:
  - `test_listar_clientes_apaga_pendentes_expirados_e_tentativas_velhas`: semeia um pendente expirado, um válido e uma tentativa com 25 h. Depois do `GET /gestao/clientes`, sobra o pendente válido e não há tentativas.
  - `test_resumo_tambem_arruma`.
  - `test_resumo_nao_conta_pendentes_como_novos_registos`.
  - Em `test_clientes_nunca_expoem_token_cancelar.py`, `test_pendentes_nunca_aparecem`: com um pendente `pendente@exemplo.pt` semeado, o email não está no JSON da lista nem no CSV. O controlo é que os clientes semeados aparecem.
- [ ] Correr: FAIL nos dois primeiros (ainda não há limpeza).
- [ ] Implementar.
- [ ] Correr `uv run pytest tests/gestao tests/seguranca -q`, que passa.
- [ ] Commit: `feat(gestao): limpeza preguiçosa dos pendentes nas rotas dos clientes` + `Co-Authored-By`.

### Task 12: contrato OpenAPI e `gerar-api` (backend; o frontend só regenera)

**Ficheiros:**
- Criar: `backend/tests/novidades/test_openapi_novidades.py`
- Modificar: `app/schemas/erros.py` (a docstring) e as `responses` das três rotas, se o teste o pedir
- Regenerar: `frontend/src/lib/api/gerado/esquema.ts`

**Interfaces:** é o que a P-04 recebe.
- Os tipos `PedidoNovidades`, `RespostaNovidades`, `PedidoConfirmar`, `RespostaConfirmar`, `PedidoCancelar` e `RespostaDeErro`.
- Os códigos de erro:
  - `dados_invalidos` com `campo`;
  - `termos_desatualizados`;
  - `limite_de_codigos_excedido`, com `segundos_em_falta` e `Retry-After`;
  - `envio_de_email_falhou`;
  - `codigo_invalido`.
- O campo-isco chama-se `website`.

- [ ] Testes sobre `criar_app().openapi()`:
  - os códigos de resposta são exatamente estes:
    - `/novidades` → `{"202", "409", "422", "429", "503"}`;
    - `/novidades/confirmar` → `{"200", "400", "422", "429"}`;
    - `/novidades/cancelar` → `{"204", "422"}`.
  - todos os erros usam `$ref` para `RespostaDeErro`;
  - em `PedidoNovidades`:
    - `consentimento` tem `type == "boolean"` e `enum == [True]`;
    - `versao_termos` tem `enum == [VERSAO_DOS_TERMOS]`;
    - `set(required) == {"nome", "email", "consentimento", "versao_termos"}`;
    - `additionalProperties is False`;
  - `PedidoConfirmar.codigo.pattern == "^[0-9]{6}$"`;
  - `PedidoCancelar.token` tem `minLength == 32` e `maxLength == 64`;
  - o `RespostaDeErro` tem `segundos_em_falta`.
- [ ] Correr. Se faltarem `responses`, acertá-las no router até passar.
- [ ] Regenerar:

```bash
cd backend && AMBIENTE=desenvolvimento uv run python -m app.openapi
cd ../frontend && npm run gerar-api
```

  Confirmar no `esquema.ts`:
  - o caminho `"/novidades/confirmar"`;
  - `consentimento: true`;
  - `versao_termos: "2026-12-04"`.

  Depois, `npm run typecheck && npm test -- --run`, que passa sem mexer em mais nada do frontend.
- [ ] Commit (backend e `esquema.ts`): `feat(api): contrato das novidades no OpenAPI e tipos gerados` + `Co-Authored-By`.
- [ ] Depois do commit, da raiz: `.github/scripts/verificar-gerado-em-dia.sh --caminho frontend/src/lib/api/gerado --sugestao "cd frontend && npm run gerar-api"` sai 0.

### Task 13: verificação e revisores (qa, revisor-codigo, revisor-seguranca)

- [ ] `/verificar`, tudo verde. O `requirements.txt` não muda, porque não há dependência nova.
- [ ] Prova manual em desenvolvimento, sem rede:
  - `AMBIENTE=desenvolvimento uv run alembic upgrade head`;
  - `uvicorn` na porta 8070;
  - `curl -X POST localhost:8070/novidades -H 'X-Tomazia: 1' -H 'Content-Type: application/json'` com o `CORPO_VALIDO`.

  O resultado esperado é `202` e um `.eml` em `backend/var/emails/` com o código. O `confirmar` com esse código dá `200`, e há um segundo `.eml` com a ligação. A pasta `var/` é ignorada pelo git, e nada se commita daqui.
- [ ] `revisor-codigo` e `revisor-seguranca` com APROVADO (o de segurança é obrigatório: ADR 0027). Os achados corrigem-se em commits `fix(novidades): …`.
- [ ] A descrição do PR diz:
  - que não há dependência nova;
  - as frases novas validadas pelo dominio-bar;
  - as decisões A a D deste plano;
  - que **o merge espera pelo ponto 1 da secção 11 do desenho**, que é do Tomás.

---

**Ordem:**
- A 1 vem primeiro, porque as frases da 6, da 8 e da 9 vêm dela.
- A 2 vem antes da 3, porque a 3 precisa de comparar o índice de expressão.
- A 4 e a 5 vêm antes da 7.
- A 6 vem antes da 7.
- Depois, 7, 8, 9, 10, 11, 12 e 13, por esta ordem.
- A 2 e a 4 não dependem uma da outra.

**À mão, pelo Tomás, antes do merge** (desenho, secção 11, ponto 1; nenhum agente o faz):
- criar no cPanel a caixa `newsletter@bardatomazia.pt`, com uma password própria;
- confirmar o SPF e o DKIM em "Email Deliverability";
- pôr no `.env` do servidor as oito linhas do `backend/.env.example`, com a password verdadeira;
- reiniciar a app e repor o `PassengerFriendlyErrorPages Off`.

Sem isto, o deploy da P-02 falha à espera do `/health`. É de propósito.

## Decisões deste plano onde o desenho deixava escolha

- **A. O limite total conta emails, não pedidos.** "50 emails por hora" (Tomás, 2026-12-04) conta os códigos, os «já inscrito» e as boas-vindas, que ganham `tipo='boas_vindas'` em `tentativas_de_novidades`. As boas-vindas nunca se recusam, porque a inscrição já está feita. Para o teto ser real, cada pendente vivo (`expira_em` no futuro) conta já no total como umas boas-vindas reservadas (revisão final, F2): um código novo só passa se códigos e «já inscrito» com email da última hora, boas-vindas da última hora e pendentes vivos somarem menos de 50. Um código com o seu pendente gasta, por isso, duas unidades, e com todos confirmados cabem cerca de 25 códigos e 25 boas-vindas por hora; os pendentes que expiram sem confirmação devolvem a reserva. Pior caso real numa hora: 51 emails (49 unidades mais o código e a reserva do último pedido aceite), mais uma margem pequena de pedidos concorrentes entre a recontagem e a gravação do pendente.
- **B. Validação no serviço, não no Pydantic.** O esquema publica `consentimento` como `true` e `versao_termos` como o valor exato, com `WithJsonSchema`, por isso o frontend tem os tipos exatos. Quem decide o `422` com a frase de cada campo e o `409` dos termos é `validar_pedido`. O tratador global dava sempre "Os dados enviados não são válidos", e o desenho (7.1, 7.11) pede a frase de cada campo.
- **C. Atomicidade por `DELETE` e `UPDATE` condicionais, sem `BEGIN IMMEDIATE`.** É o que a moderação de fotos faz de facto. O projeto não tem `BEGIN IMMEDIATE` em lado nenhum, e o `pysqlite` não o emite sozinho.
- **D. `VERSAO_DOS_TERMOS = "2026-12-04"`.** Se a P-03 publicar uma política que mude os termos, a versão sobe nesse PR, e o `409` protege as páginas abertas.

## Decisões do Tomás (2026-12-04)

1. **Limite total:** 50 emails por hora, numa constante (era 60 no desenho). A Task 1 acerta o desenho, as `TAREFAS` e o ADR 0027.
2. **Remetente e servidor:** `newsletter@bardatomazia.pt`, por `mail.bardatomazia.pt`, na porta 465, com SSL implícito (`SMTP_SSL`), e o utilizador é o endereço completo. Ficam só no `backend/.env.example` e nos documentos, e a password só no `.env` do servidor. Respondem às perguntas 4 e 5 do desenho.
3. **O envio de novidades pela gestão sai da P-02.** Passa a ser a tarefa nova P-06, a seguir à P-04, com desenho e ADR próprios (Task 1).
