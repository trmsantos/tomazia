# Página inicial com informações, ementa à parte, novidades e mapa: desenho

Data: 2026-11-30. Pedido e decisões do Tomás de 2026-11-30. Desenho do
arquiteto. Estado: **aprovado pelo Tomás em 2026-11-30**. As tarefas P-01 a
P-05 estão em `docs/TAREFAS.md` e os "Ecrãs públicos" da
`docs/ESPECIFICACAO.md` já descrevem as duas páginas; o resto da
especificação (API, modelo de dados, S-08) acerta-se na tarefa respetiva.

ADR que acompanham este desenho, todos aceites pelo Tomás em 2026-11-30:

- `docs/decisoes/0025-pagina-inicial-com-informacoes-e-ementa-a-parte.md`
- `docs/decisoes/0026-mapa-embutido-que-carrega-ao-tocar.md`
- `docs/decisoes/0027-novidades-confirmadas-por-codigo-enviado-por-email.md`

## 1. Intenção

Hoje a página pública é uma só, com a ementa a meio: quem quer os eventos, a
galeria ou a morada tem de passar pelos ~140 produtos de 11 categorias (foi por
isso que nasceu a F3-09, Atalhos). O Tomás quer que a página inicial tenha
**as informações todas** e que a ementa passe para uma página própria, aberta
por um botão grande no cartão de cima.

Com a mudança entram duas coisas novas:

- **Novidades visíveis na inicial**, num cartão com o formulário à vista (deixa
  de ser uma folha no rodapé). São opcionais: não há porta e o site abre para
  toda a gente. O registo só fica feito quando a pessoa confirma um código de 6
  dígitos enviado para o email dela.
- **Mapa do Google no Visita-nos**, que só carrega quando a pessoa toca em
  "Mostrar o mapa". Antes do toque não há pedido nenhum ao Google.

A letra e as superfícies são as do redesign B (ADR 0023, R-01/R-02). Este
desenho não mexe em tokens nem em componentes base.

## 2. Objetivos

1. A inicial, de cima para baixo: cabeçalho (logótipo e WiFi) → cartão bordô
   (nome, "Estarreja · café e bar", estado do momento, botão "Ver a ementa") →
   cartão das novidades → Eventos → Galeria → Visita-nos (com o mapa ao tocar)
   → rodapé.
2. `/ementa`: cabeçalho, "Voltar", título "Ementa", chips, pesquisa e lista,
   tal como hoje funcionam (scroll-spy, ADR 0013, esqueletos do ADR 0024).
3. Uma inscrição nas novidades só existe em `clientes` depois de a pessoa provar
   que o email é dela. O S-08 continua a valer: o email de outra pessoa nunca
   muda um registo existente.
4. Nenhum pedido ao Google antes do toque em "Mostrar o mapa".
5. Q-02 abaixo de 100 KB, Q-03 e Q-04 nas páginas novas, Q-05 em todo o texto.

## 3. Fora de âmbito

- Enviar newsletters, por email ou por SMS. A especificação deixa isso fora da
  v1 (linha 16) e este desenho não muda isso: os inscritos aparecem em
  Mais › Clientes e saem em CSV, como já existe (F4-05b). O envio pela
  gestão é a P-06 (decisão do Tomás de 2026-12-04), com desenho e ADR próprios.
- Contas de cliente, login de cliente, "a minha inscrição".
- Editar uma inscrição existente (mudar o nome ou o telemóvel). Quem quiser,
  cancela e volta a inscrever-se.
- Biblioteca de router, de formulários, de validação de email ou de envio de
  email.
- A fotografia da abertura (F3-11) e o slide da galeria (F3-10). Encaixam na
  inicial sem mudar este desenho.
- Ementa em inglês (v1.1).

## 4. Anti-metas (falha mesmo que "funcione")

- **Bloquear o acesso.** Nenhuma página, nenhum conteúdo e nenhuma ação (ver a
  ementa, o WiFi, enviar uma foto) depende de deixar o email. Não há folha que
  abre sozinha, não há "inscreve-te para ver". O Tomás pensou primeiro numa
  porta obrigatória com marketing incluído e recuou por causa do RGPD
  (art. 7.º, n.º 4: o consentimento não é livre quando o acesso a um serviço
  depende dele).
- **Consentimento já marcado**, ou consentimento escondido dentro de "aceito os
  termos".
- **Um pedido ao Google antes do toque**, incluindo um `<link rel=preconnect>`,
  um `<iframe loading="lazy">` (carrega sozinho quando entra no ecrã) ou uma
  imagem estática do mapa servida pelo Google.
- **Respostas diferentes para "este email já está inscrito" e "não está"** no
  `POST /novidades`. Seria uma forma de saber quem é cliente do bar.
- **Deixar o nome escrito no formulário entrar no email enviado.** O formulário
  é público e o email sai com o nome do domínio do bar; um nome como "Ganha um
  iPhone em http://…" fazia do site um envio de spam assinado pelo bar.
- **Enviar email real a partir dos testes ou do desenvolvimento.**
- **Desligar a verificação do certificado SMTP** para "pôr a funcionar".
- **Tratar "não enviei" como "enviei".** Uma falha de SMTP responde erro e o
  ecrã diz isso. Nunca diz "Enviámos um código" sem ter enviado (regra 10).

## 5. Abordagens consideradas

### 5.1 Página inicial e ementa

1. **Duas páginas, `/` e `/ementa`, num encaminhamento próprio de ~40 linhas,
   sem biblioteca.** Escolhida. Tem endereço partilhável, o botão "recuar" do
   telemóvel funciona e o `<title>` muda.
2. **Uma página só, com a ementa numa Folha ou num painel que abre por cima.**
   Não há endereço para a ementa, o "recuar" do Android fecha o separador em
   vez de fechar a ementa, e 140 produtos numa Folha (`<dialog>`) ficam presos
   no foco do diálogo. Recusada.
3. **`react-router` ou `wouter`.** O `wouter` é pequeno (~1,5 kB comprimido),
   mas são duas rotas e um `popstate`. O projeto já recusou bibliotecas por
   menos (ADR 0008, ADR 0012) e o Q-02 está a 86,8 de 100 kB. Recusada.
4. **Âncora `/#ementa` na mesma página.** É o que existe hoje com outro botão;
   não cumpre "página à parte". Recusada.

### 5.2 Verificação do email

1. **Código de 6 dígitos por email, enviado por SMTP com o `smtplib` da
   biblioteca padrão, pela caixa do domínio no cPanel.** Escolhida pelo Tomás.
   Sem custo, aceita qualquer fornecedor de email, sem dependência nova.
2. **Link de confirmação no email.** Os filtros de spam e os antivírus de
   empresa abrem os links sozinhos: um `GET` que confirma inscreve sem a pessoa
   saber, e um que leva a uma página com botão é mais um passo. Obriga também a
   pessoa a sair do site. O código cabe no mesmo ecrã. Recusada.
3. **Serviço externo (SES, Mailgun, Brevo).** Custa, ou obriga a uma conta de
   terceiros com os dados dos clientes, e precisa de `connect-src` ou de uma
   chave no servidor. Recusada.
4. **SMS.** Fora da v1 e com custo. Recusada.
5. **Sem verificação**, tal como a F2-07 estava escrita. Qualquer pessoa
   inscrevia o email de outra. Recusada pelo Tomás.

### 5.3 Mapa

1. **Caixa com a morada e "Mostrar o mapa"; só depois do toque se cria o
   `<iframe>` do Google, com um endereço de incorporação guardado em
   Definições.** Escolhida.
2. **Endereço montado a partir da morada** (`https://www.google.com/maps?q=…&output=embed`).
   Não precisa de configuração, mas é uma forma não documentada que o Google
   pode deixar de servir sem aviso, e o pino cai onde o geocodificador achar,
   não na ficha do bar. Recusada. **Decidido pelo Tomás em 2026-11-30:** o
   endereço de incorporação cola-se em Definições (`maps_embed_url`).
