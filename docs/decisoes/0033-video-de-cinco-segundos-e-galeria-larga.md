# 0033. Vídeo de cinco segundos sem pausa, galeria de três fotos no computador e Visita-nos alinhado

- Data: 2026-12-14
- Estado: aceite (Tomás, 2026-12-14)
- Quem decidiu o quê: são do Tomás as três escolhas, depois de ver a R-05 na stack local: o vídeo que toca uma vez e pára (em vez da pausa), as três fotos lado a lado na galeria (em vez de uma foto larga cortada) e os cartões do Visita-nos com a mesma altura.
- Altera: o **0032**, na parte «Pausar o fundo (WCAG 2.2.2)» e no vídeo (ficheiro e `loop`); o **0021**, na parte «uma foto de cada vez», só a partir de 1024 px. O resto de ambos continua a valer.
- Desenho: `docs/superpowers/specs/2026-12-14-R-06-video-curto-e-galeria-larga-design.md`

## Contexto

As palavras do Tomás ao ver a R-05:

- o botão de pausa ao lado do WiFi «fica feio»;
- a galeria devia esticar ao longo da página no computador, em vez de uma foto de 480 px ao centro;
- o cartão «Morada e contactos» fica mais pequeno do que o do «Horário».

A WCAG 2.2.2 (nível A) pede uma forma de parar o movimento que começa sozinho, dura mais de cinco segundos e aparece ao lado de outro conteúdo. Foi por isso que a R-05 pôs o botão.

## Decisão

### O vídeo

- **Ficheiro:** `frontend/src/assets/fundo/fundo-5s.mp4`, **443 015 bytes** (o `fundo-720.mp4` tinha 752 067 e sai). São os **primeiros 5,0 s** do vídeo de origem, com a mesma codificação da R-05 (H.264 Main, 1280×720, 700 kbit/s, keyframe a cada 50 fotogramas, `faststart`, sem áudio). O nome mudou para o hash mudar e não ficar em cache o vídeo antigo.
- **Comando.** O script Swift é o do ADR 0032, com **uma linha a mais**, a seguir ao `reader.add(out)` (ou antes do `startReading`), que corta aos 5 s:

  ```swift
  reader.timeRange = CMTimeRange(start: .zero, duration: CMTime(seconds: 5, preferredTimescale: 600))
  ```

  Corre-se como antes: `swift comprimir.swift entrada.mp4 saida.mp4 1280 720 700000`.
- **Marcação:** o `<video>` perde o `loop`. Quando acaba, o browser deixa o último fotograma e fica parado. As regras de carga da R-05 não mudam: o `src` só entra depois do `load`, e nunca com `prefers-reduced-motion: reduce` nem com poupança de dados.
- **Sai:** o botão de pausa e os seus dois textos, a chave `tomazia.fundo.pausado`, o estado `pausado` do hook e os testes da pausa. Uma chave `tomazia.fundo.pausado=1` que tenha ficado no browser de quem pausou na R-05 **é ignorada** (há um teste) e o vídeo toca; não se escreveu código para a apagar.
- **WCAG 2.2.2:** cumpre-se pela **exceção dos cinco segundos**. O critério só obriga a controlo se o movimento durar mais de 5 s; este dura exatamente 5,0 s e não repete. Cabeçalho outra vez só com o logótipo e o «WiFi».

### A galeria a partir de 1024 px

