# Especificação — Bar da Tomazia

Fonte de verdade para pessoas e agentes. O plano completo, com diagramas, vive no doc "Bar da Tomazia — Plano de reestruturação". Quando divergirem, prevalece este ficheiro e o ADR mais recente em `docs/decisoes/`.

## Decisões

| Tema | Decisão |
| --- | --- |
| Quem decide | O Tomás decide tudo sobre a app e faz os merges. O dono paga o alojamento e usa a gestão. |
| Alojamento | cPanel partilhado da dominios.pt (30 processos de entrada, sem Docker, sem root). |
| Backend | FastAPI servida pelo Passenger através do a2wsgi, montada em `/api`. Python 3.11 ou superior. |
| Frontend | React + TypeScript + Vite + Tailwind, compilado no CI; o Apache serve os estáticos. |
| Base de dados | SQLite em `~/tomazia_data/`, fora do `public_html`. |
| Deploy | Merge na `main` → `deploy.yml` → branch `deploy` → UAPI do cPanel → `deploy/deploy.sh`. |
| Agentes | Vivem só no repositório. Nunca vão para o servidor nem falam com ele. |
| Fora da v1 | SMS ou email de marketing, contas de cliente, reservas, pagamentos. Ementa em inglês na v1.1. |

## Servidor

```text
/home/<utilizador>/
├── public_html/                 React compilado
│   ├── .htaccess                regras do SPA, cabeçalhos e bloco do Passenger (mantido à mão)
│   └── media/                   fotos aprovadas, em WebP; scripts bloqueados
├── tomazia_api/                 app do Setup Python App (passenger_wsgi.py, app/, .env)
├── tomazia_data/                tomazia.db, pendentes/, backups/
├── virtualenv/tomazia_api/3.x/  criado pelo cPanel
└── repositories/tomazia/        clone da branch deploy (Git Version Control)
```

- Durante a construção, o site novo vive no subdomínio `new.<domínio>` (até ao corte da F5-02): a pasta no servidor chama-se `~/novo.<domínio>`, o endereço é `new.<domínio>`, e o `WEB` do `deploy.sh` aponta para essa pasta.
- O deploy nunca toca em `.htaccess`, `media/`, `.env`, `tomazia_data/` nem nas pastas do cPanel.
- `GET /api/health` devolve `{"estado": "ok", "versao": "<sha>", "arrancado_em": "<ISO-8601 UTC>"}`. O `arrancado_em` é fixado à importação do processo, não por pedido. O deploy espera até ver a versão do commit **e** um `arrancado_em` posterior ao início do deploy: sem a segunda condição, um processo antigo que já servisse aquele `VERSION` daria o deploy por concluído sem ter reiniciado.

## Modelo de dados

| Tabela | Campos |
| --- | --- |
| categorias | id, nome (60), slug (único), ordem (int), visivel (bool, true) |
| produtos | id, categoria_id, nome (120), descricao (280, opcional), preco_cent (int ≥ 0), disponivel (bool, true), ordem (int) |
| eventos | id, titulo (120), inicio (datetime UTC; obrigatório para publicar — ver ADR 0009), descricao (opcional), imagem (opcional), publicado (bool, false) |
| fotos | id, ficheiro (uuid.webp), estado (pendente, aprovada, rejeitada), descricao (255, opcional), enviada_por (60, opcional), ip_hash, criada_em, moderada_em |
| clientes | id, nome (80), email (único; também único em minúsculas, `ux_clientes_email_minusculas`), telemovel (opcional), consentimento_em, versao_termos, token_cancelar (único), criado_em |
| inscricoes_pendentes | id, email (254, único, já normalizado), nome (80), telemovel (9, opcional, já normalizado), versao_termos (20), consentimento_em, codigo_hash (64; `hmac-sha256` do código, nunca o código em claro), tentativas_falhadas (int, 0, `CHECK >= 0`), expira_em (`criada_em` + 15 min), criada_em. Um pendente expirado nunca é válido; não aparece na lista de clientes (ADR 0027) |
| tentativas_de_novidades | id, tipo (`codigo`, `confirmacao` ou `boas_vindas`), ip_hash, email_hash (opcional), criada_em — uma linha por tentativa, registada antes do envio; apagadas ao fim de 24 h (ADR 0027) |
| admins | id, utilizador (único), hash_password (argon2id), tentativas_falhadas, bloqueado_ate, sessao_versao, criado_em |
| definicoes | chave (pk), valor: wifi_rede, wifi_password, horario (JSON por dia), morada, telefone, instagram, maps_url, maps_embed_url (só `https://www.google.com/maps/embed?pb=…`, com o `pb` em ASCII imprimível sem espaço, `#` nem `&`; ADR 0026) |
| tentativas_de_envio | id, ip_hash, criada_em — uma linha por tentativa de `POST /fotos`, registada **antes** de a imagem ser tocada. É o contador do limite de 5 por hora por IP (ADR 0018); contar linhas de `fotos` deixava um ficheiro de 58 bytes gastar 90 MB sem gastar quota nenhuma. |

