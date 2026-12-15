# Tarefas

Cada tarefa é um PR, feito com `/tarefa <ID>`. As tarefas marcadas **manual** são do Tomás, porque mexem no cPanel ou no GitHub. Os critérios S-xx e Q-xx estão em `docs/ESPECIFICACAO.md`.

O estado de cada tarefa vê-se no GitHub (PR aberto ou merged), não neste ficheiro.

## Ordem a partir de 16 de novembro de 2026

**Decidido pelo Tomás em 2026-11-16**, depois da análise de lacunas entre o site PHP e a app nova. A leitura dela numa frase: o backend está quase todo feito, e o que o dono vê está por fazer — sem a gestão, o WiFi e o Visita-nos públicos mostram "por configurar", os eventos não aparecem e uma foto aprovada não sai da galeria sem SSH.

1. **Gestão primeiro**, por esta ordem: F2-10 Mensagens de recurso (pequena, e o `Entrar` da F4-01 já mostra `ErroDaApi.mensagem`) → F4-05a Definições → F4-03 Eventos (agora com editar e eliminar) → F4-04 Moderação de fotos → F4-04b Retirar foto da galeria → F4-05b Início e Clientes → F4-05c Conta → F4-02b Categorias e eliminar produto → F4-07 Cartaz do evento → F4-08 Evento cancelado ou adiado → F4-09 Manutenção da galeria da gestão → F4-10 Folha e aviso partilhados.
2. **Depois, o público:** F3-06a Visita-nos → F4-06 Exceções ao horário → F3-08 Logótipo e ícones → R-01 Base do redesign B → R-02 Página pública no estilo B → P-01 Página inicial e ementa à parte → R-03 Gestão no estilo B → F3-10 Galeria em slide → F3-07 Qualidade ponta a ponta → F3-07b Lock do Vite nos testes de build → F3-12 Imagens no tamanho em que se mostram (decidida a 2026-12-09) → R-04 Logótipo volta ao início (decidida a 2026-12-11) → F3-07c Ementa.test.tsx estável (decidida a 2026-12-11) → R-05 Fundo em vídeo e página larga (decidida a 2026-12-14) → R-06 Vídeo curto e galeria larga (decidida a 2026-12-14) → F3-11 Abertura com logótipo e fotografia (quando a fotografia existir) → P-05 Mapa que carrega ao tocar → P-02 Novidades com código por email → P-03 Política de privacidade e rodapé → P-04 Cartão das novidades e página de cancelar → P-06 Enviar novidades pela gestão (depois do desenho próprio; onde entra é do Tomás). ~~F3-09 Atalhos~~ (cancelada), ~~F2-07 Novidades~~ e ~~F3-06b Novidades e rodapé~~ (substituídas pelas P-02, P-03 e P-04): ver a mudança de 2026-11-30 abaixo.
3. **Lançamento:** F5-01 (agora também com os endereços sem `.php`) → F5-02.

**Mudança decidida pelo Tomás em 2026-11-25:** o público passa à frente do resto da gestão. Depois da F4-05b (Início e Clientes), a ordem é F3-08 Logótipo e ícones → F3-06a Visita-nos → F3-09 Atalhos → F3-10 Galeria em slide, e só então a F4-05c Conta e o resto da gestão (F4-02b, F4-07, F4-08, F4-09, F4-10). O resto do público (F4-06, F3-07, F3-11, F2-07, F3-06b) mantém a ordem acima. Em 2026-11-26/27 o Tomás aprovou o redesign B (ADR 0023): R-01 → R-02 → R-03 entram entre a F3-08 e a F3-09.

**Mudança decidida pelo Tomás em 2026-11-30** (desenho em `docs/superpowers/specs/2026-11-30-inicial-ementa-novidades-design.md`; ADR 0025, 0026 e 0027): a página pública divide-se em duas, `/` com as informações todas e `/ementa` à parte, aberta por "Ver a ementa" no cartão de cima; as novidades passam a um cartão na inicial, confirmadas por um código enviado por email; o Visita-nos ganha o mapa do Google, que só carrega ao tocar. Entram as tarefas P-01 a P-05, por esta ordem: **P-01 → P-05 → P-02 → P-03 → P-04** (a P-05 pode correr em paralelo com a P-02). A P-01 começa já, antes do R-03. **Onde as P-02 a P-05 entram face ao R-03, à F3-10, à F3-07 e à F3-11 é do Tomás**; até ele dizer outra coisa, ficam no fim do público, no lugar da F2-07 e da F3-06b, que substituem (lista 2 acima). A **F3-09 (Atalhos) cancela-se**: com a ementa fora da inicial, nada obriga a passar por ela.

**Nota de 2026-11-30 (P-01, Task 15):** o Tomás mudou «ementa» para «menu» no texto visível do público e da gestão, e o endereço `/ementa` para `/menu` (o antigo redireciona). Onde as tarefas abaixo dizem "Ver a ementa", "Ementa" ou `/ementa` como texto ou endereço, vale "Ver o menu", "Menu" e `/menu`; os nomes internos não mudam.

Três decisões de forma acompanham a ordem: a abertura é logótipo e fotografia real do bar, sem vídeo (ADR 0020); a galeria é um slide passado com o dedo, sem avanço automático (ADR 0021); a localização é um link "Abrir no Google Maps" e, desde 2026-11-30, também um mapa do Google embutido que só carrega quando a pessoa toca em "Mostrar o mapa" (ADR 0026, tarefa P-05).

## Fase 0: segurança no site atual (manual)

### F0-01 Fechar as falhas do site PHP

- **Quem:** Tomás, manual.
- **Faz:** repositório antigo privado; apagar `criaradmin.php` e `register.php`; bloquear scripts em `img/uploads/`; procurar `.php` em `img/uploads/`; mover `bd_teste.db` para fora do `public_html`; ver Raw Access; mudar passwords dos admins e do WiFi; desativar o separador de SMS; limpar o histórico com `git filter-repo`; avaliar com o dono a notificação à CNPD.
- **Feito quando:** a checklist da Fase 0 do plano está toda marcada.

## Fase 1: fundações

### F1-00 Estrutura de agentes

- **Quem:** Tomás, manual.
- **Faz:** repositório novo e privado `trmsantos/tomazia` com `.claude/`, `CLAUDE.md`, `docs/`, `.github/` e `.gitignore`. O repositório antigo `projetotomazia` fica privado, como arquivo do site PHP.
- **Feito quando:** o Claude Code carrega os nove agentes e as quatro skills, e o secret `CLAUDE_CODE_OAUTH_TOKEN` está configurado.

### F1-01 Esqueleto do monorepo

- **Agentes:** infra, backend, frontend.
- **Depende de:** nada.
- **Faz:** `backend/` com uv, FastAPI, SQLAlchemy, Alembic, ruff, mypy e pytest; `app/config.py` com valores por omissão para desenvolvimento. `frontend/` com Vite, React, TypeScript, Tailwind, ESLint (com proibição de `dangerouslySetInnerHTML`), Prettier, Vitest e size-limit. O `.gitignore` já existe; acrescenta o que faltar. `.env.example` sem valores reais.
- **Feito quando:** `/verificar` passa num repositório só com o esqueleto; `uv run uvicorn app.main:app` arranca; S-13 ativo no ESLint.

### F1-02 Health, Passenger e prefixo /api

- **Agentes:** qa, backend.
- **Depende de:** F1-01.
- **Faz:** `GET /health` com a versão lida de `VERSION` (ou `dev`); `passenger_wsgi.py` com a2wsgi; `app/openapi.py` que escreve o OpenAPI para o frontend.
- **Feito quando:** um teste monta a app como WSGI com `SCRIPT_NAME=/api` e `GET /api/health` responde 200 com a versão; `/docs` desligado quando `AMBIENTE=producao`.

### F1-03 CI

- **Agentes:** infra.
- **Depende de:** F1-01.
- **Faz:** `.github/workflows/ci.yml` com os jobs backend, frontend e contrato; ações fixadas por SHA; `dependabot.yml` semanal para pip, npm e Actions; passo que falha se houver `.db`, `.sqlite` ou `.env` no repositório.
- **Feito quando:** o CI corre em PRs e pushes; S-10 testado com um ficheiro falso num branch de teste.

### F1-04 Scripts de deploy

- **Agentes:** infra; revisor-seguranca obrigatório.
- **Depende de:** F1-02, F1-03.
- **Faz:** `deploy/montar.sh`, `publicar-branch.sh`, `pedir-deploy.sh`, `esperar-versao.sh`, `deploy.sh`, `.cpanel.yml`, `htaccess.exemplo` (SPA, CSP, HSTS, `nosniff`, scripts bloqueados em `media/`) e `.github/workflows/deploy.yml` com ambiente `production` e `concurrency`. Workflow agendado que verifica `/api/health` de hora a hora.
- **Feito quando:** shellcheck verde; o CI corre `montar.sh` e falha se a pasta tiver `.claude/`, `CLAUDE.md`, `docs/`, `tests/` ou `e2e/` (S-12, com o `CLAUDE.md` excluído por padrão recursivo — há três); `deploy.sh` testado com `HOME` falso; `pedir-deploy.sh` falha quando a UAPI devolve `status: 0` (testado com uma resposta simulada); o `deploy.sh` recusa reiniciar se o ficheiro de ambiente não existir no servidor.
- **Requisitos de segurança que vêm das revisões da F1-02 e F1-03:** `AllowOverride None` em `media/` não é higiene, é requisito — um `.htaccess` honrado nessa pasta chega para repor a configuração inteira com um `SetEnv`. O `PassengerFriendlyErrorPages` fica `Off`, senão um erro de configuração renderiza no browser com caminhos do servidor. O `pip install -r requirements.txt` do cPanel não tem verificação de integridade, porque o `uv export` corre com `--no-hashes`: ou se passa a exportar com hashes, ou se regista num ADR porque se vive sem ela.

### F1-05 Configuração do cPanel e primeiro deploy (manual)

- **Quem:** Tomás, manual.
- **Depende de:** F1-04.
- **Faz:** confirmar a versão do Python; criar o subdomínio `new.<domínio>` (a pasta chama-se `~/novo.<domínio>`); Setup Python App; Git Version Control (o repositório é público: clone por HTTPS, sem deploy key) na branch `deploy`; API token; secrets no ambiente `production`; `.env` e `.htaccess` à mão; regras de proteção da `main` e da `deploy`.
- **Feito quando:** um merge na `main` aparece em `new.<domínio>/api/health` com o SHA certo, sem passos manuais; e, com o `CLAUDE_CODE_OAUTH_TOKEN` já configurado, o `persist-credentials: false` no `claude.yml` foi testado com um `@claude` num PR descartável e ficou aplicado — é o único workflow com token de escrita, e sem essa linha o token fica em `.git/config` ao alcance de um `postinstall` durante um `npm ci` dentro da própria ação.

- **Herança da F2-06, duas coisas para fazer à mão no servidor:**
  1. **Medir se há proxy à frente** (ADR 0017). Abre o site do telemóvel em dados móveis e compara a última linha de `~/access-logs/<domínio>` com o IP que um serviço externo te diz. Se baterem certo, não há nada a fazer. Se o log disser `127.0.0.1` ou um endereço interno, há proxy — e o endereço que ele mostra é exatamente o que vai para `PROXIES_DE_CONFIANCA` no `.env`. **Sem isto, se houver proxy, são cinco fotos por hora para o bar inteiro**: o sexto visitante da noite é recusado por causa dos cinco anteriores.
  2. **`LimitRequestBody 8650752`** no `.htaccess`, para o Apache recusar um corpo grande demais **antes** de o Passenger arrancar o Python. Hoje, um corpo gigante enviado em troços (sem `Content-Length`) é recebido e escrito no `/tmp` antes de a guarda da app o ver.

## Fase 2: backend e dados

### F2-01 Modelos e primeira migração

- **Agentes:** qa, backend.
- **Depende de:** F1-02.
- **Faz:** as sete tabelas da especificação; migração Alembic inicial; SQLite em modo WAL com `busy_timeout`.
- **Feito quando:** `alembic upgrade head` cria a BD do zero; testes de constraints (slug único, preço ≥ 0, evento publicado sem data rejeitado).

### F2-02 Scripts de admin e backup

- **Agentes:** qa, backend; revisor-seguranca obrigatório.
- **Depende de:** F2-01.
- **Faz:** `scripts/criar_admin.py` (pede a password no terminal, nunca por argumento); `scripts/backup.py` com a API de backup do SQLite, guardando os últimos 30.
- **Feito quando:** S-05; backup testado numa BD temporária, incluindo quando a BD ainda não existe.
- **Decidido pelo Tomás, 9 de novembro de 2026:** o `criar_admin.py` leva também um **`--mudar-password`**. Sem ele, uma password esquecida não tem saída nenhuma — recriar é recusado (para não substituir uma conta em silêncio), o `--desbloquear` não serve (a conta não está bloqueada, a password é que se perdeu), e a rota de mudar password da F2-05 vai exigir sessão. Muda a password **e incrementa o `sessao_versao`**, que é o que a F2-04 deixou preparado e o que qualquer pessoa espera de mudar uma password. É estritamente mais seguro do que a alternativa real, que é alguém acabar a fazer `DELETE FROM admins` à mão.
- **Assumido por mim, não perguntado:** a password só é recusada se for **vazia**, com um aviso (sem recusar) abaixo de 12 caracteres. Um mínimo duro seria um requisito que eu estaria a inventar, e isto é a conta do dono, num caminho só-SSH, já com o bloqueio de 15 minutos a defender o login.
- **"Os últimos 30" são 30 ficheiros**, não 30 dias. A janela em dias é a frequência do cron, e por isso tem de ficar escrita na linha que o registar (F1-05): com um cron diário são 30 dias; com um de hora a hora, 30 horas. A contagem é a única coisa que o script garante sozinho.
- **Medido na F2-02, e as duas mudam o desenho:**
  1. **O `getpass.getpass()` NÃO recusa sem terminal.** Com um `pipe` que só tenha Enter, lê `''`, emite um `GetPassWarning` ("Password input may be echoed") e **tem sucesso** — ou seja, um script ingénuo cria uma conta de admin com **password vazia** e o aviso não trava nada. Com `stdin` em `/dev/null` dá `EOFError`. São três situações com três comportamentos, e só uma rebenta: o guarda tem de ser `sys.stdin.isatty()` **antes** de qualquer pedido, não um `try/except EOFError`.
  2. **O `sqlite3.connect()` num caminho inexistente cria um ficheiro de 0 bytes**, sem erro nenhum. Num script de backup isso é criar uma base de dados vazia, copiá-la, e encher as 30 ranhuras com cópias de nada — enquanto um `tomazia.db` de 0 bytes em produção abre lindamente e dá 500 em todas as rotas. A verificação é `Path.is_file()` **antes** de qualquer `connect`.