- **Três fotos à vista**, cada uma com um terço da faixa menos os espaços (`lg:basis-[calc((100%-2*var(--espaco-2))/3)]`, `lg:snap-start`), entre as duas setas. O telemóvel não muda: uma foto, `snap-center`, «Foto N de M.».
- **As setas** andam uma foto. O `indice` é a primeira foto visível e fica sempre entre 0 e `fotos.length - fotosVisiveis` (nunca maior, mesmo se a janela mudar de 1440 para 390 e voltar). A «seguinte» desativa-se quando a última foto já está à vista.
- **Texto** (o mesmo `aria-live="polite"`): «Fotos A a B de N.» com duas ou mais à vista e «Foto I de N.» com uma. Com 1 ou 2 fotos no computador: sem espaços estranhos e as duas setas desativadas. As fotos ficam centradas entre as setas (`lg:justify-center` só quando há menos fotos do que as três à vista; com mais, centrar tornaria as primeiras inalcançáveis).
- **Quantas cabem:** um só `matchMedia("(min-width: 1024px)")` com um ouvinte de mudança.
- **Teclado:** as setas do teclado passam o foco por todas as fotos e só empurram a janela quando o foco sai dela.
- **Esqueleto:** três quadrados a partir de 1024 px, para a página não saltar quando as fotos chegam.
- **`sizes`:** `(min-width: 1140px) 310px, (min-width: 1024px) calc((100vw - 213px) / 3), …`, a partir das larguras medidas.
- O Visualizador, o «Enviar uma foto» e os estados de carga, vazio e erro não mudam.

### O Visita-nos

A grelha passa de `lg:items-start` a `lg:items-stretch`: os dois cartões ficam com a altura do mais alto. Um cartão sozinho continua a ocupar as duas colunas.

## Medições

### Q-02 (JavaScript)

Pacote de entrada, com a conta do `orcamento-q02.test.ts` (`gzipSync` do `.js` de entrada): **91 274 bytes** no branch, contra **91 150** no fim da R-05 (mais 124). O `.js` sem compressão passa de 296 880 a 297 234 bytes (mais 354): sai o botão de pausa e o que o apoiava, entra a galeria de três fotos. O `.mp4` não entra na conta e desce de 752,06 kB a 443,02 kB no build. `npm run size`: **91,08 kB**, dentro dos 100 kB do critério. O teto de vigilância (92 000) **não muda**: ficam 726 bytes de folga.

### Q-01

Não se voltou a medir. O LCP é o cartaz do primeiro evento, e o vídeo (agora mais leve em 309 KB) só entra depois do `load`; ver o ADR 0032.

## Consequências

- Muda a especificação, no mesmo PR (a linha do fundo e o ponto 6 da galeria). O 0032 e o 0021 ganham uma nota no topo a apontar para este.
- A página descarrega menos vídeo (443 KB em vez de 752 KB) e deixa de guardar nada no `localStorage`.
- O fundo perde o movimento contínuo do site antigo: mexe 5 s e fica no último fotograma. É o preço de não ter botão.
- Se o `autoplay` for recusado (poupança de energia do iOS), fica o poster, como na R-05.
- O poster, `public/fundo/fundo-720.webp`, é um fotograma do início do vídeo e mantém-se inalterado: o vídeo parte dele sem salto.
- Uma foto ao alto num terço de 1140 px fica com cerca de 310 px de largura, menos do que os 480 de antes, mas são três ao mesmo tempo.
- As capturas da R-05 em `docs/ecras/capturas/R-05/` ainda mostram o botão de pausa: ficam como registo histórico da R-05. As desta tarefa estão em `docs/ecras/capturas/R-06/`.
- Depois do deploy, no servidor, nada de novo: o `.htaccess` e a CSP não mudam.

## Alternativas consideradas

### A pausa (a WCAG 2.2.2)

1. **Pôr a pausa no rodapé, como ligação em texto.** Cumpre o critério e limpa o cabeçalho, mas mantém um controlo que quase ninguém usa. Era a recomendada.
2. **Tirar a pausa e não cumprir o critério.** Posta de parte: é um critério de nível A.
3. **O vídeo tocar uma vez, com 5 s ou menos, e parar sozinho (escolhida pelo Tomás).** Cumpre o critério pela exceção dos 5 s e deixa o cabeçalho limpo. Perde o movimento contínuo.

### A galeria no computador

1. **Três fotos lado a lado (escolhida pelo Tomás).** Aproveita a largura e mostra mais fotos de uma vez.
2. **Uma foto larga, cortada a 16:9.** Aproveitava a largura, mas cortava as fotos (muitas são ao alto) e continuava a mostrar uma só.
