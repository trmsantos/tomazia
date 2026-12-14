# R-05 Fundo com vídeo e página larga no computador

- Data: 2026-12-14
- Pedido e aprovado pelo Tomás (2026-12-11 a 2026-12-14), depois de ver o protótipo a 390 e a 1440 px.
- ADR novo: **0032**, que substitui o **0020** («sem vídeo»).

## Porquê

O Tomás quer que o site público tenha o ar de café do bardatomazia.pt original e mantenha o que gosta do redesign B: as cores, as fontes e a forma dos cartões. Há duas coisas do original que lhe faltam:

1. **O fundo.** O original tem o vídeo do barman a servir um cocktail em ecrã inteiro, fixo, por baixo de um véu bordô. O site novo tem um creme liso.
2. **A largura no computador.** No original, a 1440 px o conteúdo ocupa uma caixa de até 1140 px, com eventos e menu em grelha. O site novo é uma coluna de 640 px, «muito estilo telemóvel» (palavras do Tomás).

No telemóvel a disposição não muda: muda só o fundo.

## Objetivos

- O vídeo do original como fundo fixo das duas páginas públicas (`/` e `/menu`), com véu bordô, e o conteúdo a passar por cima.
- A partir de 1024 px, o conteúdo numa caixa de 1140 px, com eventos e produtos do menu em 3 colunas e o Visita-nos em 2.
- O vídeo nunca atrasa a abertura da página (Q-01) e não pesa no JavaScript (Q-02).

## Não-objetivos

- A gestão. É outra árvore (`main.tsx` → `AppGestao`) e fica como está.
- Mudar cores, fontes, raios ou o conteúdo dos cartões.
- Os tamanhos intermédios (640 a 1023 px): continuam com a coluna de 640, porque o projeto só tem o ponto de quebra `lg` (1024).
- Trocar o vídeo por um filmado no Tomazia. Fica possível mais tarde: basta substituir o ficheiro.

## Anti-objetivos (falhar mesmo que funcione)

- Texto ilegível por cima de um fotograma claro.
- A página demorar mais a abrir por causa do vídeo, ou o vídeo gastar dados a quem pediu para poupar.
- Um vídeo a mexer sem forma de o parar (WCAG 2.2.2, nível A).
- O telemóvel ficar diferente do que o Tomás aprovou no protótipo, além do fundo.

## Restrições

- **CSP** (`deploy/htaccess.exemplo`): hoje é `default-src 'none'` sem `media-src`, e um `<video>` não carrega. Passa a ter `media-src 'self'`, e mais nada muda.
- **Sem estilos inline** (`style-src 'self'`): o vídeo e o véu posicionam-se por classes.
- **Q-01:** a maior imagem do ecrã inicial em menos de 2,5 s, em 4G simulado. A mediana atual é 4912 ms, com o assert em `warn` (ADR 0030). A R-05 não a pode piorar.
- **Q-02:** o vídeo e o poster não entram no JS.
- **Especificação:** três linhas mudam no mesmo PR do ADR:
  - «Coluna pública até 640 px» (passa a 640 no telemóvel e 1140 a partir de 1024);
  - «Sem vídeo de fundo: a abertura é uma fotografia estática» (passa a vídeo de fundo com véu);
  - o ponto 3 dos ecrãs públicos, «sem vídeo nem animação».
  - Na mesma lista, o «desfoque de vidro» continua de fora: o cabeçalho não leva o `backdrop-filter` que o protótipo tinha.
- **PT-PT** em todo o texto visível.

## Abordagens consideradas

1. **Vídeo leve do original, carregado depois da página** (escolhida pelo Tomás, «opção 1»). Tem o movimento do original e não custa nada à abertura. A desvantagem é não ser o Tomazia (já apontado no ADR 0020).
2. **Fotografia fixa com véu.** É a mais leve e não toca na CSP, mas perde o movimento, que é o que o Tomás reconhece como «estilo café».
3. **O vídeo original tal como está (4,9 MB).** Rebenta o Q-01 e gasta dados.

Na largura, a única alternativa real era alargar só alguns blocos. Foi posta de lado porque cabeçalho, chips e cartões têm de alinhar na mesma coluna: alarga-se a coluna inteira.

## O desenho

### 1. O vídeo

