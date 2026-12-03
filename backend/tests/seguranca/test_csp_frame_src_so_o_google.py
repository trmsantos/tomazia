"""A CSP só abre molduras ao Google, e nada mais muda (P-05, ADR 0026)."""

from __future__ import annotations

import pytest

from tests.apoio_htaccess import extrair_valor_csp, ler_texto

DIRETIVAS_ESPERADAS: dict[str, tuple[str, ...]] = {
    "default-src": ("'none'",),
    "script-src": ("'self'",),
    "style-src": ("'self'",),
    "img-src": ("'self'", "data:"),
    "font-src": ("'self'",),
    "connect-src": ("'self'",),
    "frame-src": ("https://www.google.com",),
    "form-action": ("'self'",),
    "base-uri": ("'none'",),
    "frame-ancestors": ("'none'",),
    "object-src": ("'none'",),
}


def _diretivas() -> dict[str, tuple[str, ...]]:
    valor = extrair_valor_csp(ler_texto())
    partes = [p.split() for p in valor.split(";") if p.strip()]
    assert partes, "Não consegui ler nenhuma diretiva da CSP: não verifiquei nada."
    nomes = [p[0].lower() for p in partes]
    assert len(nomes) == len(set(nomes)), f"diretiva repetida na CSP: {nomes}"
    return {p[0].lower(): tuple(p[1:]) for p in partes}


def test_frame_src_e_exatamente_o_google() -> None:
    assert _diretivas().get("frame-src") == ("https://www.google.com",)


def test_nenhuma_outra_diretiva_mudou() -> None:
    assert _diretivas() == DIRETIVAS_ESPERADAS


@pytest.mark.parametrize(
    "largo",
    ["https:", "*.google.com", "https://*.google.com", "maps.google.com", "*"],
)
def test_frame_src_nao_e_largo(largo: str) -> None:
    assert largo not in _diretivas().get("frame-src", ())
