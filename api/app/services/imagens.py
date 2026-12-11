"""O pipeline de imagens: abrir, validar, limitar píxeis, recodificar sem EXIF.

Sem HTTP — `app/routers/fotos.py` traduz as exceções daqui para códigos de
estado. Medido em Pillow 13.0.0 (`docs/TAREFAS.md`, F2-06; não
redescobrir):

- **o `Image.MAX_IMAGE_PIXELS` sozinho não cumpre o S-11.** Com o máximo a
  8000 e uma imagem de 9600 píxeis, o Pillow abre na mesma e só emite um
  `DecompressionBombWarning`, engolido por omissão (o `filterwarnings` é
  item da F3-07). Só **acima do dobro** do máximo é que `Image.open()`
  levanta `DecompressionBombError` sozinho. Por isso há uma comparação
  explícita sobre `im.size`, logo depois de `Image.open()` (que só lê o
  cabeçalho, sem descomprimir) e antes de qualquer `.load()`;
- **o EXIF sobrevive a um `resize()`**: `im.info["exif"]` continua lá
  depois dele. Confiar em `resize()` + `save()` faria a remoção do EXIF
  depender do plugin WebP continuar a ignorar o que lhe passam — e isso
  muda com uma versão nova do Pillow que o Dependabot sobe sozinho. Só
  `Image.frombytes(im.mode, im.size, im.tobytes())`, sobre os píxeis nus,
  esvazia o `info` por completo (e com ele o `xmp`, o `icc_profile` e o
  `comment`, que também vivem lá);
- **deitar fora o EXIF sem aplicar a orientação primeiro deixa a foto
  deitada.** Um telemóvel grava a imagem tal como o sensor a viu e guarda
  a rotação só na etiqueta `Orientation` — o caso **normal**, não a
  exceção. `ImageOps.exif_transpose(imagem)` lê essa etiqueta e roda os
  píxeis antes de o `frombytes` apagar o EXIF; sem isto, o `frombytes`
  livra-se da etiqueta mas nunca da rotação que ela descrevia, e a galeria
  do bar enchia-se de fotos de lado;
- **o `exif_transpose` acrescentado para o ponto anterior quase afundou um
  worker do Passenger.** Medido: um JPEG de 458 KB a declarar 5460×5460
  (29,81 MP, abaixo do limite de 30) levava o processo a **614 MB de RSS**
  num só pedido — `open` 137 MB, `load` 139, `exif_transpose` **251**
  (`+112 MB`, o preço de copiar, porque `in_place=False` devolve sempre um
  `image.copy()`, **mesmo sem etiqueta de orientação nenhuma**), `convert`
  253, `tobytes` 445, `frombytes` 555, `thumbnail` 610. Cinco cópias do
  bitmap inteiro vivas ao mesmo tempo, ~21 bytes de RSS por píxel
  declarado, por um ficheiro de saída de 7 KB. Um só pedido chega para o
  limite de memória da conta matar o worker — o limite de tentativas
  (ADR 0018) não ajuda, porque é **um** pedido, não uma repetição.
  Corrigido invertendo a ordem: `imagem.draft("RGB", (LADO_MAIOR_MAXIMO,
  LADO_MAIOR_MAXIMO))` **antes** do `load()` (só tem efeito em JPEG; deixa
  o libjpeg decodificar já à escala reduzida, em vez de descomprimir o
  tamanho inteiro para o encolher a seguir) e `imagem.thumbnail(...)`
  logo **a seguir** ao `load()`, antes do `exif_transpose`/`convert`/
  `frombytes` — essas três operações passam a correr sobre uma imagem já
  pequena. Medido: **188 MB em vez de 604**, com os bytes de saída
  idênticos aos de antes da correção. **Mas o `draft()` só existe para
  JPEG** — nos outros plugins é uma chamada sem efeito nenhum, documentada
  como tal na própria biblioteca;
- **o `draft()` sozinho não chega — o `load()` continua a descomprimir o
  tamanho inteiro para PNG e para WebP.** Decisão do Tomás, 6 de novembro
  de 2026, depois de medir os três formatos pela função de produção, com a
  mesma imagem de 5460×5460 (29,81 MP, abaixo do limite de 30): JPEG (com
  `draft`) **+25 MB** reais; PNG (sem `draft`) **+72 MB**; WebP (sem
  `draft`, e o descodificador do Pillow materializa a frame **duas
  vezes**) **+269 MB** — um só pedido chega para matar o worker no cPanel.
  Mantém-se o limite de píxeis em 30 MP (é o que cobre quase todas as
  fotos de telemóvel, e o único formato em que fica barato); acrescenta-se
  um **orçamento em bytes**, só para quando o `draft()` não encolheu nada
  — `ORCAMENTO_DE_BYTES_SEM_DRAFT`, logo a seguir ao `draft()` e antes do
  `load()`. Ver o comentário junto à constante para o número escolhido.
  **Isto é o que torna a defesa prendível por comportamento** (o pedido é
  recusado) em vez de por medição de memória, que é precisamente o que
  `tracemalloc` não consegue fazer para os bitmaps do Pillow (são `malloc`
  em C, invisíveis ao alocador do Python — ver o docstring de
  `tests/seguranca/test_pico_de_memoria_de_foto_legitima.py`).

`Image.MAX_IMAGE_PIXELS` fica fixado ao `LIMITE_DE_PIXEIS` à importação
deste módulo — como segunda camada, não a única: quem decide é mesmo a
comparação explícita.

**F4-07 (ADR 0028).** O cartaz do evento passa por este mesmo pipeline,
com o lado maior a 1600 px (`app.services.cartazes.LADO_MAIOR_DO_CARTAZ`).
Por isso `recodificar` ganhou `lado_maior`, só por palavra-chave, que
substitui `LADO_MAIOR_MAXIMO` no `draft()` e no `thumbnail()` e mais nada:
o limite de píxeis e o orçamento sem `draft` são os mesmos para todos. Só
aceita valores entre 1 e `LADO_MAIOR_MAXIMO` — nunca uma imagem maior do
que a das fotos. Sem o argumento, a saída é a de antes, byte a byte
(`tests/fotos/test_recodificar_lado_maior.py`). Um lado menor nunca
aumenta o custo: o `draft()` do JPEG só pode encolher mais (a escala é a
que cabe nos **dois** lados), e o orçamento continua a ser verificado
sobre o tamanho que o `load()` vai mesmo descomprimir.

**F3-12 (ADR 0030).** Cada foto e cada cartaz ganham versões em memória a
480, 640 e 960 px de largura (`gerar_versoes`), para o `srcset` do
frontend. Partem sempre do WebP já recodificado por `recodificar`, nunca
do que o cliente enviou: a entrada é validada de novo (formato WEBP, lados
até `LADO_MAIOR_MAXIMO`, antes do `load()`) e os píxeis são reconstruídos
com `frombytes`, por isso as versões nascem sem EXIF, XMP nem perfil ICC
(S-02). Nunca ampliam: a largura é `min(largura, original)`.
"""