- **Fonte:** `fundo.mp4` do repositório `projetotomazia` (8,56 s; 1920×1080; 4 947 500 bytes; sem som útil).
- **Ficheiro servido:** H.264 Main, 1280×720, ~700 kbit/s, sem faixa de áudio, `faststart`. Medido na máquina do Tomás com AVFoundation (um script Swift; não é preciso instalar o `ffmpeg`): **752 067 bytes**. O ficheiro gerado entra no repositório. O script que o gera não entra, porque é uma conversão de uma só vez. O comando e os parâmetros ficam no ADR, para se poder repetir com um vídeo novo.
- **Poster:** um fotograma do vídeo em WebP, 1280×720, **≤ 40 KB**, também no repositório. É o que se vê antes de o vídeo chegar e o que fica para quem não o recebe.
- **Onde vive:** em `frontend/src/assets/` e importado, para sair do build com hash em `/assets/` e ganhar o `immutable` do `.htaccess`. Um `import` de um `.mp4` devolve só o URL e não acrescenta bytes ao JS que contem para o Q-02 (a confirmar no `npm run size`).
- **Marcação:** um `<video>` com `muted`, `loop`, `playsInline`, `aria-hidden="true"`, `poster` e `preload="none"`, e **sem `src` nem `autoplay` no primeiro render**.
- **Quando carrega:** depois do evento `load` da janela, e só se:
  - `prefers-reduced-motion` não for `reduce`;
  - `navigator.connection?.saveData` não for `true`;
  - quem visita não tiver pausado o fundo (ponto 3).

  Nesse momento o componente põe o `src` e chama `play()`. Se o `play()` for recusado (modo de poupança de energia do iOS, por exemplo), fica o poster, sem erro visível.
- **Visibilidade:** o browser já para vídeos em separadores escondidos; não é preciso código.

### 2. O véu e as superfícies

| Peça | Antes | Depois |
| --- | --- | --- |
| Fundo da página | creme liso | vídeo, véu `#5d1f3a` (bordô Tomazia) a **85 %** por cima; fundo de recurso do `<body>`: bordô noite |
| Âmbito do invólucro do `App` | `superficie-creme` | `superficie-escura` com fundo transparente: os títulos e as notas soltas passam a creme |
| Cabeçalho | creme, fio creme-sombra | bordô noite a 92 %, **sem desfoque**, fio creme-sombra |
| Barra das categorias do menu | creme | igual ao cabeçalho |
| Cartão de cima (destaque) | bordô | o mesmo, com contorno de 1 px creme-sombra, para não se confundir com o fundo |
| Cartões dos eventos, do Visita-nos e dos produtos | papel | sem mudança |
| Folhas (WiFi, Enviar uma foto) e Visualizador | âmbito próprio | sem mudança |

**Porquê 85 % e não os 80 % do original.** No pior caso, um fotograma branco, o véu a 80 % deixa o texto suave (`--cor-creme-sombra` `#d9c3ae`) a **4,01:1**, abaixo dos 4,5. A 85 % fica a **4,67:1**, e o creme a 6,48:1. A conta faz-se sobre branco, não sobre os fotogramas deste vídeo: assim continua certa se o vídeo mudar.

### 3. Pausar o fundo (WCAG 2.2.2)

Um botão só com ícone no cabeçalho, à esquerda do WiFi:
- 44×44, contornado, sem dourado (o dourado é um por ecrã);
- nome «Pausar o vídeo de fundo» ou «Retomar o vídeo de fundo», sem aria-pressed: o nome muda, decisão da revisão de ui-ux.

A escolha fica guardada no `localStorage` (com `try/catch`; se falhar, vale só para a visita). Com o fundo pausado, o vídeo nem descarrega e fica o poster.

O botão só aparece quando o vídeo pode tocar. Com movimento reduzido ou poupança de dados não há nada a pausar, e o botão não aparece.

Esboço do cabeçalho a 390 px:

```
┌──────────────────────────────────────┐
│ (logo)                   [⏸]  [WiFi] │
└──────────────────────────────────────┘
```

### 4. A página larga (a partir de 1024 px)

