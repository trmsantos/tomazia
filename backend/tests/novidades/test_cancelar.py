"""`POST /novidades/cancelar`: sair por token (P-02, desenho 7.5)."""

from __future__ import annotations

from typing import TYPE_CHECKING, Any

import pytest
from sqlalchemy import select
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import Session as SessaoOrm

from app.models.clientes import Cliente
from tests.apoio_novidades import (
    cancelar,
    codigo_do_ultimo_email,
    confirmar,
    pedir_codigo,
    semear_cliente_inscrito,
    token_do_ultimo_email,
)

if TYPE_CHECKING:
    from fastapi.testclient import TestClient
    from sqlalchemy import Engine
    from sqlalchemy.orm import Session

    from tests.apoio_email import EnviadorEmMemoria


def _clientes(motor: Engine) -> list[tuple[Any, ...]]:
    with SessaoOrm(motor) as sessao:
        return [
            (c.id, c.email, c.token_cancelar) for c in sessao.scalars(select(Cliente))
        ]


def _inscrever(cliente: TestClient, emails: EnviadorEmMemoria) -> str:
    pedir_codigo(cliente)
    assert confirmar(cliente, codigo=codigo_do_ultimo_email(emails)).status_code == 200
    return token_do_ultimo_email(emails)


def test_token_das_boas_vindas_cancela(
    cliente: TestClient, motor: Engine, emails_enviados: EnviadorEmMemoria
) -> None:
    token = _inscrever(cliente, emails_enviados)
    assert len(_clientes(motor)) == 1

    resposta = cancelar(cliente, token)

    assert resposta.status_code == 204
    assert resposta.content == b""
    assert resposta.headers["cache-control"] == "no-store"
    assert _clientes(motor) == []


def test_segunda_vez_e_204(
    cliente: TestClient, emails_enviados: EnviadorEmMemoria
) -> None:
    token = _inscrever(cliente, emails_enviados)
    assert cancelar(cliente, token).status_code == 204
    assert cancelar(cliente, token).status_code == 204


def test_token_desconhecido_e_204_e_nada_muda(
    cliente: TestClient, motor: Engine, sessao: Session
) -> None:
    semear_cliente_inscrito(sessao, "outra@exemplo.pt", "t" * 43)
    antes = _clientes(motor)
    assert len(antes) == 1

    resposta = cancelar(cliente, "x" * 43)

    assert resposta.status_code == 204
    assert _clientes(motor) == antes


@pytest.mark.parametrize("tamanho", [31, 65])
def test_token_curto_ou_longo_e_422(
    cliente: TestClient, motor: Engine, sessao: Session, tamanho: int
) -> None:
    semear_cliente_inscrito(sessao, "outra@exemplo.pt", "t" * 43)
    antes = _clientes(motor)

    resposta = cancelar(cliente, "x" * tamanho)

    assert resposta.status_code == 422
    assert _clientes(motor) == antes


def test_falha_da_bd_e_500_nunca_204(
    motor: Engine, monkeypatch: pytest.MonkeyPatch
) -> None:
    from fastapi.testclient import TestClient
    from sqlalchemy.orm import Session as SessaoDaBD

    from app.main import criar_app

    with TestClient(criar_app(), raise_server_exceptions=False) as http:
        controlo = cancelar(http, "x" * 43)
        assert controlo.status_code == 204

        def rebenta(*args: object, **kwargs: object) -> None:
            raise OperationalError("DELETE", {}, Exception("bd indisponivel"))

        monkeypatch.setattr(SessaoDaBD, "execute", rebenta)
        resposta = cancelar(http, "x" * 43)

    assert resposta.status_code == 500