from __future__ import annotations

import io
import re
import warnings

from PIL import Image, ImageOps, UnidentifiedImageError

#: Decisão do Tomás, 5 de novembro de 2026.
LIMITE_DE_PIXEIS = 30_000_000

#: Segunda camada, fixada ao mesmo número: o Pillow só a usa para o seu
#: próprio aviso/erro de "decompression bomb" — quem decide o critério é a
#: comparação explícita sobre `im.size`, mais abaixo.
Image.MAX_IMAGE_PIXELS = LIMITE_DE_PIXEIS

#: `docs/ESPECIFICACAO.md`: "Pillow abre e valida (JPEG, PNG, WebP)". O
#: Pillow abre muito mais do que isto (um GIF abre e diz `format ==
#: "GIF"`); um GIF animado também não sobrevive à recodificação para uma
#: única imagem WebP.
FORMATOS_ACEITES = frozenset({"JPEG", "PNG", "WEBP"})

#: O lado maior da imagem recodificada, em píxeis. O frontend já reduz
#: para 2000 px antes de enviar (`docs/ESPECIFICACAO.md`); isto é a
#: garantia do lado do servidor, para um cliente que não seja o nosso
#: frontend.
LADO_MAIOR_MAXIMO = 2000

QUALIDADE_WEBP = 82

#: Larguras das versões de cada imagem (F3-12, ADR 0030).
LARGURAS_DAS_VERSOES: tuple[int, ...] = (480, 640, 960)

