"""Os quatro `400` do confirmar são indistinguíveis (desenho 7.4).

Sem pendente, expirado, código errado e tentativas esgotadas dão o mesmo
`status_code` e os mesmos bytes: quem confirma não aprende se o email tem
um pedido em curso.
"""

from __future__ import annotations

from datetime import timedelta
from typing import TYPE_CHECKING

import pytest
from sqlalchemy import update
from sqlalchemy.orm import Session as SessaoOrm

from app.models.novidades import InscricaoPendente
from tests.apoio_novidades import (
    T0,
    codigo_do_ultimo_email,
    confirmar,
    fixar_relogio_novidades,
    pedir_codigo,
)

if TYPE_CHECKING:
    from fastapi.testclient import TestClient
    from sqlalchemy import Engine

    from tests.apoio_email import EnviadorEmMemoria


def test_os_quatro_casos_respondem_igual(
    cliente: TestClient,
    motor: Engine,
    emails_enviados: EnviadorEmMemoria,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    relogio = fixar_relogio_novidades(monkeypatch, T0)
    pedir_codigo(cliente, email="rui@exemplo.pt")
    pedir_codigo(cliente, email="eva@exemplo.pt")
    pedir_codigo(cliente, email="ivo@exemplo.pt")
    pedir_codigo(cliente, email="ana@exemplo.pt")
    certo_da_ana = codigo_do_ultimo_email(emails_enviados)
    errado = "000000" if certo_da_ana != "000000" else "000001"
    with SessaoOrm(motor) as sessao:
        sessao.execute(
            update(InscricaoPendente)
            .where(InscricaoPendente.email == "ivo@exemplo.pt")
            .values(tentativas_falhadas=5)
        )
        sessao.commit()

    sem_pendente = confirmar(cliente, "ninguem@exemplo.pt", errado)
    errado_ = confirmar(cliente, "rui@exemplo.pt", errado)
    esgotado = confirmar(cliente, "ivo@exemplo.pt", errado)
    # O controlo, antes de o relógio avançar: o código certo, noutro email.
    assert confirmar(cliente, "ana@exemplo.pt", certo_da_ana).status_code == 200
    relogio.instante = T0 + timedelta(minutes=15)
    expirado = confirmar(cliente, "eva@exemplo.pt", errado)

    assert sem_pendente.status_code == 400
    for outro in (errado_, esgotado, expirado):
        assert outro.status_code == sem_pendente.status_code
        assert outro.content == sem_pendente.content
