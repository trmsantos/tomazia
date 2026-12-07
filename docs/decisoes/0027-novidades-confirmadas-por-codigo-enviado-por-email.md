# 0027. Novidades opcionais, confirmadas por código enviado por email

- Data: 2026-11-30
- Estado: aceite (Tomás, 2026-11-30)
- Nota da aprovação: nas palavras do Tomás, «a newsletter está aprovada, eu depois vejo como fica». Os pormenores (textos, limites) podem ainda mudar na P-02 e na P-04; o que mudar de decisão leva ADR novo.
- Nota de 2026-12-04: o limite total passa de 60 a 50 emails por hora, e conta todos os emails do site. O remetente é `newsletter@bardatomazia.pt`, por `mail.bardatomazia.pt`:465 com SSL. O envio pela gestão é a P-06. Estes são pormenores que a nota da aprovação já admitia, e por isso não há ADR novo.
- Nota de 2026-12-06: o tempo de resposta do `POST /novidades/confirmar` pode revelar que existe um pendente para um email (com pendente há uma comparação e uma escrita a mais). O risco é aceite: cada pendente dá no máximo 5 amostras antes de ser apagado, e cada IP no máximo 30 por hora.

## Contexto

A especificação prevê "Receber novidades" numa folha no rodapé, com
consentimento por marcar (linha 150), a tabela `clientes` (linha 43) e
`POST /novidades` com `POST /novidades/cancelar` (linha 62). A F2-07, que
nunca foi feita, aceitava a inscrição sem verificar o email: qualquer pessoa
podia inscrever o email de outra.

A 2026-11-30 o Tomás decidiu:

- as novidades passam a um cartão visível na página inicial, **opcional**. O
  Tomás pensou primeiro numa porta obrigatória com marketing incluído e recuou
  por causa do RGPD (art. 7.º, n.º 4);
- o formulário pede nome, email e telemóvel, com o consentimento por marcar;
- o email confirma-se com um **código de 6 dígitos** enviado pela caixa do
  domínio no cPanel (SMTP), sem custo e aceitando qualquer fornecedor;
- o telemóvel só se valida no formato: 9 dígitos, começado por 91, 92, 93 ou
  96. **Decidido pelo Tomás em 2026-11-30:** é opcional; se for preenchido,
  tem de ser um número português válido;
- o registo só fica completo quando a pessoa escreve o código, e os inscritos
  aparecem em Mais › Clientes.

## Decisão

1. **Três rotas públicas:** `POST /novidades` (pede o código),
   `POST /novidades/confirmar` (nova) e `POST /novidades/cancelar`. O
   `POST /novidades` responde `202` com o mesmo corpo, byte a byte, para um
   email novo, um pendente e um já inscrito. O confirmar tem um só erro para
   "sem pendente", "expirado", "código errado" e "tentativas esgotadas".
2. **Antes da confirmação, os dados ficam em `inscricoes_pendentes`** (tabela
   nova), com o código guardado como `hmac`, validade de 15 minutos e 5
   tentativas. Um pendente expirado nunca é válido; apaga-se no pedido seguinte
   às rotas das novidades ou dos clientes.
3. **Limites contados por tentativa, antes do envio**, numa tabela nova
   `tentativas_de_novidades` (só `hmac` do IP e do email): 20 códigos por hora
   por IP, 3 por hora e 6 por dia por email, 50 por hora no total (ver a nota de 2026-12-04), 30
   confirmações por hora por IP. As linhas apagam-se ao fim de 24 horas.
4. **Só se escreve em `clientes` na confirmação.** Um email já inscrito nunca
   muda (S-08, alargado ao confirmar); recebe um email "já estás inscrito" em
   vez do código.
5. **Email normalizado** (NFC, aparado, minúsculas) **e** um índice único sobre
   `lower(email)` em `clientes`. A rede de esquemas passa a `index_xinfo`.