3. **Maps Embed API com chave** (`/maps/embed/v1/place?key=…`). Oficial, mas
   precisa de uma conta Google Cloud com faturação e de uma chave que fica
   pública no HTML. Recusada.
4. **Imagem estática do mapa, guardada no site.** Sem terceiros, mas não se
   mexe nem dá direções, e alguém tem de a refazer. Recusada.

## 6. Encaminhamento

### 6.1 Sem biblioteca

O `main.tsx` já decide uma vez, pelo `pathname`, entre a gestão e o `App`
público. Dentro do `App` público entra um encaminhamento mínimo, em
`frontend/src/lib/rota.ts` (~40 linhas):

```ts
export type Rota =
  | { pagina: "inicial" }
  | { pagina: "ementa" }
  | { pagina: "cancelar-novidades" }   // P-04
  | { pagina: "privacidade" };          // P-03

export function rotaDe(pathname: string): Rota;   // pura, testada à parte
export function navegar(destino: string, opcoes?: { substituir?: boolean }): void;
export function useRota(): Rota;                  // ouve o `popstate`
export function aoClicarLigacaoInterna(evento: MouseEvent<HTMLAnchorElement>): void;
```

- `rotaDe` trata `/ementa` e `/ementa/` como a ementa; `/novidades/cancelar` e
  `/privacidade` (com e sem barra no fim) como as suas páginas; **todo o resto
  é a inicial**, como hoje (um caminho desconhecido abre o site, não um erro).
  Não há página 404 nesta proposta.
- As ligações são `<a href="/ementa">` verdadeiras. O `aoClicarLigacaoInterna`
  só interceta o clique simples (botão 0, sem Ctrl, Cmd, Shift nem Alt, sem
  `target`): faz `history.pushState` e muda a rota. Abrir num separador novo,
  copiar a ligação e o clique do meio continuam a funcionar.
- `history.scrollRestoration = "manual"`. A posição da inicial guarda-se no
  `history.state` antes de sair (`{ origem: "inicial", scrollY }`).

### 6.2 As duas páginas ficam montadas depois da primeira visita

O `App` monta a inicial e, **à primeira visita**, a página da ementa. Depois de
montadas, ficam no DOM e a que não está à vista leva o atributo `hidden`. É o
que faz o "Voltar" devolver a pessoa ao mesmo sítio da inicial, sem voltar a
pedir os eventos e a galeria nem mostrar esqueletos outra vez (uma remontagem
mudava a altura da página e a posição guardada deixava de bater certo).

- A ementa **não** se pede ao abrir a inicial. Só se pede quando a página da
  ementa monta pela primeira vez (o Q-01 da inicial não paga a ementa).
- O `/info` continua a ser pedido uma vez, no `App` (F3-03, secção 2), e serve
  o cabeçalho, o cartão de cima e o Visita-nos.
- Quem chega por `/ementa` (um QR, uma ligação partilhada) só monta a ementa. A
  inicial monta quando a pessoa tocar em "Voltar".

### 6.3 O `.htaccess` e o servidor de desenvolvimento

- A regra do SPA em `deploy/htaccess.exemplo` já reescreve para `index.html`
  tudo o que não é ficheiro, pasta ou `/api`. `/ementa`, `/novidades/cancelar`
  e `/privacidade` ficam cobertos **sem mudar a regra**. A P-01 acrescenta ao
  `backend/tests/test_htaccess_exemplo.py` um caso que o diga, para que uma
  mudança futura à regra não o parta em silêncio.
- O `index.html` servido em `/ementa` continua com `Cache-Control: no-cache`: o
  `<FilesMatch "^index\.html$">` olha para o ficheiro depois da reescrita. Isto
  não foi visto num Apache a sério; fica para o teste com Apache da F5-01.
- `/api/ementa` (dados) e `/ementa` (página) não colidem: o `RewriteCond` do
  `/api` vem antes.
- O Vite em desenvolvimento já devolve o `index.html` em qualquer caminho.
- A F5-01 tem de acrescentar `/ementa`, `/novidades/cancelar` e `/privacidade`
  à lista de caminhos que nenhuma regra de redirecionamento pode apanhar, e
  passa a levar `/cardapio` e `/cardapio.php` para `/ementa` (era para `/`).

### 6.4 Endereços antigos e âncoras

- **Âncoras da página única.** Hoje existem `#ementa` e `#ementa-<slug>` (e,
  pela F3-09, viriam `#eventos`, `#galeria` e `#visita-nos`). Ao arrancar em
  `/` com `#ementa` ou `#ementa-<slug>`, o `App` faz
  `history.replaceState(null, "", "/ementa" + hash)` e abre a ementa nessa
  categoria. `#eventos`, `#galeria` e `#visita-nos` continuam na inicial e
  continuam a funcionar como âncoras. O site novo ainda não foi partilhado
  (F5-02), por isso isto é proteção barata, não migração.
- **Parâmetros `?…`.** A app nova não lê nenhum. Ficam no endereço e são
  ignorados, como hoje. Os endereços do site PHP (`/cardapio.php`,
  `/bemvindo.php`, os sem `.php`) são da F5-01 e resolvem-se com 301 no
  `.htaccess`, antes de chegarem à app.
- **O QR das mesas.** A especificação diz que ele "abre diretamente aqui". Com
  esta mudança, se apontar para `/`, quem o lê vê a inicial e precisa de um
  toque para a ementa. Para onde aponta o QR impresso é a pergunta 3.

### 6.5 Foco, título e cabeçalhos

| Página | `<title>` | `<h1>` | Foco ao entrar por navegação |
| --- | --- | --- | --- |
| Inicial | `Bar da Tomazia` | "Bar da Tomazia" (cartão de cima, D4 do R-02) | ao voltar da ementa, a ligação "Ver a ementa" (como uma Folha devolve o foco a quem a abriu) |
| Ementa | `Ementa · Bar da Tomazia` | "Ementa" | o `<h1>` (`tabIndex={-1}`) |
| Cancelar novidades | `Cancelar novidades · Bar da Tomazia` | "Cancelar as novidades" | o `<h1>` |
| Privacidade | `Privacidade · Bar da Tomazia` | "Política de privacidade" | o `<h1>` |

- No primeiro carregamento não se mexe no foco (o browser decide); só nas
  navegações dentro da app.
- O `document.title` muda num efeito, por página. O `index.html` continua com
  `Bar da Tomazia` e os `og:` não mudam: quem gera pré-visualizações não corre
  JavaScript.
- Na ementa, os títulos de categoria sobem de `<h3>` para `<h2>` (deixa de
  haver o `<h2> Ementa` entre eles e o `<h1>`). O `aria-labelledby` das
  secções acompanha.
- A ligação de salto do cabeçalho passa de "Saltar para a ementa" para "Saltar
  para o conteúdo" e aponta para o `<main id="conteudo">` da página à vista.
- **"Voltar"** fica no topo da ementa, por cima do `<h1>`, como ligação
  `<a href="/">` com o estilo do Botão `discreto`. Se o `history.state` diz que
  a pessoa veio da inicial, faz `history.back()` (mantém a posição); se entrou
  diretamente em `/ementa`, faz `navegar("/")`.
- A barra de chips continua fixa, por baixo do cabeçalho, e o "Voltar" desliza
  com a página.

### 6.6 A inicial, de cima para baixo

```
<div superficie-creme min-h-dvh>
  <a "Saltar para o conteúdo">
  <Cabecalho>                         logótipo (decorativo) + "WiFi"; igual nas duas páginas
  <main id="conteudo" pt-cabecalho>
    <CartaoDeCima>                    h1, frase, cápsula; e agora o botão
      <a href="/ementa" Botão dourado, largura total> Ver a ementa
    <CartaoNovidades>                 Cartão papel, formulário à vista (secção 7.9)
    <Eventos/>                        como hoje; some sem eventos (ADR 0015)
    <Galeria/>                        como hoje (F3-10 encaixa)
    <VisitaNos info={info}/>          + caixa do mapa (secção 8)
  </main>
  <Rodape/>                           privacidade, Livro de Reclamações (P-03)
</div>
```

