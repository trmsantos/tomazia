"""Com um balde cheio, `POST /novidades` dá 429 sem escrever nem enviar."""

from __future__ import annotations

from datetime import timedelta
from typing import TYPE_CHECKING

import pytest

from app.models.novidades import TIPO_BOAS_VINDAS, TIPO_CODIGO
from app.services.limites import hash_do_ip
from app.services.novidades import hash_do_email
from tests.apoio_novidades import (
    T0,
    contar,
    fixar_relogio_novidades,
    pedir,
    pendentes,
    semear_tentativas,
)

if TYPE_CHECKING:
    from fastapi.testclient import TestClient
    from sqlalchemy import Engine
    from sqlalchemy.orm import Session

    from tests.apoio_email import EnviadorEmMemoria


@pytest.fixture
def ip() -> str:
    return hash_do_ip("testclient")


@pytest.fixture
def outro_ip() -> str:
    return hash_do_ip("203.0.113.9")


HORA = T0 - timedelta(minutes=5)


@pytest.fixture
def email_hash() -> str:
    return hash_do_email("ana@exemplo.pt")


@pytest.fixture(autouse=True)
def _relogio(monkeypatch: pytest.MonkeyPatch) -> None:
    fixar_relogio_novidades(monkeypatch, T0)


def _encher(
    sessao: Session, balde: str, vagas: int, ip: str, outro_ip: str, email_hash: str
) -> None:
    """Enche `balde`, deixando `vagas` por ocupar."""
    if balde == "ip":
        n = 20 - vagas
        semear_tentativas(sessao, TIPO_CODIGO, [HORA] * n, ip_hash=ip)
    elif balde == "email_hora":
        n = 3 - vagas
        semear_tentativas(
            sessao,
            TIPO_CODIGO,
            [HORA] * n,
            ip_hash=outro_ip,
            email_hashes=[email_hash] * n,
        )
    elif balde == "email_dia":
        n = 6 - vagas
        quandos = [T0 - timedelta(hours=3 + 3 * i) for i in range(n)]
        semear_tentativas(
            sessao,
            TIPO_CODIGO,
            quandos,
            ip_hash=outro_ip,
            email_hashes=[email_hash] * n,
        )
    else:
        n = 50 - vagas
        semear_tentativas(sessao, TIPO_BOAS_VINDAS, [HORA] * n, ip_hash=outro_ip)


BALDES = ["ip", "email_hora", "email_dia", "total"]


@pytest.mark.parametrize("balde", BALDES)
def test_balde_cheio_nao_escreve_nem_envia(
    cliente: TestClient,
    sessao: Session,
    motor: Engine,
    emails_enviados: EnviadorEmMemoria,
    balde: str,
    ip: str,
    outro_ip: str,
    email_hash: str,
) -> None:
    _encher(sessao, balde, 0, ip, outro_ip, email_hash)
    antes = contar(motor)

    resposta = pedir(cliente)

    assert resposta.status_code == 429
    assert contar(motor) == antes
    assert pendentes(motor) == []
    assert emails_enviados.mensagens == []


@pytest.mark.parametrize("balde", BALDES)
def test_controlo_positivo_com_uma_vaga_escreve_e_envia(
    cliente: TestClient,
    sessao: Session,
    motor: Engine,
    emails_enviados: EnviadorEmMemoria,
    balde: str,
    ip: str,
    outro_ip: str,
    email_hash: str,
) -> None:
    _encher(sessao, balde, 1, ip, outro_ip, email_hash)
    antes = contar(motor)

    resposta = pedir(cliente)

    assert resposta.status_code == 202
    assert contar(motor) == antes + 1
    assert len(pendentes(motor)) == 1
    assert len(emails_enviados.mensagens) == 1