6. **Envio pelo `smtplib` da biblioteca padrão**, SSL ou STARTTLS com o
   certificado verificado, `timeout` de 10 s, síncrono. Texto simples, sem o
   nome da pessoa. Sem dependência nova.
7. **Configuração em `app/config.py`:** `EMAIL_ENVIO`, `SMTP_SERVIDOR`,
   `SMTP_PORTA`, `SMTP_SEGURANCA`, `SMTP_UTILIZADOR`, `SMTP_PASSWORD`
   (`SecretStr`), `EMAIL_REMETENTE` e `URL_PUBLICA`. Em produção, faltando
   alguma, ou com `EMAIL_ENVIO=pasta`, a app recusa arrancar.
8. **Em desenvolvimento os emails vão para ficheiros `.eml`** em
   `DATA_DIR/emails/`; **nos testes, para memória**, e construir um
   `smtplib.SMTP` rebenta.
9. **O `token_cancelar` gera-se na confirmação** e chega num email de
   boas-vindas, como `{URL_PUBLICA}/novidades/cancelar#{token}`. O token vai no
   fragmento, que nunca chega ao servidor, e o cancelamento é um `POST` depois
   de um toque, nunca ao abrir a página.
10. **Telemóvel opcional** (decidido pelo Tomás em 2026-11-30): vazio é
    `None`; preenchido e fora do formato é `422` com `campo: "telemovel"`,
    nunca guardado como `None` em silêncio. O consentimento fala só de email.
11. **`versao_termos` é um `Literal`** no esquema, para o frontend ter o valor
    exato nos tipos gerados; outra versão é `409`.

Desenho completo, com contratos, estados, textos e testes:
`docs/superpowers/specs/2026-11-30-inicial-ementa-novidades-design.md`,
secção 7.

## Consequências

- A F2-07 e a F3-06b são substituídas por tarefas novas (P-02, P-03, P-04).
- A especificação ganha `POST /novidades/confirmar`, as duas tabelas, o S-08
  alargado e a linha 150 sem a folha do rodapé.
- A migração só acrescenta: duas tabelas e um índice (regra 7). Não há
  clientes em produção, por isso o índice único não pode falhar ao ser criado.
- **O `.env` do servidor tem de ter as variáveis antes do merge do backend**,
  senão o deploy falha à espera do `/health`. O Tomás cria a caixa de email no
  cPanel, confirma o SPF e o DKIM, e escreve o `.env`; nenhum agente o faz.
- O envio síncrono segura um processo do Passenger até 10 s; o limite global
  mantém isso longe dos 30.
- As ligações de cancelar enviadas antes da F5-02 apontam para `new.<domínio>`,
  que terá de redirecionar para o principal depois do corte.
- Não há envio de newsletters: continua fora da v1. O dono exporta o CSV.
- Sem política de privacidade publicada, o cartão não vai para o ar.

## Alternativas consideradas

- **Sem verificação**, como estava na F2-07: qualquer pessoa inscrevia outra.
- **Link de confirmação em vez de código:** os antivírus de email abrem os
  links sozinhos, e a pessoa tem de sair do site.
- **Serviço externo de email (SES, Mailgun, Brevo):** custa, ou entrega os
  dados dos clientes a terceiros.
- **SMS:** fora da v1 e com custo.
- **Porta obrigatória antes do site:** recusada pelo Tomás, RGPD art. 7.º,
  n.º 4.
- **Guardar o pendente já em `clientes`, com uma coluna `confirmado`:** mexia
  na tabela e em todas as consultas da gestão e do CSV, e um esquecimento
  mostrava ao dono emails não confirmados.
- **Envio em segundo plano (`BackgroundTasks`):** debaixo do a2wsgi não há
  garantia de que corra, e "não sei se enviei" é a regra 10 partida.
- **`email-validator` ou `EmailStr`:** uma dependência para uma validação que o
  código enviado já faz melhor.
