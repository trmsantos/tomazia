"""F4-07 (ADR 0028): `recodificar` com `lado_maior` por chamada.

O cartaz do evento passa pelo mesmo pipeline das fotos com lado maior de
1600 px. O que se prende aqui:

- **As fotos não mudam.** Sem o argumento novo, a saída é a mesma de antes
  da F4-07, byte a byte: os SHA-256 abaixo foram calculados na `main`
  (Pillow 13.0.0), antes de o parâmetro existir. Se uma subida do Pillow os
  mudar, recalculam-se com a `main` dessa altura e diz-se no PR porquê;
  nunca se recalculam com o código novo.
- `recodificar(x)` é igual a `recodificar(x, lado_maior=LADO_MAIOR_MAXIMO)`.
- Com `lado_maior=1600` reduz para 1600 e nunca aumenta.
- `lado_maior` só por palavra-chave, `0 < lado_maior <= LADO_MAIOR_MAXIMO`.

Os 4000×3000 do plano não servem para a redução: em RGB custam 36 000 000
bytes sem `draft()` (o `draft` do JPEG só encolhe quando os **dois** lados
cabem duas vezes no pedido) e são recusados pelo orçamento, que não muda
(`tests/seguranca/test_cartaz_limite_de_pixeis.py` conta com isso). Usa-se
3200×2400, a mesma proporção, abaixo do orçamento.
"""

from __future__ import annotations

import hashlib
import io
from collections.abc import Callable

import pytest
from PIL import Image

from app.services import imagens
from tests import apoio_fotos as af

#: SHA-256 da saída de `recodificar(entrada)` na `main` (ffb21ed), antes da
#: F4-07. Os três pequenos não passam pelo `thumbnail`; os grandes passam,
#: um pelo `draft()` do JPEG e dois sem ele.
SAIDA_DA_MAIN: dict[str, tuple[Callable[[], bytes], str]] = {
    "jpeg": (
        af.jpeg_valido,
        "24dd0130d4d60473fac0e4a913e4b5c49572066c26f1da88a7dcb54e55a9882a",
    ),
    "png": (
        af.png_valido,
        "9be60f9065061432ec28f659720bc931b4ef4606c7f27090a8a69dd32ff5cf54",
    ),
    "webp": (
        af.webp_valido,
        "dcd4e3431444bc6a52f1ddc244c425406e913e16cfc00e87b2f611d35fe29db1",
    ),
    "jpeg_4000x4000": (
        lambda: af.jpeg_valido(4000, 4000),
        "55568743cc271dfccd10b4f9483560714f4ec24d7b69127584b08a1f7c16e80f",
    ),
    "png_2400x1800": (
        lambda: af.png_valido(2400, 1800),
        "42d81fe5b2c387feb05b3ed914cf8356ad278994c0e342eec22d0f0bb3cb4eb7",
    ),
    "webp_2400x1800": (
        lambda: af.webp_valido(2400, 1800),
        "98770b5489f60fd791dfe05216bb4b4ca57d51289b47ce004a340381fe7bd9f5",
    ),
}


def _tamanho(webp: bytes) -> tuple[int, int]:
    with Image.open(io.BytesIO(webp)) as imagem:
        assert imagem.format == "WEBP"
        return imagem.size


@pytest.mark.parametrize("caso", sorted(SAIDA_DA_MAIN))
def test_sem_o_argumento_a_saida_e_a_da_main(caso: str) -> None:
    fabrica, esperado = SAIDA_DA_MAIN[caso]
    assert hashlib.sha256(imagens.recodificar(fabrica())).hexdigest() == esperado


@pytest.mark.parametrize("caso", sorted(SAIDA_DA_MAIN))
def test_o_valor_por_omissao_e_o_lado_maior_maximo(caso: str) -> None:
    fabrica, _ = SAIDA_DA_MAIN[caso]
    origem = fabrica()
    assert imagens.recodificar(origem) == imagens.recodificar(
        origem, lado_maior=imagens.LADO_MAIOR_MAXIMO
    )


@pytest.mark.parametrize(
    "fabrica",
    [af.jpeg_valido, af.png_valido, af.webp_valido],
    ids=["jpeg", "png", "webp"],
)
def test_com_1600_reduz_3200x2400_para_1600x1200(
    fabrica: Callable[[int, int], bytes],
) -> None:
    assert _tamanho(imagens.recodificar(fabrica(3200, 2400), lado_maior=1600)) == (
        1600,
        1200,
    )


def test_com_1600_um_jpeg_grande_reduz_pelo_draft() -> None:
    # 4000×4000: o `draft()` encolhe para 2000×2000, o `thumbnail` acaba.
    saida = imagens.recodificar(af.jpeg_valido(4000, 4000), lado_maior=1600)
    assert _tamanho(saida) == (1600, 1600)


@pytest.mark.parametrize(
    "fabrica",
    [af.jpeg_valido, af.png_valido, af.webp_valido],
    ids=["jpeg", "png", "webp"],
)
def test_com_1600_nunca_aumenta(fabrica: Callable[[int, int], bytes]) -> None:
    assert _tamanho(imagens.recodificar(fabrica(800, 600), lado_maior=1600)) == (
        800,
        600,
    )


def test_o_orcamento_sem_draft_nao_muda_com_um_lado_menor() -> None:
    # 4000×3000 RGB = 36 000 000 bytes sem `draft()`: recusado com 2000 e com 1600.
    origem = af.png_valido(4000, 3000)
    for lado in (imagens.LADO_MAIOR_MAXIMO, 1600):
        with pytest.raises(imagens.ImagemComDemasiadosPixeis):
            imagens.recodificar(origem, lado_maior=lado)


@pytest.mark.parametrize("lado", [0, -1, imagens.LADO_MAIOR_MAXIMO + 1])
def test_lado_maior_fora_do_intervalo_e_value_error(lado: int) -> None:
    with pytest.raises(ValueError):
        imagens.recodificar(af.jpeg_valido(), lado_maior=lado)


def test_lado_maior_so_por_palavra_chave() -> None:
    with pytest.raises(TypeError):
        imagens.recodificar(af.jpeg_valido(), 1600)  # type: ignore[misc]
