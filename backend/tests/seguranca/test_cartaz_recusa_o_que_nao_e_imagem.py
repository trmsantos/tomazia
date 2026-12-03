"""S-01 no cartaz: o que não é imagem é `400 imagem_invalida`, e nada muda (F4-07).

O «Feito quando» da F4-07: um `.php` declarado `image/jpeg`, um GIF (fora da
lista branca), texto, um ficheiro vazio e um WebP truncado são recusados. Nada
muda em três sítios, afirmados juntos:

- a lista de `MEDIA_DIR`, **incluindo os escondidos** (`.tmp-*`): uma escrita
  atómica a meio deixava um temporário;
- `eventos.imagem` do evento;
- as tabelas da gestão (`fotografia`).

O evento já tem um cartaz antes do envio recusado, para provar também que a
recusa não apaga o que lá estava.
"""

from __future__ import annotations

import io
from typing import TYPE_CHECKING

import pytest
from PIL import Image

from tests import apoio_cartaz as ac
from tests import apoio_fotos
from tests.apoio_gestao import ID_EVT_PUBLICADO, exigir_erro, fotografia

if TYPE_CHECKING:
    from fastapi.testclient import TestClient
    from sqlalchemy import Engine


def _webp_truncado() -> bytes:
    buffer = io.BytesIO()
    Image.new("RGB", (200, 200), (10, 20, 30)).save(buffer, format="WEBP")
    completo = buffer.getvalue()
    return completo[: len(completo) // 2]


CASOS = [
    pytest.param(apoio_fotos.CARGA_PHP, "shell.php", "image/jpeg", id="php-como-jpeg"),
    pytest.param(apoio_fotos.gif_valido(), "cartaz.gif", "image/gif", id="gif"),
    pytest.param(
        "Noite de fados, sexta às 22h.\n".encode() * 20,
        "cartaz.txt",
        "text/plain",
        id="texto",
    ),
    pytest.param(b"", "vazio.jpg", "image/jpeg", id="vazio"),
    pytest.param(_webp_truncado(), "cortado.webp", "image/webp", id="webp-truncado"),
    pytest.param(
        apoio_fotos.jpeg_truncado(), "cortado.jpg", "image/jpeg", id="jpeg-truncado"
    ),
]


@pytest.mark.parametrize(("conteudo", "nome", "tipo"), CASOS)
def test_sem_cartaz_antes_e_400_e_nada_muda(
    gestao: TestClient, motor: Engine, conteudo: bytes, nome: str, tipo: str
) -> None:
    """O evento tem o nome importado do cenário; o ficheiro existe em `media/`."""
    ac.semear_ficheiro_em_media("cartaz.webp")
    antes_disco = ac.listar_media()
    antes_bd = fotografia(motor)
    assert antes_disco == ["cartaz.webp"]

    resposta = ac.enviar_cartaz(
        gestao, ID_EVT_PUBLICADO, conteudo, nome_ficheiro=nome, tipo_mime=tipo
    )

    corpo = exigir_erro(resposta, 400, "imagem_invalida")
    assert corpo["mensagem"] == ac.MENSAGEM_CARTAZ_INVALIDO
    assert ac.listar_media() == antes_disco
    assert ac.imagem_na_bd(motor, ID_EVT_PUBLICADO) == "cartaz.webp"
    assert fotografia(motor) == antes_bd


@pytest.mark.parametrize(("conteudo", "nome", "tipo"), CASOS)
def test_com_cartaz_da_app_antes_e_400_e_o_cartaz_fica(
    gestao: TestClient, motor: Engine, conteudo: bytes, nome: str, tipo: str
) -> None:
    primeiro = ac.enviar_cartaz(gestao, ID_EVT_PUBLICADO, ac.png_do_cartaz())
    assert primeiro.status_code == 200, primeiro.text
    atual = primeiro.json()["imagem"]
    antes_disco = ac.listar_media()
    antes_bd = fotografia(motor)

    resposta = ac.enviar_cartaz(
        gestao, ID_EVT_PUBLICADO, conteudo, nome_ficheiro=nome, tipo_mime=tipo
    )

    exigir_erro(resposta, 400, "imagem_invalida")
    assert ac.listar_media() == antes_disco
    assert ac.imagem_na_bd(motor, ID_EVT_PUBLICADO) == atual
    assert fotografia(motor) == antes_bd