- **Herança da F2-04, decidido pelo Tomás a 4 de novembro de 2026:** o bloqueio de 15 minutos conta **por conta**, e por isso quem souber o nome de utilizador consegue trancar o dono à porta, 15 minutos de cada vez, indefinidamente. Foi aceite com uma condição: o `criar_admin.py` leva um **`--desbloquear`** que põe `tentativas_falhadas = 0` e `bloqueado_ate = NULL`. Uma linha de script em vez de uma tabela nova. Sem isto, o pior caso não tem saída nenhuma.
- **Aviso de calendário, da F2-04:** esta tarefa **não está na `main`**, e é ela que cria o `scripts/criar_admin.py`. Até fundir, **não há forma de criar uma conta de admin no servidor** — só as fixturas dos testes criam contas. A F4-01 pode aterrar com um ecrã de login perfeito contra uma base de dados sem contas nenhumas. Só depende da F2-01, logo já está desbloqueada.

### F2-03 Endpoints públicos de leitura

- **Agentes:** qa, backend.
- **Depende de:** F2-01.
- **Faz:** `GET /ementa`, `/eventos`, `/galeria`, `/info`, com `Cache-Control: max-age=60` em ementa e eventos.
- **Feito quando:** categorias e produtos por ordem, sem invisíveis nem indisponíveis; eventos passados e rascunhos excluídos; S-09.

### F2-04 Autenticação

- **Agentes:** qa, backend; revisor-seguranca obrigatório.
- **Depende de:** F2-01.
- **Faz:** `POST /auth/login`, `/auth/logout`, `GET /auth/eu`; argon2id; cookie de sessão; dependência `exigir_admin`; verificação de `X-Tomazia`; bloqueio após 5 falhas.
- **Feito quando:** S-04, S-06, S-07; cookie com `HttpOnly`, `Secure` e `SameSite=Strict`.
- **Decidido pelo Tomás, 4 de novembro de 2026**, sobre quatro coisas que a especificação não toma: a assinatura do cookie usa o **`itsdangerous`** e não `hmac` à mão (num primitivo de segurança, código revisto por muita gente em vez de trinta linhas nossas); o **`Secure` é incondicional**, sem ramo por ambiente, mesmo sabendo que em Safari isso impede desenvolver em `localhost` — um `secure = (ambiente == "producao")` cria um caminho que nunca é exercitado em produção, que é a forma de falha que os ADR 0008 e 0012 já castigaram duas vezes; a **quinta falha responde 400** e só a **sexta responde 429**, leitura literal do S-07; e o **bloqueio conta por conta**, nas colunas que a F2-01 já criou, sem dimensão de IP e sem tabela nova.
- **Assumido por mim, não perguntado:** uma sessão já aberta **sobrevive** ao bloqueio da conta. O bloqueio defende a porta, não a sala, e expulsar quem já está dentro tornaria o ataque descrito na F2-02 bastante mais útil. Se isto estiver errado, é uma linha a mudar no `exigir_admin`.
- **Medido na F2-04, e é uma armadilha do `TestClient`:** um cookie `Secure` **nunca volta** no `TestClient` por omissão, porque a base é `http://testserver`. Quem escrever o primeiro teste de sessão vê **401 onde esperava 200**, e a correção óbvia é tirar o `Secure` — que é exatamente o critério desta tarefa. A fixture nasce com `base_url="https://testserver"`, e o `Secure` prova-se a ler o cabeçalho `Set-Cookie`, não por round-trip.
- **Herança da F2-03, e é uma armadilha do S-04:** o critério diz "lista gerada a partir das rotas". Medido na F2-03, com FastAPI 0.161.1: o `include_router()` **não copia as rotas** para `app.routes` — deixa lá um `_IncludedRouter`, que não é uma rota e não tem `.routes`. Um `for rota in app.routes` com `isinstance(rota, APIRoute)` devolve **lista vazia** numa app cheia de rotas, e o S-04 passava a verificar zero rotas, a verde. Usa `backend/tests/apoio_rotas.py`, escrito na F2-03 para isto: desce recursivamente, acumula prefixos e **rebenta** diante de um objeto de rota que não saiba classificar. **Remedido na F2-04, em 0.162.0: a armadilha sobreviveu ao upgrade** — a contagem ingénua continua a dar 0 numa app com 9 rotas. E ao remedir apareceu um segundo buraco, no próprio ficheiro escrito para o impedir: a linha `prefixo + getattr(contexto, "prefix", "")` dá o mesmo resultado a "o prefixo é vazio" e a "não sei onde está o prefixo". Medido com `include_router(r, prefix="/gestao")`: as rotas internas guardam `/categorias` e o prefixo vive só no `_RouterIncludeContext`; com o `.prefix` ausente a travessia devolve **`/categorias`**, calada, e um teste do S-04 que filtre `startswith("/gestao")` encontra zero rotas numa app cheia delas. É a regra 10 partida dentro do ficheiro que existe para a fazer cumprir. Corrigido na F2-04, que é a primeira tarefa a usar `prefix=`.

### F2-05 Endpoints de gestão

- **Agentes:** qa, backend.
- **Depende de:** F2-03, F2-04.
- **Faz:** CRUD e reordenação de categorias, produtos e eventos; definições; clientes com exportação CSV e eliminação; resumo.
- **Feito quando:** S-04 continua verde com as rotas novas; reordenar é atómico; o CSV usa `;` e UTF-8 com BOM (abre bem no Excel em português).
- **Buraco da especificação, encontrado na F2-04:** a tabela de endpoints (`docs/ESPECIFICACAO.md`, linhas 60-67) **não tem rota para mudar a password**, mas a linha 146 promete "Mudar password" no ecrã "Mais › Conta". O ecrã não pode existir sem a rota, e a F4-05 é tarde de mais para descobrir isso. Decidir aqui, que é onde há contexto: a rota nova, e se mudar a password **mata as sessões antigas** — que é o que qualquer pessoa espera de mudar uma password, e que com cookie assinado não acontece sozinho. A F2-04 deixou o caminho aberto: basta o valor assinado levar um prefixo de `HMAC(segredo, hash_password)`.

- **Herança da F2-04, do revisor de código:** a linha `for rota in list(getattr(atual, "routes", []))` de `backend/tests/apoio_rotas.py` é o mesmo molde que a F2-04 corrigiu no `.prefix` logo abaixo — um `[]` por omissão dá o mesmo resultado a "este nó não tem rotas" e a "esta versão do FastAPI/Starlette deixou de ter `.routes` aqui". Não é regressão da F2-04 e não havia como a exercitar com zero rotas de gestão; é esta a tarefa que estreia rotas `/gestao/*` a sério e em que a Camada 3 do S-04 passa de um conjunto vazio a um conjunto com conteúdo — o primeiro momento em que uma travessia que devolva menos do que existe esconde alguma coisa que importa. O caso concreto é o `Mount`: o `starlette.routing.Mount.routes` é uma propriedade que já faz `getattr(self.app, "routes", [])` por dentro, portanto o silêncio é duplo.
- **Herança da F2-04, e morde quem escrever o primeiro ecrã:** o OpenAPI documenta `422 → HTTPValidationError` (`{detail: ValidationError[]}`), que é a omissão do FastAPI, mas a app devolve o envelope `{erro, mensagem}` — o tratador do `RequestValidationError` substituiu o corpo e **não** o esquema. Os tipos gerados estão fiéis ao OpenAPI; é o OpenAPI que promete uma forma que a app nunca produz. Quem escrever o ecrã de login da F4-01 a partir dos tipos vai ler `detail` e encontrar `undefined`. Corrige-se com `responses={422: ...}` nas rotas ou no `app/openapi.py`.
- **Herança da F2-04, sobre o `detail` descartado em silêncio:** o tratador de `HTTPException` usa um mapa de mensagens por estado e deita fora um `detail` em texto. Para os 404/405 do Starlette é o que se quer (evita o inglês), mas aqui um `raise HTTPException(404, "Esta categoria não existe.")` devolve uma frase plausível e **errada**, sem erro nem registo. A convenção da casa é o `ErroDaApi`; confirma na F2-04 o que ficou feito a esse respeito antes de escreveres o primeiro `HTTPException` com texto.
- **Partida em três PRs, decidido pelo Tomás a 13 de novembro de 2026.** **F2-05a**: fundações comuns (o envelope de erro no OpenAPI, ids limitados, `no-store`, o `apoio_rotas` sem `[]` por omissão), categorias, produtos e reordenação; desbloqueia a F4-02. **F2-05b**: eventos e `GET /gestao/resumo`; desbloqueia a F4-03. **F2-05c**: definições, clientes com CSV e mudar password; desbloqueia a F4-05, com revisor-seguranca obrigatório. O b e o c dependem do a.
- **Decidido pelo Tomás a 13 de novembro de 2026:**
  - **O Início mostra "novos registos" dos últimos 7 dias**, não "últimas alterações" (que pedia uma tabela nova). A linha do ecrã Início na especificação acerta-se no F2-05b.
  - **Duplicar um evento** cria um rascunho com o mesmo título, descrição e imagem, à mesma hora de parede de `Europe/Lisbon`, no mesmo dia da semana: uma semana depois do original, ou, se essa data já passou, a primeira dessas datas depois de hoje.
  - **O Instagram guarda-se como endereço completo**, só `https://`.
- **Assumido, não perguntado (propostas do arquiteto, revistas no PR):** o slug gera-se na criação e **não muda** quando muda o nome (a importação final da F5-02 usa o slug como chave, ADR 0014, e as âncoras públicas ficam estáveis); o envelope de erro ganha um `campo` opcional, aditivo, para os ecrãs porem o erro junto do campo; `nome` e `titulo` aparam os espaços das pontas; no CSV, uma célula começada por `=`, `+`, `-`, `@` ou por tabulação/quebra de linha leva um `'` à frente, incluindo telemóveis `+351…`; a imagem dos eventos só se lê (não há upload na especificação); no horário, períodos sobrepostos no mesmo dia são recusados; a password nova só é recusada se vier vazia, como no `criar_admin.py`; limites de 1000 caracteres na descrição dos eventos e de 200 nos campos de uma linha das definições.
- **Medido no plano da F2-05, e fica escrito:** um JSON **partido** numa rota de gestão, sem sessão, responde **422** e não 401 — o FastAPI lê o corpo antes das `dependencies` do router. Não revela mais do que a rota aceitar JSON, mas **custa recursos**: o corpo é lido inteiro antes da autenticação (o revisor de segurança mediu 10 MB sem sessão a dar 401 ao fim de 2,9 s, com 62 MB de pico). Por isso a F2-05a pôs um limite de tamanho ao corpo, num middleware antes de tudo, e um `LimitRequestBody` no `htaccess.exemplo`. Um pedido bem formado sem sessão continua a dar 401. Fica preso por um teste.
- **Decidido na F2-05a, depois do plano (contrato que a F4-02 e os PRs b e c herdam):**
  - mudar o nome de uma categoria **nunca** dá 409 — o slug fica fixo e o nome não tem unicidade; o 409 `categoria_repetida` só existe ao **criar**, quando o slug gerado já existe;
  - `PATCH` de produto com `categoria_id` inexistente dá 422 `categoria_inexistente` com `campo="categoria_id"`, como no `POST`;
  - `PATCH` com `{}` dá 200 e não muda nada; um `null` num `PATCH` só é aceite na `descricao` (nos outros campos é 422) — por isso o frontend **omite** o campo em vez de o mandar a `null`;
  - reordenar com `ids: []` dá 204 só se o conjunto estiver mesmo vazio, senão 409 `lista_desatualizada`; no máximo 300 ids por pedido, para ficar abaixo do limite antigo de 999 variáveis do SQLite, cuja versão no servidor não está documentada;
  - o envelope de erro é `{erro, mensagem, campo?, segundos_em_falta?}` — o `campo` diz que campo corrigir e nunca repete o valor enviado;
  - a `descricao` também apara as pontas; inteiros e booleanos do corpo são estritos (`"12"` ou `12.5` dão 422).
