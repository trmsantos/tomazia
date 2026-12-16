# 0032. Fundo em vídeo e página larga no computador

> **Nota (R-06, 2026-12-14):** o **ADR 0033** altera isto. O vídeo passou a ter 5 s e a tocar uma vez (`fundo-5s.mp4`, 443 015 bytes, sem `loop`), e o botão de pausa e a secção «Pausar o fundo» deixaram de existir (WCAG 2.2.2 pela exceção dos 5 s). O Visita-nos alinhou a altura dos cartões. O resto continua a valer.

- Data: 2026-12-14
- Estado: aceite (Tomás, 2026-12-14)
- Quem decidiu o quê: são do Tomás o vídeo como fundo das páginas públicas, o véu bordô, a coluna de 1140 px e o botão de pausa (pedidos e aprovados entre 2026-12-11 e 2026-12-14, depois de ver o protótipo a 390 e a 1440 px). O Q-01, a cor de erro sobre o vídeo, o ponto de carga do vídeo e o poster por caminho são do frontend. Os revisores de ui-ux, de segurança e de código aprovaram o branch (com os pontos corrigidos na última ronda); o resultado do Q-01 (+195 ms, bimodal) é uma decisão do controlador que o Tomás tem de confirmar no PR.
- Substitui: o **0020** («Abertura com o logótipo e uma fotografia do bar, sem vídeo»), na parte «o vídeo continua fora». O resto do 0020 (a abertura com o logótipo e a fotografia) continua a valer.
- Desenho: `docs/superpowers/specs/2026-12-14-R-05-fundo-video-e-largura-design.md`

## Contexto

O Tomás quer que o site tenha o ar de café do bardatomazia.pt original e mantenha o que gosta do redesign B: as cores, as fontes e a forma dos cartões. Faltavam duas coisas do original:

1. **O fundo.** O original tem o vídeo de um barman a servir um cocktail em ecrã inteiro, fixo, por baixo de um véu bordô. O site novo tinha um creme liso.
2. **A largura no computador.** A 1440 px o conteúdo era uma coluna de 640 px, «muito estilo telemóvel» (palavras do Tomás). No original ocupa uma caixa de até 1140 px, com eventos e menu em grelha.

O 0020 pôs o vídeo de fora por três razões: pesava 4 947 500 bytes e rebentava o Q-01, a CSP de produção bloqueava-o, e não era o bar. O Tomás já tinha visto isso e quer o vídeo na mesma. As duas primeiras razões resolvem-se (ver abaixo); a terceira fica: **não é o Tomazia**, e o ficheiro pode ser trocado por um filmado no bar quando houver.

## Decisão

### O vídeo

- **Fonte:** `fundo.mp4` do site antigo (8,56 s; 1920×1080; 4 947 500 bytes).
- **Ficheiro servido:** `frontend/src/assets/fundo/fundo-720.mp4`, **752 067 bytes**: H.264 Main, 1280×720, 700 000 bit/s, keyframe a cada 50 fotogramas, `faststart`, **sem faixa de áudio**. É importado, por isso sai do build em `/assets/` com hash e ganha o `immutable` do `.htaccess`.
- **Comando.** Feito num Mac com um script Swift do AVFoundation (não é preciso instalar o `ffmpeg`). O script não entra no repositório, porque é uma conversão de uma só vez. Fica aqui, para se repetir com um vídeo novo. Corre-se com `swift comprimir.swift entrada.mp4 saida.mp4 1280 720 700000`:

```swift
import AVFoundation
let a = CommandLine.arguments
let (src, dst, w, h, br) = (URL(fileURLWithPath: a[1]), URL(fileURLWithPath: a[2]), Int(a[3])!, Int(a[4])!, Int(a[5])!)
try? FileManager.default.removeItem(at: dst)
let asset = AVURLAsset(url: src)
let track = asset.tracks(withMediaType: .video)[0]
let reader = try! AVAssetReader(asset: asset)
let out = AVAssetReaderTrackOutput(track: track, outputSettings: [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_420YpCbCr8BiPlanarVideoRange])
reader.add(out)
let writer = try! AVAssetWriter(outputURL: dst, fileType: .mp4)
writer.shouldOptimizeForNetworkUse = true
let inp = AVAssetWriterInput(mediaType: .video, outputSettings: [
  AVVideoCodecKey: AVVideoCodecType.h264, AVVideoWidthKey: w, AVVideoHeightKey: h,
  AVVideoScalingModeKey: AVVideoScalingModeResizeAspectFill,
  AVVideoCompressionPropertiesKey: [AVVideoAverageBitRateKey: br, AVVideoProfileLevelKey: AVVideoProfileLevelH264MainAutoLevel, AVVideoMaxKeyFrameIntervalKey: 50]])
inp.expectsMediaDataInRealTime = false
writer.add(inp)
reader.startReading(); writer.startWriting(); writer.startSession(atSourceTime: .zero)
let q = DispatchQueue(label: "c"); let g = DispatchGroup(); g.enter()
inp.requestMediaDataWhenReady(on: q) {
  while inp.isReadyForMoreMediaData {
    if let s = out.copyNextSampleBuffer() { inp.append(s) } else { inp.markAsFinished(); writer.finishWriting { g.leave() }; return }
  }
}
g.wait()
print(writer.status == .completed ? "ok" : "erro \(String(describing: writer.error))", CMTimeGetSeconds(asset.duration))
```