- `--coluna-publica` passa a **1140px** dentro de `@media (min-width: 1024px)`, no `tokens.css`. Abaixo disso continua 640. Cabeçalho, chips, cartões e rodapé usam todos o `max-w-coluna`, por isso alargam juntos, como no protótipo.
- **Eventos:** grelha de 3 colunas, alinhada ao topo (`items-start`): cada cartão tem a sua altura, e os que não têm cartaz não ficam com espaço vazio. Com 1 ou 2 eventos, as colunas que faltam ficam vazias à direita.
- **Menu:** em cada categoria, os produtos numa grelha de 3 colunas. A ordem de leitura é por linhas, e a ordem no DOM não muda.
- **Visita-nos:** 2 colunas, horário à esquerda e morada com mapa à direita, alinhadas ao topo.
- **Cartão de cima:** o «Ver o menu» deixa de ocupar a largura toda (largura do conteúdo, `px-12`).
- **Galeria:** continua uma foto de cada vez (ADR 0021). As setas passam a ficar junto à foto, e não nas pontas dos 1140 px.
- **Folha e Visualizador:** sem mudança. Já têm a sua largura a partir de 1024.

### 5. O que não muda

- A disposição no telemóvel, exceto o fundo, o contorno do cartão de cima e o botão de pausa.
- A gestão.
- Texto visível novo: só os dois nomes do botão de pausa.

## Critérios de aceitação

1. **Testes de componente.** Sem `src` no primeiro render. O `src` só aparece depois do `load`, e nunca:
   - com `prefers-reduced-motion: reduce`;
   - com `saveData`;
   - com a pausa guardada.

   O botão alterna o nome (sem aria-pressed: o nome muda, decisão da revisão de ui-ux), e guarda a escolha. Um `localStorage` que rebenta não parte a página. Sem botão quando o vídeo não pode tocar.
2. **e2e.**
   - a 1440×900: eventos e produtos do menu lado a lado, com a mesma altura do topo, em 3 colunas, e a coluna com 1140 px;
   - a 390×844: tudo numa coluna, como hoje;
   - o vídeo não é pedido antes do `load`;
   - com `reducedMotion: 'reduce'` o vídeo não é pedido.
3. **axe** do `@ci` limpo nas duas páginas.
4. **Contraste:** um teste a partir dos tokens prova que o creme e o creme-sombra sobre o véu a 85 % por cima de branco ficam ≥ 4,5.
5. **CSP:** o `htaccess.exemplo` tem `media-src 'self'`, e o teste que guarda a CSP é atualizado. O revisor-seguranca aprova.
6. **Q-01:** a mediana do LCP com a R-05 não fica acima da mediana da `main` medida na mesma máquina e na mesma sessão. Os números vão para o PR e para o ADR. Se o poster passar a ser o elemento do LCP, o ADR diz isso e diz quanto mede.
7. **Q-02:** o `npm run size` continua dentro do orçamento e do teto de vigilância.
8. **Capturas:** 390×844 e 1440×900 das duas páginas em `docs/ecras/capturas/R-05/`, mais a pausa ativa.
9. **Documentação:**
   - ADR 0032;
   - as três linhas da especificação;
   - a entrada R-05 em `docs/TAREFAS.md`.

## O que fica para quem constrói

- Os nomes dos componentes e dos ficheiros.
- O ícone de pausa: o projeto não tem biblioteca de ícones, e segue-se o que o «Abrir pesquisa» do menu já faz.
- Como o e2e prova que o vídeo não é pedido antes do `load`.
- O fotograma exato do poster.

## Riscos

- **O poster pode passar a ser o elemento do LCP**, por ser a maior imagem. Se for leve e chegar cedo, pode até baixar o LCP; se não, sobe. O critério 6 mede isso. Se piorar, o poster sai do LCP: o `<video>` não aceita `fetchpriority`, por isso o `poster` passa a ser posto depois do primeiro desenho.
- **O servidor tem de servir o `.mp4` como `video/mp4` e aceitar pedidos por partes (`Range`).** O Safari do iOS não toca o vídeo sem isso. O Apache faz as duas coisas por omissão com ficheiros estáticos, mas não se testa localmente. Se falhar, fica só o poster, sem erro. Por isso o ADR leva uma verificação manual a fazer depois do deploy: abrir o site num iPhone e ver o vídeo a mexer, ou um `curl -I -H "Range: bytes=0-1"` ao ficheiro, que tem de responder `206` com `Content-Type: video/mp4`. (Chamada minha.)
- **Origem do vídeo.** O nome do ficheiro (`3772392-hd_1920_1080_25fps.mp4`) segue o padrão do Pexels; se for de lá, a licença do Pexels permite este uso — a confirmar pelo Tomás. O Tomás confirma a origem antes do merge.
