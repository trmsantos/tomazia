"""Injeção de cabeçalhos: CR/LF no destinatário ou no assunto é recusado.

Desde o S1 da revisão final da P-02, a recusa é `ErroDeEnvio` (e não o
`ValueError` da `email`), para o chamador nunca dar 500.
"""

from __future__ import annotations

import pytest

from app.email import ErroDeEnvio, Mensagem, construir_mensagem

REMETENTE = "novidades@exemplo.invalid"


def test_controlo_endereco_limpo_passa() -> None:
    m = construir_mensagem(Mensagem("ana@exemplo.pt", "a", "b"), REMETENTE)
    assert m["To"] == "ana@exemplo.pt"


def test_quebra_de_linha_no_destinatario_e_recusada() -> None:
    with pytest.raises(ErroDeEnvio):
        construir_mensagem(
            Mensagem("ana@exemplo.pt\r\nBcc: x@exemplo.pt", "a", "b"), REMETENTE
        )


def test_quebra_de_linha_no_assunto_e_recusada() -> None:
    with pytest.raises(ErroDeEnvio):
        construir_mensagem(
            Mensagem("ana@exemplo.pt", "a\nBcc: x@exemplo.pt", "b"), REMETENTE
        )


def test_recusa_nao_e_value_error() -> None:
    with pytest.raises(ErroDeEnvio) as info:
        construir_mensagem(
            Mensagem("ana@exemplo.pt", "a\nBcc: x@exemplo.pt", "b"), REMETENTE
        )
    assert not isinstance(info.value, ValueError)
    assert info.value.__suppress_context__ is True
