"""F3-12 (ADR 0030): as versões não herdam EXIF, XMP nem perfil ICC.

Prende o S-02 para os ficheiros novos: o WebP de entrada é gravado à mão com
os três blocos, e nenhuma versão os pode trazer.
"""

from __future__ import annotations

import io
import os

from PIL import Image

from app.services import imagens

CHAVES = ("exif", "xmp", "icc_profile")


def test_versoes_sem_exif_xmp_nem_icc() -> None:
    imagem = Image.frombytes("RGB", (1200, 900), os.urandom(1200 * 900 * 3))
    exif = Image.Exif()
    exif[0x010F] = "Fabricante de teste"
    buffer = io.BytesIO()
    imagem.save(
        buffer,
        format="WEBP",
        exif=exif.tobytes(),
        xmp=b"<x:xmpmeta xmlns:x='adobe:ns:meta/'/>",
        icc_profile=b"perfil-falso",
    )
    origem = buffer.getvalue()

    with Image.open(io.BytesIO(origem)) as aberta:
        assert any(chave in aberta.info for chave in CHAVES), (
            "a origem não tem metadados"
        )

    for dados in imagens.gerar_versoes(origem).values():
        with Image.open(io.BytesIO(dados)) as versao:
            for chave in CHAVES:
                assert chave not in versao.info
