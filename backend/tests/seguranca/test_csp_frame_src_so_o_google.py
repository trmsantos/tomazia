"""A CSP só abre molduras ao Google, e nada mais muda (P-05, ADR 0026)."""

from __future__ import annotations

import pytest

from tests.apoio_htaccess import diretivas_da_csp

DIRETIVAS_ESPERADAS: dict[str, tuple[str, ...]] = {
    "default-src": ("'none'",),
    "script-src": ("'self'",),
    "style-src": ("'self'",),
    "img-src": ("'self'", "data:"),
    "media-src": ("'self'",),
    "font-src": ("'self'",),
    "connect-src": ("'self'",),
    "frame-src": ("https://www.google.com",),
    "form-action": ("'self'",),
    "base-uri": ("'none'",),
    "frame-ancestors": ("'none'",),
    "object-src": ("'none'",),
}


def test_frame_src_e_exatamente_o_google() -> None:
    assert diretivas_da_csp().get("frame-src") == ("https://www.google.com",)


def test_nenhuma_outra_diretiva_mudou() -> None:
    assert diretivas_da_csp() == DIRETIVAS_ESPERADAS


@pytest.mark.parametrize(
    "largo",
    ["https:", "*.google.com", "https://*.google.com", "maps.google.com", "*"],
)
def test_frame_src_nao_e_largo(largo: str) -> None:
    assert largo not in diretivas_da_csp().get("frame-src", ())