- **Um só dourado:** o "Ver a ementa" é a ação dourada da inicial. Fica sobre o
  destaque (bordo-tomazia), onde o dourado não precisa da borda. O botão das
  novidades é `principal` (bordo-noite cheio no papel).
- No 390×844, o "Ver a ementa" tem de estar inteiro à vista sem deslizar, com
  a cápsula em duas linhas incluída. Critério verificável na P-01, medido no
  browser como o R-02 mede a ementa.
- A regra da F3-02 "a ementa aparece sem um toque" deixa de valer; passa a
  valer "a ementa está a um toque, e o botão vê-se sem deslizar" (ADR 0025).
- **A F3-09 (Atalhos) deixa de fazer falta.** A inicial fica curta (um cartão,
  até três eventos, a galeria e o Visita-nos) e nada obriga a passar pela
  ementa. **Decidido pelo Tomás em 2026-11-30: a F3-09 cancela-se.**

## 7. Novidades

### 7.1 Estados do ecrã

```
preencher ──"Enviar código"──► código enviado ──"Confirmar"──► feito
   ▲   │ 422/409/429/503            │  │ 400 código não serve
   │   └─ erro junto do campo        │  └─ fica, com o erro junto do campo
   └──────── "Mudar o email" ────────┘
             "Enviar outro código" ──► código enviado (novo código; o anterior deixa de servir)
```

1. **Preencher.** Nome, email, telemóvel, consentimento por marcar, ligação
   para a política de privacidade, campo-isco `website` escondido, botão
   "Enviar código". O botão está ativo sempre; sem consentimento, enviar mostra
   o erro junto da caixa (o 422 do backend tem a mesma frase, secção 7.10).
2. **Código enviado.** Mostra o email para onde foi, um campo de 6 dígitos
   (`inputmode="numeric"`, `autocomplete="one-time-code"`, `maxLength={6}`),
   "Confirmar", "Enviar outro código" e "Mudar o email". O foco vai para a frase
   de cima ao entrar neste estado.
3. **Feito.** Frase de confirmação. O cartão fica neste estado até a página
   recarregar.
4. **Erros**, sempre junto do campo ou do botão a que dizem respeito, com o
   `campo` do envelope quando existe:
   - 422 `dados_invalidos` (com `campo`): nome vazio, email sem forma de email,
     telemóvel fora do formato, consentimento por marcar;
   - 409 `termos_desatualizados`: a versão dos termos que o ecrã mostrou já não
     é a atual (só acontece com uma página aberta durante um deploy);
   - 429 `limite_de_codigos_excedido`, com `segundos_em_falta` e `Retry-After`;
   - 503 `envio_de_email_falhou`: não houve envio; o estado não avança;
   - 400 `codigo_invalido` no confirmar.
   - Sem resposta (rede): a frase de recurso do cliente da API (F2-10).

O passo em que a pessoa está e o email guardam-se em `sessionStorage` durante
15 minutos (a validade do código), para quem vai à aplicação de email e o
browser recarrega o separador não perder o passo 2. Só o passo e o email; o
nome e o telemóvel não. Limpa-se no "Feito" e no "Mudar o email".

### 7.2 Contrato da API

Todas as rotas são públicas, `POST` com JSON, e passam pela guarda do
`X-Tomazia` (S-06) e pelo `LimiteDoCorpo`. O cliente gerado já põe o cabeçalho.

**`POST /novidades`**, pedir código.

```py
class PedidoNovidades(BaseModel):          # extra="forbid"
    nome: str                              # aparado; 1..80
    email: str                             # normalizado (7.6); até 254
    telemovel: str | None = None           # normalizado (7.7) ou None
    consentimento: Literal[True]
    versao_termos: Literal[VERSAO_DOS_TERMOS]   # p. ex. "2026-12-01"
    website: str = ""                      # campo-isco

class RespostaNovidades(BaseModel):
    estado: Literal["codigo_enviado"]
```

- `202 {"estado": "codigo_enviado"}` nos três casos: email novo, email com um
  código pendente, email já inscrito. O corpo é igual byte a byte (o mesmo
  molde do `POST /fotos`).
- Campo-isco preenchido: `202` igual, nada guardado, nada enviado. Conta como
  tentativa do IP.
- `versao_termos` é um `Literal` no esquema, por isso o `npm run gerar-api` dá
  ao frontend o tipo exato e um ecrã com a versão antiga não compila.
- Erros: 422, 409, 429 e 503, como na secção 7.1.

**`POST /novidades/confirmar`**

```py
class PedidoConfirmar(BaseModel):          # extra="forbid"
    email: str                             # normalizado como acima
    codigo: Annotated[str, StringConstraints(pattern=r"^[0-9]{6}$")]

class RespostaConfirmar(BaseModel):
    estado: Literal["inscrito"]
```

- `200 {"estado": "inscrito"}` quando o código bate certo, **incluindo** quando
  o email já estava em `clientes` (nesse caso a linha existente não muda: S-08).
- `400 codigo_invalido` quando não há pendente para o email, quando expirou,
  quando o código não bate certo e quando as tentativas se esgotaram. Uma só
  resposta para os quatro: distinguir "não há pendente" de "código errado"
  dizia a quem tenta que alguém pediu um código para aquele email há menos de
  15 minutos.
- `429` pelo limite de confirmações do IP (7.3).

**`POST /novidades/cancelar`** (já está na especificação)

```py
class PedidoCancelar(BaseModel):           # extra="forbid"
    token: Annotated[str, StringConstraints(min_length=32, max_length=64)]
```

- `204` quando apagou **e** quando o token não existe: um token gasto (a pessoa
  carregou duas vezes) não é um erro para ela. Um token tem 256 bits; a mesma
  resposta não ajuda ninguém a adivinhá-lo.
- Uma falha da base de dados é `500`, nunca `204` (regra 10: "não encontrei" e
  "não consegui procurar" não dão o mesmo resultado).

### 7.3 Limites

Contam-se **tentativas, antes do envio** (o mesmo princípio do ADR 0018), numa
tabela própria.

| Limite | Valor proposto | Porquê este valor |
| --- | --- | --- |
| Pedidos de código por IP | 20 por hora | Numa noite de samba o grupo partilha o IP do WiFi do bar (aviso do dominio-bar na F3-05). 5 por hora, como nas fotos, deixava a sexta pessoa da mesa sem conseguir inscrever-se. |
| Pedidos de código por email | 3 por hora e 6 por 24 horas | É o limite que impede o site de servir para encher a caixa de outra pessoa. |
| Pedidos de código no total | 50 por hora (decidido pelo Tomás em 2026-12-04) | Protege a reputação do domínio e o limite de envios por hora do alojamento (pergunta 5, respondida). Conta todos os emails que o site envia: códigos, «já inscrito» e boas-vindas; as boas-vindas nunca se recusam, por isso cada pendente vivo conta já como umas boas-vindas reservadas. Pior caso real: 51 emails por hora (ver a nota abaixo). Acima disto, alguém está a abusar. |
| Validade de um código | 15 minutos | |
| Tentativas por código | 5; à quinta errada o pendente apaga-se | 6 códigos por dia × 5 tentativas = 30 palpites em 10⁶ por email e por dia. |
| Confirmações por IP | 30 por hora | Trava quem tente palpites contra vários pendentes ao mesmo tempo. |

- O `429` diz qual dos limites bateu só pela frase, nunca pelo `erro` (que é
  sempre `limite_de_codigos_excedido`), e leva `segundos_em_falta` e
  `Retry-After`, como nas fotos.
- O limite por email conta mesmo que o email já esteja inscrito; o 429 não diz
  nada sobre a inscrição.
