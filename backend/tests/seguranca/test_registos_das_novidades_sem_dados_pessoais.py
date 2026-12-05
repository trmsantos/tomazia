"""Os registos das novidades nunca levam dados pessoais nem segredos (P-02)."""

from __future__ import annotations

import logging
from typing import TYPE_CHECKING

import pytest

from tests.apoio_novidades import (
    cancelar,
    codigo_do_ultimo_email,
    confirmar,
    pedir,
    pedir_codigo,
    token_do_ultimo_email,
)

if TYPE_CHECKING:
    from fastapi.testclient import TestClient

    from tests.apoio_email import EnviadorEmMemoria

SEGREDO = "password-de-teste-nunca-usada"


@pytest.fixture(autouse=True)
def _password_nas_definicoes(monkeypatch: pytest.MonkeyPatch) -> None:
    from app.config import obter_definicoes

    monkeypatch.setenv("SMTP_PASSWORD", SEGREDO)
    obter_definicoes.cache_clear()


def test_os_registos_nao_levam_codigo_email_token_nem_password(
    cliente: TestClient,
    emails_enviados: EnviadorEmMemoria,
    caplog: pytest.LogCaptureFixture,
) -> None:
    privados: list[str] = [SEGREDO]
    with caplog.at_level(logging.DEBUG):
        # Pedir, confirmar e cancelar.
        pedir_codigo(cliente, email="ana@exemplo.pt")
        codigo = codigo_do_ultimo_email(emails_enviados)
        assert confirmar(cliente, "ana@exemplo.pt", codigo).status_code == 200
        token = token_do_ultimo_email(emails_enviados)
        assert cancelar(cliente, token).status_code == 204
        privados += ["ana@exemplo.pt", codigo, token]

        # Um envio do código que falha.
        emails_enviados.falhar = True
        assert pedir(cliente, email="bia@exemplo.pt").status_code == 503
        privados.append("bia@exemplo.pt")

        # Umas boas-vindas que falham.
        emails_enviados.falhar = False
        pedir_codigo(cliente, email="rui@exemplo.pt")
        codigo_rui = codigo_do_ultimo_email(emails_enviados)
        emails_enviados.falhar = True
        assert confirmar(cliente, "rui@exemplo.pt", codigo_rui).status_code == 200
        privados += ["rui@exemplo.pt", codigo_rui]

    avisos = [r for r in caplog.records if r.levelno == logging.WARNING]
    assert len(avisos) >= 2
    for valor in privados:
        assert valor not in caplog.text, f"{valor!r} apareceu nos registos"