Migração da BD antiga (`scripts/importar_bd_antiga.py`, só leitura, idempotente): junta os 12 valores de `tipo` em 11 categorias; importa os 140 produtos com preço em cêntimos e o texto sem `htmlspecialchars`; eventos sem data entram como rascunho; não importa a foto de teste, os clientes nem os admins.

## API

Caminhos relativos a `/api`. Erros em JSON: `{"erro": "codigo", "mensagem": "Texto em PT-PT."}`.

| Método e caminho | Para quê | Acesso |
| --- | --- | --- |
| `GET /health` | Estado, versão e instante de arranque | Público |
| `GET /ementa` | Categorias visíveis com produtos disponíveis, por ordem; cache 60 s | Público |
| `GET /eventos` | Eventos publicados a partir de hoje; cache 60 s | Público |
| `GET /galeria` | Fotos aprovadas | Público |
| `GET /info` | Horário, morada, contactos, WiFi, mapa embutido | Público |
| `POST /fotos` | Envio para moderação | Público, 5 por hora por IP |
| `POST /novidades`, `POST /novidades/confirmar`, `POST /novidades/cancelar` | Pedir o código (`202` igual para todos), confirmar o código, cancelar por token (ADR 0027) | Público, com limites |
| `POST /auth/login`, `POST /auth/logout`, `GET /auth/eu` | Sessão de admin | Público / admin |
| `GET /gestao/resumo` | Pendentes, próximos eventos, novos registos | Admin |
| `/gestao/categorias`, `/gestao/produtos`, `/gestao/eventos` | CRUD e reordenação | Admin |
| `GET /gestao/fotos`, `GET /gestao/fotos/{id}/imagem`, `POST .../aprovar`, `POST .../rejeitar` | Moderação | Admin |
| `GET /gestao/fotos/aprovadas`, `DELETE /gestao/fotos/{id}` | Retirar da galeria uma foto já aprovada (apaga a linha e o ficheiro de `media/`); tarefa F4-04b | Admin |
| `PUT`, `DELETE /gestao/eventos/{id}/cartaz` | Enviar, trocar e retirar o cartaz; ADR 0028 | Admin |
| `GET`, `PUT /gestao/definicoes` | WiFi, horário, morada, redes, mapa embutido | Admin |
| `GET /gestao/clientes`, `GET /gestao/clientes.csv`, `DELETE /gestao/clientes/{id}` | Lista de novidades | Admin |
| `POST /gestao/conta/password` | Mudar a password (pede a atual; ADR 0019) | Admin |

Autenticação: argon2id; cookie de sessão assinado, `HttpOnly`, `Secure`, `SameSite=Strict`, 12 horas; cabeçalho `X-Tomazia: 1` obrigatório em mutações; bloqueio de 15 minutos após 5 falhas, contado por conta. O logout revoga a sessão a sério, incrementando `admins.sessao_versao`, e por isso termina todas as sessões daquele admin (ADR 0016) — um cookie assinado não tem como revogar só uma.

Fotos: ignora nome e `Content-Type` do cliente; Pillow abre e valida (JPEG, PNG, WebP); 8 MB e limite de píxeis; recodifica para WebP sem EXIF; nome aleatório; guarda em `pendentes/`; ao aprovar, move para `public_html/media/`. O frontend reduz para 2000 px antes de enviar. Campo escondido contra bots.