- O total (nota da revisão final da P-02, F2): um código novo só passa se os
  códigos e «já inscrito» da última hora, as boas-vindas da última hora e os
  pendentes vivos somarem menos de 50. Cada pendente vivo é umas boas-vindas
  reservadas, porque as boas-vindas nunca se recusam; um código com o seu
  pendente gasta duas unidades, e um pendente que expira sem confirmação
  devolve a sua. Com todos confirmados, cabem cerca de 25 códigos e 25
  boas-vindas por hora. O pior caso real numa hora é 51 emails (49 unidades
  mais o código e a reserva do último pedido aceite), mais uma margem pequena
  de pedidos concorrentes entre a recontagem e a gravação do pendente.
- Os limites ficam em constantes de `app/services/novidades.py`, não no
  `.env`: mudam-se com um PR e um teste, não à mão no servidor.

### 7.4 O que se guarda antes da confirmação

**`inscricoes_pendentes`** (tabela nova):

| Campo | Tipo | Notas |
| --- | --- | --- |
| id | int, pk | |
| email | String(254), único | já normalizado |
| nome | String(80) | |
| telemovel | String(9), opcional | já normalizado |
| versao_termos | String(20) | |
| consentimento_em | DataHoraUTC | instante em que a pessoa marcou e enviou |
| codigo_hash | String(64) | `hmac-sha256` do código com uma chave derivada do `segredo_sessao`, com etiqueta própria (o padrão do `ip_hash`); o código em claro nunca se guarda |
| tentativas_falhadas | int, 0 | `CHECK >= 0` |
| expira_em | DataHoraUTC | `criada_em + 15 min` |
| criada_em | DataHoraUTC | `server_default` |

- Um segundo pedido para o mesmo email **substitui** a linha (nome, telemóvel,
  código novo, tentativas a 0, prazo novo). O código anterior deixa de servir.
- **Um pendente expirado nunca é válido**, esteja ou não apagado: todas as
  consultas filtram `expira_em > agora`. O apagar é arrumação, não é a guarda.
- **Apagar:** cada `POST /novidades`, `POST /novidades/confirmar`,
  `GET /gestao/clientes` e `GET /gestao/resumo` começa com um `DELETE` dos
  pendentes com `expira_em <= agora`. Um pendente expirado fica no disco, no
  máximo, até ao pedido seguinte a uma destas rotas. Num cPanel partilhado não
  há processo de fundo, e um cron é mais uma coisa à mão; se o Tomás quiser o
  prazo exato, um `scripts/limpar_novidades.py` num cron do cPanel resolve
  depois, sem mudar o desenho.
- Os pendentes **não** aparecem em Mais › Clientes nem contam como "novos
  registos".

**`tentativas_de_novidades`** (tabela nova), o contador dos limites:

| Campo | Tipo | Notas |
| --- | --- | --- |
| id | int, pk | |
| tipo | String(12) | `CHECK IN ('codigo', 'confirmacao', 'boas_vindas')`; as linhas `boas_vindas` contam para o total de 50 por hora e nunca se recusam (secção 7.3) |
| ip_hash | String(64), indexado | como em `tentativas_de_envio` |
| email_hash | String(64), opcional, indexado | `hmac` do email normalizado; nunca o email em claro |
| criada_em | DataHoraUTC, indexado | |

Ao contrário de `tentativas_de_envio` (ADR 0018), **estas linhas apagam-se ao
fim de 24 horas**, no mesmo `DELETE` preguiçoso. Não devolvem quota a ninguém,
porque a janela mais longa é de 24 horas, e um `hmac` de um email continua a
ser um dado pessoal pseudonimizado: não há razão para o guardar para sempre.

### 7.5 A confirmação

Numa transação (`BEGIN IMMEDIATE`, como a moderação de fotos):

1. Lê o pendente do email com `expira_em > agora`. Não há: `400`.
2. Compara o `hmac` do código com `hmac.compare_digest`. Não bate: incrementa
   `tentativas_falhadas` num `UPDATE` atómico; à quinta apaga o pendente;
   `400`.
3. Bate: se o email já está em `clientes`, apaga o pendente e responde `200`
   **sem tocar na linha existente** (S-08). Senão cria o `Cliente` com
   `nome`, `email`, `telemovel`, `versao_termos` e `consentimento_em` do
   pendente, `token_cancelar = secrets.token_urlsafe(32)` (43 caracteres,
   acima do `CHECK >= 32` da F2-01), e apaga o pendente.
4. Depois do `commit`, envia o email de boas-vindas com a ligação para
   cancelar (7.8). Se esse envio falhar, a inscrição fica feita, a resposta é
   `200` na mesma e fica uma linha no registo de erros (sem o email nem o
   token). O dono pode apagar o cliente em Mais › Clientes.

`consentimento_em` é o instante em que a pessoa marcou e enviou o formulário;
`criado_em` é o da confirmação. São dois factos diferentes e os dois saem no
CSV, como hoje.

### 7.6 O email: normalização e o S-08

Herança da F2-01: `clientes.email` é único mas sensível a maiúsculas.
Decisão: **as duas coisas.**

- À entrada: `unicodedata.normalize("NFC", valor).strip().lower()`. Recusa
  (422, `campo: "email"`): mais de 254 caracteres, parte local com mais de 64,
  espaço ou carácter de controlo em qualquer sítio, um número de `@` diferente
  de um, domínio sem ponto. Sem `email-validator` (o `EmailStr` do Pydantic
  precisa dele): a única prova de que um email serve é o código chegar lá.
- Na base de dados: um índice único `ux_clientes_email_minusculas` sobre
  `lower(email)` em `clientes`. É aditivo (regra 7) e é a rede para um
  `INSERT` que não passe pela normalização (o importador, um script futuro).
  Nota: o `lower()` do SQLite só dobra ASCII; como a app já guarda tudo em
  minúsculas pelo Python, os dois concordam no que entra pela app.
- **A rede de esquemas tem de acompanhar.** O `indices()` de
  `backend/tests/apoio_esquema.py` usa `PRAGMA index_info`, que devolve
  `None` como nome de coluna num índice de expressão. Um índice de expressão
  comparado assim passa por "índice sem colunas", e dois esquemas com
  expressões diferentes davam iguais. A P-02 passa o `indices()` para
  `index_xinfo` e acrescenta a expressão (lida do `sqlite_master.sql`) à
  descrição, e **rebenta** diante de uma coluna `None` que não saiba explicar
  (regra 10).
- O S-08 alarga-se: "`POST /novidades` **e `POST /novidades/confirmar`** com o
  email de outra pessoa: o registo existente não muda". Testes em
  `backend/tests/seguranca/`.

### 7.7 O telemóvel

Formato decidido pelo Tomás: 9 dígitos, a começar por 91, 92, 93 ou 96.

- À entrada tiram-se espaços, pontos e hífenes, e um prefixo `+351` ou `00351`.
  O que sobra tem de bater com `^9[1236][0-9]{7}$`. Guarda-se assim, só os 9
  dígitos.
- Vazio ou ausente: `None`.
- A coluna `clientes.telemovel` é `String(32)` e opcional desde a F2-01; não
  muda.
- O CSV já neutraliza fórmulas (`neutralizar_formula`); com 9 dígitos sem `+`
  já não há nada a neutralizar, mas a função fica.
- **Decidido pelo Tomás em 2026-11-30:** o telemóvel é **opcional**. Se for
  preenchido, tem de ser um número português válido, no formato acima; um
  valor preenchido e inválido é `422` com `campo: "telemovel"`, nunca se
  guarda como `None` em silêncio. O consentimento fala só de email.

### 7.8 Envio por SMTP

**`smtplib` e `email.message.EmailMessage` da biblioteca padrão. Sem
dependência nova.** O `smtplib` faz SSL e STARTTLS com verificação do
certificado (`ssl.create_default_context()`). Não há nada que uma biblioteca
traga que valha uma dependência para três emails de texto.

