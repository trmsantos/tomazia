"""A gestão arruma os pendentes expirados e as tentativas velhas (P-02).

Limpeza preguiçosa: `GET /gestao/clientes` e `GET /gestao/resumo` chamam
`limpar_expirados` antes de lerem. Os pendentes nunca contam como clientes.
"""

from __future__ import annotations

from datetime import timedelta
from typing import TYPE_CHECKING

from app.models.tipos import agora_utc
from tests.apoio_novidades import contar, pendentes, semear_tentativas

if TYPE_CHECKING:
    from fastapi.testclient import TestClient
    from sqlalchemy import Engine
    from sqlalchemy.orm import Session


def _semear(sessao: Session) -> None:
    from app.models.novidades import InscricaoPendente

    agora = agora_utc()
    for email, expira in (
        ("expirado@exemplo.pt", agora - timedelta(minutes=1)),
        ("valido@exemplo.pt", agora + timedelta(minutes=10)),
    ):
        sessao.add(
            InscricaoPendente(
                email=email,
                nome="Pendente",
                telemovel=None,
                versao_termos="v1",
                consentimento_em=agora,
                codigo_hash="0" * 64,
                expira_em=expira,
            )
        )
    sessao.commit()
    semear_tentativas(sessao, "codigo", [agora - timedelta(hours=25)], ip_hash="i" * 64)


def _verificar_arrumado(motor: Engine) -> None:
    assert [p.email for p in pendentes(motor)] == ["valido@exemplo.pt"]
    assert contar(motor) == 0


def test_listar_clientes_apaga_pendentes_expirados_e_tentativas_velhas(
    gestao: TestClient, sessao: Session, motor: Engine
) -> None:
    _semear(sessao)
    assert gestao.get("/gestao/clientes").status_code == 200
    _verificar_arrumado(motor)


def test_resumo_tambem_arruma(
    gestao: TestClient, sessao: Session, motor: Engine
) -> None:
    _semear(sessao)
    assert gestao.get("/gestao/resumo").status_code == 200
    _verificar_arrumado(motor)


def test_resumo_nao_conta_pendentes_como_novos_registos(
    sessao_de_admin: TestClient, sessao: Session
) -> None:
    _semear(sessao)
    resposta = sessao_de_admin.get("/gestao/resumo")
    assert resposta.json()["novos_registos"] == 0