Cartaz: o mesmo pipeline das fotos (ignora nome e `Content-Type`, Pillow valida, WebP sem EXIF, 8 MB e limite de píxeis), com o lado maior em 1600 px; guarda-se inteiro, sem corte (o cartão público mostra-o em 3:2). Fica em `media/cartaz-<uuid>.webp`, mesmo num rascunho. Ao trocar ou retirar, o ficheiro antigo só se apaga depois do `commit`, se for da app (nome `cartaz-…`) e mais nenhum evento o usar; os nomes importados do site antigo nunca se apagam (ADR 0028).

## Critérios de segurança

| ID | Teste | Esperado |
| --- | --- | --- |
| S-01 | `.php` declarado como `image/jpeg` | 400, nada escrito em disco |
| S-02 | JPEG válido com PHP colado no fim | Aceite; ficheiro guardado é WebP novo sem `<?php` |
| S-03 | URL de uma foto pendente | 404 |
| S-04 | Cada rota `/gestao/*` sem sessão (lista gerada a partir das rotas) | 401 em todas |
| S-05 | Rota que crie admins | Não existe |
| S-06 | Mutação sem `X-Tomazia` | 403 |
| S-07 | Sexta tentativa de login falhada | 429 com tempo de espera |
| S-08 | `POST /novidades` e `POST /novidades/confirmar` com o email de outra pessoa | Registo existente não muda |
| S-09 | Texto com aspas e `<script>` | Guardado e devolvido igual; mostrado como texto |
| S-10 | `.db`, `.sqlite` ou `.env` no repositório ou no build | CI falha |
| S-11 | Imagem acima do limite de píxeis | 400 sem esgotar memória |
| S-12 | Pasta de deploy com `.claude/`, `CLAUDE.md`, `docs/`, `tests/` ou `e2e/` | CI falha |
| S-13 | `dangerouslySetInnerHTML` no frontend | ESLint falha |

O S-07 tem uma consequência que é melhor estar escrita do que ser redescoberta
como se fosse defeito: **a sexta tentativa revela que a conta existe.** Quem
mande seis passwords erradas recebe `429 conta_bloqueada` se o utilizador
existir, e `400` para sempre se não existir — a paridade perfeita das respostas
de falha, que o login mantém até à quinta, não sobrevive ao bloqueio. Decidido
pelo Tomás a 4 de novembro de 2026: fica como está. O que se revela é que
existe uma conta com aquele nome, num site com **uma só** conta de admin, criada
por SSH, cujo nome não é segredo. Fechá-lo custaria ou deixar o dono bloqueado
sem explicação durante 15 minutos (e a F4-01 sem o contador que vai mostrar),
ou uma tabela de tentativas por IP.

## Critérios de qualidade

| ID | Critério |
| --- | --- |
| Q-01 | Maior imagem do ecrã inicial em menos de 2,5 s em 4G simulado (Lighthouse CI) |
| Q-02 | JavaScript da área pública abaixo de 100 KB comprimido (size-limit) |
| Q-03 | axe sem violações sérias nas páginas públicas e de gestão |
| Q-04 | Alvos de toque com pelo menos 44 px e foco visível em todos os controlos |
| Q-05 | Texto visível em português de Portugal (revisão dominio-bar e ui-ux) |

## Design

| Token | Hex | Uso |
| --- | --- | --- |
| bordo-noite | `#3D0F24` | Texto e ação principal sobre creme; fundo da barra de baixo e do rodapé; fundo base enquanto uma página for escura |
| bordo-vinho | `#4A1830` | Superfícies sobre o escuro: folhas, painéis |
| bordo-tomazia | `#5D1F3A` | Marca; cartão de destaque; títulos, preços e contornos sobre creme |
| dourado-latao | `#D4AF37` | Ação principal do ecrã, foco no escuro. Sobre creme, só com borda de 1,5 px bordo-noite |
| creme-papel | `#F5E6D3` | Fundo das páginas; texto no escuro |
| creme-sombra | `#D9C3AE` | Texto secundário no escuro; linha por baixo dos cartões |
| sucesso / erro (escuro) | `#7FB77E` / `#E07A5F` | Estados sobre bordô |
| sucesso / erro (creme) | `#4F6B2E` / `#A63D2A` | Estados sobre creme |

