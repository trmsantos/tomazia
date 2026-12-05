"""Cinco erros apagam o pendente: um código de seis dígitos não se adivinha."""

from __future__ import annotations

from typing import TYPE_CHECKING

from sqlalchemy import select
from sqlalchemy.orm import Session as SessaoOrm

from app.models.clientes import Cliente
from tests.apoio_novidades import (
    codigo_do_ultimo_email,
    confirmar,
    pedir_codigo,
    pendentes,
)

if TYPE_CHECKING:
    from fastapi.testclient import TestClient
    from sqlalchemy import Engine

    from tests.apoio_email import EnviadorEmMemoria


def test_a_quinta_tentativa_errada_apaga_o_pendente(
    cliente: TestClient, motor: Engine, emails_enviados: EnviadorEmMemoria
) -> None:
    pedir_codigo(cliente)
    certo = codigo_do_ultimo_email(emails_enviados)
    errado = "000000" if certo != "000000" else "000001"

    for _ in range(4):
        assert confirmar(cliente, codigo=errado).status_code == 400
    (pendente,) = pendentes(motor)
    assert pendente.tentativas_falhadas == 4

    assert confirmar(cliente, codigo=errado).status_code == 400
    assert pendentes(motor) == []

    assert confirmar(cliente, codigo=certo).status_code == 400
    with SessaoOrm(motor) as sessao:
        assert list(sessao.scalars(select(Cliente))) == []
