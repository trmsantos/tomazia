"""Injeção de cabeçalhos: CR/LF no destinatário ou no assunto é recusado."""

from __future__ import annotations

import pytest

from app.email import Mensagem, construir_mensagem

REMETENTE = "novidades@exemplo.invalid"


def test_controlo_endereco_limpo_passa() -> None:
    m = construir_mensagem(Mensagem("ana@exemplo.pt", "a", "b"), REMETENTE)
    assert m["To"] == "ana@exemplo.pt"


def test_quebra_de_linha_no_destinatario_e_recusada() -> None:
    with pytest.raises(ValueError):
        construir_mensagem(
            Mensagem("ana@exemplo.pt\r\nBcc: x@exemplo.pt", "a", "b"), REMETENTE
        )


def test_quebra_de_linha_no_assunto_e_recusada() -> None:
    with pytest.raises(ValueError):
        construir_mensagem(
            Mensagem("ana@exemplo.pt", "a\nBcc: x@exemplo.pt", "b"), REMETENTE
        )