```py
# app/email.py
class Mensagem(NamedTuple):
    para: str
    assunto: str
    corpo: str                         # texto simples, sem HTML

class Enviador(Protocol):
    def enviar(self, mensagem: Mensagem) -> None: ...   # levanta ErroDeEnvio

class EnviadorSmtp: ...                # produção
class EnviadorParaPasta: ...           # desenvolvimento: escreve .eml em DATA_DIR/emails/
def obter_enviador() -> Enviador: ...  # dependência FastAPI, sobreposta nos testes
```

- `SMTP_SSL` na porta 465 ou `SMTP` + `starttls()` na 587, conforme
  `SMTP_SEGURANCA`; `timeout=10` segundos; login com a caixa do domínio.
- **Nunca** `context=ssl._create_unverified_context()` nem
  `check_hostname=False`. Um certificado que não bate certo é um `503` e uma
  linha no registo; a correção é no cPanel (AutoSSL do `mail.<domínio>`).
- Os cabeçalhos são só `From` (`EMAIL_REMETENTE`), `To` (o email já validado,
  sem quebras de linha), `Subject` (texto fixo com o código), `Date` e
  `Message-ID`. A política `email.policy.SMTP` recusa quebras de linha em
  cabeçalhos; fica um teste que o prova.
- **O nome da pessoa não entra em nenhum email** (anti-meta da secção 4).
- O envio é síncrono, dentro do pedido. Segura um dos 30 processos do Passenger
  até 10 segundos; o limite global de 50 por hora mantém isso longe de esgotar
  os processos. Não há `BackgroundTasks`: debaixo do a2wsgi não há garantia de
  que corram, e um envio que não se sabe se aconteceu é a regra 10 partida.
- Ordem no `POST /novidades`: verifica os limites (cheio: `429` sem gravar
  nada, como o `test_limite_nao_escreve_com_balde_cheio.py` já prende nas
  fotos) → grava a tentativa (e faz `commit`) → grava o pendente (e faz
  `commit`) → envia → `202`. Se o envio falha, apaga o pendente e responde
  `503`. A tentativa fica gasta.
- **Nada é registado em claro:** nem o código, nem o email, nem o token, nem a
  password SMTP (é `SecretStr` em `config.py`, por isso também não sai num
  `repr`). Teste em `backend/tests/seguranca/`.
- SPF e DKIM do domínio: o cPanel trata disso em "Email Deliverability", que o
  Tomás confirma (secção 11). Sem eles, os códigos vão para o spam.

### 7.9 Configuração (`app/config.py`)

Nomes das variáveis; os valores reais só existem no `.env` do servidor, que só
o Tomás escreve.

| Variável | Tipo | Omissão (desenvolvimento) | Produção |
| --- | --- | --- | --- |
| `EMAIL_ENVIO` | `Literal["smtp", "pasta"]` | `pasta` | tem de ser `smtp` |
| `SMTP_SERVIDOR` | `str` | vazio | obrigatório |
| `SMTP_PORTA` | `int` | `465` | |
| `SMTP_SEGURANCA` | `Literal["ssl", "starttls"]` | `ssl` | |
| `SMTP_UTILIZADOR` | `str` | vazio | obrigatório |
| `SMTP_PASSWORD` | `SecretStr` | vazio | obrigatório |
| `EMAIL_REMETENTE` | `str` | vazio | obrigatório |
| `URL_PUBLICA` | `str` | vazio | obrigatório, `https://`, sem barra no fim |

- Um validador `mode="after"`, como o do `segredo_sessao`: em `producao`,
  `EMAIL_ENVIO=pasta` ou qualquer obrigatório vazio **recusa arrancar**, com a
  frase a dizer qual falta. É a mesma linha que o `AMBIENTE` e o
  `SEGREDO_SESSAO` já seguem: uma configuração em falta não pode ser tomada por
  outra coisa, e o modo `pasta` em produção escrevia emails com dados pessoais
  no disco do servidor.
- **Consequência de calendário:** o `.env` do servidor tem de ter estas linhas
  **antes** do merge da P-02. Sem elas, o deploy fica à espera do `/health` e
  falha (o que é o sinal certo, mas deixa a API em baixo até se corrigir).
- `URL_PUBLICA` serve para a ligação de cancelar. Muda na F5-02, junto com o
  `VITE_URL_PUBLICA`. Uma ligação enviada antes do corte aponta para
  `new.<domínio>`: depois do corte, esse subdomínio tem de redirecionar para o
  principal mantendo o caminho e o fragmento (o fragmento vai no próprio
  browser), ou essas ligações deixam de funcionar. Entra na lista da F5-02.
- `backend/.env.example` ganha as linhas com marcadores, sem valores.

### 7.10 Desenvolvimento e testes

- **Desenvolvimento:** `EMAIL_ENVIO=pasta` por omissão. Cada email é um
  ficheiro `.eml` em `DATA_DIR/emails/` (`./var/emails/`), que se abre num
  editor para ler o código. Nada sai da máquina.
- **Testes:** uma fixture `autouse` sobrepõe `obter_enviador` com um
  `EnviadorEmMemoria` (uma lista de `Mensagem`), e outra substitui
  `smtplib.SMTP` e `smtplib.SMTP_SSL` por classes que **rebentam** ao ser
  construídas. Um teste que chegasse ao SMTP real falha em vez de enviar.
- O `EnviadorSmtp` testa-se contra um servidor SMTP falso em processo, em
  `127.0.0.1` (o `smtpd` saiu do Python 3.12; um servidor mínimo sobre
  `socketserver` chega para provar o diálogo, o STARTTLS fica provado só pela
  chamada). Sem dependência nova; se o backend o pedir, `aiosmtpd` só como
  dependência de desenvolvimento, com a linha de justificação (regra 8).
- **Frontend:** os testes de componente usam a API falsa de sempre; o e2e
  intercepta `/api/novidades*` com `page.route`. Nenhum e2e envia email.

### 7.11 Texto visível (proposta; o dominio-bar valida)

Cartão:

- Título: "Receber novidades"
- Frase: "Sabe primeiro dos eventos e das novidades do bar, no teu email."
- Campos: "Nome", "Email", "Telemóvel (opcional)"
- Consentimento: "Aceito receber novidades do Bar da Tomazia por email. Posso
  cancelar quando quiser." + ligação "Política de privacidade"
- Botão: "Enviar código"
- Passo 2: "Enviámos um código de 6 dígitos para {email}. Se este email já
  estiver inscrito, recebes um aviso em vez do código."
- Campo: "Código" · Botão: "Confirmar" · Ligações: "Enviar outro código",
  "Mudar o email"
- Feito: "Pronto, estás inscrito. Enviámos-te um email com a ligação para
  cancelar quando quiseres."

Erros (as frases do backend; o ecrã mostra a `mensagem`):

- Consentimento: "Para te inscreveres, marca a caixa do consentimento."
- Nome: "Escreve o teu nome."
- Nome com caracteres de controlo ou invisíveis (categoria Unicode C*, como
  U+202E): "Escreve o teu nome só com letras, espaços e sinais comuns, sem caracteres escondidos." (frase
  nova da revisão final da P-02, por validar pelo dominio-bar)
- Email: "Este email não parece completo. Confirma se está bem escrito."
- Telemóvel: "O telemóvel tem de ter 9 dígitos e começar por 91, 92, 93 ou 96."
- Termos: "Os termos mudaram entretanto. Recarrega a página e tenta outra vez."
- Limite: "Já pediste vários códigos. Tenta outra vez daqui a pouco." (o ecrã
  compõe o tempo com `segundos_em_falta`, como nas fotos)
- Envio: "Não conseguimos enviar o email agora. Tenta outra vez daqui a pouco."
- Código: "Este código não serve. Confirma se o escreveste bem ou pede outro."

Emails (texto simples, sem o nome da pessoa):

- Código. Assunto: "O teu código do Bar da Tomazia: 123456". Corpo: "O teu
  código é 123456. Escreve-o no site do Bar da Tomazia para acabar a inscrição
  nas novidades. Serve durante 15 minutos. Se não foste tu que pediste, ignora
  este email: sem o código, ninguém fica inscrito com o teu endereço."
