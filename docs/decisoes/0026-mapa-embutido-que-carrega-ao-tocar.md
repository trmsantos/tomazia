# 0026. Mapa do Google embutido, que só carrega ao tocar

- Data: 2026-11-30
- Estado: proposta — o mapa ao tocar foi pedido pelo Tomás a 2026-11-30; a CSP é dele e só ele a aceita

## Contexto

A especificação (linha 149) diz "Sem mapa embutido (a CSP não tem
`frame-src`)", e a F3-06a fez o Visita-nos com a morada e um link "Abrir no
Google Maps". A CSP de produção, em `deploy/htaccess.exemplo`, é
`default-src 'none'` e não tem `frame-src`, por isso qualquer `<iframe>` é
bloqueado. O ADR 0008 mostra porque é que esta CSP só se abre com cuidado:
"uma CSP que se abre raramente volta a apertar".

A 2026-11-30 o Tomás pediu o mapa do Google embutido, mas a carregar só
quando a pessoa toca. Assim, antes do toque, o Google não recebe nada e não há
cookies dele.

## Decisão

1. **A CSP ganha `frame-src https://www.google.com`**, e só isso: a origem
   exata do endereço de incorporação. Nenhuma outra diretiva muda. Um teste
   prende o valor exato.
2. **Antes do toque não há `<iframe>` no DOM**, nem `preconnect`, nem
   `loading="lazy"`, nem imagem do Google. Há uma caixa papel do tamanho do
   mapa, com a morada, a nota "O mapa é do Google. Ao mostrá-lo, o Google
   recebe o teu endereço IP e pode guardar cookies." e o botão "Mostrar o
   mapa".
3. **O endereço vem de uma chave nova em Definições, `maps_embed_url`**,
   colada pelo Tomás ou pelo dono a partir de "Partilhar › Incorporar um mapa".
   **Decidido pelo Tomás em 2026-11-30.** O backend só aceita `https://www.google.com/maps/embed?pb=…` (anfitrião e
   caminho exatos). Vazio = sem mapa, como hoje. A tabela `definicoes` é
   chave/valor, por isso não há migração.
4. **O `<iframe>`** leva `title`, `referrerPolicy="no-referrer"` e `sandbox`
   sem `allow-top-navigation`. Se o Google recusar sem `Referer`, passa a
   `strict-origin` e o PR regista-o.
5. **O "Abrir no Google Maps" fica**, antes e depois do toque.
6. A escolha não se lembra entre visitas.

Desenho completo:
`docs/superpowers/specs/2026-11-30-inicial-ementa-novidades-design.md`,
secção 8.

## Consequências

- A linha 149 da especificação perde "Sem mapa embutido"; a frase da F3-06a
  sobre a CSP deixa de ser verdade.
- **O ADR 0008 não é substituído.** Trata do `style-src` e continua a valer:
  o `<iframe>` mede-se por classes (`aspect-[4/3]`), nunca por `style`.
- O `.htaccess` real é mantido à mão. O Tomás acrescenta o `frame-src`
  **antes** do merge da tarefa: acrescentá-lo antes de haver mapa não faz mal
  nenhum, e a ordem inversa deixava o mapa bloqueado em produção.
- O `PUT /gestao/definicoes` passa de sete a oito campos, por isso o backend e
  o ecrã da gestão vão no mesmo PR.
- A política de privacidade tem de mencionar o mapa do Google.
- O e2e intercepta `https://www.google.com/**` e prova zero pedidos antes do
  toque, sob a CSP de produção. Nenhum teste fala com o Google.

## Alternativas consideradas

- **Endereço montado a partir da morada** (`/maps?q=…&output=embed`). Não
  precisa de configuração, mas é uma forma não documentada e o pino cai onde o
  geocodificador quiser. O Tomás escolheu colar o endereço em Definições
  (2026-11-30).
- **Maps Embed API com chave.** Precisa de uma conta Google Cloud com
  faturação, e a chave fica pública no HTML.
- **`frame-src https://*.google.com` ou `https:`.** Mais largo do que o
  necessário; uma CSP larga não volta a apertar.
- **Iframe com `loading="lazy"`.** Carrega sozinho quando entra no ecrã, sem
  toque, e o Google recebe o pedido.
- **Imagem estática do mapa.** Sem terceiros, mas sem direções e com alguém a
  ter de a refazer.
