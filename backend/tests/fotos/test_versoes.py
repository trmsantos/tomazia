"""F3-12 (ADR 0030): `nomes_das_versoes` e `gerar_versoes`.

As versões são geradas a partir do WebP já recodificado (`recodificar`),
sempre sobre uma imagem de ruído: um fundo liso comprimia a quase nada e
não distinguia tamanhos.
"""

from __future__ import annotations

import io
import os

import pytest
from PIL import Image

from app.services import imagens
from tests import apoio_fotos as af

HEX = "ab" * 16


def _ruido(largura: int, altura: int) -> Image.Image:
    return Image.frombytes("RGB", (largura, altura), os.urandom(largura * altura * 3))


def _webp_de_ruido(largura: int, altura: int) -> bytes:
    """O que a produção guarda: a saída de `recodificar` sobre uma imagem de ruído."""
    buffer = io.BytesIO()
    _ruido(largura, altura).save(buffer, format="PNG")
    return imagens.recodificar(buffer.getvalue())


def _webp_direto(largura: int, altura: int) -> bytes:
    buffer = io.BytesIO()
    _ruido(largura, altura).save(buffer, format="WEBP")
    return buffer.getvalue()


def test_nomes_das_versoes_de_uma_foto() -> None:
    assert imagens.nomes_das_versoes(f"{HEX}.webp") == {
        480: f"{HEX}-480.webp",
        640: f"{HEX}-640.webp",
        960: f"{HEX}-960.webp",
    }


def test_nomes_das_versoes_de_um_cartaz() -> None:
    assert imagens.nomes_das_versoes(f"cartaz-{HEX}.webp") == {
        480: f"cartaz-{HEX}-480.webp",
        640: f"cartaz-{HEX}-640.webp",
        960: f"cartaz-{HEX}-960.webp",
    }


@pytest.mark.parametrize(
    "nome",
    [
        "fados.jpg",
        f"CARTAZ-{HEX}.webp",
        f"{HEX}.webp\n",
        f"{HEX}-480.webp",
        f"../{HEX}.webp",
    ],
)
def test_nomes_fora_do_padrao_nao_tem_versoes(nome: str) -> None:
    assert imagens.nomes_das_versoes(nome) == {}


def test_gerar_versoes_tem_as_tres_larguras() -> None:
    versoes = imagens.gerar_versoes(_webp_de_ruido(1600, 1200))

    assert set(versoes) == {480, 640, 960}
    for largura, dados in versoes.items():
        with Image.open(io.BytesIO(dados)) as imagem:
            assert imagem.format == "WEBP"
            assert imagem.size[0] == largura
            assert abs(imagem.size[1] - largura * 1200 / 1600) <= 1


def test_versao_nunca_amplia() -> None:
    versoes = imagens.gerar_versoes(_webp_de_ruido(300, 400))

    for dados in versoes.values():
        with Image.open(io.BytesIO(dados)) as imagem:
            assert imagem.size == (300, 400)


def test_gerar_versoes_recusa_o_que_nao_e_webp() -> None:
    with pytest.raises(imagens.ImagemInvalida):
        imagens.gerar_versoes(af.png_valido())
    with pytest.raises(imagens.ImagemInvalida):
        imagens.gerar_versoes(b"lixo")


def test_gerar_versoes_recusa_acima_do_lado_maximo() -> None:
    with pytest.raises(imagens.ImagemInvalida):
        imagens.gerar_versoes(_webp_direto(2001, 10))


def test_gerar_versoes_recusa_truncado() -> None:
    inteiro = _webp_de_ruido(800, 600)

    with pytest.raises(imagens.ImagemInvalida):
        imagens.gerar_versoes(inteiro[: len(inteiro) // 2])