- **Decidido na F2-05b (eventos e resumo), para a F4-03 não o redescobrir:**
  - **duplicar** soma 7 dias à hora de parede de `Europe/Lisbon`, sempre a partir do original, até a cópia ficar **estritamente depois do instante atual** (não do corte do dia do bar: uma cópia nunca nasce com uma hora que já passou). Horas inexistentes ou ambíguas seguem `fold=0`: as 01:30 do salto de março passam a 02:30 (a hora pedida mais uma), as 01:30 do recuo de outubro ficam na primeira ocorrência. A cópia é sempre rascunho;
  - o `inicio` de um evento é texto ISO 8601 com fuso, com ano entre 1970 e 9000; um número, mesmo em texto, é recusado (não se lê como timestamp);
  - **publicar sem data** dá 422 `evento_sem_data` com `campo="inicio"`, verificado na fronteira e, se uma corrida o deixar passar, pelo `CHECK ck_eventos_publicado_exige_inicio` mapeado para o mesmo 422;
  - `GET /gestao/eventos` divide em `proximos`, `rascunhos` (os sem data no fim) e `arquivo` com o mesmo corte do `/eventos` público;
  - o resumo conta os novos registos com `criado_em >= agora - 7 dias`, limite inclusivo.
- **Decidido na F2-05c (definições, clientes e conta), para a F4-05 não o redescobrir:**
  - `PUT /gestao/definicoes` substitui os sete campos numa só transação (todos obrigatórios; `horario: null` apaga o horário). A gestão vê `horario_estado` — `configurado`, `nao_configurado` ou `invalido` (ADR 0011) — e textos vazios como `""`; o público continua a ver `null`;
  - o horário exige os sete dias, cada um uma vez, no máximo 6 períodos por dia, sem sobreposição (medida na linha do dia: `fecha < abre` soma 24 h);
  - `maps_url` e `instagram` só `https://`, até 500 caracteres; o Instagram só com anfitrião `instagram.com` ou `www.instagram.com`. Campos de uma linha até 200 caracteres e sem quebras de linha; os do WiFi **não** aparam as pontas (uma password de rede pode ter espaços);
  - o CSV de clientes leva `;`, UTF-8 com BOM e CRLF; cabeçalho `Nome;Email;Telemóvel;Data do consentimento;Versão dos termos;Data de inscrição`; datas `DD/MM/AAAA HH:MM` em Lisboa. Uma célula começada por espaço em branco, BOM, `=`, `+`, `-` ou `@` ganha um `'` à frente — **no Excel, os telemóveis `+351…` aparecem com essa plica**; é o preço da proteção contra fórmulas e fica para o Tomás aceitar ou pedir outra forma. O `token_cancelar` nunca sai;
  - mudar password: ADR 0019 — pede a atual, que conta para o mesmo bloqueio do login nos dois sentidos; as outras sessões morrem pelo `sessao_versao`; quem muda recebe um cookie novo. Só a password nova vazia é recusada.
- **Medido no plano da F2-05:** um id acima de `2**63-1` no caminho dá **500** (`OverflowError` do SQLite), também nas rotas de fotos de hoje. Os ids de caminho e de corpo passam a ser limitados na fronteira.

### F2-06 Fotos

- **Agentes:** qa, backend; revisor-seguranca obrigatório.
- **Depende de:** F2-04.
- **Faz:** `POST /fotos`; serviço de imagens com Pillow; moderação (`/gestao/fotos`, aprovar, rejeitar, imagem pendente servida só a admins); mover aprovadas para `MEDIA_DIR`.
- **Feito quando:** S-01, S-02, S-03, S-11; EXIF removido (testado com uma imagem com GPS); limite de 5 por hora por IP.
- **Decidido pelo Tomás, 5 de novembro de 2026**, sobre quatro coisas que a especificação não toma: o limite conta **tentativas**, não envios aceites (**ADR 0018** — a decisão original era contar linhas da `fotos`, e foi substituída horas depois, quando medi que um ficheiro de 58 bytes gastava 90 MB sem gastar quota nenhuma); **o dono salta o limite** quando tem sessão de admin, para não ficar bloqueado a meio do próprio ecrã depois de uma noite de música; o limite de píxeis é **30 MP**; e **rejeitar apaga os bytes** do disco, porque é a foto de um terceiro que o dono decidiu não publicar — a linha fica, que é ela que sustenta o limite.
- **A condição que a decisão original trazia está extinta** (ADR 0018): o contador deixou de ser a galeria, logo já não é preciso que uma linha de `fotos` nunca se apague. Rejeitar continua a apagar os bytes e a manter a linha, mas por outras razões.
- **Medido na F2-06, em Pillow 13.0.0, e nenhuma das duas é óbvia:** o `Image.MAX_IMAGE_PIXELS` **sozinho não cumpre o S-11** — com o máximo a 8000 e uma imagem de 9600 píxeis, o Pillow abre na mesma e emite só um `DecompressionBombWarning`, que é engolido por omissão (o `filterwarnings` em falta é item da F3-07); só **acima do dobro** levanta erro. Quem decide o critério é uma comparação explícita sobre `im.size`. E **o EXIF sobrevive ao `resize()`**: o `info` com o `exif` passa intacto, e só o `Image.frombytes(mode, size, tobytes())` o deixa vazio — confiar no `resize`+`save` faria a remoção do EXIF depender do plugin WebP, que o Dependabot sobe sozinho.
- **ADR 0017** fixa de onde vem o IP do cliente. Medido: o `a2wsgi` só preenche o `scope["client"]` quando o `environ` traz `REMOTE_ADDR` **e** `REMOTE_PORT`; faltando um, o `request.client` é `None` e um `.host` ingénuo dá **500 numa rota pública** — e nenhum teste o apanha, porque o `TestClient` põe sempre um `client`.
- **Esta é a tarefa que estreia rotas `/gestao/*` a sério**, porque o `/gestao/fotos` chega antes da F2-05. Três consequências, todas da F2-04:
  1. **A Camada 3 do teste do S-04 vai ficar vermelha, e isso é o desenho a funcionar.** `backend/tests/seguranca/test_s04_gestao_exige_sessao.py` tem `ROTAS_DE_GESTAO_ESPERADAS = frozenset()` escrito à mão, com a razão por escrito: com zero rotas, um teste parametrizado sobre a lista gerada produzia zero casos e ficava verde sem verificar nada. A primeira rota de gestão torna o conjunto diferente do esperado e obriga alguém a abrir o ficheiro. **Atualizar o conjunto é o trabalho certo; apagar o teste não.** E a partir daqui liga-se o parametrizado (cada rota × cada método → 401 sem cookie), que é o que o critério pede.
  2. **As heranças que ficaram escritas na F2-05 aplicam-se aqui primeiro:** o `getattr(atual, "routes", [])` do `tests/apoio_rotas.py`, o OpenAPI a prometer `422 → HTTPValidationError` quando a app devolve o envelope, e o `detail` em texto que o tratador descarta em silêncio. Lê-as lá antes de começar.
  3. **O router de gestão já existe e já traz o `exigir_admin` nas `dependencies`** (`app/routers/gestao.py`, montado com `prefix="/gestao"`). As rotas novas nascem protegidas sem fazer nada; o que **não** se pode fazer é criar outro router para as fotos e esquecer a guarda.
- **O `media/` já é servido em desenvolvimento**, pelo plugin `servirMediaEmDesenvolvimento` do `frontend/vite.config.ts`, escrito na F3-04 e endurecido depois de quatro achados de segurança (travessia de caminho, symlinks, maiúsculas no macOS, `nosniff`). A F3-05 herda-o. O importador da F2-08 já recusa symlinks e extensões que não sejam de imagem para dentro do `media/` — **o caminho de upload desta tarefa tem de recusar pelo menos o mesmo**, e convém comparar as duas listas em vez de escrever uma nova de memória.

### F2-07 Novidades

- **Substituída pela P-02 (decisão do Tomás de 2026-11-30, ADR 0027).** Não se faz como está escrita: aceitava a inscrição sem verificar o email, e qualquer pessoa inscrevia o email de outra. O que vem abaixo fica como registo; a herança da F2-01 (maiúsculas no email, `index_xinfo`) passou para a P-02.
- **Agentes:** qa, backend, dominio-bar.
- **Depende de:** F2-01.
- **Faz:** `POST /novidades` com consentimento obrigatório e versão dos termos; `POST /novidades/cancelar` com token.
- **Feito quando:** S-08; sem consentimento devolve 422; cancelar apaga o registo.
- **Herança da F2-01, para não se descobrir a meio:** o `clientes.email` é único mas **sensível a maiúsculas** — `Ana@exemplo.pt` e `ana@exemplo.pt` entram como duas linhas, e aí o cancelamento de uma delas não cala a outra. Fica por decidir aqui, que é onde há contexto: normalizar à entrada, acrescentar um índice único sobre `lower(email)` (aditivo, não cai na regra 7), ou as duas coisas. O `token_cancelar` já tem `CHECK (length >= 32)` desde a F2-01; gerar um mais curto rebenta na escrita, não em silêncio. **E se o índice levar `COLLATE NOCASE`:** a comparação de esquemas de `tests/apoio_esquema.py` não compara collation — é preciso trocar `index_info` por `index_xinfo` nessa mesma tarefa, senão a rede fica a prometer o que não faz.

### F2-08 Importação da BD antiga

- **Agentes:** qa, backend, dominio-bar.
- **Depende de:** F2-01.
- **Como se corre:** `docs/legado/importacao.md`. O procedimento vive lá e não aqui — é um documento para ter à frente numa sessão de SSH, não uma entrada de lista.
- **Faz:** `scripts/importar_bd_antiga.py` e uma BD de teste falsa gerada por script a partir de `docs/legado/esquema-bd-antiga.sql` (nunca a real).
- **Feito quando:** a importação é idempotente; categorias "Bebidas" e "bebidas" juntam-se; preços em cêntimos certos; texto sem entidades HTML; o Tomás confirma localmente, numa cópia da BD real fora do repositório, 140 produtos e 11 categorias.
- **Herança da F2-01, para não se descobrir a meio:** `eventos.imagem` e `fotos.ficheiro` são **nomes de ficheiro**, nunca caminhos — a BD recusa `/`, `\` e `..` por `CHECK`. O esquema antigo guarda caminhos (`eventos.imagem_url`, `fotos.caminho`, valores do género `img/uploads/x.jpg`), por isso o importador tem de os reduzir ao nome do ficheiro. Falha alto e linha a linha se não o fizer, com o nome da restrição na mensagem — mas é trabalho a prever, não a descobrir. E as datas entram já em UTC: um `INSERT` em SQL cru com hora local é **rotulado** UTC sem ser convertido (ver `DataHoraUTC`).
- **Herança da F3-02, do agente de domínio:** cinco das onze categorias reais são garrafas — whiskys, gin, portos, brandy, licores — e aí os nomes de produto vêm com marca: `J&B`, `Ballantine's`, `Chivas 12 anos`, `Four Roses`. **As fixturas do frontend não tinham um único nome de produto com "&", apóstrofo ou algarismo** até a F3-02 os acrescentar, por isso o ecrã da ementa nunca os tinha visto. O "&" e o apóstrofo mexem com o escape; os algarismos mexem com a pesquisa (escrever "12") e com os `tabular-nums` da coluna de preços. Convém que a BD de teste falsa deste importador os traga.
- **Âmbito e execução, decididos pelo Tomás em 2026-10-29.**
  - **A galeria começa vazia.** As `fotos` antigas não se importam. O esquema novo exige um `ficheiro` `uuid.webp` único e **existente** em `media/`, e um `ip_hash` que a BD antiga não tem de onde tirar. Importar linhas sem recodificar as imagens e mover os ficheiros dava uma galeria de imagens partidas. Recodificar é o serviço da F2-06, não desta tarefa.
  - **As imagens dos eventos entram.** O script tem `--imagens <pasta>` e verifica ficheiro a ficheiro, parando no primeiro que falte; tem também `--imagens ignorar`, que mete `imagem = NULL` e lista o que ficou de fora. **Não há omissão:** "este evento não tem imagem" e "ninguém me disse o que fazer às imagens" não podem acabar os dois em `NULL`. Como a importação corre no servidor (abaixo), a pasta `img/uploads/` do site antigo já lá está e não há nada para descarregar.
  - **Corre por SSH, no servidor.** O `deploy/montar.sh` já leva o `backend/scripts/` para o pacote, por isso funciona. **Mas está dependente da F1-05** — não há servidor configurado até lá. E tem um custo que fica escrito: um erro de importação é um erro em produção, e a F2-02 (que traz o `scripts/backup.py`) ainda não está fundida. Daí as duas redes: o runbook manda copiar a BD de destino à mão antes de aplicar, e **o script simula por omissão**, só escrevendo com `--aplicar`, com o caminho do destino impresso na primeira linha do relatório.
  - **O `mypy` passa a verificar `scripts/`.** Esta tarefa cria a pasta `backend/scripts/`, e hoje a verificação de tipos só olha para `app` e `passenger_wsgi.py`. Um script que escreve na base de dados do bar merece a mesma rede que o resto. Mexe no `CLAUDE.md`, no `.claude/skills/verificar/SKILL.md` e no `ci.yml`.
