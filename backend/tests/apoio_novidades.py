"""Apoio dos testes das novidades (P-02). Só valores falsos."""

from __future__ import annotations

import importlib
import re
from datetime import UTC, datetime
from typing import TYPE_CHECKING, Any

from app.schemas.novidades import VERSAO_DOS_TERMOS
from tests.apoio_auth import CABECALHO_MUTACAO
from tests.apoio_publico import RelogioFixo

if TYPE_CHECKING:  # pragma: no cover - só para anotações
    import pytest
    from fastapi.testclient import TestClient
    from sqlalchemy import Engine
    from sqlalchemy.orm import Session

T0 = datetime(2026, 12, 4, 21, 0, tzinfo=UTC)

#: Os módulos onde `agora_utc` é lido pelo `POST /novidades`.
MODULOS_COM_RELOGIO_NOVIDADES = ("app.routers.novidades", "app.services.novidades")


def corpo_de_pedido(**campos: Any) -> dict[str, Any]:
    """Um corpo válido de `POST /novidades`; `campos` sobrepõe-se."""
    base: dict[str, Any] = {
        "nome": "Ana de Exemplo",
        "email": "ana@exemplo.pt",
        "telemovel": "912345678",
        "consentimento": True,
        "versao_termos": VERSAO_DOS_TERMOS,
        "website": "",
    }
    return {**base, **campos}


def fixar_relogio_novidades(
    monkeypatch: pytest.MonkeyPatch, instante: datetime
) -> RelogioFixo:
    """Fixa `agora_utc` nos módulos de novidades; rebenta se nenhum o tiver."""
    relogio = RelogioFixo(instante)
    encontrados: list[str] = []
    for nome in MODULOS_COM_RELOGIO_NOVIDADES:
        modulo = importlib.import_module(nome)
        if hasattr(modulo, "agora_utc"):
            monkeypatch.setattr(modulo, "agora_utc", relogio)
            encontrados.append(nome)
    if not encontrados:
        raise AssertionError(
            f"nenhum de {list(MODULOS_COM_RELOGIO_NOVIDADES)} tem `agora_utc`"
        )
    return relogio


def pedir(cliente: TestClient, **campos: Any) -> Any:
    return cliente.post(
        "/novidades", json=corpo_de_pedido(**campos), headers=CABECALHO_MUTACAO
    )


def confirmar(
    cliente: TestClient, email: str = "ana@exemplo.pt", codigo: str = "123456"
) -> Any:
    return cliente.post(
        "/novidades/confirmar",
        json={"email": email, "codigo": codigo},
        headers=CABECALHO_MUTACAO,
    )


def cancelar(cliente: TestClient, token: str) -> Any:
    return cliente.post(
        "/novidades/cancelar", json={"token": token}, headers=CABECALHO_MUTACAO
    )


def pedir_codigo(cliente: TestClient, **campos: Any) -> Any:
    """Pede o código (espera 202) e devolve a resposta."""
    resposta = pedir(cliente, **campos)
    assert resposta.status_code == 202, resposta.text
    return resposta


def codigo_do_ultimo_email(emails: Any) -> str:
    return codigo_do_corpo(emails.mensagens[-1].corpo)


def token_do_ultimo_email(emails: Any) -> str:
    achado = re.search(r"#(\S+)$", emails.mensagens[-1].corpo)
    assert achado is not None, "o último email não tem ligação de cancelar"
    return achado.group(1)


def pendentes(motor: Engine) -> list[Any]:
    """Os pendentes, lidos por uma ligação nova."""
    from sqlalchemy import select
    from sqlalchemy.orm import Session as SessaoOrm

    from app.models.novidades import InscricaoPendente

    with SessaoOrm(motor) as sessao:
        return list(sessao.scalars(select(InscricaoPendente).order_by("id")))


def semear_cliente_inscrito(sessao: Session, email: str, token: str) -> None:
    from tests.apoio_gestao import semear_cliente_com

    semear_cliente_com(sessao, 1, email=email, token_cancelar=token)


def codigo_do_corpo(corpo: str) -> str:
    achado = re.search(r"\b(\d{6})\b", corpo)
    assert achado is not None, "o corpo do email não tem um código de 6 dígitos"
    return achado.group(1)


def semear_tentativas(
    sessao: Session,
    tipo: str,
    quandos: list[datetime],
    *,
    ip_hash: str,
    email_hashes: list[str | None] | None = None,
) -> None:
    """Grava uma linha de `tentativas_de_novidades` por instante em `quandos`.

    `email_hashes`, quando dado, tem o mesmo tamanho de `quandos`; sem ele,
    cada linha leva um `email_hash` próprio (`semente-<n>`), porque só o
    isco é que não tem email.
    """
    from app.models.novidades import TentativaDeNovidades

    if email_hashes is None:
        email_hashes = [f"semente-{n}" for n in range(len(quandos))]
    assert len(email_hashes) == len(quandos)
    for quando, email_hash in zip(quandos, email_hashes, strict=True):
        sessao.add(
            TentativaDeNovidades(
                tipo=tipo, ip_hash=ip_hash, email_hash=email_hash, criada_em=quando
            )
        )
    sessao.commit()


def contar(motor: Engine) -> int:
    """Quantas linhas há em `tentativas_de_novidades`, por uma ligação nova."""
    from sqlalchemy import func, select
    from sqlalchemy.orm import Session as SessaoOrm

    from app.models.novidades import TentativaDeNovidades

    with SessaoOrm(motor) as sessao:
        return (
            sessao.scalar(select(func.count()).select_from(TentativaDeNovidades)) or 0
        )