- **Poster:** `frontend/public/fundo/fundo-720.webp`, 1200×675, **25 982 bytes**, um fotograma do vídeo. Vive em `public/` e é referido por caminho, não importado: uma regra do projeto proíbe imagens pelo Vite (Q-02). Por isso **não** sai em `/assets/` e não leva `immutable`: o `.htaccess` manda-o revalidar. São 26 KB.
- **Marcação:** um só `<video>` com `muted`, `loop`, `playsInline`, `preload="none"`, `aria-hidden="true"` e `poster`, **sem `src` nem `autoplay` no primeiro render**. O `src` só entra depois do `load` da janela e só se: não houver `prefers-reduced-motion: reduce`, não houver `navigator.connection.saveData`, e a pessoa não tiver pausado. Se o `play()` for recusado (poupança de energia do iOS), fica o poster, sem erro. O React monta depois do `load` numa página em cache; quem já viu `document.readyState === "complete"` começa logo.
- **CSP:** `deploy/htaccess.exemplo` ganha `media-src 'self'` e mais nada muda. O `default-src 'none'` bloqueava o `<video>` sem ela. O teste `e2e/csp-producao.spec.ts` serve o pacote construído com a CSP lida do `htaccess.exemplo`, espera o `load`, e exige que o `<video>` ganhe um `src` em `/assets/*.mp4` e chegue a `readyState >= 2`, sem nenhuma mensagem de CSP na consola. Com `media-src 'none'` no lugar dela, o mesmo teste falha (`readyState` 0): o controlo positivo da regra 10.

### O véu e as superfícies

- Véu: `--cor-bordo-tomazia` (`#5d1f3a`) a **85 %**, por cima do vídeo. Fundo de recurso do `<body>` público: bordô noite.
- **Porquê 85 % e não os 80 % do original.** No pior caso, um fotograma branco, o véu a 80 % deixa o texto suave (`--cor-creme-sombra`, `#d9c3ae`) a **4,01:1**, abaixo dos 4,5. A 85 % fica a **4,67:1**, e o creme a 6,48:1. A conta faz-se sobre branco, não sobre os fotogramas deste vídeo, e por isso continua certa se o vídeo mudar. `fundo-contraste.test.ts` prova-o a partir dos tokens.
- Cabeçalho e barra das categorias do menu: bordô noite a **92 %**, **sem `backdrop-filter`** (o «desfoque de vidro» continua de fora da especificação), fio creme-sombra. O cartão de cima leva um contorno de 1 px creme-sombra, para não se confundir com o véu.
- A «ação» do cabeçalho e da barra (o «WiFi», o chip ativo) usa o creme-papel, e não o dourado: um só dourado por ecrã, e esse é o «Ver o menu».
- **Cor de erro.** O vermelho de erro das folhas escuras (`--cor-erro`) dava 2,69:1 sobre o véu. O invólucro público põe `--cor-erro` a `color-mix(in srgb, var(--cor-erro-escuro) 35%, var(--cor-creme-papel))`, que dá **4,82:1** no pior caso. Só o público: a gestão não tem vídeo.
- Folhas (WiFi, Enviar uma foto) e Visualizador: sem mudança.

### Pausar o fundo (WCAG 2.2.2)

Um vídeo que mexe mais de cinco segundos e começa sozinho tem de se poder parar (2.2.2, nível A). O cabeçalho ganha um botão só com ícone, antes do «WiFi»: 44×44, contornado, sem dourado, sem `aria-pressed` (o nome muda, decisão da revisão de ui-ux) e com o nome «Pausar o vídeo de fundo» ou «Retomar o vídeo de fundo». A escolha fica no `localStorage` (`tomazia.fundo.pausado`, valor `"1"`; toda a leitura e escrita dentro de `try/catch`: se falhar, vale só para a visita). Pausado, o vídeo nem descarrega e fica o poster. Com movimento reduzido ou poupança de dados não há nada a pausar, e o botão não aparece.

### A coluna de 1140 px

- `--coluna-publica` é `640px` e passa a `1140px` dentro de `@media (min-width: 1024px)`. A regra está no invólucro público (`.sobre-o-video`): **a gestão fica a 640**, como o desenho pede. Cabeçalho, chips, cartões e rodapé alargam juntos.
- Eventos e produtos do menu em 3 colunas, alinhados ao topo; Visita-nos em 2. A ordem no DOM não muda. O «Ver o menu» deixa de ocupar a largura toda. A galeria continua uma foto de cada vez (ADR 0021).
- Os tamanhos entre 640 e 1023 px continuam com a coluna de 640: o projeto só tem o ponto de quebra de 1024.

## Medições

### Q-02 (JavaScript)