- **As onze categorias, decididas pelo Tomás em 2026-10-29.** O `tipo` da BD antiga passa a `categorias`, com o nome que o cliente lê e a ordem na ementa. A ordem é a forma de um dia: o que se pede de dia primeiro, a prateleira da noite depois.

  | `tipo` antigo | Nome no site | Ordem |
  | --- | --- | --- |
  | `cafetaria` | Cafetaria | 1 |
  | `comidas` | Comidas | 2 |
  | `Bebidas` + `bebidas` | Bebidas | 3 |
  | `aguardentes` | Aguardentes | 4 |
  | `portos` | Vinhos do Porto | 5 |
  | `licores` | Licores | 6 |
  | `martinis` | Martinis | 7 |
  | `brandy` | Brandy | 8 |
  | `whiskys` | Whisky | 9 |
  | `gin` | Gin | 10 |
  | `espirituosas` | Espirituosas | 11 |

  Três mudam de forma e não é cosmético: **"portos" → "Vinhos do Porto"** porque "portos" é o que o empregado diz e não o que uma carta imprime (e é a única que um turista reconhece, o que a v1.1 em inglês agradece); **"whiskys" → "Whisky"** porque "whiskys" é um plural inventado e o singular fica coerente com "Brandy" e "Gin" na mesma barra — nunca "uísque", que é a forma do Brasil; **"espirituosas" fica na forma curta** e não "Bebidas espirituosas", porque pelo ADR 0013 quem escrevesse "bebidas" recebia dois cartões inteiros.

  O Tomás confirmou que **"espirituosas" são vodka, rum e tequila** — logo não é duplicado de "aguardentes" e as categorias são mesmo onze — e que **"martinis" são os vermutes de garrafa**, não cocktails. **"comidas" importa-se como uma categoria só**, fiel ao que ele tem: dividi-la é trabalho editorial dele na F4-02, com a carta à frente, e não de um script a adivinhar pelo nome do produto.

  Consequência mecânica, e é boa: `cafe` é subcadeia de `Cafetaria`, por isso o exemplo que motivou o ADR 0013 — escrever "cafes" e não receber nada — resolve-se sozinho. E nenhum dos onze nomes é subcadeia de outro, logo não há cartões a aparecer aos pares.
- **Para o Tomás ver depois de importar, não para mudar antes:** a pesquisa condiz com o nome da categoria por **subcadeia** (ADR 0013), e algumas categorias reais têm nomes curtos. Escrever "gin" vai encontrar a categoria **gin**, a **Ginjinha** dos licores e o **Ginger ale** das bebidas. Não é defeito — a pessoa vê o g-i-n dentro de "Ginjinha" e explica o resultado a olhar para o ecrã —, mas é o tipo de ruído que o próprio ADR 0013 diz que justificaria a reversão, e as fixturas escondem-no por completo. Escrever "gin" com os 140 produtos antes de dar o assunto por fechado.

### F2-09 Contrato da API no frontend

- **Agentes:** infra, frontend.
- **Depende de:** F2-03.
- **Faz:** `npm run gerar-api` (openapi-typescript a partir de `frontend/openapi.json`); cliente em `src/lib/api` com `X-Tomazia` e `credentials: "include"`; job de contrato no CI.
- **Feito quando:** o CI falha se os tipos gerados não estiverem atualizados.

### F2-10 Mensagens de recurso do cliente da API

- **Agentes:** dominio-bar, frontend, qa.
- **Depende de:** F2-09. **Tem de estar feita antes** do primeiro ecrã que mostre `ErroDaApi.mensagem` — pelo plano, a F3-05 ou a primeira da F4.
- **Porquê, descoberto na F3-02:** o `src/lib/api/cliente.ts` tem cinco frases de recurso para quando o backend responde sem envelope, e **nenhuma tem um teste a prendê-la**. Uma delas diz "dentro de momentos", a locução que o dominio-bar reprovou no ecrã da ementa. Hoje nenhuma chega a ninguém, porque a secção 5.3 da `docs/ecras/F3-02.md` obriga a ementa a usar frases fixas — mas são o que qualquer ecrã futuro mostrará se ler a mensagem.
- **A decisão de fundo, antes das frases:** estas mensagens são **para o dono, não para o cliente**. Se a regra da 5.3 é boa para a ementa, é boa para os eventos, a galeria e o rodapé — nenhum ecrã público devia renderizar `ErroDaApi.mensagem`. Fixar isso primeiro muda o registo em que as cinco se escrevem.
- **Faz:** 404 → "Não encontrei isto. Atualiza a página."; 429 → "Tentaste demasiadas vezes seguidas. Espera um pouco e tenta outra vez."; ≥500 → "O problema é nosso, não da tua ligação. Tenta outra vez daqui a pouco." (só muda a locução: "servidor" fica, porque para o dono é verdade e é útil); resto → "Não consegui fazer isto. Tenta outra vez." O 401/403 é decisão do Tomás: estão juntos e dizem "Entra outra vez", que resolve a sessão expirada e não resolve a falta de permissão — com um só utilizador, quase todos os casos são o primeiro, e "A tua sessão terminou. Entra outra vez." seria mais útil. Separá-los muda a estrutura do ramo.
- **Decidido pelo Tomás em 2026-11-16:** o 401 e o 403 separam-se. 401 → "A tua sessão terminou. Entra outra vez."; 403 → "Não tens permissão para isto." Ficam seis frases, todas diferentes. A decisão de fundo confirma-se no código: nenhum ecrã público mostra a `message` de um erro sem envelope (a `FolhaEnviarFoto` usa frases fixas quando `codigo` é `null`).
- **Feito quando:** um teste por ramo, **mais um que exija que as cinco sejam diferentes umas das outras** — é a regra 10 aplicada a texto: duas mensagens iguais em ramos diferentes dizem à pessoa que aconteceu a mesma coisa quando não aconteceu, e uma cópia distraída não dá erro nenhum. E está respondido o caso que não está na tabela: estas cinco só valem quando **não há** envelope do backend; quando há, é a frase do backend que chega, escrita para quem chama a API. Reescrever o recurso e deixar de pé o caminho mais provável não é fazer a tarefa.

## Fase 3: área pública

### F3-01 Tokens, fontes e componentes base

- **Agentes:** ui-ux (especifica), frontend, qa.
- **Depende de:** F1-01.
- **Faz:** `tokens.css` e `tailwind.config.ts` com a paleta e a escala; Playfair Display e Source Sans 3 servidas localmente; Botão, Campo, Chip, Folha, Aviso temporário, Interruptor, Estado vazio, com testes.
- **Feito quando:** Q-03 e Q-04 nos componentes; nenhum hex fora dos tokens (regra de lint ou teste).

### F3-02 Ementa

- **Agentes:** ui-ux, dominio-bar, frontend, qa.
- **Depende de:** F2-09, F3-01.
- **Faz:** chips fixos com scroll-spy, pesquisa, cartões creme, Linha de produto com pontilhado e preço tabular, estados vazio, a carregar e erro.
- **Feito quando:** Q-02, Q-03, Q-05; preço formatado "6,50 €"; teste e2e que pesquisa um produto e salta para uma categoria.
- **Mudado pela P-01 (ADR 0025, decisão do Tomás de 2026-11-30):** a ementa passa para `/ementa`, e a regra "a ementa aparece sem um toque" (`docs/ecras/F3-02.md` secção 2, medida no R-02 em `docs/ecras/R-02.md` secção 6) deixa de valer. Passa a valer "a ementa está a um toque": na inicial, no 390×844 e sem deslizar, o botão "Ver a ementa" vê-se inteiro; em `/ementa`, a barra de chips e o primeiro produto veem-se inteiros sem deslizar. Os títulos de categoria passam de `<h3>` a `<h2>`, por baixo do `<h1>` "Ementa".

### F3-03 Cabeçalho e WiFi

- **Agentes:** ui-ux, frontend, qa.
- **Depende de:** F3-01, F2-09.
- **Faz:** cabeçalho fixo; folha do WiFi com "Copiar password" e confirmação "Copiado".
- **Feito quando:** funciona por teclado; Q-04.

### F3-04 Eventos

- **Agentes:** ui-ux, dominio-bar, frontend, qa.
- **O que se sabe do bar, e com que confiança** (perguntado ao Tomás em 2026-11-02). Fica escrito porque esta é a área onde mais vezes se inventaram factos nesta sessão, e porque a diferença entre «sabemos» e «achamos» desapareceu duas vezes ao ser repetida:
  - **Há as Quintas de Samba, na 1.ª e 3.ª quinta-feira do mês.** Confirmado pelo Tomás.
  - **A cadência é incerta.** Palavras dele: «é sempre na 3ª quinta-feira do mês, penso eu, não tenho a certeza». Qualquer desenho que dependa de ser a 1.ª, a 3.ª ou todas as semanas está a assumir o que ninguém confirmou.
  - **A entrada é sempre livre.** Não há eventos pagos nem consumo mínimo — logo o cartão não fala de preço, e isso é uma decisão, não uma omissão.
  - **A hora mostra-se sempre.** O Tomás recusou a convenção de `00:00` significar «sem hora»: é escondida, e prefere não a ter.
- **Consequência de haver repetição:** três cartões podem ser o mesmo evento em três datas, e aí a secção não diz mais nada a quem olha. **Não se desduplica por título** — é frágil, e faria o dono perguntar porque é que o evento dele desapareceu do site.
- **Depende de:** F3-01, F2-09.
- **Faz:** secção "Próximos eventos" com até três (ADR 0015 — o título era "Esta semana" e mentia com um evento a três semanas).
- **Feito quando:** secção escondida sem eventos; datas em `Europe/Lisbon`. E «sem eventos» e «não consegui perguntar» não podem dar o mesmo ecrã: sem eventos a secção some, com o pedido falhado ela aparece com o erro.

### F3-05 Galeria e envio de fotos

- **Agentes:** ui-ux, frontend, qa; revisor-seguranca obrigatório.
- **Depende de:** F2-06, F3-01.
- **Faz:** grelha, visualização em ecrã inteiro, folha de envio com redução para 2000 px no browser e campo escondido contra bots.
- **Feito quando:** e2e envia uma foto e vê "A tua foto aparece depois de aprovada"; Q-03.
- **Decidido pelo Tomás, 6 de novembro de 2026**, sobre duas coisas que nem a especificação nem o plano resolviam: o tecto de vigilância do pacote sobe para **82 000 bytes** (o critério Q-02 a sério são 100 kB e continua folgado; o tecto do teste existe para saber qual tarefa trouxe peso, e recalibra-se com o custo real escrito no comentário); e uma foto que o browser não consegue preparar é **recusada no telemóvel**, pelos primeiros bytes do ficheiro, **sem gastar tentativa**.
- **A razão da segunda é o ADR 0018**, e vale a pena estar escrita: o balde conta tentativas, não envios aceites. Deixar o ficheiro ir até ao servidor dava a frase certa mas gastava uma das cinco — e quem tivesse um Android com HEIC ficava trancado uma hora ao fim de cinco toques, **sem ter enviado uma única foto**. A tentativa condenada tem de não acontecer.
- **Medido na F3-05, e elimina a solução que parecia óbvia:** o carregamento tardio **não baixa** nenhum dos dois números medidos. O `.size-limit.json` mede `dist/assets/*.js` e o teste de vigilância soma todos os `.js` da pasta — um chunk novo é mais um ficheiro na mesma pasta. A F4-01 vai bater nisto de frente, porque o "o JavaScript da gestão não entra no pacote público" **não é provável com a medição de hoje**: é preciso separar o pacote de entrada dos carregados mais tarde.
- **Herança da F2-06, e a primeira é a que rebenta se for ignorada:** o `POST /fotos` tem de ir **pelo cliente gerado**, nunca por um `<form>` nativo a submeter. A guarda do `X-Tomazia` é middleware sobre o método e um `<form>` nativo não consegue pôr um cabeçalho próprio — daria **403**, e pareceria avaria. A razão de a guarda existir é mecânica: `multipart/form-data` é um *simple content type* no CORS, logo um `<form>` de qualquer site do mundo podia disparar contra a nossa API com o browser do visitante; exigir um cabeçalho próprio força *preflight*, que falha porque a app não tem CORS.
- **O campo-isco chama-se `website`** e o backend já o aceita. Preenchido, responde `202` com o corpo **byte a byte igual** ao do caminho feliz — por isso o ecrã não pode tratar os dois de forma diferente, nem sequer por acidente (o corpo de sucesso não leva `id`, de propósito, para a indistinguibilidade sair de graça).
- **A redução para 2000 px no browser é também o que converte o HEIC dos iPhones.** Sem ela, um HEIC enviado em bruto é `400` — o Pillow não o abre. Metade dos telemóveis do bar são iPhones, e o HEIC é o formato por omissão deles: é o caso realista, não o raro.
- **O backend recusa por quatro razões e a frase já está escrita em cada uma** (`imagem_invalida`, `imagem_demasiado_grande`, `ficheiro_grande_demais`, `limite_de_envios_excedido`). O ecrã mostra a `mensagem` tal como vem; não reescreve nem inventa. As frases passaram pelo dominio-bar e falam com quem está de pé no bar.
- **O `429` leva `segundos_em_falta` no corpo e `Retry-After` no cabeçalho.** A frase diz "daqui a pouco" de propósito, porque é fixa; **é o ecrã que tem de compor o tempo real** se quiser mostrá-lo. Decidir aqui se mostra um contador, se desativa o botão, ou as duas coisas.
- **Um aviso do dominio-bar que não é sobre código:** numa noite de samba, o grupo de amigos partilha o IP do WiFi do bar, logo **o limite pode ser atingido por pessoas diferentes daquela que está a tentar enviar**. A frase diz "já chegaste ao limite" porque é o que o site vê — um IP, um pedido. Se o ecrã quiser suavizar essa leitura, é decisão de desenho desta tarefa; não se inventa nada sobre a rede do bar.
- **A foto só aparece depois de aprovada**, e não há forma de o visitante saber quando. O "Feito quando" fixa a frase; o ecrã tem de deixar isso claro **antes** de ele enviar, não só depois.
- **A grelha foi substituída pelo ADR 0021** (decidido pelo Tomás em 2026-11-16): a galeria passa a slide por toque na F3-10. O envio, o Visualizador e os estados desta tarefa ficam.

