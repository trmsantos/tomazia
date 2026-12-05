"""S-08: pedir o código para um email já inscrito não toca no registo.

Confirmar o email de um cliente também não o muda e não envia boas-vindas.
"""

from __future__ import annotations

from datetime import timedelta
from typing import TYPE_CHECKING

from app.models.novidades import InscricaoPendente
from app.services.novidades import hash_do_codigo
from tests.apoio_gestao import fotografia
from tests.apoio_novidades import (
    T0,
    confirmar,
    fixar_relogio_novidades,
    pedir,
    pendentes,
    semear_cliente_inscrito,
)

if TYPE_CHECKING:
    import pytest
    from fastapi.testclient import TestClient
    from sqlalchemy import Engine
    from sqlalchemy.orm import Session

    from tests.apoio_email import EnviadorEmMemoria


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


def test_confirmar_com_o_email_de_um_cliente_nao_o_muda(
    cliente: TestClient,
    motor: Engine,
    sessao: Session,
    emails_enviados: EnviadorEmMemoria,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    fixar_relogio_novidades(monkeypatch, T0)
    semear_cliente_inscrito(sessao, "ana@exemplo.pt", "T" * 43)
    sessao.add(
        InscricaoPendente(
            email="ana@exemplo.pt",
            nome="Outro Nome",
            telemovel="933333333",
            versao_termos="2026-12-04",
            consentimento_em=T0,
            codigo_hash=hash_do_codigo("123456"),
            tentativas_falhadas=0,
            expira_em=T0 + timedelta(minutes=15),
        )
    )
    sessao.commit()
    antes = fotografia(motor)["clientes"]

    resposta = confirmar(cliente, "ana@exemplo.pt", "123456")

    assert resposta.status_code == 200
    assert fotografia(motor)["clientes"] == antes
    assert pendentes(motor) == []
    assert emails_enviados.mensagens == []