O pacote de entrada, com a conta do `orcamento-q02.test.ts`: **90 340 bytes** na `main` (`ae79344`) e **91 150 bytes** no branch, mais 810. O `.js` maior cresce 2 654 bytes sem compressão (294 226 para 296 880), que é o código novo (o `FundoEmVideo`, o botão, as classes, os testes não contam). O `.mp4` não entra: um `import` de um `.mp4` devolve só o URL, e o `.mp4` aparece à parte no build (`assets/fundo-720-*.mp4`, 752,06 kB). `npm run size` dá 90,94 kB, dentro dos 100 kB do critério. O teto de vigilância sobe de 91 000 para **92 000** (91 150 > 91 000), pela regra de o teto subir quando um PR o passa, e o orçamento de 100 kB não muda.

### Q-01 (LCP, Lighthouse local)

Mesma máquina e mesma sessão, backend semeado à parte na porta 8071, `npm run lighthouse` (3 corridas por invocação), a `main` num worktree temporário e o branch, alternados. O LCP é o mesmo elemento dos dois lados: o **cartaz do primeiro evento** (`<img fetchpriority="high">`), nunca o poster do vídeo. O FCP é igual (~757 ms nos dois).

| | invocações (mediana de cada uma, ms) | 15 corridas, mediana (ms) |
|---|---|---|
| `main` | 3534, 5037, 5035, 3536, 5038 | **4917** |
| branch | 5070, 3601, 5264, 5260, 4067 | **5112** |

- A distribuição é bimodal, como já se tinha visto na F3-12 (ADR 0030): umas corridas dão ~3,5 s, outras ~5,0 s. Em cada lado há 5 corridas em 15 abaixo de 4 s. A diferença das medianas (195 ms) é muito menor do que a diferença entre os dois modos (1,5 s), e depende de quantas corridas calham em cada um.
- O critério do desenho («a mediana do branch não fica acima da da `main`») **não se cumpre à letra**: está 195 ms acima. Aplicou-se a mitigação prevista, o `poster` posto por um efeito depois do primeiro desenho (o `<video>` não aceita `fetchpriority`). Em seis corridas deu 4166, 5262, 5118, 5101, 5265 e 5272 (mediana 5190): sem diferença, porque o poster nunca foi o elemento do LCP e são 26 KB. **A mitigação foi desfeita**, para não deixar código sem efeito.
- O LCP continua acima dos 2500 ms dos dois lados, e o assert fica em `warn`, como no ADR 0030. A R-05 não muda isso, nem para melhor nem, dentro do ruído, para pior. O número que o Tomás deve ler é este: o vídeo não altera o elemento do LCP nem o FCP, e a diferença medida está dentro da variação entre corridas.

## Depois do deploy (manual)

- **O `.htaccess` do servidor muda-se à mão, antes do merge**, para ter `media-src 'self'` na CSP (o `deploy` não o reescreve; foi assim na P-05). Sem isso o vídeo é bloqueado e fica só o poster.
- `curl -I -H "Range: bytes=0-1" <url do .mp4>` tem de responder **`206`** com `Content-Type: video/mp4`. O Safari do iOS não toca um vídeo que não aceite pedidos por partes. O Apache faz as duas coisas por omissão com ficheiros estáticos, mas não se testa localmente.
- Abrir o site num iPhone e ver o vídeo a mexer, e o botão de pausa a pará-lo.

## Origem do vídeo

O ficheiro é o mesmo do site antigo, cujo nome (`3772392-hd_1920_1080_25fps.mp4`) segue o padrão do Pexels; se for de lá, a licença do Pexels permite este uso — a confirmar pelo Tomás. **A origem está a confirmar pelo Tomás antes do merge.** Se não se confirmar, troca-se o ficheiro com o comando acima e nada mais muda.

## Consequências

- Muda a especificação, no mesmo PR (linhas «Coluna pública», «Movimento» e o ponto 3 dos ecrãs públicos). O «desfoque de vidro» continua na lista do que fica de fora.
- O 0020 passa a «substituído pelo 0032».
- O pacote público cresce 810 bytes comprimidos, e o teto de vigilância do Q-02 sobe para 92 000.
- O site passa a descarregar 752 KB de vídeo a quem não tem movimento reduzido nem poupança de dados, depois do `load`. Quem pausou, não descarrega.
- A cor de erro do público é diferente da da gestão.
- Há um botão novo na ordem de tabulação, entre o logótipo e o «WiFi».

## Alternativas consideradas

1. **Vídeo leve do original, carregado depois da página (escolhida).** Tem o movimento do original e não mexe na abertura.
2. **Fotografia fixa com véu.** A mais leve, e não mexe na CSP, mas perde o movimento, que é o que o Tomás reconhece como «estilo café».
3. **O vídeo original tal como está (4,9 MB).** Rebenta o Q-01 e gasta dados.
4. **Alargar só alguns blocos.** Posta de parte: cabeçalho, chips e cartões têm de alinhar na mesma coluna.
5. **Véu a 80 %, como o original.** O texto suave fica a 4,01:1.
6. **Um `backdrop-filter` no cabeçalho, como no protótipo.** Fica de fora da especificação, e o cabeçalho a 92 % chega.
