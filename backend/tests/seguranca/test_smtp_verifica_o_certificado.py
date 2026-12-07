"""O SMTP verifica sempre o certificado e tem prazo."""

from __future__ import annotations

import smtplib
import ssl
from pathlib import Path
from typing import Any

import pytest
from pydantic import SecretStr

import app.email
from app.email import EnviadorSmtp, Mensagem


class _SslFalso:
    chamadas: list[dict[str, Any]] = []

    def __init__(self, servidor: str, porta: int, **kwargs: Any) -> None:
        self.chamadas.append(kwargs)

    def __enter__(self) -> _SslFalso:
        return self

    def __exit__(self, *args: object) -> None:
        return None

    def login(self, *args: object) -> None:
        return None

    def send_message(self, *args: object, **kwargs: object) -> None:
        return None


def test_smtp_ssl_leva_contexto_verificado_e_prazo(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _SslFalso.chamadas = []
    monkeypatch.setattr(smtplib, "SMTP_SSL", _SslFalso)
    EnviadorSmtp(
        servidor="mail.exemplo.invalid",
        porta=465,
        seguranca="ssl",
        utilizador="u",
        password=SecretStr("p"),
        remetente="novidades@exemplo.invalid",
    ).enviar(Mensagem("ana@exemplo.pt", "a", "b"))
    (chamada,) = _SslFalso.chamadas
    contexto = chamada["context"]
    assert contexto.check_hostname is True
    assert contexto.verify_mode == ssl.CERT_REQUIRED
    assert chamada["timeout"] == 10


def test_o_codigo_nao_desliga_a_verificacao() -> None:
    texto = Path(app.email.__file__).read_text(encoding="utf-8")
    for proibido in (
        "_create_unverified_context",
        "check_hostname = False",
        "CERT_NONE",
    ):
        assert proibido not in texto