- Já inscrito. Assunto: "Já estás inscrito nas novidades do Bar da Tomazia".
  Corpo: "Alguém pediu, no site do Bar da Tomazia, para inscrever este email
  nas novidades. Este email já está inscrito, por isso não precisas de fazer
  nada. Para deixares de receber novidades, abre: {ligação}"
- Boas-vindas. Assunto: "Inscrição feita: novidades do Bar da Tomazia".
  Corpo: "Estás inscrito nas novidades do Bar da Tomazia. Para cancelar, em
  qualquer altura, abre: {ligação}"

A ligação é `{URL_PUBLICA}/novidades/cancelar#{token}`. O token vai no
fragmento: o browser não o envia ao servidor, por isso não fica nos registos
do Apache nem num `Referer`.

Página de cancelar (P-04): "Cancelar as novidades" · "Deixas de receber
novidades do Bar da Tomazia." · Botão "Cancelar a inscrição" · Feito: "Pronto.
Já não recebes novidades." · Sem token no endereço: "Esta ligação está
incompleta. Abre outra vez a ligação do email." O cancelamento é um `POST`
depois do toque, nunca ao abrir a página: os antivírus de email abrem as
ligações sozinhos.

## 8. Mapa

### 8.1 A CSP nova

Acrescenta-se uma diretiva à linha da CSP de `deploy/htaccess.exemplo`:

```
frame-src https://www.google.com
```

- Só a origem exata do endereço de incorporação (`https://www.google.com/maps/embed?pb=…`).
  Não `*.google.com`, não `maps.google.com`, não `https:`.
- O que o `<iframe>` carrega por dentro (imagens, scripts e cookies do Google)
  é governado pela CSP do Google, não pela nossa. O nosso `img-src`,
  `script-src` e `connect-src` não mudam.
- `X-Frame-Options: DENY` e `frame-ancestors 'none'` dizem respeito a outros
  sites porem o **nosso** numa moldura e não mudam.
- `Permissions-Policy: geolocation=()` fica: o botão "a minha localização"
  dentro do mapa não funciona, e não tem de funcionar.
- Mudam com a linha: `backend/tests/test_htaccess_exemplo.py` (prende a CSP) e
  o `frontend/e2e/csp-producao.spec.ts` (lê a CSP do `htaccess.exemplo`, por
  isso acompanha sozinho). O teste novo prende que `frame-src` tem **exatamente**
  `https://www.google.com` e nada mais.
- O `.htaccess` real é mantido à mão (o deploy nunca lhe toca). O Tomás muda-o
  **antes** do merge da P-05; acrescentar `frame-src` antes de haver mapa não
  faz mal nenhum, ao contrário da ordem inversa (secção 11).

### 8.2 De onde vem o endereço

Um campo novo nas Definições, `maps_embed_url`. A tabela `definicoes` é
chave/valor, por isso **não há migração**: é uma chave nova.

- Na gestão (Mais › Definições), por baixo do "Link do Google Maps": "Mapa no
  site (endereço de incorporação)", com ajuda "No Google Maps, num computador:
  Partilhar › Incorporar um mapa › Copiar HTML. Podes colar o código todo." O
  ecrã extrai o `src` se o texto colado começar por `<iframe`; o backend só
  aceita o endereço.
- Validação no backend: `urllib.parse`, esquema `https`, anfitrião exatamente
  `www.google.com`, caminho exatamente `/maps/embed`, um parâmetro `pb` não
  vazio, sem fragmento, sem utilizador nem porta, até 1000 caracteres (um
  `pb` real passa os 500 do `LIMITE_DO_ENDERECO`). Vazio = sem mapa. Teste em
  `backend/tests/seguranca/` ao lado do `test_maps_url_e_instagram_so_aceitam_https.py`.
- `GET /info` ganha `maps_embed_url: str | None`. `PUT /gestao/definicoes`
  passa de sete para oito campos, na mesma transação. Como o corpo recusa
  campos desconhecidos e o ecrã envia todos, o backend e o ecrã da gestão
  entram **no mesmo PR** (o deploy é atómico por merge).

### 8.3 A caixa e o `<iframe>`

Dentro do Visita-nos, no cartão da morada, a seguir à morada e antes do "Abrir
no Google Maps":

| `morada` | `maps_embed_url` | O que aparece |
| --- | --- | --- |
| sim | sim | caixa com a morada, a nota e "Mostrar o mapa" |
| não | sim | caixa só com a nota e "Mostrar o mapa" |
| sim | não | como hoje: morada e "Abrir no Google Maps" (se houver `maps_url`) |
| não | não | como hoje |
| `/info` a carregar ou falhou | — | como hoje (F3-06a); a caixa não aparece |

- Antes do toque: uma `<div>` papel do tamanho do mapa (`aspect-[4/3]`, por
  classe; **nunca** `style`, a CSP é `style-src 'self'`), com a morada, a nota
  "O mapa é do Google. Ao mostrá-lo, o Google recebe o teu endereço IP e pode
  guardar cookies." e o Botão `secundario` "Mostrar o mapa". Ocupar já o tamanho
  do mapa evita que a página salte no toque.
- Depois do toque, o botão dá lugar ao `<iframe>`:

```tsx
<iframe
  src={info.maps_embed_url}
  title="Mapa com a localização do Bar da Tomazia"
  referrerPolicy="no-referrer"
  sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
  className="aspect-[4/3] w-full rounded-cartao border-0"
/>
```

  - `title`: é o nome acessível do `<iframe>` (Q-03).
  - `referrerPolicy="no-referrer"`: o Google não sabe de que página veio. Se o
    Tomás, ao experimentar em `new.<domínio>`, vir o mapa recusar-se sem
    `Referer`, passa a `strict-origin` (só a origem, que é pública), e o PR
    regista-o.
  - `sandbox`: `allow-scripts` e `allow-same-origin` juntos só são perigosos
    numa moldura da **mesma** origem; aqui a origem é do Google. Sem
    `allow-top-navigation`: o mapa não pode levar a página inteira para outro
    lado. Se o embed partir com o `sandbox`, a P-05 mede e o PR diz o que
    largou.
  - Sem `loading="lazy"`: o `<iframe>` só existe depois do toque.
  - O foco passa para o `<iframe>` depois do toque.
- O "Abrir no Google Maps" continua lá, antes e depois: é a alternativa para
  quem não consegue usar o mapa embutido (teclado, leitor de ecrã).
- A escolha não se lembra entre visitas (não há `localStorage` nem cookie
  nosso). Cada visita pede o toque outra vez.
- **Sem JavaScript** não há site nenhum: a página pública é uma SPA e o
  `index.html` não tem conteúdo. Por isso também não há mapa, e nunca há um
  `<iframe>` escrito no HTML estático. Um `<noscript>` está fora desta proposta.
- A política de privacidade (P-03) tem de mencionar o mapa do Google.

### 8.4 Testes

- Componente: sem toque não existe `<iframe>` no DOM; depois do toque existe,
  com o `src` exato, o `title`, o `referrerPolicy` e o `sandbox`.
- e2e, sob a CSP de produção: `page.route("https://www.google.com/**")`
  responde com uma página falsa e conta os pedidos. Zero pedidos antes do
  toque, um depois; nenhuma violação de CSP na consola. Nenhum teste fala com o
  Google a sério.

## 9. Riscos

- **Q-02.** O pacote público está em ~86,8 kB de 100 e o tecto de vigilância do
  `src/orcamento-q02.test.ts` é 88 000 bytes. Estimativa: encaminhamento
  ~0,6 kB, formulário de três passos ~2,5 kB, caixa do mapa ~0,5 kB. A página
  de privacidade (texto longo) e a de cancelar entram **à parte**, por
  `import()` como a gestão, porque o pacote de entrada só se mede desde a
  F4-01. A ementa fica no pacote de entrada: é a página do QR. Estimativa final
  ~90,5 kB. **Decidido pelo Tomás em 2026-11-30:** o tecto de vigilância do
  `src/orcamento-q02.test.ts` sobe quando um PR o ultrapassa, e esse PR diz
  quanto subiu e porquê (no comentário do tecto e na descrição do PR). O
  critério Q-02, 100 kB, não muda.
