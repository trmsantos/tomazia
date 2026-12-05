"""Um pendente expirado nunca confirma, mesmo que a limpeza não corra.

A guarda é a consulta (`expira_em > agora`), não o `DELETE` preguiçoso.
"""

from __future__ import annotations

from datetime import timedelta
from typing import TYPE_CHECKING

import pytest

from app.services import novidades as servico
from tests.apoio_novidades import (
    T0,
    codigo_do_ultimo_email,
    confirmar,
    fixar_relogio_novidades,
    pedir_codigo,
    pendentes,
)

if TYPE_CHECKING:
    from fastapi.testclient import TestClient
    from sqlalchemy import Engine

    from tests.apoio_email import EnviadorEmMemoria


def test_expirado_sem_limpeza_da_400_e_o_pendente_fica(
    cliente: TestClient,
    motor: Engine,
    emails_enviados: EnviadorEmMemoria,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    relogio = fixar_relogio_novidades(monkeypatch, T0)
    monkeypatch.setattr(servico, "limpar_expirados", lambda *_: None)
    pedir_codigo(cliente)
    codigo = codigo_do_ultimo_email(emails_enviados)

    relogio.instante = T0 + timedelta(minutes=16)
    resposta = confirmar(cliente, codigo=codigo)

    assert resposta.status_code == 400
    assert len(pendentes(motor)) == 1

    relogio.instante = T0 + timedelta(minutes=14)
    assert confirmar(cliente, codigo=codigo).status_code == 200
