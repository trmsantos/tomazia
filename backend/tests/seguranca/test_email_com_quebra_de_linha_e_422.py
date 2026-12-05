"""Um email com CR ou LF é 422: nunca chega a um cabeçalho de email."""

from __future__ import annotations

from typing import TYPE_CHECKING

import pytest

from tests.apoio_novidades import pedir, pendentes

if TYPE_CHECKING:
    from fastapi.testclient import TestClient
    from sqlalchemy import Engine

    from tests.apoio_email import EnviadorEmMemoria


@pytest.mark.parametrize(
    "email",
    ["ana@exemplo.pt\r\nBcc: x@exemplo.pt", "ana@exemplo.pt\nBcc: x@exemplo.pt"],
    ids=["crlf", "lf"],
)
def test_quebra_de_linha_no_email_e_422(
    cliente: TestClient,
    motor: Engine,
    emails_enviados: EnviadorEmMemoria,
    email: str,
) -> None:
    resposta = pedir(cliente, email=email)

    assert resposta.status_code == 422
    assert resposta.json()["campo"] == "email"
    assert pendentes(motor) == []
    assert emails_enviados.mensagens == []


def test_controlo_o_email_limpo_envia(
    cliente: TestClient, emails_enviados: EnviadorEmMemoria
) -> None:
    assert pedir(cliente, email="ana@exemplo.pt").status_code == 202
    assert len(emails_enviados.mensagens) == 1
