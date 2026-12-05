"""S-08: pedir o código para um email já inscrito não toca no registo.

A Task 9 junta a parte do confirmar.
"""

from __future__ import annotations

from typing import TYPE_CHECKING

from tests.apoio_gestao import fotografia
from tests.apoio_novidades import pedir, pendentes, semear_cliente_inscrito

if TYPE_CHECKING:
    from fastapi.testclient import TestClient
    from sqlalchemy import Engine
    from sqlalchemy.orm import Session


def test_pedir_o_codigo_nao_muda_o_cliente_existente(
    cliente: TestClient, motor: Engine, sessao: Session
) -> None:
    semear_cliente_inscrito(sessao, "ana@exemplo.pt", "T" * 43)
    antes = fotografia(motor)["clientes"]
    assert len(antes) == 1
    controlo = pedir(cliente, email="rui@exemplo.pt")

    resposta = pedir(
        cliente, email=" ANA@Exemplo.PT ", nome="Outro Nome", telemovel="933333333"
    )

    assert resposta.status_code == 202
    assert fotografia(motor)["clientes"] == antes
    assert [p.email for p in pendentes(motor)] == ["rui@exemplo.pt"]
    assert resposta.content == controlo.content