- **Q-01.** A inicial deixa de ter a ementa; a maior imagem passa a ser da
  galeria ou, depois da F3-11, a fotografia. Não piora.
- **Acessibilidade.** Mudança de página sem leitura: tratado pelo foco no
  `<h1>` e pelo `<title>`. Formulário em passos: o foco vai para a frase do
  passo novo; erros com `aria-describedby`; o código com
  `autocomplete="one-time-code"`. Mapa: `title` no `<iframe>` e a ligação como
  alternativa. Q-04 nos botões novos.
- **Enumeração de emails.** Fechada no `POST /novidades` (resposta igual nos
  três casos, os três enviam um email, por isso o tempo de resposta também é
  parecido) e no confirmar (um só erro). O 429 por email conta tentativas, não
  inscrições. Fica uma fuga pequena, aceite: quem controla uma caixa sabe se
  ela já está inscrita, pelo email que recebe. É a própria caixa dele.
- **O formulário como canhão de spam.** Limites por email, por IP e global;
  campo-isco; `X-Tomazia` obriga a JavaScript e a um pedido da mesma origem;
  texto fixo sem nada escrito pelo visitante. O pior caso que sobra: 6 emails
  por dia a uma vítima, todos a dizer "ignora".
- **Reputação do domínio.** Os códigos saem do mesmo domínio que o email do
  bar. SPF e DKIM são obrigatórios antes do lançamento (secção 11), e o limite
  global protege o limite de envios do alojamento (pergunta 5, respondida em 2026-12-04).
- **SMTP lento ou em baixo.** Até 10 s por pedido, `503` com frase, nada
  inscrito. O limite global impede que isto esgote os 30 processos.
- **Arranque recusado em produção** se o `.env` não tiver as variáveis. É de
  propósito; a ordem certa está na secção 11.
- **Cookies do Google depois do toque.** São de terceiros e só existem depois de
  uma ação da pessoa, com a nota à vista. A política de privacidade diz-o.
- **Ligações de cancelar enviadas antes do corte** apontam para
  `new.<domínio>` (secção 7.9).

## 10. Segurança: testes novos em `backend/tests/seguranca/`

Cada um prova uma coisa só:

- `POST /novidades` com o email de um cliente existente: 202 igual byte a byte
  ao de um email novo; a linha de `clientes` não muda (S-08).
- `POST /novidades/confirmar` com um código certo para um email já inscrito: a
  linha não muda (S-08).
- Confirmar sem pendente, com pendente expirado, com código errado e com
  tentativas esgotadas: as quatro respostas iguais.
- À quinta tentativa errada o pendente desaparece; a sexta, mesmo com o código
  certo, é 400.
- Um pendente expirado e ainda não apagado não confirma (a guarda é a
  consulta, não a limpeza).
- Os três limites de código e o de confirmações: o pedido a mais é 429 e
  **não envia email** (o `EnviadorEmMemoria` continua com o mesmo número).
- O campo-isco preenchido: 202 igual, nada em `inscricoes_pendentes`, nada
  enviado.
- Nenhum email enviado contém o nome escrito no formulário.
- Email com `\r\n` no meio: 422, nada enviado.
- Os registos (`caplog`) nunca contêm o código, o email, o token nem a password
  SMTP.
- `codigo_hash` nunca é o código em claro; `email_hash` nunca é o email.
- Em `producao`, sem `SMTP_*`, sem `URL_PUBLICA`, ou com `EMAIL_ENVIO=pasta`,
  a app recusa arrancar.
- Nos testes, construir `smtplib.SMTP` ou `smtplib.SMTP_SSL` rebenta.
- `GET /gestao/clientes` e o CSV nunca mostram pendentes nem `token_cancelar`
  (o teste existente alarga-se).
- `maps_embed_url` só aceita `https://www.google.com/maps/embed?pb=…`: recusa
  `http`, outro anfitrião (`www.google.com.evil.pt`, `evil.pt/www.google.com`),
  `javascript:`, utilizador ou porta no endereço.
- A CSP do `htaccess.exemplo` tem `frame-src` com exatamente
  `https://www.google.com`.
- As rotas de `/novidades` exigem `X-Tomazia` (S-06 alarga-se).

## 11. O que o Tomás tem de fazer à mão

Nenhum agente faz isto: é no cPanel e no `.env` do servidor.

1. **Antes do merge da P-02:**
   - criar a caixa de email no cPanel, `newsletter@bardatomazia.pt`, com uma
     password própria (o servidor é `mail.bardatomazia.pt`, a porta 465 com SSL
     implícito, e o utilizador é o endereço completo);
   - em "Email Deliverability", confirmar que o SPF e o DKIM do domínio estão
     válidos;
   - confirmar no «Connect Devices» que o servidor é `mail.bardatomazia.pt` e a porta 465 com SSL;
   - pôr no `.env` do servidor as linhas `EMAIL_ENVIO=smtp`, `SMTP_SERVIDOR`,
     `SMTP_PORTA`, `SMTP_SEGURANCA`, `SMTP_UTILIZADOR`, `SMTP_PASSWORD`,
     `EMAIL_REMETENTE` e `URL_PUBLICA`, e reiniciar a app no Setup Python App
     (e repor o `PassengerFriendlyErrorPages Off`, como sempre que se mexe no
     painel);
2. **Antes do merge da P-05:** acrescentar `frame-src https://www.google.com`
   à linha da CSP do `.htaccess` real.
3. **Depois do merge da P-05:** num computador, copiar do Google Maps o
   endereço de incorporação da ficha do bar e colá-lo em Mais › Definições
   (ou deixar o dono fazê-lo).
4. **Antes da P-03:** dar o texto, ou os factos, da política de privacidade
   (pergunta 2).
5. **Na F5-02:** mudar o `URL_PUBLICA` no `.env` com o `VITE_URL_PUBLICA`, e
   redirecionar `new.<domínio>` para o principal.
6. **Na F5-01/F5-02:** decidir para onde vai o QR das mesas (pergunta 3).

## 12. Proposta de tarefas

IDs novos, uma por PR. Nenhuma está em `docs/TAREFAS.md`; entram lá quando o
Tomás aprovar, num commit deste mesmo branch (`tarefa/P-00-…`) que também
acerta a `ESPECIFICACAO.md` e passa os ADR 0025 a 0027 a "aceite".

### P-00 Desenho (este documento)

- **Agentes:** arquiteto. **Depende de:** nenhuma.
- **Faz:** este desenho e os ADR 0025, 0026 e 0027; depois da aprovação, as
  alterações a `TAREFAS.md` e à `ESPECIFICACAO.md` listadas abaixo.

### P-01 Página inicial e ementa à parte

- **Agentes:** ui-ux, dominio-bar, frontend, qa. **ADR 0025.**
- **Depende de:** R-02 (na `main`).
- **Faz:** `lib/rota.ts`; `/ementa` com "Voltar", `<h1>` "Ementa" e categorias
  em `<h2>`; o "Ver a ementa" no cartão de cima; as duas páginas montadas
  depois da primeira visita; foco e `<title>`; âncoras antigas para
  `/ementa`; "Saltar para o conteúdo"; o caso do `/ementa` no teste do
  `htaccess.exemplo`; e2e e capturas que assumiam a ementa em `/` passam para
  `/ementa`. Ainda sem o cartão das novidades.
- **Feito quando:** recuar no browser e o "Voltar" devolvem a pessoa à mesma
  posição da inicial (e2e); entrar direto em `/ementa` e tocar em "Voltar"
  abre a inicial; a ementa não se pede antes de abrir a página; o "Ver a
  ementa" está à vista sem deslizar no 390×844; um só dourado por ecrã; o foco
  vai para o `<h1>` ao mudar de página; Q-02, Q-03, Q-04, Q-05; capturas
  390×844 das duas páginas.

