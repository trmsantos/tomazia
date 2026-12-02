"""S-02 no cartaz: o ficheiro guardado é um WebP novo, sem um byte da origem (F4-07).

O cartaz passa pelo mesmo `recodificar` das fotos (ADR 0028): um JPEG válido
com `<?php … ?>` colado depois do fim é **aceite** (é uma imagem), mas o que
fica em `MEDIA_DIR` nasce dos píxeis e não leva o PHP. O EXIF (com GPS) sai,
e a orientação do EXIF fica aplicada aos píxeis antes de ele sair.
"""

from __future__ import annotations

import io
from typing import TYPE_CHECKING

from PIL import Image

from tests import apoio_cartaz as ac
from tests import apoio_fotos
from tests.apoio_gestao import ID_EVT_PUBLICADO

if TYPE_CHECKING:
    from fastapi.testclient import TestClient

ID_ORIENTATION = 0x0112
ID_GPS_IFD = 0x8825


def _guardado(gestao: TestClient, conteudo: bytes, **kwargs: str) -> bytes:
    resposta = ac.enviar_cartaz(gestao, ID_EVT_PUBLICADO, conteudo, **kwargs)
    assert resposta.status_code == 200, resposta.text
    nome = resposta.json()["imagem"]
    assert ac.PADRAO_NOME_DO_CARTAZ.match(nome), nome
    assert ac.cartazes_em_media() == [nome]
    return (ac.pasta_media() / nome).read_bytes()


def test_jpeg_com_php_colado_e_aceite_e_o_guardado_nao_leva_o_php(
    gestao: TestClient,
) -> None:
    origem = apoio_fotos.jpeg_com_php_colado()
    assert b"<?php" in origem, "o guarda deste próprio teste"

    guardado = _guardado(
        gestao, origem, nome_ficheiro="cartaz.jpg", tipo_mime="image/jpeg"
    )

    assert ac.e_webp(guardado), guardado[:16]
    assert b"<?php" not in guardado
    assert apoio_fotos.CARGA_PHP not in guardado
    assert b"system(" not in guardado


def test_jpeg_com_gps_sai_sem_exif(gestao: TestClient) -> None:
    origem = apoio_fotos.jpeg_com_gps(fabricante="FabricanteFalsoDoCartaz")
    with Image.open(io.BytesIO(origem)) as imagem:
        assert imagem.getexif().get_ifd(ID_GPS_IFD), "o guarda: a origem tem GPS"

    guardado = _guardado(
        gestao, origem, nome_ficheiro="cartaz.jpg", tipo_mime="image/jpeg"
    )

    assert b"FabricanteFalsoDoCartaz" not in guardado
    assert b"Exif" not in guardado
    with Image.open(io.BytesIO(guardado)) as imagem:
        assert imagem.format == "WEBP"
        assert dict(imagem.getexif()) == {}
        assert "exif" not in imagem.info
        assert "xmp" not in imagem.info
        assert "icc_profile" not in imagem.info


def test_orientacao_6_sai_rodada(gestao: TestClient) -> None:
    """60×20 com `Orientation=6` tem de sair 20×60."""
    origem_imagem = Image.new("RGB", (60, 20), (10, 20, 30))
    exif = Image.Exif()
    exif[ID_ORIENTATION] = 6
    buffer = io.BytesIO()
    origem_imagem.save(buffer, "JPEG", exif=exif)

    guardado = _guardado(
        gestao, buffer.getvalue(), nome_ficheiro="vertical.jpg", tipo_mime="image/jpeg"
    )

    with Image.open(io.BytesIO(guardado)) as imagem:
        assert imagem.size == (20, 60), imagem.size
        assert ID_ORIENTATION not in dict(imagem.getexif())
