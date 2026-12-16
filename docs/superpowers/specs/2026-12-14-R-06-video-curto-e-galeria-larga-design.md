# R-06 Vídeo que pára sozinho, galeria larga e Visita-nos alinhado

- Data: 2026-12-14
- Pedido e aprovado pelo Tomás (2026-12-14), depois de ver a R-05 na stack local.
- Altera a R-05 (ADR 0032). ADR novo: **0033**, que altera o 0021 («uma foto de cada vez») no computador e atualiza a parte da pausa do 0032.

## Porquê

As palavras do Tomás ao ver a R-05:
- o botão de pausa ao lado do WiFi «fica feio»;
- a galeria devia esticar ao longo da página no computador, em vez de uma foto de 480 px ao centro;
- o cartão «Morada e contactos» fica mais pequeno do que o do «Horário».

## Abordagens consideradas (a pausa)

A WCAG 2.2.2 (nível A) pede uma forma de parar o movimento que começa sozinho, dura mais de 5 s e aparece ao lado de outro conteúdo. As opções postas ao Tomás:

1. Pôr a pausa no rodapé, como ligação em texto (era a recomendada).
2. Tirar a pausa e não cumprir o critério.
3. **O vídeo tocar uma vez, com ≤ 5 s, e parar sozinho** (escolha do Tomás). Cumpre o critério pela exceção dos 5 s e o cabeçalho fica limpo. Perde o movimento contínuo do original.

Na galeria, o Tomás escolheu **3 fotos lado a lado** em vez de uma foto larga cortada a 16:9.

## O desenho

### 1. Vídeo de 5 s, sem repetição e sem pausa
- **O ficheiro:** passa a ter os primeiros **5,0 s** do vídeo de origem, com a mesma codificação da R-05 (H.264 Main, 1280×720, 700 kbit/s, sem áudio). Pesa **443 015 bytes**; o anterior pesava 752 067.
  - O script do ADR 0032 ganha uma linha: `reader.timeRange = CMTimeRange(start: .zero, duration: CMTime(seconds: 5, preferredTimescale: 600))`.
  - O ficheiro substitui o anterior com outro nome, `fundo-5s.mp4`, para o hash mudar e não ficar em cache o vídeo antigo.
- **A marcação:** o `<video>` perde o `loop`. Quando acaba, o browser mostra o último fotograma e fica parado.
- **Quando carrega:** as regras não mudam. Só depois do `load`, e nunca com `prefers-reduced-motion: reduce` nem com `saveData`.
- **O que sai:**
  - o botão de pausa e os dois textos;
  - a chave `tomazia.fundo.pausado` e o código que a lê e escreve (`lerPausa`, `guardarPausa`);
  - o estado `pausado` do hook;
  - os testes do botão e da pausa.

  O `FundoEmVideo` fica com o `ativo` igual a `podeTocar`.
- **O que fica a valer da R-05:** a regra do `src` depois do `load`, as asserções do primeiro render (sem o `loop`), o `play()` recusado, um só `<video>` entre páginas e o e2e da CSP de produção.
- **A chave antiga** que ficou no browser de quem pausou na R-05 deixa de ser lida e fica esquecida. Não vale a pena código para a apagar.

### 2. Galeria a partir de 1024 px: 3 fotos de cada vez
- **A faixa:** a faixa de deslocamento ocupa a coluna toda (1140 − 32 px de margens) entre as duas setas. Cada foto mede um terço da faixa, menos os espaços entre elas, com o mesmo `aspect-foto`. O `scroll-snap` alinha pelo início de cada foto (`snap-start`).
- **As setas:** cada toque anda uma foto. A posição (`indice`) passa a ser a primeira foto visível.
  - A «anterior» fica desativada em `indice <= 0`.
  - A «seguinte» fica desativada quando a última foto já está à vista, ou seja `indice >= fotos.length - 3`, com o mínimo de 0.
- **O texto da posição** (o mesmo `aria-live="polite"`):
  - com 3 ou mais fotos à vista: «Fotos 1 a 3 de 7.», e depois «Fotos 2 a 4 de 7.»;
  - com 2 fotos: «Fotos 1 a 2 de 2.»;
  - com 1 foto: «Foto 1 de 1.», como hoje.
- **O telemóvel não muda:** uma foto de cada vez, `snap-center`, «Foto N de M.».
- **Como se sabe quantas cabem:** um só `matchMedia("(min-width: 1024px)")`, ouvido para mudanças, dá «3» ou «1». Não há uma segunda medição no DOM.
- **O Visualizador** (tocar numa foto) não muda. Ao fechá-lo, a faixa volta a mostrar a foto que estava aberta, como hoje, agora como primeira visível no computador.
- **O que mais não muda:** o «Enviar uma foto» e os estados de carga, vazio e erro.

### 3. Visita-nos: cartões com a mesma altura
- **A grelha:** o `lg:items-start` passa a `lg:items-stretch`, e os dois cartões ficam com a altura do mais alto.
- **O cartão sozinho:** continua a ocupar as duas colunas (R-05).

## Critérios de aceitação

1. **Testes de componente.**
   - O `<video>` não tem `loop` nem botão de pausa.
   - Não há nenhuma referência a `tomazia.fundo.pausado` no `src/`.
   - As regras de carga da R-05 continuam a passar.
2. **e2e.**
   - **O vídeo:** o vídeo pedido é o de 5 s, toca, e depois de acabar fica `ended === true` e `paused === true`. Para não esperar 5 s, é aceitável encurtar com `currentTime` ou `playbackRate`.
   - **A galeria a 1440×900, com 7 fotos:**
     - 3 fotos visíveis com o mesmo `y` e larguras iguais, ±1 px;
     - a faixa com a largura da coluna menos as setas;
     - «Fotos 1 a 3 de 7.»;
     - depois de «Foto seguinte», «Fotos 2 a 4 de 7.»;
     - no fim, «Fotos 5 a 7 de 7.» com a «seguinte» desativada.
   - **A galeria com 2 fotos a 1440:** «Fotos 1 a 2 de 2.» e as duas setas desativadas.
   - **A galeria a 390×844:** igual a hoje, «Foto 1 de 7.» e uma foto visível.
   - **Visita-nos a 1440:** os dois cartões têm a mesma altura, ±1 px.
3. **Testes e revisão.** O axe do `@ci` fica limpo, o Q-02 fica dentro do orçamento e do teto, e o `/verificar` fica verde.
4. **Capturas** em `docs/ecras/capturas/R-06/`:
   - 1440×900 da inicial com a galeria à vista e com o Visita-nos à vista;
   - 390×844 da inicial.
5. **Documentação.**
   - **ADR 0033:** a pausa trocada pelos 5 s, e a galeria com 3 fotos no computador.
   - **ADR 0032 e 0021:** uma nota no topo de cada um a apontar para o 0033.
   - **Especificação:**
     - a linha do vídeo («pode pausar-se» passa a «toca uma vez, 5 s»);
     - o ponto 6 da galeria («uma foto de cada vez» passa a «uma foto de cada vez no telemóvel; três a partir de 1024 px»).
   - **`docs/TAREFAS.md`:** a entrada R-06.

## Riscos

- **O Safari no iOS** pode não deixar tocar sem interação no modo de poupança de energia. Nesse caso fica o poster, como na R-05.
- **Uma foto ao alto** num terço de 1140 fica com ~350 px de largura no `aspect-foto` atual. É menos do que os 480 de hoje, mas são três ao mesmo tempo.
