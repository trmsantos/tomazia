"""S-11 no cartaz: acima de 30 MP, ou acima do orçamento sem `draft()`, é 400 (F4-07).

O cartaz usa o `recodificar` das fotos com outro `lado_maior` (ADR 0028); o
resto não muda. As imagens daqui pesam bytes, não megabytes: o `IHDR` declara
as dimensões e o `IDAT` vem vazio (`tests/apoio_fotos.py`), por isso uma
recusa **antes** de descomprimir é a única forma de o pedido acabar em 400 e
não num erro de descodificação (que seria `imagem_invalida`).

Nada escrito: a lista de `MEDIA_DIR` (com os escondidos), `eventos.imagem` e
as tabelas ficam iguais.
"""

from __future__ import annotations

import struct
import zlib
from typing import TYPE_CHECKING

import pytest

from tests import apoio_cartaz as ac
from tests import apoio_fotos
from tests.apoio_gestao import ID_EVT_PUBLICADO, exigir_erro, fotografia

if TYPE_CHECKING:
    from fastapi.testclient import TestClient
    from sqlalchemy import Engine

#: Abaixo dos 30 MP (12 MP), mas 4000 × 3000 × 3 = 36 000 000 bytes em RGB,
#: acima do `ORCAMENTO_DE_BYTES_SEM_DRAFT` (30 000 000). O PNG nunca encolhe
#: com `draft()`.
LARGURA_SEM_DRAFT, ALTURA_SEM_DRAFT = 4000, 3000


def _chunk(tipo: bytes, dados: bytes) -> bytes:
    return (
        struct.pack(">I", len(dados))
        + tipo
        + dados
        + struct.pack(">I", zlib.crc32(tipo + dados) & 0xFFFFFFFF)
    )


def _png_so_cabecalho(largura: int, altura: int) -> bytes:
    """Um PNG RGB de 8 bits cujo `IHDR` declara `largura`×`altura`, com `IDAT` vazio."""
    ihdr = struct.pack(">IIBBBBB", largura, altura, 8, 2, 0, 0, 0)
    return (
        b"\x89PNG\r\n\x1a\n"
        + _chunk(b"IHDR", ihdr)
        + _chunk(b"IDAT", zlib.compress(b"", 9))
        + _chunk(b"IEND", b"")
    )


def test_o_png_sem_draft_esta_abaixo_dos_30_mp_e_acima_do_orcamento() -> None:
    """O guarda deste próprio ficheiro."""
    pixeis = LARGURA_SEM_DRAFT * ALTURA_SEM_DRAFT
    assert pixeis < apoio_fotos.LIMITE_DE_PIXEIS
    assert pixeis * 3 > 30_000_000


CASOS = [
    pytest.param(apoio_fotos.png_bomba_de_pixels(), id="muito-acima-dos-30-mp"),
    pytest.param(apoio_fotos.png_bomba_na_zona_cinzenta(), id="zona-cinzenta"),
    pytest.param(
        _png_so_cabecalho(LARGURA_SEM_DRAFT, ALTURA_SEM_DRAFT),
        id="acima-do-orcamento-sem-draft",
    ),
]


@pytest.mark.parametrize("conteudo", CASOS)
def test_e_400_imagem_demasiado_grande_e_nada_escrito(
    gestao: TestClient, motor: Engine, conteudo: bytes
) -> None:
    ac.semear_ficheiro_em_media("cartaz.webp")
    antes_disco = ac.listar_media()
    antes_bd = fotografia(motor)

    resposta = ac.enviar_cartaz(
        gestao, ID_EVT_PUBLICADO, conteudo, nome_ficheiro="bomba.png"
    )

    corpo = exigir_erro(resposta, 400, "imagem_demasiado_grande")
    assert corpo["mensagem"] == ac.MENSAGEM_CARTAZ_DEMASIADO_GRANDE
    assert ac.listar_media() == antes_disco
    assert ac.imagem_na_bd(motor, ID_EVT_PUBLICADO) == "cartaz.webp"
    assert fotografia(motor) == antes_bd