- Cor derivada, sem hex novo: o "papel" dos cartões é creme-papel misturado com branco (`color-mix`, cerca de `#FDF9F4`), e a decoração do cartão de destaque é o dourado a 18 % de opacidade. A paleta continua com dez cores.
- Dourado: uma só ação dourada por ecrã. Sobre creme ou papel só aparece num botão, sempre com a borda de 1,5 px em bordo-noite (texto bordo-noite sobre dourado, 7,7:1). Chip ativo, foco e texto nunca são dourados sobre creme (ADR 0023).
- Tipografia: Bricolage Grotesque 800 nos títulos de página e no nome do bar, 700 nos de secção, com espaçamento de -0.02em; DM Sans 400, 500 e 700 no resto; preços em Bricolage Grotesque 700 com algarismos tabulares (o DM Sans não tem tnum). Escala em telemóvel: 14, 17, 21, 27, 34 px; corpo 17 px, entrelinha 1,5. Fontes servidas pelo site, as duas juntas até 100 KB.
- Espaçamento: 4, 8, 12, 16, 24, 32, 48 px. Cantos: 10 px em etiquetas e miniaturas, 12 px em campos, 14 px em botões, 18 px em cartões e avisos, 24 px no cartão de destaque e no topo da folha, 22 px na barra da gestão, cápsula em chips e interruptores. Sem sombras: o cartão papel tem uma linha de 1 px em creme-sombra por baixo.
- Coluna pública até 640 px no telemóvel; 1140 px a partir de 1024 px (ADR 0032). Gestão: uma coluna no telemóvel, duas a partir de 1024 px.
- Movimento da interface só em resposta a ações; `prefers-reduced-motion` respeitado. O fundo das páginas públicas é um vídeo com véu bordô, que só descarrega depois do `load`, não descarrega com movimento reduzido ou poupança de dados, e toca uma só vez, durante 5 s, parando no último fotograma, sem botão de pausa (ADR 0032, alterado pelo 0033). A abertura da inicial continua a ser uma fotografia estática (ADR 0020).
- Componentes: Botão (principal, dourado, secundário, discreto, perigo), Campo, Chip de categoria, Linha de produto (cartão papel com nome, descrição e preço numa etiqueta), Cartão (papel e destaque), Cartão de evento, Folha, Aviso temporário, Interruptor, Estado vazio, Linha de lista editável, Esqueleto (estático, onde há conteúdo a carregar; as ações ficam com o estado do Botão, ADR 0024).
- Fica de fora: bordas douradas em tudo, desfoque de vidro, cartões que sobem no hover, carrossel automático, etiquetas em maiúsculas, emojis em títulos, setas nos botões.
- Texto: PT-PT, maiúscula só no início da frase, botões com a ação ("Copiar password", "Enviar foto", "Guardar alterações"), erros que dizem o que fazer.

## Ecrãs públicos

Duas páginas, `/` (inicial) e `/ementa`, num encaminhamento próprio sem biblioteca (ADR 0025). O QR code da mesa abre o site sem formulário; para onde aponta o que está impresso (`/` ou `/ementa`) decide-se na F5-01. Um caminho desconhecido abre a inicial. O cabeçalho e o rodapé são os mesmos nas duas páginas; a ligação de salto diz "Saltar para o conteúdo". Numa navegação dentro do site, o `<title>` muda (`Bar da Tomazia` na inicial, `Ementa · Bar da Tomazia` na ementa) e o foco vai para o `<h1>` da página nova, ou, ao voltar da ementa, para o "Ver a ementa". A inicial guarda a posição: o "Voltar" e o recuar do browser devolvem a pessoa ao mesmo sítio.

> **Nota:** o Tomás mudou «ementa» para «menu» em 2026-11-30. No texto visível, no público e na gestão, diz-se "menu" ("Ver o menu", `<h1>` "Menu", `<title>` "Menu · Bar da Tomazia", o separador "Menu" da gestão), e o endereço passa a `/menu`; o `/ementa` e as âncoras `#ementa*` vão para `/menu` com `replaceState`. Os nomes internos (ficheiros, `GET /ementa` da API, tabelas, ids) não mudam. Onde esta secção diz "Ementa" ou `/ementa` como texto ou endereço, vale "Menu" e `/menu`.

**Inicial (`/`), de cima para baixo:**

