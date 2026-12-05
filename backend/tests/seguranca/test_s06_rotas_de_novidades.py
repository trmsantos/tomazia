"""S-06 sobre as rotas das novidades (P-02): sem `X-Tomazia` é 403 e nada muda."""

from __future__ import annotations

from typing import TYPE_CHECKING, Any

import pytest

from tests.apoio_gestao import fotografia
from tests.apoio_novidades import contar, corpo_de_pedido
from tests.apoio_rotas import rotas_declaradas

if TYPE_CHECKING:
    from fastapi.testclient import TestClient
    from sqlalchemy import Engine

    from tests.apoio_email import EnviadorEmMemoria

ROTAS: tuple[tuple[str, dict[str, Any]], ...] = (
    ("/novidades", corpo_de_pedido()),
    ("/novidades/confirmar", {"email": "ana@exemplo.pt", "codigo": "123456"}),
    ("/novidades/cancelar", {"token": "x" * 43}),
)


def test_a_app_real_declara_as_tres_rotas() -> None:
    from app.main import criar_app

    declaradas = rotas_declaradas(criar_app())
    em_falta = [c for c, _ in ROTAS if "POST" not in declaradas.get(c, frozenset())]
    assert em_falta == [], f"a app não declara: {em_falta}"


@pytest.mark.parametrize("caminho,corpo", ROTAS, ids=[c for c, _ in ROTAS])
def test_sem_x_tomazia_e_403_e_nada_muda(
    cliente: TestClient,
    motor: Engine,
    emails_enviados: EnviadorEmMemoria,
    caminho: str,
    corpo: dict[str, Any],
) -> None:
    antes = fotografia(motor)

    resposta = cliente.post(caminho, json=corpo)

    assert resposta.status_code == 403, resposta.text
    assert resposta.json()["erro"] == "cabecalho_x_tomazia_em_falta"
    assert fotografia(motor) == antes
    assert contar(motor) == 0
    assert _pendentes(motor) == 0
    assert emails_enviados.mensagens == []


def _pendentes(motor: Engine) -> int:
    from tests.apoio_novidades import pendentes

    return len(pendentes(motor))