### P-02 Novidades com código por email (backend; substitui a F2-07)

- **Agentes:** qa, backend, dominio-bar (frases e emails); revisor-seguranca
  obrigatório. **ADR 0027.**
- **Depende de:** F2-01 (na `main`). **Manual antes do merge:** secção 11,
  ponto 1.
- **Faz:** `app/email.py` (os três enviadores); as variáveis em `config.py` e o
  validador de produção; `backend/.env.example`; a migração (só acrescenta):
  `inscricoes_pendentes`, `tentativas_de_novidades`,
  `ux_clientes_email_minusculas`; o `apoio_esquema.indices()` com
  `index_xinfo`; `POST /novidades`, `/novidades/confirmar` e
  `/novidades/cancelar`; a limpeza preguiçosa; o OpenAPI e o `gerar-api`.
- **Feito quando:** os testes da secção 10 que são do backend passam; S-06 e
  S-08 alargados; `alembic upgrade head` numa BD com os dados de hoje e numa
  vazia; `/verificar` verde.

### P-03 Política de privacidade e rodapé (substitui parte da F3-06b)

- **Agentes:** dominio-bar, ui-ux, frontend, qa.
- **Depende de:** P-01 (encaminhamento) e do texto do Tomás.
- **Bloqueada pela pergunta 2** (política de privacidade).
- **Faz:** `/privacidade` carregada à parte por `import()`; o rodapé com
  "Política de privacidade" e o "Livro de Reclamações Eletrónico" (ligação
  externa normal). A política fala das novidades, do mapa do Google e das
  fotos enviadas.
- **Feito quando:** o pacote de entrada não cresce com o texto da política
  (teste de build); Q-03, Q-04, Q-05.

### P-04 Cartão das novidades e página de cancelar (substitui a F3-06b)

- **Agentes:** ui-ux, dominio-bar, frontend, qa; revisor-seguranca obrigatório.
- **Depende de:** P-01, P-02, P-03.
- **Bloqueada pela pergunta 2**, através da P-03: o formulário liga para a
  política de privacidade e não vai para o ar sem ela.
- **Faz:** o cartão das novidades na inicial, com os três passos e os erros da
  secção 7.1, o `sessionStorage` e o campo-isco; `/novidades/cancelar#token`,
  carregada à parte, com o `POST` só depois do toque e o fragmento apagado do
  endereço com `replaceState`.
- **Feito quando:** enviar sem consentimento mostra o erro junto da caixa e o
  422 do backend tem a mesma frase; e2e do fluxo inteiro com a API
  intercetada; abrir a página de cancelar não faz pedido nenhum; recarregar no
  passo 2 volta ao passo 2; Q-02, Q-03, Q-04, Q-05; capturas 390×844 dos três
  passos e de um erro.

### P-05 Mapa que carrega ao tocar

- **Agentes:** backend, ui-ux, frontend, qa, infra; revisor-seguranca
  obrigatório. **ADR 0026.**
- **Depende de:** F4-05a e F3-06a (na `main`). Não depende das outras P.
  **Manual antes do merge:** secção 11, ponto 2.
- **Faz:** `maps_embed_url` no `PUT /gestao/definicoes`, no `GET /info` e no
  ecrã das Definições; a caixa e o `<iframe>` no Visita-nos; o `frame-src` no
  `htaccess.exemplo` e no teste que o prende.
- **Feito quando:** os testes da secção 8.4 e os do `maps_embed_url` e da CSP
  da secção 10 passam; Q-03, Q-04, Q-05; capturas 390×844 antes e depois do
  toque.

### Ordem sugerida e o que muda nas tarefas existentes

P-01 → P-05 → P-02 → P-03 → P-04. A P-05 pode correr em paralelo com a P-02.
Onde entram na ordem geral (antes ou depois do R-03) é do Tomás.

| Tarefa existente | Proposta |
| --- | --- |
| F2-07 Novidades | substituída pela P-02 |
| F3-06b Novidades e rodapé | substituída pela P-03 e pela P-04 |
| F3-09 Atalhos | **cancelada** (decidido pelo Tomás em 2026-11-30; secção 6.6). Sai da ordem em `TAREFAS.md` e a linha 152 da especificação apaga-se |
| F3-02 | o "Feito quando" "a ementa sem um toque" passa a "a um toque" (ADR 0025) |
| F3-07 | as capturas e o axe passam a cobrir `/ementa`, `/privacidade` e `/novidades/cancelar` |
| F5-01 | `/cardapio` vai para `/ementa`; os caminhos novos entram na lista de "nenhuma regra apanha" |
| F5-02 | `URL_PUBLICA` e o redirecionamento de `new.<domínio>` |

Na `ESPECIFICACAO.md`: "Ecrãs públicos" (linhas 138-152) reescreve-se com as
duas páginas; a linha 149 perde "Sem mapa embutido"; a linha 150 perde a
folha das novidades; a tabela da API ganha `POST /novidades/confirmar` e o
`maps_embed_url`; o modelo de dados ganha as duas tabelas e a chave de
`definicoes`; o S-08 alarga-se ao confirmar.

## 13. Respostas do Tomás e perguntas em aberto

### Decidido pelo Tomás em 2026-11-30

- **Telemóvel:** opcional; se for preenchido, tem de ser um número português
  válido (secção 7.7; ADR 0027).
- **F3-09 (Atalhos):** cancela-se (secção 6.6 e secção 12; ADR 0025).
- **Mapa:** o endereço de incorporação cola-se em Definições, na chave
  `maps_embed_url` (secção 8.2; ADR 0026).
- **Q-02:** o tecto de vigilância sobe quando um PR o ultrapassa, e o PR diz
  quanto e porquê; o limite de 100 kB não muda (secção 9).

### Decidido pelo Tomás em 2026-12-04

- **Pergunta 4, remetente:** a caixa é `newsletter@bardatomazia.pt`, o servidor
  `mail.bardatomazia.pt`, a porta 465 com SSL implícito, e o utilizador é o
  endereço completo (secção 11, ponto 1).
- **Pergunta 5, limite de envio:** 50 emails por hora. Conta todos os emails
  que o site envia: códigos, «já inscrito» e boas-vindas; as boas-vindas nunca
  se recusam, mas contam (secção 7.3).
- **Enviar novidades pela gestão:** é a P-06, com desenho e ADR próprios
  (secção 3).
- **Frases novas dos `429` e do nome longo** (validadas pelo dominio-bar em 2026-12-04, aprovadas sem alterações):
  - por IP: «Já foram pedidos muitos códigos a partir desta rede. Tenta outra vez daqui a pouco.»
  - por email: «Já pediste vários códigos. Tenta outra vez daqui a pouco.»
  - total: «Estamos a receber muitos pedidos neste momento. Tenta outra vez daqui a pouco.»
  - confirmações: «Já tentaste confirmar muitas vezes. Tenta outra vez daqui a pouco.»
  - nome longo: «O nome tem no máximo 80 caracteres.»
- **Frase nova do nome com caracteres de controlo** (revisão final da P-02, F7; redação do dominio-bar, aprovada em 2026-12-06): «Escreve o teu nome só com letras, espaços e sinais comuns, sem caracteres escondidos.»

### Em aberto

| Pergunta | Bloqueia |
| --- | --- |
| 2. **Política de privacidade:** quem é o responsável pelo tratamento (nome da empresa ou do empresário, NIF, morada, contacto) e quanto tempo se guardam os inscritos. | **P-03**, e por ela a **P-04** (o cartão das novidades não vai para o ar sem a política). |
| 3. **QR das mesas:** para onde aponta o que está impresso, e se deve abrir já a `/ementa`. | **F5-01** (o destino do redirecionamento). Não bloqueia nenhuma P. |