#: Nomes que têm versões: foto (`<hex>.webp`) ou cartaz (`cartaz-<hex>.webp`).
#: Usar sempre com `fullmatch`: o `$` aceita um `\n` final.
PADRAO_NOME_COM_VERSOES = re.compile(r"(?:cartaz-)?[0-9a-f]{32}\.webp")

#: Decisão do Tomás, 6 de novembro de 2026. Só entra em jogo quando o
#: `draft()` não encolheu nada (PNG, WebP sempre; um JPEG pequeno demais
#: para a escala mais agressiva do `draft()` ainda caber acima de
#: `LADO_MAIOR_MAXIMO`) — nesses casos o `load()` a seguir vai
#: descomprimir a imagem **inteira**, ao tamanho declarado, e o custo é
#: `largura × altura × len(imagem.mode)` bytes (3 para RGB, 4 para RGBA,
#: 1 para L/P). Medido, para a mesma imagem de 5460×5460 (29,81 MP): PNG
#: sem este orçamento custava **+72 MB** reais, WebP **+269 MB** — o
#: descodificador WebP do Pillow materializa a frame duas vezes. Trinta
#: milhões de bytes (~28,6 MiB) cobre um RGB de ~10 MP ou um RGBA de
#: ~7,5 MP: bem dentro de "algumas dezenas de MB" mesmo dobrando para o
#: caso do WebP (~57 MB no pior caso recusado, uma fração dos 269 MB
#: medidos sem orçamento nenhum). Não é o mesmo número que
#: `LIMITE_DE_PIXEIS` × 3 (90 MB): esse cobriria o limite de píxeis
#: inteiro em RGB sem recusar nada, que é exatamente o problema que isto
#: existe para fechar.
ORCAMENTO_DE_BYTES_SEM_DRAFT = 30_000_000


class ImagemInvalida(Exception):
    """O Pillow não reconheceu isto como imagem, ou o formato não está na lista branca."""


class ImagemComDemasiadosPixeis(Exception):
    """Acima do limite de píxeis (S-11), ou do orçamento de bytes sem `draft()`.

    Os dois apanhados antes de qualquer descompressão — o segundo é só
    uma estimativa (`largura × altura × len(mode)`), nunca uma medição.
    """