1. Cabeçalho fixo: logótipo (a imagem do bar, tarefa F3-08, decorativo desde o R-02) e botão "WiFi", que abre uma folha com rede, password grande e "Copiar password".
2. Cartão de cima (R-02): o título da página, "Bar da Tomazia", em texto (é o único `<h1>`; decisão D4 de `docs/ecras/R-02.md`), a frase "Estarreja · café e bar" e uma cápsula com o estado do momento ("Aberto até às 02:00", "Fechado · Abre amanhã às 17:00"), do mesmo cálculo do Visita-nos. Sem horário, ou enquanto o horário não chega, não há cápsula, nunca "Fechado" por omissão. Por baixo, o botão dourado "Ver a ementa", de largura total no telemóvel; a partir de 1024 px, da largura do texto (ADR 0032), que abre a `/ementa` e se vê inteiro sem deslizar no 390×844 (ADR 0025). É o único dourado da inicial.
3. Abertura: o logótipo e uma fotografia real do bar, em WebP leve, sem animação própria (ADR 0020; o vídeo é o fundo da página, ADR 0032).
4. Receber novidades: um cartão com o formulário à vista, opcional, com consentimento por marcar e confirmado por um código de 6 dígitos enviado para o email (ADR 0027; tarefas P-02 e P-04). Nada no site depende de deixar o email.
5. Próximos eventos: até três, data grande em Bricolage Grotesque; a secção some sem eventos (ADR 0015). Enquanto carrega, a secção existe e mostra um cartão em esqueleto, sem título (ADR 0024).
6. Galeria: slide que se passa com o dedo, uma foto de cada vez no telemóvel e três a partir de 1024 px, sem avanço automático, com botões e teclado como alternativa (ADR 0021, alterado pelo 0033); "Enviar uma foto" numa folha.
7. Visita-nos: horário com estado atual ("Aberto até às 02:00"), morada com "Abrir no Google Maps", telefone, Instagram. Mapa do Google embutido que só carrega quando a pessoa toca em "Mostrar o mapa"; antes do toque não há pedido nenhum ao Google (ADR 0026; tarefa P-05).
8. Rodapé: política de privacidade e Livro de Reclamações Eletrónico (tarefa P-03).

**Ementa (`/ementa`):**

1. O mesmo cabeçalho fixo.
2. "Voltar", que devolve a pessoa à inicial, na posição em que estava; e o `<h1>` "Ementa".
3. Chips de categoria fixos, que acompanham o scroll; lupa que filtra por nome de produto ou de categoria (ADR 0013).
4. Um cartão por produto, com nome, descrição opcional e o preço numa etiqueta; títulos de categoria (`<h2>`) por cima; indisponíveis escondidos. A ementa só se pede quando a página abre. Na primeira pintura, no 390×844, a barra de chips e o primeiro produto veem-se sem deslizar.
5. O mesmo rodapé.

## Área de gestão

Pensada para o telemóvel do dono. Navegação inferior: Início, Ementa, Eventos, Galeria, Mais.

| Ecrã | Mostra | Ações |
| --- | --- | --- |
| Início | Fotos à espera, próximos eventos, novos registos nos últimos 7 dias | Ir para a fila de fotos |
| Ementa | Categorias e produtos, pesquisa | Preço editável na linha, interruptor "Disponível", arrastar para reordenar, adicionar |
| Eventos | Próximos e rascunhos; "Arquivo" com os passados | Criar (data obrigatória; o cartaz pode pôr-se logo ao criar), editar, publicar e despublicar, duplicar, eliminar; enviar, trocar e retirar o cartaz |
| Galeria | Pendentes primeiro, uma a uma; depois as aprovadas | Aprovar, rejeitar, enviar foto própria; retirar uma aprovada da galeria |
| Mais › Clientes | Inscritos com data de consentimento | Exportar CSV, eliminar a pedido |
| Mais › Definições | WiFi, horário por dia, morada, telefone, Instagram, link do Google Maps, endereço do mapa no site | Guardar |
| Mais › Conta | Utilizador e sessão | Mudar password, sair |

Regras: aviso com o verbo da ação ("Preço atualizado"); ações reversíveis com "Desfazer" durante 5 s em vez de confirmação; apagar pede confirmação numa folha; erros junto do campo; login em `/gestao/entrar`.