### F3-06 Visita-nos, novidades e rodapé — partida em F3-06a e F3-06b

**Decidido pelo Tomás em 2026-11-16.** A F3-06 dependia toda da F2-07, que não tem PR, mas o Visita-nos só precisa do `GET /info`, que existe desde a F2-03. Partida em duas para a localização não ficar presa às novidades.

### F3-06a Visita-nos

- **Agentes:** ui-ux, dominio-bar, frontend, qa.
- **Depende de:** F2-03, F3-01. Não depende da F2-07. Os dados só existem depois da F4-05a, que vem antes na ordem; até lá o ecrã tem de ter um estado "por configurar" que não seja confundido com erro (regra 10).
- **Faz:** secção "Visita-nos" com horário e estado atual ("Aberto até às 02:00"), morada com o botão "Abrir no Google Maps" (o `maps_url` das definições, numa ligação normal), telefone e Instagram. **Sem mapa embutido**: a CSP de produção não tem `frame-src`, e o Tomás decidiu o link.
- **Feito quando:** o estado "Aberto até às…" tem testes com relógio fixo em `Europe/Lisbon` (ADR 0010), incluindo um período que passa da meia-noite; um horário `invalido` (ADR 0011) não se mostra como "Fechado"; cada campo vazio esconde a sua linha; Q-04, Q-05 validado pelo dominio-bar.

### F3-06b Novidades e rodapé

- **Substituída pela P-03 e pela P-04 (decisão do Tomás de 2026-11-30, ADR 0027).** As novidades deixam de ser uma folha no rodapé e passam a um cartão na inicial (P-04); a política de privacidade e o Livro de Reclamações vão para a P-03. O que vem abaixo fica como registo.
- **Agentes:** ui-ux, dominio-bar, frontend, qa.
- **Depende de:** F2-07, F3-01.
- **Faz:** rodapé com "Receber novidades" (folha com consentimento por marcar), política de privacidade e link do Livro de Reclamações Eletrónico.
- **Feito quando:** Q-05 validado pelo dominio-bar; enviar sem consentimento é impossível no ecrã e o 422 do backend tem frase própria.

### F3-07 Qualidade ponta a ponta

- **Descoberto na F2-04, ao atualizar o FastAPI para 0.162.0:** o `backend/pyproject.toml` não configura `filterwarnings`, por isso um aviso de depreciação **nunca faz o CI falhar** — fica uma linha no fim do output do pytest, onde ninguém olha. Há um a correr já: o Starlette 1.9.0 avisa que `Using httpx with starlette.testclient is deprecated; install httpx2 instead`. **Não é regressão** (o Starlette não mudou de versão no bump, e o aviso já lá estava), mas no dia em que o Starlette cumprir a ameaça são **856 testes** a cair de uma vez, sem que nada o tenha anunciado. Pôr `filterwarnings = ["error", ...]` com uma lista explícita de exceções faz o aviso deixar de ser decorativo. É o mesmo padrão da regra 10: degradar em voz alta, não em silêncio.

- **Herança da F2-08, sugestão do revisor de código:** o teste do `except Exception` do importador prova três coisas que **não dependem de condição nenhuma do mundo real** — o detalhe sai numa linha antes, a conclusão é de uma linha só, a exceção é re-levantada — mas está preso a um gatilho que vai envelhecendo: um índice único que o esquema não tem. Já trocou de gatilho uma vez, porque o anterior (um `MEDIA_DIR` a apontar para um ficheiro) ganhou recusa própria. **À medida que as condições previsíveis ganham nome, o imprevisto tem de ser procurado mais fundo.** Separar o contrato do gatilho — o contrato por `monkeypatch` em processo, o gatilho a sério só para o que só ele prova (o estado de saída através do `SystemExit`, a separação `stdout`/`stderr` a atravessar o processo) — paga isso uma vez só. Não é urgente: o teste degrada **em voz alta**, com uma falha vermelha que manda procurar outro gatilho, e não em silêncio.

- **Agentes:** qa, infra.
- **Depende de:** F3-02.
- **Faz:** `e2e/capturas.spec.ts` (capturas 390×844 de cada ecrã), axe em todas as páginas, Lighthouse CI no CI.
- **Feito quando:** Q-01, Q-02 e Q-03 a correr no CI.
- **Desde 2026-11-30 (ADR 0025):** as capturas e o axe cobrem `/`, `/ementa` e, quando existirem, `/privacidade` (P-03) e `/novidades/cancelar` (P-04).
- **Recomendada antes da F3-11** (abertura com fotografia): hoje o Q-01 não é medido em lado nenhum, e a F3-11 acrescenta a imagem que ele vai medir.

### F3-08 Logótipo e ícones do site

- **Agentes:** ui-ux, frontend, qa.
- **Depende de:** F3-03.
- **Porquê, da análise de lacunas de 2026-11-16:** a `docs/ecras/F3-03.md` (na árvore do cabeçalho, ~linha 75) decidiu que o logótipo é a palavra em Playfair porque "não há ficheiro de logótipo neste projeto". A premissa é falsa: o site antigo tem `img/tomazia.png` (224×225, 75 785 bytes, PNG com transparência — círculo bordô com "TOMAZIA Bar" em dourado), no repositório `trmsantos/projetotomazia`, e as cores dele já são os tokens `bordo-tomazia` e `dourado-latao`. O `frontend/index.html` não tem favicon nem `apple-touch-icon`, e o `frontend/public/` só tem fontes.
- **Entrada:** o `img/tomazia.png` do repositório antigo, ou o original vetorial se o dono o tiver (224 px fica curto acima de ~75 px de largura em ecrãs 3×). Os duplicados (`pngico.png`, `tomazia.jpg`) não entram.
- **Faz:** favicon, `apple-touch-icon`, `og:image` e `meta description` no `index.html`; o logótipo no cabeçalho, em formato leve (WebP ou SVG, poucos KB à medida de 44 px a 2×); corrige a decisão da `docs/ecras/F3-03.md`.
- **Para o ui-ux decidir no plano:** a 360 px sobram 232,81 px para o nome; um círculo de 44 px com 8 de folga deixa ~180, e o nome a 27 px pede 192,03. Ou o nome desce para 22 px (~157 px, o mínimo da especificação), ou o logótipo substitui o texto e o `<h1>` fica com o nome acessível. O botão "WiFi" não sai.
- **Atenção:** o `og:image` tem de ser um endereço absoluto, e o domínio muda no corte (de `novo.<domínio>` para o principal, F5-02). Decidir aqui como se resolve, sem pôr o domínio errado no HTML.
- **Feito quando:** o favicon e o `apple-touch-icon` aparecem (teste ao `index.html` compilado); o logótipo tem texto alternativo e o `<h1>` continua a ser um só com o nome do bar; nada transborda a 360 px; Q-02 e Q-04; capturas 390×844.

**R-01, R-02 e R-03 vêm do ADR 0023 e fazem a página pública e a gestão no estilo B. Decididos pelo Tomás em 2026-11-26 e 2026-11-27** (desenho em `docs/superpowers/specs/2026-11-26-redesign-b-design.md`; plano do R-01 em `docs/superpowers/plans/2026-11-26-R-01-redesign-base.md`). Três PRs seguidos. O R-01 não muda o fundo de nenhuma página, por isso entre o R-01 e o R-03 há estilos misturados em `new.bardatomazia.pt`, o que é aceitável porque ainda não é o site oficial.

### R-01 Base do redesign B

- **Agentes:** arquiteto, ui-ux, qa, frontend, revisor-codigo, revisor-seguranca, dominio-bar.
- **Depende de:** nenhuma.
- **Faz:** ADR 0023 e secção Design da especificação; letras Bricolage Grotesque e DM Sans servidas pelo site (as duas juntas até 100 KB); tokens de forma e de cor derivada; âmbitos `.superficie-papel` e `.superficie-destaque`; Botão com variante `dourado`, Campo, Chip, Interruptor, Folha, Aviso, Estado vazio e Linha de produto na letra e nos raios novos; Cartão novo; capturas das maquetas e dos componentes. Valores em `docs/ecras/R-01.md`.
- **Feito quando:** `/verificar` verde; contrastes medidos nos cinco âmbitos; a borda do botão dourado sobre creme é bordo-noite no browser; Q-02, Q-03 e Q-04; capturas 390×844 em `docs/ecras/capturas/R-01/`. Os ecrãs ficam com o layout de hoje.

### R-02 Página pública no estilo B

- **Agentes:** ui-ux, frontend, qa, dominio-bar.
- **Depende de:** R-01.
- **Faz:** fundo creme; cartão bordo-tomazia de cima com "Bar da Tomazia", a frase "Estarreja · café e bar" (decidida pelo Tomás em 2026-11-27, depois de o dominio-bar recusar "petiscos") e o estado "Aberto até às 02:00"; chips em cápsula; ementa em cartões, com o preço numa etiqueta e sem pontilhado; eventos com o bloco da data; grelha da galeria no estilo B; Visita-nos; rodapé bordo-noite. A linha de produto deixa o pontilhado e a especificação atualiza-se no mesmo PR. Decidir o `--cor-acao` do painel e do destaque (ou o âmbito da Folha). Hoje, no escuro, no painel e no destaque, o principal e o Chip ativo são dourados, e uma Folha com um principal mais um dourado dá dois dourados que o `data-variante` não apanha. Medir "um só dourado por ecrã" pela cor computada, não só pelo atributo.
- **Feito quando:** a ementa e a barra de chips continuam à vista no 390×844 sem deslizar (F3-02); um só botão dourado por ecrã; Q-02, Q-03, Q-04; capturas 390×844 e 1024.

### R-03 Gestão no estilo B

- **Agentes:** ui-ux, frontend, qa.
- **Depende de:** R-01 (pode ser feita antes ou depois do R-02).
- **Faz:** moldura com barra de baixo flutuante e cabeçalho; Entrar, Início, Ementa, Galeria, Eventos, Mais, Definições, Clientes, formulários e folhas, com os mesmos componentes. Mantém os controlos que cada ecrã já tem. Decidir o `--cor-acao` do painel e do destaque (ou o âmbito da Folha). Hoje, no escuro, no painel e no destaque, o principal e o Chip ativo são dourados, e uma Folha com um principal mais um dourado dá dois dourados que o `data-variante` não apanha. Medir "um só dourado por ecrã" pela cor computada, não só pelo atributo.
- **Feito quando:** cada ecrã faz o que fazia; um só botão dourado por ecrã; alvos de 44 px (56 px nos de moderar); Q-03, Q-04; capturas 390×844 e 1024.

### F3-09 Atalhos para Eventos, Galeria e Visita-nos

- **Cancelada. Decidido pelo Tomás em 2026-11-30 (ADR 0025).** A razão de existir era ter de passar pelos ~140 produtos para chegar aos eventos, à galeria e ao Visita-nos. Com a P-01, a ementa sai da inicial para `/ementa`, e a inicial fica curta (o cartão de cima, até três eventos, a galeria e o Visita-nos): já não há nada a saltar. O que vem abaixo fica como registo e não se faz.
- **Agentes:** ui-ux, frontend, qa.
- **Depende de:** F3-06a (o Visita-nos tem de existir para ter atalho), F3-03.
- **Porquê:** a página é Ementa → Eventos → Galeria (`App.tsx`), e para chegar aos eventos ou à galeria é preciso passar pelos ~140 produtos de 11 categorias. O site antigo tinha navegação entre secções.
- **Faz:** atalhos que levam à secção dos eventos, da galeria e do Visita-nos. **Decidido pelo Tomás em 2026-11-16:** os atalhos existem. **Por decidir no plano do ui-ux, e aprovado pelo Tomás:** onde ficam — no cabeçalho, no fim da barra de chips ou noutro sítio. Se for no cabeçalho, mexe na regra da F3-03 ("duas coisas e não cinco") e na linha 1 dos "Ecrãs públicos" da especificação, no mesmo PR.
- **Feito quando:** um atalho para uma secção escondida (eventos sem eventos) não aparece; o salto deixa a secção à vista por baixo do cabeçalho fixo e da barra de chips; funciona por teclado e o foco vai para a secção; Q-03, Q-04; e2e que salta para a galeria.

### F3-10 Galeria em slide por toque

- **Agentes:** ui-ux, frontend, qa.
- **Depende de:** F3-05. **ADR 0021.**
- **Faz:** a secção "Galeria" passa de grelha a slide horizontal, uma foto de cada vez, que se passa com o dedo, **sem avanço automático e sem ciclo**. Alternativa ao gesto: botões "Foto anterior" e "Foto seguinte" (44×44, `aria-disabled` nos extremos) e as setas do teclado; posição "Foto n de m". Feito com scroll nativo e `scroll-snap` em classes — **sem `style` inline** (CSP `style-src 'self'`, ADR 0008; o ESLint e o `src/styles/sem-estilo-inline.test.ts` já o recusam). Só a primeira foto carrega logo.
- **Para o ui-ux decidir no plano:** quantas fotos entram, se tocar continua a abrir o Visualizador da F3-05, e onde fica o "Enviar uma foto".
- **Feito quando:** passar com o dedo, com os botões e com as setas leva à mesma foto (testes nas três vias); nenhum temporizador mexe no slide; estado vazio e erro distintos (como na F3-05); Q-03, Q-04; capturas 390×844.

### F3-11 Abertura com logótipo e fotografia