def recodificar(origem: bytes, *, lado_maior: int = LADO_MAIOR_MAXIMO) -> bytes:
    """Abre, valida e devolve um WebP novo, sem metadados, pronto a guardar.

    **Nunca copia um byte de `origem`**: a imagem que sai nasce de
    `Image.frombytes`, sobre os píxeis nus, nunca de uma gravação por cima
    do ficheiro aberto — é isso que mata um `<?php ... ?>` colado depois
    do fim de um JPEG válido (S-02): o que viaja é a matriz de píxeis, e o
    PHP nunca é píxel nenhum.

    Levanta `ImagemInvalida` (formato não reconhecido, fora da lista
    branca, ou dados truncados/corrompidos) e `ImagemComDemasiadosPixeis`
    (acima de `LIMITE_DE_PIXEIS`). Nunca escreve nada em disco.

    `lado_maior`: o lado maior da saída, entre 1 e `LADO_MAIOR_MAXIMO`
    (`ValueError` fora disso: quem chama é código nosso, não um pedido).
    Nunca aumenta uma imagem mais pequena.
    """
    if not 0 < lado_maior <= LADO_MAIOR_MAXIMO:
        raise ValueError(
            f"lado_maior tem de estar entre 1 e {LADO_MAIOR_MAXIMO}: {lado_maior}"
        )
    try:
        # Quem decide o limite é a comparação explícita sobre `im.size`
        # (docstring do módulo), não o aviso do Pillow entre o limite e o
        # dobro. Sem isto, o resultado dependia do filtro de avisos de quem
        # chama: engolido em produção, exceção nos testes com "error".
        with warnings.catch_warnings():
            warnings.simplefilter("ignore", Image.DecompressionBombWarning)
            imagem = Image.open(io.BytesIO(origem))
    except UnidentifiedImageError as erro:
        raise ImagemInvalida("o Pillow não reconhece isto como uma imagem") from erro
    except Image.DecompressionBombError as erro:
        # O próprio guarda do Pillow (acima do dobro do limite) já apanha
        # isto dentro de `Image.open()`, antes de a imagem sequer existir
        # como objeto — a comparação explícita abaixo só é precisa para a
        # zona entre o limite e o dobro, onde o Pillow apenas avisa.
        raise ImagemComDemasiadosPixeis(str(erro)) from erro
    except OSError as erro:
        # Medido: um WebP cortado a meio (50%, 80%, 95% do ficheiro) não
        # levanta `UnidentifiedImageError` — levanta `OSError: could not
        # create decoder object`, direto de `Image.open()`, antes mesmo de
        # chegar ao `load()` que já tinha o seu próprio `except OSError`
        # mais abaixo. Sem isto, a exceção subia por `app/services/fotos.py`
        # e por `app/routers/fotos.py` sem ninguém a apanhar: 500 em
        # inglês, fora do envelope, numa rota pública.
        raise ImagemInvalida("a imagem está truncada ou corrompida") from erro

    if imagem.format not in FORMATOS_ACEITES:
        raise ImagemInvalida(f"formato não aceite: {imagem.format!r}")

    largura, altura = imagem.size
    if largura * altura > LIMITE_DE_PIXEIS:
        raise ImagemComDemasiadosPixeis(
            f"{largura}x{altura} = {largura * altura} píxeis acima do limite "
            f"de {LIMITE_DE_PIXEIS}"
        )

    # `draft()` **antes** do `load()`: só tem efeito em JPEG (é um no-op
    # nos outros formatos — PNG e WebP não o implementam, ver o docstring
    # do módulo), e é o que permite ao libjpeg descomprimir já à escala
    # reduzida — em vez de descomprimir o tamanho declarado inteiro para o
    # encolher a seguir. Medido: é esta linha, mais o `thumbnail()` logo a
    # seguir ao `load()`, que tira o pico de 614 MB (um JPEG de 458 KB a
    # declarar 29,81 MP, abaixo do limite de 30) para 188 MB — ver o
    # docstring do módulo. O argumento `"RGB"` é o modo pedido; o
    # resultado real pode diferir e é o `convert("RGB")`, mais abaixo, que
    # o garante de qualquer forma.
    tamanho_antes_do_draft = imagem.size
    imagem.draft("RGB", (lado_maior, lado_maior))

    if imagem.size == tamanho_antes_do_draft:
        # O `draft()` não encolheu nada: ou o formato não o suporta (PNG,
        # WebP — sempre), ou a imagem já estava abaixo da escala mínima
        # que o `draft()` do JPEG aplica (potências de 1/2). Nos dois
        # casos, o `load()` a seguir vai descomprimir o tamanho **inteiro**
        # — é aqui, antes dele, que se estima o custo e se recusa se
        # ultrapassar o orçamento (ver `ORCAMENTO_DE_BYTES_SEM_DRAFT`).
        largura_sem_draft, altura_sem_draft = imagem.size
        custo_em_bytes = largura_sem_draft * altura_sem_draft * len(imagem.mode)
        if custo_em_bytes > ORCAMENTO_DE_BYTES_SEM_DRAFT:
            raise ImagemComDemasiadosPixeis(
                f"{largura_sem_draft}x{altura_sem_draft} em modo "
                f"{imagem.mode!r} custaria {custo_em_bytes} bytes a "
                f"descomprimir sem `draft()`, acima do orçamento de "
                f"{ORCAMENTO_DE_BYTES_SEM_DRAFT} bytes"
            )

    try:
        # Descomprime. `ImageFile.LOAD_TRUNCATED_IMAGES` fica no valor por
        # omissão do Pillow (`False`): falha fechada perante dados
        # cortados a meio, em vez de servir uma imagem incompleta.
        imagem.load()
    except OSError as erro:
        raise ImagemInvalida("a imagem está truncada ou corrompida") from erro

    # Reduz **antes** de qualquer cópia: `exif_transpose`, `convert` e
    # `frombytes`, a seguir, criam cada um um bitmap novo do tamanho da
    # imagem em que correm. Com o `draft()` acima, isto já não é o
    # tamanho declarado original — mas reduzir de novo aqui apanha os
    # formatos sem `draft` (PNG, WebP) e qualquer JPEG em que o `draft`
    # tenha ficado acima de `lado_maior` (ele escolhe só potências
    # de 1/2, 1/4, 1/8...).
    imagem.thumbnail((lado_maior, lado_maior))

    # Aplica a rotação da etiqueta EXIF `Orientation` aos píxeis **antes**
    # de o `frombytes`, mais abaixo, apagar essa etiqueta para sempre — o
    # caso normal de uma foto de telemóvel, não a exceção. Nome novo
    # (`endireitada`, não `imagem`): o mypy tinha `imagem` como
    # `ImageFile`, estreito demais para o que `exif_transpose` devolve.
    endireitada = ImageOps.exif_transpose(imagem)
    # `None` só é possível com `in_place=True` (não é o que usamos acima):
    # com o omisso `in_place=False`, a função devolve sempre uma imagem,
    # cópia ou transposta — mesmo sem etiqueta de orientação nenhuma, o
    # que é o motivo de ser cara e de ter de correr sobre a imagem já
    # pequena, não sobre o tamanho declarado original.
    assert endireitada is not None

    # `convert("RGB")` antes do `frombytes`: uma imagem `P` (paleta, comum
    # em PNG) só faz sentido lida através da sua paleta — tirar os bytes
    # nus do modo `P` sem converter primeiro trocava as cores por índices
    # de paleta perdidos. A conversão corre sobre `imagem` (que ainda tem
    # metadados); é o `frombytes` a seguir que os descarta.
    convertida = endireitada.convert("RGB")
    sem_metadados = Image.frombytes(
        convertida.mode, convertida.size, convertida.tobytes()
    )

    buffer = io.BytesIO()
    sem_metadados.save(buffer, format="WEBP", quality=QUALIDADE_WEBP)
    return buffer.getvalue()


