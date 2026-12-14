"""A CSP só abre `media-src` ao próprio site: o vídeo do fundo (R-05)."""

from __future__ import annotations

import pytest

from tests.apoio_htaccess import diretivas_da_csp


def test_media_src_e_so_o_proprio() -> None:
    assert diretivas_da_csp().get("media-src") == ("'self'",)


@pytest.mark.parametrize("largo", ["*", "https:", "data:", "blob:"])
def test_media_src_nao_e_largo(largo: str) -> None:
    assert largo not in diretivas_da_csp().get("media-src", ())