- **Agentes:** ui-ux, frontend, qa.
- **Depende de:** F3-08, e de a fotografia existir (o Tomás arranja-a). **Recomendada depois da F3-07**, para o Q-01 ser medido e não estimado. **ADR 0020.**
- **Faz:** abertura no topo da página com o logótipo e uma fotografia real do bar, em WebP de ~100 KB, com `width` e `height` reservados e sem `loading="lazy"` (vai ser o elemento que o Q-01 mede). Sem vídeo e sem animação. O vídeo do site antigo não entra: 4,9 MB, ~24 s no 4G simulado, bloqueado pela CSP (sem `media-src`) e de banco de imagens.
- **Para o ui-ux decidir no plano, e o Tomás aprovar nas capturas:** a altura da abertura, e quanto da ementa ou da barra de chips se vê no 390×844 sem deslizar.
- **Feito quando:** Q-01 cumprido (pela F3-07, se já existir); a fotografia tem texto alternativo; nada muda de lugar ao carregar a imagem; Q-02, Q-03; capturas 390×844.

**P-01 a P-05 vêm do desenho de 2026-11-30, aprovado pelo Tomás nesse dia** (`docs/superpowers/specs/2026-11-30-inicial-ementa-novidades-design.md`; ADR 0025, 0026 e 0027). Ordem: P-01 → P-05 → P-02 → P-03 → P-04; a P-05 pode correr em paralelo com a P-02. Perguntas em aberto que bloqueiam algumas delas: a 2 (política de privacidade: responsável pelo tratamento, NIF, morada, contacto e prazo de conservação) bloqueia a P-03 e, por ela, a P-04; a 4 (remetente dos emails) e a 5 (limite de emails por hora) foram respondidas pelo Tomás em 2026-12-04 e já não bloqueiam a P-02; a 3 (para onde aponta o QR das mesas) é da F5-01. O que o Tomás tem de fazer à mão está na secção 11 do desenho.

### F3-07b Lock do Vite nos testes de build

- **Decidido pelo Tomás em 2026-12-10**, a partir da revisão final da F3-07. Agentes: frontend.
- **Porquê:** o Vite 8 impede dois `vite build` ao mesmo tempo no mesmo projeto, e a chave do lock não conta com o `outDir`. O `build-de-producao.test.ts` (para `dist/`) e o `orcamento-q02.test.ts` (para uma pasta temporária) colidiam quando corriam em workers paralelos: «Found another Vite build process». Medido: 1 falha em 2 corridas sem a correção, 0 em 3 com ela.
- **Faz:** `--bypass-lock` nos dois `execFileSync`. É seguro porque os `outDir` são diferentes.
- **Feito quando:** os dois ficheiros, corridos juntos três vezes seguidas, passam.

### F3-12 Imagens no tamanho em que se mostram

- **Decidido pelo Tomás em 2026-12-09**, na F3-07 (ADR 0029, ponto 9). Agentes: arquiteto (ADR), backend, frontend, qa; revisor-seguranca obrigatório (mexe no `recodificar` e no `media/`).
- **Depende de:** F3-07.
- **Porquê:** medido na F3-07 com dados falsos, o LCP da inicial é o cartaz do primeiro evento (207 KB, 900×1200 mostrado a 346×230), e a galeria acima da dobra carrega ~1,1 MB; a mediana fica entre 3,5 e ~6,5 s em «Slow 4G», contra os 2,5 s do Q-01.
- **Faz:** cada foto e cada cartaz ganham três versões pequenas, a 480, 640 e 960 px de largura, guardadas ao lado do original com o nome derivado dele (`<nome>-<largura>.webp`). **Não há migração** nem colunas novas (ADR 0030). As versões seguem o ciclo de vida do original: nascem em `pendentes/`, passam para `media/` depois da aprovação e são apagadas com ele. O `scripts/gerar_versoes.py` gera as versões das imagens que já existem e corre-se uma vez no servidor, depois do deploy. O frontend usa `srcset`/`sizes` no cartaz e na galeria, e volta ao original quando uma versão falha. O Visualizador e a gestão continuam com o original. As fotos da galeria levam `fetchpriority="low"`, para cederem a prioridade ao cartaz (ADR 0030, ponto 10).
- **Medido a 2026-12-11 (ADR 0030):** a mediana local do LCP, em nove corridas, ficou em 4912 ms, acima dos 2500, já com as fotos da galeria a ceder a prioridade ao cartaz (`fetchpriority="low"`). Antes da F3-12 era 3986 ms. O assert continua em `warn`, por isso o primeiro critério do «Feito quando» não se cumpre nesta tarefa. O segundo, o dos 2×, cumpre-se. Os passos seguintes ficam para o Tomás decidir.
- **Feito quando:** o assert do LCP no `frontend/lighthouserc.json` passa de `warn` a `error` e o job `lighthouse` fica verde com a mediana ≤ 2500 ms; nenhuma imagem servida é mais de 2× maior do que o tamanho em que se mostra a 390 px.

### R-04 Logótipo volta ao início

- **Decidido pelo Tomás em 2026-12-11.** Agentes: frontend, qa, ui-ux. **ADR 0031**, que substitui a parte «o logótipo não é uma ligação» da D4 do R-02. Desenho: `docs/superpowers/specs/2026-12-11-R-04-logotipo-volta-ao-inicio-design.md`.
- **Depende de:** P-01 e R-03 (na `main`).
- **Porquê:** desde a P-01 o menu tem página própria, e quem lá está espera que o logótipo o leve à página inicial. Na gestão, a coluna mostrava o texto «Bar da Tomazia» e o telemóvel um logótipo decorativo.
- **Decisões do Tomás em 2026-12-11, depois das revisões:** (A) no menu, o logótipo leva sempre ao topo da inicial, e o «Voltar» continua a devolver a posição; (B) os nomes acessíveis são «Bar da Tomazia, página inicial» e «Bar da Tomazia, início da gestão» (WCAG 2.5.3). Pôr o nome no `aria-label` da ligação, com o `<img alt="">`, é escolha do frontend, aprovada na revisão de ui-ux.
- **Faz:** no público, o logótipo do cabeçalho passa a `<a href="/">` «Bar da Tomazia, página inicial»: na inicial leva ao topo sem entrada nova no histórico e respeitando `prefers-reduced-motion`; no menu abre a inicial no topo. Na gestão, o logótipo substitui o texto da coluna (1024+) e deixa de ser `aria-hidden` no telemóvel; os dois são `<a href="/gestao">` «Bar da Tomazia, início da gestão», passam pela guarda de saída e não fazem nada no Início exato. Só o clique simples é do site.
- **Feito quando:** testes de componente (nome, `href`, clique simples, Ctrl+clique, guarda de saída) e e2e (`/menu` → logótipo → `/`, `/gestao/eventos` → logótipo → `/gestao`, anel de foco inteiro, 44 × 44) passam; o axe do `@ci` continua limpo; capturas 390×844 do cabeçalho público e da gestão e a 1024 da coluna em `docs/ecras/capturas/R-04/`.

### F3-07c Ementa.test.tsx estável