def nomes_das_versoes(nome: str) -> dict[int, str]:
    """Largura -> nome do ficheiro da versão; `{}` se o nome não tiver versões.

    `fullmatch`, nunca `match` com `$`: o `$` deixava passar um `\n` final.
    """
    if PADRAO_NOME_COM_VERSOES.fullmatch(nome) is None:
        return {}
    base = nome.removesuffix(".webp")
    return {largura: f"{base}-{largura}.webp" for largura in LARGURAS_DAS_VERSOES}


def gerar_versoes(webp: bytes) -> dict[int, bytes]:
    """Largura -> WebP reduzido, a partir de um WebP já recodificado.

    Levanta `ImagemInvalida` se a entrada não for WEBP, se algum lado
    passar de `LADO_MAIOR_MAXIMO` (verificado antes do `load()`) ou se
    estiver truncada. Nunca amplia nem escreve em disco; os píxeis nus
    (`frombytes`) deixam as versões sem metadados.
    """
    try:
        with warnings.catch_warnings():
            warnings.simplefilter("ignore", Image.DecompressionBombWarning)
            imagem = Image.open(io.BytesIO(webp))
        if imagem.format != "WEBP":
            raise ImagemInvalida(f"formato não aceite: {imagem.format!r}")
        largura, altura = imagem.size
        if max(largura, altura) > LADO_MAIOR_MAXIMO:
            raise ImagemInvalida(
                f"{largura}x{altura} acima do lado máximo de {LADO_MAIOR_MAXIMO}"
            )
        imagem.load()
        rgb = imagem.convert("RGB")
    except (UnidentifiedImageError, Image.DecompressionBombError) as erro:
        raise ImagemInvalida("o Pillow não reconhece isto como WebP") from erro
    except OSError as erro:
        raise ImagemInvalida("a imagem está truncada ou corrompida") from erro

    versoes: dict[int, bytes] = {}
    for alvo in LARGURAS_DAS_VERSOES:
        nova_largura = min(alvo, largura)
        nova_altura = max(1, round(altura * nova_largura / largura))
        reduzida = rgb.resize((nova_largura, nova_altura), Image.Resampling.LANCZOS)
        sem_metadados = Image.frombytes(
            reduzida.mode, reduzida.size, reduzida.tobytes()
        )
        buffer = io.BytesIO()
        sem_metadados.save(buffer, format="WEBP", quality=QUALIDADE_WEBP)
        versoes[alvo] = buffer.getvalue()
    return versoes
