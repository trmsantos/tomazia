# 0028. O cartaz do evento vive em `media/`, com nome próprio e o pipeline das fotos

- Data: 2026-12-02
- Estado: aceite (Tomás, 2026-12-02)
- Nota da aprovação: o Tomás respondeu às quatro perguntas a 2026-12-02. Aceitou as recomendações 1, 3 e 4 e mudou a 2: o cartaz pode pôr-se logo ao criar o evento (secção «Pôr o cartaz ao criar»).

## Contexto

A coluna `eventos.imagem` existe desde a F2-01 (texto, até 64 carateres,
anulável, com o `CHECK ck_eventos_imagem_sem_caminho` que recusa `/`, `\` e
`..`). Até hoje só se escreve de duas maneiras: o importador da F2-08, que
copia os cartazes do site antigo para `MEDIA_DIR` com o nome original
(`fados.jpg`), e o «Duplicar» da F2-05b, que copia o **nome** do original para
o rascunho novo. A gestão só a lê (F2-05, F4-03), e o `PATCH` recusa-a
(`extra="forbid"`).

O público já a mostra: o `CartaoDoEvento` (F3-04, R-02) desenha
`/media/<imagem>` numa caixa 3:2 com `object-cover`, `loading="lazy"`, e
esconde a caixa se a imagem der erro. A P-01 pôs os próximos eventos na
página inicial, e a 2026-11-30 o Tomás pediu que lá apareçam com o cartaz
quando houver. Falta o upload, que é a F4-07.

O que esta decisão tem de fixar, pedido pela própria tarefa: onde se guarda,
com que nome, o que acontece ao ficheiro antigo, o tamanho máximo, as
dimensões e o formato de saída, e como se serve.

Três factos do código que pesam:

1. **O pipeline da F2-06 já resolve o difícil**
   (`app/services/imagens.py::recodificar`): lista branca JPEG/PNG/WebP,
   comparação explícita do limite de 30 MP antes de descomprimir, orçamento em
   bytes quando o `draft()` não encolhe, `exif_transpose` antes de deitar o
   EXIF fora, `Image.frombytes` sobre os píxeis nus (nenhum byte da origem
   sobrevive, S-02), WebP de qualidade 82. Tudo medido e com testes em
   `backend/tests/seguranca/`.
2. **O mesmo nome pode estar em mais de um evento.** O «Duplicar» copia o
   nome; o importador pode dar o mesmo ficheiro a dois eventos. Apagar o
   ficheiro de um evento sem olhar para os outros partia o cartaz do outro.
3. **O teto do corpo antes da autenticação é 64 KiB**
   (`app/limite_do_corpo.py`), com uma só isenção exata, `/fotos`. O `Apache`
   deixa passar até 8 454 144 bytes para `/api` (`LimitRequestBody`, preso ao
   `LIMITE_CONTENT_LENGTH` das fotos por teste).

## Decisão

### Onde e com que nome

- **Em `MEDIA_DIR`, na raiz**, ao lado das fotos aprovadas: é a pasta que o
  Apache já serve em `/media/`, com scripts bloqueados, que o deploy nunca
  toca e que o cartão público já usa. Sem subpasta: o `CHECK` da coluna
  recusa `/`, e os nomes importados vivem na raiz.
- **Nome `cartaz-<uuid4 hex>.webp`** (44 carateres, cabe nos 64), com padrão
  próprio `^cartaz-[0-9a-f]{32}\.webp$` (`PADRAO_NOME_DO_CARTAZ`). O prefixo
  separa os cartazes das fotos da galeria (`^[0-9a-f]{32}\.webp$`) e dos nomes
  importados: o código que apaga cartazes **nunca** apaga um ficheiro que não
  bata com este padrão, nem que a coluna aponte para ele.
- Escrita atómica, como `_escrever_em_pendentes`: ficheiro temporário
  `.tmp-<uuid>` na mesma pasta e `os.replace` para o nome final. O Apache
  recusa ficheiros escondidos (`test_htaccess_recusa_ficheiros_escondidos`).
- **Um rascunho também guarda o cartaz em `media/`.** O nome tem 128 bits
  aleatórios e não aparece em lado nenhum público enquanto o evento não for
  publicado. Ao contrário das fotos pendentes, não é conteúdo de terceiros por
  moderar: é do dono.

### Tamanho, dimensões e formato

- **Upload até 8 MiB** no ficheiro e 8 MiB + 64 KiB no corpo, os mesmos
  números das fotos e do `LimitRequestBody`. `Content-Length` obrigatório
  (`411` sem ele), `413` acima, os dois com mensagens próprias do cartaz (nem «foto»
  nem «Tenta outra foto»): o `413` diz «O limite é de 8 MB. Escolhe outro.».
- **O mesmo `recodificar`**, com um parâmetro novo só de palavra-chave,
  `lado_maior`, cujo valor por omissão é o de hoje (`LADO_MAIOR_MAXIMO`,
  2000): as fotos saem byte a byte iguais. O cartaz usa
  `LADO_MAIOR_DO_CARTAZ`, **1600 px** (Tomás, 2026-12-02). O resto não muda: 30 MP,
  orçamento sem `draft`, orientação aplicada, EXIF/XMP/ICC fora, WebP 82.
- **Não se corta nem se impõe proporção**: guarda-se a imagem inteira. O
  cartão continua a mostrá-la em 3:2 com `object-cover`, e a
  pré-visualização na folha usa o mesmo corte (Tomás, 2026-12-02).
- O frontend reduz antes de enviar com o `reduzir()` da F3-05 (2000 px); o
  servidor reduz de novo, porque é ele a garantia.

### Rotas

Dentro do router de gestão (sessão, `X-Tomazia`, `no-store` herdados):

- `PUT /gestao/eventos/{id}/cartaz`, `multipart/form-data` com o campo
  `ficheiro`. Ignora o nome e o `Content-Type` do cliente. Responde `200` com
  o `EventoGestao` já com a `imagem` nova. Erros: `404 evento_inexistente`;
  `400 imagem_invalida`; `400 imagem_demasiado_grande`; `411`; `413`;
  `422 dados_invalidos` sem o campo; `409 cartaz_mudou` quando outro pedido
  trocou o cartaz entretanto; `500 cartaz_nao_guardado` se o disco recusar a
  escrita (nunca um 500 fora do envelope).
- `DELETE /gestao/eventos/{id}/cartaz`. Responde `200` com o `EventoGestao`
  com `imagem: null`. Sem cartaz, responde o mesmo (idempotente). `404` se o
  evento não existir.
- O `PATCH /gestao/eventos/{id}` continua a recusar `imagem`.
- O `LimiteDoCorpo` deixa de ter só isenções exatas: o caminho
  `^/gestao/eventos/[0-9]+/cartaz$` passa a ter **teto de 8 MiB + 64 KiB, com
  contagem**, e não isenção. A rota lê o corpo à mão (como `POST /fotos`, sem
  `File(...)`), por isso o `exigir_admin` do router e o `Content-Length`
  correm antes de ler um byte: sem sessão é `401` sem ler o corpo.

### A ordem de escrita e o ficheiro antigo

**Substituir** (`PUT`):

1. `recodificar` (nada em disco). Falhou → `400`, nada escrito.
2. Escrever o ficheiro novo em `MEDIA_DIR`. Falhou → `500 cartaz_nao_guardado`.
3. `UPDATE eventos SET imagem = :novo WHERE id = :id AND imagem IS :antigo`,
   a ler o `rowcount` (o padrão do `aprovar`). Zero linhas → apaga o ficheiro
   novo e responde `404` (o evento já não existe) ou `409 cartaz_mudou`.
4. `commit`. Falhou → apaga o ficheiro novo e o erro sobe.
5. Só depois do `commit`, apaga o antigo **se** bater com
   `PADRAO_NOME_DO_CARTAZ`, **se** nenhum outro evento o usar
   (`SELECT count(*) FROM eventos WHERE imagem = :antigo`) e **se** não for uma
   ligação simbólica. Uma falha aqui regista-se e não muda a resposta: o site
   já mostra o novo, e o antigo fica órfão com um nome que ninguém conhece.

**Retirar** (`DELETE .../cartaz`): `UPDATE ... SET imagem = NULL` condicional,
`commit`, e o passo 5.

**Eliminar o evento** (`DELETE /gestao/eventos/{id}`, F2-05b): lê a `imagem`,
`DELETE`, `commit`, e o passo 5. Hoje não toca em ficheiros; passa a tocar.

**Duplicar** não muda: o rascunho partilha o ficheiro, e a contagem do passo 5
é o que o protege.

Os nomes importados do site antigo (`fados.jpg`) nunca são apagados pela app
(Tomás, 2026-12-02): a app só apaga os `cartaz-…` que ela criou.

### Como se serve

Pelo Apache, em `/media/<imagem>`, como hoje. Sem rota da API para ler o
cartaz, nem na gestão: a gestão mostra-o pelo mesmo `/media/`. Como cada
substituição dá um nome novo, nunca há um cartaz velho na cache com o nome de
um novo. O `GET /eventos` tem cache de 60 s: um cartaz novo chega ao público
até um minuto depois.

### Pôr o cartaz ao criar

Decisão do Tomás, 2026-12-02: o cartaz escolhe-se na folha de criar, no mesmo
passo. **Não há estado pendente no servidor** (nada de upload antes de o
evento existir, nem de pasta de temporários): a API fica a das duas rotas
acima, e a sequência vive no frontend.

1. Na folha de criar, o dono escolhe o ficheiro; o frontend reduz-o
   (`reduzir()`) e mostra a pré-visualização em `data:`, com o corte 3:2.
   Nada sai do telemóvel.
2. «Publicar» ou «Guardar rascunho»: `POST /gestao/eventos`, como hoje. Se
   correr bem e houver cartaz escolhido, `PUT /gestao/eventos/{id}/cartaz`
   para o id que o `POST` devolveu.
3. Os dois correm bem: a folha fecha, como hoje.
4. O `PUT` falha: **o evento fica criado**. A folha passa ao modo editar
   desse evento, com os campos como o dono os deixou, o cartaz escolhido
   ainda na pré-visualização, o erro do cartaz à vista e «Enviar cartaz» para
   tentar de novo. A partir daqui «Guardar» é um `PATCH` do evento novo: voltar
   a tocar nunca cria um segundo evento.
5. O `POST` fica sem resposta: o comportamento da F4-03 (nunca reenviar,
   recarregar a lista e dizer o que se encontrou). O cartaz não se envia,
   porque não há id; a folha diz que o cartaz ficou por juntar.
6. Um `401` no `PUT`: o evento já existe; vai-se para o login, como nas
   outras ações. O cartaz escolhido perde-se e junta-se depois.

Enquanto o `POST` ou o `PUT` estão no ar, os botões ficam ocupados e um
segundo toque não faz pedido nenhum. A guarda de sair com alterações conta um
cartaz escolhido e ainda não enviado, nos dois modos.

Ao editar, «Guardar alterações» **não envia** um cartaz escolhido e ainda não
enviado: aparece uma frase a dizê-lo e o foco vai a «Enviar cartaz». Decisão do
controlador da tarefa, que o Tomás pode corrigir (por exemplo, para o «Guardar»
enviar também o cartaz).

Ao editar, as ações do cartaz continuam imediatas («Enviar cartaz»,
«Trocar cartaz», «Retirar cartaz»), independentes de «Guardar alterações».

Com «Publicar» e o `PUT` a falhar, o evento fica publicado sem cartaz até o
dono tentar outra vez. O cartão público não reserva lugar para o cartaz, por
isso fica só mais baixo.

## Consequências

- A especificação ganha duas linhas na tabela da API e um parágrafo
  «Cartaz» ao lado do das fotos. O comentário «Só se lê: não há upload» do
  `EventoGestao` muda.
- Sem migração: a coluna, o tamanho e o `CHECK` chegam.
- O `recodificar` ganha um parâmetro. Um teste prende que, sem ele, a saída
  das fotos é a mesma de antes.
- O `LimiteDoCorpo` passa de «isenções exatas» a «tetos por caminho». É código
  que corre antes da autenticação: revisor-seguranca obrigatório.
- Corrida rara: um «Duplicar» que leia o nome antigo antes de uma
  substituição e insira depois do passo 5 deixa o rascunho a apontar para um
  ficheiro apagado. O cartão esconde a imagem que falha (F3-04, 6.3), e o dono
  repõe o cartaz no rascunho. Com um só dono, aceitável.
- Corrida rara, a par da anterior: um `PUT` do cartaz que corra ao mesmo tempo que
  o «Eliminar» do evento pode deixar o ficheiro novo órfão em `media/` (o evento
  já não existe, ninguém o referencia). Inofensivo: o nome tem 128 bits
  aleatórios e não aparece em lado nenhum.
- O `media/` não está no `backup.py`, como as fotos. Um cartaz perdido no
  servidor volta-se a enviar.
- O pico de memória é o das fotos (o pior caso medido, um JPEG de 30 MP, fica
  nos ~188 MB), mas só alcançável com sessão de admin.

## Alternativas consideradas

- **Upload pendente antes de o evento existir** (`POST /gestao/cartazes` que
  devolve um nome, e o `POST` do evento a levá-lo). Uma só ida ao servidor
  para o evento, mas obriga a uma pasta de temporários, a limpar órfãos de
  folhas abandonadas e a validar no `POST` um nome vindo do cliente. Afastada
  na aceitação (2026-12-02).
- **Criar como rascunho, enviar o cartaz e só então publicar.** «Publicar»
  passaria a três pedidos, e uma falha do cartaz deixava um rascunho a quem
  tocou em «Publicar», o que é pior surpresa do que um evento publicado sem
  cartaz.

- **Subpasta `media/cartazes/`.** Mais arrumado, mas o `CHECK` recusa `/` na
  coluna, e o frontend teria de distinguir nomes importados (raiz) de nomes
  novos (subpasta). Reconstruir a tabela para mudar o `CHECK` vai contra a
  regra 7.
- **O mesmo padrão das fotos (`<uuid>.webp`), sem prefixo.** Funcionaria, mas
  um erro no código de limpeza de cartazes podia apagar uma foto da galeria
  com uma linha errada na coluna. O prefixo torna isso impossível pela forma.
- **Duplicar copia o ficheiro** em vez de partilhar o nome. Acaba com a
  contagem, mas põe escrita em disco no «Duplicar» e duplica bytes por cada
  semana de uma série.
- **Apagar o antigo antes do `commit`** (a ordem do ADR 0022). Lá era a foto de
  um terceiro (RGPD); aqui é um cartaz do dono que vai deixar de aparecer.
  Falhar a substituição só porque o antigo não se apagou perdia o envio.
- **Servir pela API** (`GET /eventos/{id}/cartaz`). Ocupa um dos 30 processos
  do Passenger por imagem, quando o Apache serve estáticos de graça.
