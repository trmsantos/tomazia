"""Nenhum email nem código fica em claro em `tentativas_de_novidades`."""

from __future__ import annotations

from typing import TYPE_CHECKING

from sqlalchemy import select
from sqlalchemy.orm import Session as SessaoOrm

from app.config import obter_definicoes
from app.models.novidades import TentativaDeNovidades
from app.services.novidades import hash_do_email
from tests.apoio_novidades import codigo_do_corpo, pedir, pendentes

if TYPE_CHECKING:
    import pytest
    from fastapi.testclient import TestClient
    from sqlalchemy import Engine

    from tests.apoio_email import EnviadorEmMemoria


def test_email_hash_e_o_hmac_e_nao_contem_o_email(
    cliente: TestClient, motor: Engine
) -> None:
    pedir(cliente)

    with SessaoOrm(motor) as sessao:
        (linha,) = sessao.scalars(select(TentativaDeNovidades))
    assert linha.email_hash == hash_do_email("ana@exemplo.pt")
    assert "ana" not in (linha.email_hash or "")
    assert "ana" not in linha.ip_hash
    assert "testclient" not in linha.ip_hash


def test_codigo_hash_nao_e_o_codigo(
    cliente: TestClient, motor: Engine, emails_enviados: EnviadorEmMemoria
) -> None:
    pedir(cliente)

    codigo = codigo_do_corpo(emails_enviados.mensagens[0].corpo)
    (pendente,) = pendentes(motor)
    assert pendente.codigo_hash != codigo


def test_hash_do_email_muda_com_o_segredo(monkeypatch: pytest.MonkeyPatch) -> None:
    antes = hash_do_email("ana@exemplo.pt")
    definicoes = obter_definicoes()
    monkeypatch.setattr(
        "app.services.limites.obter_definicoes",
        lambda: definicoes.model_copy(update={"segredo_sessao": "outro-" * 8}),
    )

    assert hash_do_email("ana@exemplo.pt") != antes
