"""O envio de uma imagem em `multipart/form-data`: os tetos e a leitura do ficheiro.

Partilhado pelo `POST /fotos` (`app/routers/fotos.py`) e pelo
`PUT /gestao/eventos/{id}/cartaz` (`app/routers/gestao.py`, F4-07, ADR 0028).
Os números são os mesmos nas duas rotas e ficam presos uns aos outros: 8 MiB
no ficheiro, 8 MiB + 64 KiB no corpo, igual ao `LimitRequestBody` do
`deploy/htaccess.exemplo` (`tests/seguranca/test_htaccess_limita_o_corpo_da_api.py`)
e ao teto do `LimiteDoCorpo` no caminho do cartaz.

Este módulo não importa serviço nenhum (os serviços importam-no a ele): as
mensagens chegam por argumento, porque cada rota fala com quem a usa — o
visitante que envia uma foto, o dono que põe um cartaz.

Quem usa isto nunca declara `ficheiro: UploadFile = File(...)` no endpoint:
o FastAPI lia o corpo inteiro antes de qualquer `Depends` (ver o docstring de
`app/routers/fotos.py`). O endpoint recebe o `Request` em bruto, corre
`verificar_content_length` como `Depends` e só depois chama `ler_ficheiro`.
"""

from __future__ import annotations

from fastapi import Request
from starlette.datastructures import UploadFile

from app.erros import MENSAGEM_CORPO_INVALIDO, ErroDaApi

#: `docs/ESPECIFICACAO.md`: "8 MB". A verificação autoritária sobre os bytes
#: do ficheiro — não confundir com o teto do `Content-Length`, que é maior de
#: propósito (o corpo multipart inteiro é maior do que o ficheiro lá dentro).
LIMITE_DE_BYTES_DA_IMAGEM = 8 * 1024 * 1024

#: Margem para o resto do corpo multipart — fronteira, cabeçalhos dos campos,
#: o próprio nome do ficheiro. Dois números de propósito: um teto de
#: exatamente 8 MiB sobre o `Content-Length` rejeitaria um ficheiro de
#: exatamente 8 MiB.
MARGEM_MULTIPART_BYTES = 64 * 1024
LIMITE_CONTENT_LENGTH_DA_IMAGEM = LIMITE_DE_BYTES_DA_IMAGEM + MARGEM_MULTIPART_BYTES

CAMPO_FICHEIRO = "ficheiro"


def verificar_content_length(
    request: Request, *, mensagem_em_falta: str, mensagem_grande_demais: str
) -> None:
    """`411` sem `Content-Length` (ou não numérico); `413` acima do teto.

    Corre antes de alguém começar a interpretar o multipart — e é por isso
    que tem de ser **recusa**, não "deixa passar", quando o cabeçalho falta.
    Medido: o `max_part_size` do Starlette só limita campos de texto
    (`starlette/formparsers.py::MultiPartParser.on_part_data` só compara
    quando `self._current_part.file is None`), nunca a parte que é o
    ficheiro. Sem `Content-Length` (`Transfer-Encoding: chunked`) nada
    limitava o ficheiro antes de estar todo em memória — `+194 MB` de RSS
    com 64 MiB em troços.
    """
    bruto = request.headers.get("content-length")
    if bruto is None:
        raise ErroDaApi(411, "tamanho_do_pedido_em_falta", mensagem_em_falta)
    try:
        tamanho = int(bruto)
    except ValueError as erro:
        raise ErroDaApi(411, "tamanho_do_pedido_em_falta", mensagem_em_falta) from erro
    if tamanho > LIMITE_CONTENT_LENGTH_DA_IMAGEM:
        raise ErroDaApi(413, "ficheiro_grande_demais", mensagem_grande_demais)


async def ler_ficheiro(
    request: Request,
    campo: str = CAMPO_FICHEIRO,
    *,
    mensagem_grande_demais: str,
) -> bytes:
    """Os bytes do campo `campo` do multipart. `422` sem ele; `413` acima de 8 MiB.

    O nome e o `Content-Type` que o cliente declara para o ficheiro são
    ignorados: quem decide se é uma imagem é o Pillow, depois.
    """
    # `async with`: fecha o `SpooledTemporaryFile` do `UploadFile` de forma
    # determinística à saída (sucesso ou exceção).
    async with request.form(
        max_part_size=LIMITE_CONTENT_LENGTH_DA_IMAGEM
    ) as formulario:
        ficheiro = formulario.get(campo)
        # `starlette.datastructures.UploadFile`, não `fastapi.UploadFile`: a
        # segunda é uma subclasse da primeira, e `request.form()` só cria
        # instâncias da base (ver o comentário em `app/routers/fotos.py`).
        if not isinstance(ficheiro, UploadFile):
            raise ErroDaApi(422, "dados_invalidos", MENSAGEM_CORPO_INVALIDO)
        conteudo = await ficheiro.read()

    if len(conteudo) > LIMITE_DE_BYTES_DA_IMAGEM:
        raise ErroDaApi(413, "ficheiro_grande_demais", mensagem_grande_demais)
    return conteudo