- **Decidido pelo Tomás em 2026-12-11.** Agentes: frontend.
- **Porquê:** o `Ementa.test.tsx` falhou duas vezes em dois dias, sempre com a máquina carregada (no CI do #119, «salto ao fragmento: uma vez», e no `/verificar` local, o controlo positivo de «visivel»). A ementa chega numa promessa, fora do `act`, e o React corre os efeitos passivos numa tarefa do Scheduler à parte do commit. O `findBy` da `navigation` prova o commit e acaba num `setTimeout(0)`; sob carga, o Scheduler cede depois do commit e esse `setTimeout` chega antes dos efeitos, por isso a asserção síncrona corria com o salto e o ouvinte de `scroll` por fazer. As asserções negativas («não salta», «não liga») passavam nesse caso sem provar nada. O código de produção está certo.
- **Faz:** um `desenharEEsperar(elemento)` no teste desenha, espera pela `navigation` e volta a desenhar o mesmo elemento. O React despeja os efeitos pendentes antes de começar um render novo, e com as mesmas props nenhum efeito volta a correr. O `desenharComEmenta` passa a usá-lo, e o teste de «visivel» usa-o nos dois renders. As asserções ficam como estavam.
- **Feito quando:** com a carga simulada (um teste temporário que atrasa o Scheduler e lhe avança o relógio), os dois testes falham antes da correção com os erros do CI e passam depois; uma mutação que salta sem fragmento ou ouve o `scroll` escondida é apanhada; o ficheiro passa 20 vezes seguidas e a suite inteira três.

### R-05 Fundo em vídeo e página larga

- **Decidido pelo Tomás em 2026-12-14.** Agentes: frontend, qa, ui-ux, revisor-seguranca (CSP). **ADR 0032**, que substitui o 0020 na parte «sem vídeo». Desenho: `docs/superpowers/specs/2026-12-14-R-05-fundo-video-e-largura-design.md`.
- **Depende de:** R-04 e F3-07c (na `main`). **Manual antes do merge:** pôr `media-src 'self'` na CSP do `.htaccess` do servidor, e o Tomás confirmar a origem do vídeo.
- **Porquê:** o Tomás quer o ar de café do bardatomazia.pt original (o vídeo do barman por baixo de um véu bordô) e uma página que no computador não seja «muito estilo telemóvel». No telemóvel a disposição não muda.
- **Faz:** `fundo-720.mp4` (752 067 bytes, 1280×720, sem áudio) e o poster `fundo-720.webp` (1200×675, 25 982 bytes), com o `<video>` sem `src` até ao `load` da janela e nunca com movimento reduzido, poupança de dados ou fundo pausado; o botão «Pausar o vídeo de fundo» / «Retomar o vídeo de fundo» (44×44, antes do WiFi, guardado em `tomazia.fundo.pausado`); o véu bordô a 85 %, o cabeçalho e a barra dos chips a 92 % sem desfoque, o contorno no cartão de cima e a cor de erro a 4,82:1; `--coluna-publica` a 1140 px a partir de 1024 px, só no público, com eventos e produtos em 3 colunas e o Visita-nos em 2; `media-src 'self'` na CSP; teto do Q-02 de 91 000 para 92 000.
- **Medido a 2026-12-14 (ADR 0032):** Q-02, 90 340 bytes na `main` e 91 150 no branch. Q-01, mediana de 15 corridas 4917 ms na `main` e 5112 ms no branch, em dois modos (~3,5 s e ~5,0 s) com o mesmo elemento, o cartaz do primeiro evento; a mitigação do poster foi tentada e não mudou nada, e foi desfeita. O assert continua em `warn`.
- **Feito quando:** os testes de componente do vídeo e da pausa, o contraste a partir dos tokens, o e2e da página larga e o da CSP de produção (o vídeo chega a `readyState >= 2` sem violações) passam; o axe do `@ci` continua limpo; capturas 390×844 e 1440×900 do início e do menu, e a pausa (retirada na R-06), em `docs/ecras/capturas/R-05/`. Depois do deploy: `curl -I -H "Range: bytes=0-1"` ao `.mp4` responde `206` com `video/mp4`, e o vídeo mexe num iPhone.

### R-06 Vídeo curto e galeria larga

- **Decidido pelo Tomás em 2026-12-14**, depois de ver a R-05. Agentes: frontend, qa, ui-ux. **ADR 0033**, que altera o 0032 (a pausa) e o 0021 (uma foto de cada vez, no computador). Desenho: `docs/superpowers/specs/2026-12-14-R-06-video-curto-e-galeria-larga-design.md`.
- **Depende de:** R-05 (na `main`).
- **Porquê:** o botão de pausa ao lado do WiFi «fica feio»; a galeria devia esticar ao longo da página no computador; o cartão «Morada e contactos» ficava mais pequeno do que o do «Horário».
- **Faz:** `fundo-5s.mp4` (os primeiros 5,0 s, 443 015 bytes), sem `loop` e sem botão de pausa nem `tomazia.fundo.pausado` (WCAG 2.2.2 pela exceção dos 5 s); a galeria com três fotos à vista a partir de 1024 px, com setas que andam uma foto e os textos «Fotos A a B de N.» e «Foto I de N.», e o esqueleto de três quadrados; o Visita-nos com os dois cartões da mesma altura (`lg:items-stretch`). O telemóvel não muda.
- **Medido a 2026-12-14 (ADR 0033):** Q-02, 91 274 bytes (mais 124 do que na R-05), `npm run size` 91,08 kB; o teto de 92 000 não muda.
- **Feito quando:** o vídeo sem `loop` e sem botão, e a chave antiga ignorada; a galeria a 1440 com 7, 2 e 1 fotos, o redimensionar e o Visualizador; os cartões do Visita-nos com a mesma altura; o axe do `@ci` limpo; capturas em `docs/ecras/capturas/R-06/`.

### P-01 Página inicial e ementa à parte

- **Agentes:** ui-ux, dominio-bar, frontend, qa. **ADR 0025.**
- **Depende de:** R-02 (na `main`).
- **Faz:** `lib/rota.ts`; `/ementa` com "Voltar", `<h1>` "Ementa" e categorias em `<h2>`; o "Ver a ementa" no cartão de cima; as duas páginas montadas depois da primeira visita; foco e `<title>`; âncoras antigas para `/ementa`; "Saltar para o conteúdo"; o caso do `/ementa` no teste do `htaccess.exemplo`; e2e e capturas que assumiam a ementa em `/` passam para `/ementa`. Ainda sem o cartão das novidades (P-04) e sem o mapa (P-05): a inicial não mostra nada no lugar do cartão, e o Visita-nos fica como está. Plano: `docs/superpowers/plans/2026-11-30-P-01-inicial-e-ementa.md`.
- **Feito quando:** recuar no browser e o "Voltar" devolvem a pessoa à mesma posição da inicial (e2e); entrar direto em `/ementa` e tocar em "Voltar" abre a inicial; a ementa não se pede antes de abrir a página; o "Ver a ementa" está à vista sem deslizar no 390×844; um só dourado por ecrã; o foco vai para o `<h1>` "Ementa" ao entrar na ementa e para o "Ver a ementa" ao voltar à inicial (ESPECIFICACAO, ecrãs públicos; desenho 6.5); Q-02, Q-03, Q-04, Q-05; capturas 390×844 das duas páginas.

### P-02 Novidades com código por email (backend; substitui a F2-07)

- **Agentes:** qa, backend, dominio-bar (frases e emails); revisor-seguranca obrigatório. **ADR 0027.**
- **Depende de:** F2-01 (na `main`). **Manual antes do merge:** secção 11, ponto 1, do desenho (caixa de email, SPF e DKIM, linhas `EMAIL_ENVIO`, `SMTP_*`, `EMAIL_REMETENTE` e `URL_PUBLICA` no `.env` do servidor).
- **Perguntas 4 e 5 respondidas pelo Tomás em 2026-12-04:** remetente `newsletter@bardatomazia.pt`, servidor `mail.bardatomazia.pt`, porta 465 com SSL implícito, utilizador o endereço completo; limite global de 50 emails por hora, que conta todos os emails que o site envia (códigos, «já inscrito» e boas-vindas; as boas-vindas nunca se recusam, mas contam).
- Plano: `docs/superpowers/plans/2026-12-04-P-02-novidades-codigo.md`.
- **Faz:** `app/email.py` (os três enviadores); as variáveis em `config.py` e o validador de produção; `backend/.env.example`; a migração (só acrescenta): `inscricoes_pendentes`, `tentativas_de_novidades`, `ux_clientes_email_minusculas`; o `apoio_esquema.indices()` com `index_xinfo`; `POST /novidades`, `/novidades/confirmar` e `/novidades/cancelar`; a limpeza preguiçosa; o OpenAPI e o `gerar-api`. Acerta na especificação a tabela da API, o modelo de dados e o S-08.
- **Feito quando:** os testes da secção 10 do desenho que são do backend passam; S-06 e S-08 alargados; `alembic upgrade head` numa BD com os dados de hoje e numa vazia; `/verificar` verde.

### P-03 Política de privacidade e rodapé (substitui parte da F3-06b)

- **Agentes:** dominio-bar, ui-ux, frontend, qa.
- **Depende de:** P-01 (encaminhamento) e do texto do Tomás.
- **Bloqueada pela pergunta 2** (política de privacidade).
- **Faz:** `/privacidade` carregada à parte por `import()`; o rodapé com "Política de privacidade" e o "Livro de Reclamações Eletrónico" (ligação externa normal). A política fala das novidades, do mapa do Google e das fotos enviadas.
- **Feito quando:** o pacote de entrada não cresce com o texto da política (teste de build); Q-03, Q-04, Q-05. A página entra em `e2e/apoio/ecras-publicos.ts` e o `qualidade.spec.ts` @ci passa (F3-07).

### P-04 Cartão das novidades e página de cancelar (substitui a F3-06b)

- **Agentes:** ui-ux, dominio-bar, frontend, qa; revisor-seguranca obrigatório.
- **Depende de:** P-01, P-02, P-03.
- **Bloqueada pela pergunta 2**, através da P-03: o formulário liga para a política de privacidade e não vai para o ar sem ela.
- **Faz:** o cartão das novidades na inicial, entre o cartão de cima e os Eventos, com os três passos e os erros da secção 7.1 do desenho, o `sessionStorage` e o campo-isco; `/novidades/cancelar#token`, carregada à parte, com o `POST` só depois do toque e o fragmento apagado do endereço com `replaceState`.
- **Feito quando:** enviar sem consentimento mostra o erro junto da caixa e o 422 do backend tem a mesma frase; e2e do fluxo inteiro com a API intercetada; abrir a página de cancelar não faz pedido nenhum; recarregar no passo 2 volta ao passo 2; Q-02, Q-03, Q-04, Q-05; capturas 390×844 dos três passos e de um erro. A página entra em `e2e/apoio/ecras-publicos.ts` e o `qualidade.spec.ts` @ci passa (F3-07).

### P-05 Mapa que carrega ao tocar

- **Agentes:** backend, ui-ux, frontend, qa, infra; revisor-seguranca obrigatório. **ADR 0026.**
- **Depende de:** F4-05a e F3-06a (na `main`). Não depende das outras P. **Manual antes do merge:** acrescentar `frame-src https://www.google.com` à CSP do `.htaccess` real (secção 11, ponto 2, do desenho).
- **Faz:** `maps_embed_url` no `PUT /gestao/definicoes`, no `GET /info` e no ecrã das Definições; a caixa e o `<iframe>` no Visita-nos; o `frame-src` no `htaccess.exemplo` e no teste que o prende. Acerta na especificação a tabela da API e a chave de `definicoes`.
- **Feito quando:** os testes da secção 8.4 do desenho e os do `maps_embed_url` e da CSP da secção 10 passam; Q-03, Q-04, Q-05; capturas 390×844 antes e depois do toque.

### P-06 Enviar novidades pela gestão

- **Decidido pelo Tomás em 2026-12-04.** Fora da P-02. Precisa de desenho próprio e de um ADR antes de começar: até lá, a especificação continua a pôr o envio de novidades fora da v1.
- **Depende de:** P-02 e P-04.
- **Faz:** o dono escreve uma novidade na gestão, vê a pré-visualização e envia um teste para si próprio. Depois envia a todos os inscritos confirmados, em lotes que respeitam os 50 emails por hora, por uma tarefa cron do cPanel, e vê o progresso do envio. Cada email leva a ligação para cancelar.

## Fase 4: área de gestão

### F4-01 Login e navegação

- **Agentes:** ui-ux, frontend, qa.
- **Depende de:** F2-04, F3-01.
- **Faz:** `/gestao/entrar`; barra inferior no telemóvel e coluna lateral a partir de 1024 px; gestão carregada à parte (lazy).
- **Feito quando:** mensagem clara de conta bloqueada com o tempo que falta; o JavaScript da gestão não entra no pacote público (Q-02).
- **Herança da F3-05, e põe em causa metade do "Feito quando":** com a medição de hoje, **não há forma de provar** que o JavaScript da gestão não entra no pacote público. O `.size-limit.json` mede `dist/assets/*.js` e o `src/orcamento-q02.test.ts` soma todos os `.js` da pasta — um chunk carregado tardiamente é mais um ficheiro na mesma pasta, logo entra na soma. Um `import()` dinâmico da gestão faria o número **subir**, não descer. Esta tarefa tem de mudar a **medição** antes de poder cumprir o critério: separar o pacote de entrada (o que o browser carrega para ver a página pública) dos carregados a pedido. Até lá, o critério está a medir outra coisa.

### F4-02 Ementa na gestão

- **Agentes:** ui-ux, dominio-bar, frontend, qa.
- **Depende de:** F2-05, F4-01.
- **Faz:** preço editável na linha, interruptor "Disponível" com "Desfazer" durante 5 s, arrastar para reordenar, adicionar produto, pesquisa.
- **Feito quando:** mudar um preço leva no máximo dois toques (e2e); aviso "Preço atualizado".
- **Entrega da F3-02:** um `preco_cent` a **0** aparece na ementa pública como **"Oferta"**, não como "0,00 €". A entrega para aqui, tal como a secção 14 da `docs/ecras/F3-02.md` a escreve, é **avisar** ao guardar: "Este produto fica como oferta na ementa." A razão é que um engano de digitação (escrever `0` e sair do campo) publica "Oferta" sem ninguém dar por isso, e a base de dados aceita-o de bom grado (o `CHECK` é `>= 0`) — é o único valor em que o erro produz uma frase com sentido em vez de um número errado, e por isso o único que passa despercebido. **Decidido pelo Tomás em 2026-10-28:** um aviso chega — não é confirmação, para não pôr atrito no dono a cada produto gratuito. Quem implementar escolhe o aviso que já existe (`AvisoTemporario`) e não um diálogo.
- **Decidido pelo Tomás em 2026-11-16:**
  1. **Âmbito.** A F4-02 faz o "Faz" acima **e** editar produto numa folha (nome, descrição, categoria, preço). Categorias (criar, renomear, reordenar, mostrar/esconder) e eliminar produto ficam para a **F4-02b**.
  2. **Reordenar.** Modo "Ordenar" por categoria, só para **produtos**. Cada linha tem uma pega de arrastar (Pointer Events, sem biblioteca, sem `style` inline — ADR 0008) e os botões "Subir", "Descer", "Para o início" e "Para o fim". Os movimentos são locais; "Guardar ordem" grava **uma vez** com a lista completa; "Cancelar" descarta sem pedido. O aviso de sucesso tem "Desfazer", que é um segundo `PUT` com a ordem anterior — e um `409` nesse desfazer é tratado (recarrega a lista e diz que a ordem não foi reposta).
  3. **Preço.** Ao guardar, aviso "Preço atualizado para 6,50 €." (com o valor guardado). Se o novo preço for **10 vezes ou mais** o anterior (com o anterior > 0), o aviso tem "Desfazer". O 0 mantém o aviso "Este produto fica como oferta na ementa.", também com "Desfazer". Desfazer é um `PATCH` com o preço anterior.
  4. **Sessão.** Um 401 em qualquer pedido da gestão leva ao login com "A sessão terminou. Entra outra vez." e, depois de entrar, volta ao destino de origem. Só se aceitam como destino caminhos internos começados por `/gestao/` — sem `//`, sem esquema, sem `\`; qualquer outro valor vai para o Início. A falha a evitar é o redirecionamento aberto, e cada regra tem teste em `frontend/src/pages/gestao/`. Muda ficheiros da F4-01 (`AppGestao.tsx`, `Entrar.tsx`).

### F4-02b Categorias e eliminar produto

- **Agentes:** ui-ux, dominio-bar, frontend, qa.
- **Depende de:** F4-02.
- **Faz:** criar, renomear, reordenar e mostrar/esconder categorias; eliminar produto com confirmação numa folha ("Tem a certeza?").
- **Feito quando:** com a ementa vazia, o dono cria uma categoria e adiciona-lhe um produto sem sair da gestão (e2e); esconder uma categoria tira-a da ementa pública sem deploy; eliminar um produto pede confirmação numa folha e, cancelada, não faz pedido nenhum; um `409` ao reordenar categorias mostra a lista atual.
- **Vem antes da F5-02:** o dono não pode lançar sem conseguir corrigir as categorias nem retirar um produto.

### F4-07 Cartaz do evento

- **Agentes:** qa, backend, ui-ux, frontend; revisor-seguranca obrigatório.
- **Depende de:** F4-03.
- **Faz:** upload do cartaz na folha do evento, validação e redimensionamento no backend com Pillow como nas fotos da F2-06, e retirar o cartaz.
- **Feito quando:** um cartaz enviado aparece no cartão público e um ficheiro que não é imagem é recusado — teste em `backend/tests/seguranca/`.
- **Decidido pelo Tomás em 2026-11-18:** o cartaz ficou fora da F4-03 (a imagem só se lê, F2-05). Precisa de um ADR ao planear: onde se guarda e o tamanho.
- **Plano:** `docs/superpowers/plans/2026-12-02-F4-07-cartaz-do-evento.md`; ADR 0028.

### F4-08 Evento cancelado ou adiado

- **Agentes:** arquiteto, ui-ux, dominio-bar, backend, frontend, qa.
- **Depende de:** F4-03.
- **Faz:** o dono marca um evento como «Cancelado» ou «Adiado» e o cartão público mostra um selo, em vez de o evento desaparecer sem explicação.
- **Feito quando:** um evento publicado marcado como cancelado continua no site com o selo e sai sozinho depois da data.
- **Ao planear:** precisa de ADR (o estado do evento e o que o público vê) e de migração aditiva (regra 7).

### F4-09 Manutenção da galeria da gestão

- **Agentes:** arquiteto, frontend, qa.
- **Depende de:** F4-04b.
- **Porquê, das revisões da F4-04 e da F4-04b (2026-11-25):** três pontos que ficaram de fora por não caberem numa tarefa de funcionalidade.
- **Faz:**
  - extrai a moderação e a verificação da fila de `GaleriaGestao.tsx` (mais de 700 linhas, uma dezena de `useState`/`useRef` paralelos) para um hook (`useModeracao`) ou um reducer, **sem mudar comportamento**;
  - um sinal de reler da fila que chega com um `DELETE` ou uma verificação a meio em "Fotos no site" passa a esperar que acabem. A primeira tentativa foi revertida no #81: corria num efeito sobre `aEliminar`/`verificacao`, apagava a linha de estado de um 404, 409 ou verificação e, num 401, perdia a sessão duas vezes. A decisão tem de ser tomada no fim de cada ramo;
  - `enderecoDaMiniatura` valida o nome contra o padrão do backend (`^[0-9a-f]{32}\.webp$`) e, se não bater, mostra "Sem imagem" sem pedir nada. É defesa em profundidade, sugerida pelo revisor de segurança. Os dados de teste (`src/testes/gestao.ts`, `e2e/apoio/gestao-fotos*.ts`) passam a usar nomes no padrão.
- **Feito quando:** os testes da F4-04 e da F4-04b passam sem alterações na extração; há testes para 404, 409, 401 e verificação com o sinal de reler a chegar a meio de um `DELETE`, e cada um conta os pedidos; um nome fora do padrão nunca chega a um `<img src>`.

### F4-10 Folha e aviso partilhados

- **Agentes:** ui-ux, frontend, qa.
- **Depende de:** F4-04b.
- **Porquê, das revisões da F4-04 e da F4-04b (2026-11-25):** três defeitos ou lacunas em `src/components/ui/`, que as tarefas de ecrã não podiam tocar.
- **Faz:**
  - a `Folha` aceita uma propriedade para pôr o "×" inerte (`aria-disabled`) durante um pedido, e a `FolhaEliminarFoto` deixa de o fazer pelo DOM;
  - o `AvisoTemporario` fica numa só linha, com o "×" à direita (a 390 px ocupa hoje cerca de 113 px, com o "×" numa segunda linha);
  - com duas folhas abertas (enviar e sair, em `FolhaEnviarFotoDoDono`), fechar a de cima já não tira o `sem-deslizar` do `<body>` enquanto a de baixo continua aberta.
- **Feito quando:** há testes para as três; capturas do aviso a 390×844; os ecrãs que usam a `Folha` e o `AvisoTemporario` (Ementa, Eventos, Definições, Galeria) continuam verdes.

### F4-03 Eventos na gestão

- **Agentes:** ui-ux, dominio-bar, backend, frontend, qa.
- **Depende de:** F2-05, F4-01.
- **Faz:** lista de próximos e rascunhos, arquivo, criar com data obrigatória, **editar**, publicar e despublicar, duplicar, **eliminar** com confirmação numa folha.
- **Feito quando:** duplicar um evento semanal cria um rascunho com a data da semana seguinte; editar um evento publicado muda o site sem deploy; eliminar pede confirmação numa folha e o evento sai da lista e do site.
- **Decidido pelo Tomás em 2026-11-16:** editar e eliminar entram nesta tarefa. O site antigo fazia as duas coisas e o backend já as tem (`PATCH` e `DELETE /gestao/eventos/{id}`, F2-05b); o "Faz" original não as dizia. O upload do cartaz continua fora — a imagem só se lê (F2-05).
- **Decidido pelo Tomás em 2026-11-18:** as Quintas de Samba são na 1.ª e 3.ª quinta-feira do mês (14 ou 21 dias de intervalo), por isso duplicar só a +7 dias não serve. «Duplicar» oferece «Daqui a 1 semana», «2 semanas» e «3 semanas», cada opção com a data real à vista. O backend ganha um corpo opcional `{semanas: 1..4}` em `POST /gestao/eventos/{id}/duplicar` (omissão = 1, igual à F2-05b): `semanas = n` dá a n-ésima data da série semanal do original (mesma hora de parede de Lisboa) estritamente depois de agora, para as opções nunca colidirem quando o original já tem mais de uma semana. O "semanal" do "Feito quando" lê-se como "com o número de semanas escolhido".

### F4-04 Moderação de fotos

- **Agentes:** ui-ux, frontend, qa.
- **Depende de:** F2-06, F4-01.
- **Faz:** fila de pendentes, uma foto de cada vez, botões grandes para aprovar e rejeitar; envio de foto própria.
- **Feito quando:** aprovar mostra "Foto aprovada" e passa à seguinte; fila vazia com estado vazio.

### F4-04b Retirar foto da galeria

- **Agentes:** qa, backend, ui-ux, frontend; revisor-seguranca obrigatório.
- **Depende de:** F2-06, F4-04.
- **Porquê, da análise de lacunas de 2026-11-16:** aprovar e rejeitar só atuam sobre fotos `pendente` (`services/fotos.py`; o resto dá `409 foto_ja_moderada`), e não há `DELETE` nem rota para ocultar. Uma foto aprovada por engano, ou que um cliente peça para tirar (RGPD), fica na galeria pública para sempre, salvo por SSH. O site antigo deixava eliminar qualquer foto. **Decidido pelo Tomás em 2026-11-16:** a foto aprovada pode ser retirada, e retirar é eliminar.
- **Faz, backend primeiro (contrato novo):** `GET /gestao/fotos/aprovadas` (id, ficheiro, descricao, enviada_por, criada_em, moderada_em; nunca `ip_hash`) e `DELETE /gestao/fotos/{id}`, que só aceita fotos `aprovada` (204), apaga o ficheiro de `MEDIA_DIR` e a linha. Pendente dá 409 (rejeita-se pela moderação); inexistente dá 404. A linha pode ir embora porque o limite de envios conta `tentativas_de_envio` e não `fotos` (ADR 0018). Depois, o ecrã: na Galeria da gestão, as aprovadas a seguir à fila, e "Eliminar" com confirmação numa folha ("Tem a certeza?"), aviso "Foto eliminada".
- **Feito quando:** teste novo em `backend/tests/seguranca/` — sem sessão 401 (o conjunto do S-04 atualiza-se, não se apaga), sem `X-Tomazia` 403, e o ficheiro deixa de existir em `media/` (o `/media/<ficheiro>` deixa de servir). Um ficheiro que já não está no disco não pode dar o mesmo resultado que um que não se conseguiu apagar (regra 10): o primeiro elimina a linha, o segundo responde erro e mantém-na. A foto sai do `GET /galeria`; Q-04.

### F4-05 Definições, clientes, conta e início — partida em F4-05a e F4-05b

**Decidido pelo Tomás em 2026-11-16**, como se partiu a F2-05: as definições são pré-requisito do WiFi e do Visita-nos públicos (sem elas a tabela `definicoes` está vazia), e vão à frente de toda a gestão. Clientes, conta e Início ficam para a F4-05b.

### F4-05a Definições na gestão

- **Agentes:** ui-ux, dominio-bar, frontend, qa; revisor-seguranca obrigatório.
- **Depende de:** F2-05 (F2-05c), F4-01.
- **Faz:** "Mais › Definições": rede e password do WiFi, horário por dia, morada, telefone, Instagram e link do Google Maps, com "Guardar alterações". Herda o contrato escrito na F2-05c (`PUT` com os sete campos numa só transação, `horario_estado`, `https://` no Maps e no Instagram, WiFi sem aparar as pontas).
- **Feito quando:** mudar o WiFi aparece no site público sem deploy (e2e); um horário `invalido` (ADR 0011) é mostrado como tal e não como vazio; os erros aparecem junto do campo (`campo` do envelope); Q-04, Q-05.

### F4-05b Início e Clientes

**Decidido pelo Tomás em 2026-11-25:** a antiga "F4-05b Clientes, conta e Início" parte-se em F4-05b (Início e Clientes, que partilham o vazio até à F2-07) e F4-05c (Conta). Cada metade tem a sua superfície sensível e a sua revisão de segurança.

- **Agentes:** ui-ux, dominio-bar, frontend, qa; revisor-seguranca obrigatório.
- **Depende de:** F2-05 (F2-05b e F2-05c), F4-01.
- **Faz:** "Mais › Clientes" com a lista, exportar CSV e eliminar; ecrã Início com o resumo (fotos à espera, próximos eventos, novos registos dos últimos 7 dias). Só frontend: os endpoints e os testes de segurança já existem.
- **Decidido pelo Tomás em 2026-11-25:**
  - cada cliente mostra nome, email, telemóvel e data de consentimento; a versão dos termos e a data de inscrição ficam só no CSV;
  - o vazio dos clientes e dos "novos registos" é uma frase que continua verdade depois da F2-07 (não diz que o formulário ainda não existe);
  - no Início, os próximos eventos levam a Eventos, os novos registos a Clientes, e "Ir para a fila de fotos" só aparece com fotos à espera;
  - a folha de eliminar cliente diz, numa linha, que um CSV já descarregado continua a ter o cliente;
  - o CSV descarrega-se por um link `data:` com `download` (a CSP proíbe `blob:`), e o Tomás confirma a descarga num iPhone real antes do merge.
- **Feito quando:** eliminar um cliente pede confirmação numa folha; o CSV descarregado tem os mesmos bytes que o servidor enviou (BOM incluída); o Início leva à fila de fotos.
- **Nota:** sem a F2-07 não há inscritos, por isso a lista de clientes e os "novos registos" estão vazios até lá. O estado vazio tem de o dizer sem parecer avaria.

### F4-05c Conta

- **Agentes:** ui-ux, dominio-bar, frontend, qa; revisor-seguranca obrigatório.
- **Depende de:** F4-05b (o ecrã "Mais"), F4-01.
- **Faz:** "Mais › Conta" com o utilizador, mudar a password (ADR 0019) e sair. O "Sair" passa do "Mais" para a Conta, como a F4-01 previa. A regra do bloqueio (429) passa a ser partilhada com o Entrar.
- **Decidido pelo Tomás em 2026-11-25:** a password nova pede-se num só campo com "Mostrar"; o ADR 0019 passa a aceite.
- **Feito quando:** mudar a password termina as outras sessões e mantém esta, sem voltar ao login; uma resposta que não chega diz que a pessoa pode ter de entrar com a nova ou com a antiga.

### F4-06 Exceções ao horário

- **Agentes:** arquiteto, ui-ux, dominio-bar, backend, frontend, qa; revisor-seguranca obrigatório.
- **Depende de:** F4-05a, F3-06a.
- **Porquê, decidido pelo Tomás em 2026-11-16:** o horário é uma semana fixa (ADR 0011). Para um feriado, férias ou obras, o dono hoje tem de mudar o dia da semana e lembrar-se de o repor — e o site mostra o horário errado entretanto. Saiu da validação da F4-05a pelo dominio-bar.
- **Faz:** na gestão, "Exceções ao horário" dentro das Definições: uma data ou um intervalo de datas, "Fechado" ou outro horário nesse dia, e uma nota curta opcional ("Férias", "Feriado"). Exceções passadas desaparecem sozinhas. No público, o `/info` e o Visita-nos usam a exceção em vez do dia da semana quando ela cobre a data (de Lisboa, com o corte do dia do bar — ADR 0010), e mostram a próxima exceção dos próximos 14 dias ("Fechado de 24 a 26 de dezembro").
- **Antes de começar:** precisa de um ADR (onde se guarda — a tabela `definicoes` é chave/valor —, o formato, o limite de exceções, e como interage com um fecho depois da meia-noite) e da linha na tabela de endpoints da especificação.
- **Feito quando:** uma exceção "Fechado" para hoje faz o Visita-nos dizer fechado sem tocar no horário da semana, e no dia a seguir volta sozinho ao horário normal (teste com relógio fixo); uma exceção inválida nunca aparece como "Fechado" (regra 10, como no ADR 0011).

## Fase 5: lançamento

### F5-01 Redirecionamentos dos endereços antigos

- **Agentes:** infra.
- **Depende de:** F1-04.
- **Faz:** regras em `htaccess.exemplo` que levam `/index.php`, `/bemvindo.php`, `/cardapio.php`, `/fotos.php` e `/termos.php` para os sítios novos, com 301. **E os mesmos sem `.php`**, que são os que a produção usa: `/bemvindo`, `/cardapio`, `/fotos`, `/termos` e `/register`, com e sem barra no fim (o `.htaccess` antigo reescrevia `^(.+?)/?$` para `$1.php`).
- **Feito quando:** um teste verifica as regras com um Apache em contentor no CI, para as duas formas de cada endereço; nenhuma regra apanha um caminho da app nova (`/gestao`, `/api`, `/media`, `/ementa`, `/privacidade`, `/novidades/cancelar`).
- **Desde a P-01 (ADR 0025, 2026-11-30):** `/cardapio` e `/cardapio.php` vão para `/ementa` (era `/`). O mesmo teste com Apache confirma que `/ementa` recebe o `index.html` com `Cache-Control: no-cache` (o `<FilesMatch "^index\.html$">` depois da reescrita; o teste estático da P-01 não o prova). Antes de fixar o destino do QR das mesas, a pergunta 3 do desenho de 2026-11-30: para onde aponta o que está impresso, e se deve abrir já a `/ementa`. Por omissão, o QR que aponta para `/` continua a funcionar (abre a inicial, com a ementa a um toque).
- **Decidido pelo Tomás em 2026-11-16:** os endereços sem `.php` entram nesta tarefa. Antes de fixar o destino de `/fotos`, confirmar para onde aponta o código QR do `img/fotos.png` do site antigo — é provavelmente o QR impresso para enviar fotos.

### F5-02 Corte (manual)

- **Quem:** Tomás, manual.
- **Depende de:** todas as anteriores (incluindo a F4-02b).
- **Faz:** congelar o admin antigo; importação final; guardar cópia do PHP; apontar `WEB` para o `public_html`; atualizar o `.htaccess`; apagar os ficheiros PHP.
- **Feito quando:** os QR codes impressos abrem a ementa nova; `/api/health` responde no domínio principal.
- **P-01 (ADR 0025):** "os QR codes impressos abrem a ementa nova" passa a "abrem o site novo, com a ementa à vista ou a um toque", conforme a resposta à pergunta 3 (F5-01).
- **P-02 (ADR 0027):** no corte, o `URL_PUBLICA` do `.env` do servidor muda com o `VITE_URL_PUBLICA`, e `new.<domínio>` passa a redirecionar para o domínio principal mantendo o caminho (as ligações de cancelar enviadas antes do corte apontam para `new.<domínio>`; o fragmento com o token vai no browser).
- **F3-08:** no corte, `VITE_URL_PUBLICA` passa de `https://new.bardatomazia.pt` para `https://bardatomazia.pt` nos workflows (`ci.yml` e `deploy.yml`) e volta-se a publicar; o endereço provisório não se partilha antes do corte (a pré-visualização ficaria em cache com ele).
