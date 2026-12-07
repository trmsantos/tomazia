"""F7 da revisão final da P-02: o nome recusa caracteres de categoria C*.

Um U+202E (inversão bidi) no nome virava o texto ao contrário na lista de
clientes da gestão e no CSV; um caracter de controlo partia a leitura.
"""

from __future__ import annotations

from typing import TYPE_CHECKING

import pytest

from app.services.novidades_entrada import MENSAGEM_NOME_COM_CARACTERES_INVALIDOS
from tests.apoio_novidades import pedir, pendentes

if TYPE_CHECKING:
    from fastapi.testclient import TestClient
    from sqlalchemy import Engine

    from tests.apoio_email import EnviadorEmMemoria


@pytest.mark.parametrize(
    "nome",
    ["Ana‮avlis", "Ana‎Silva", "Ana\u0007Silva", "Ana­Silva"],
    ids=["rlo", "lrm", "bel", "hifen-suave"],
)
def test_nome_com_caracter_de_controlo_e_422(
    cliente: TestClient,
    motor: Engine,
    emails_enviados: EnviadorEmMemoria,
    nome: str,
) -> None:
    resposta = pedir(cliente, nome=nome)

    assert resposta.status_code == 422, resposta.text
    assert resposta.json()["campo"] == "nome"
    assert resposta.json()["mensagem"] == MENSAGEM_NOME_COM_CARACTERES_INVALIDOS
    assert pendentes(motor) == []
    assert emails_enviados.mensagens == []


def test_controlo_nome_com_acentos_e_202(
    cliente: TestClient, motor: Engine, emails_enviados: EnviadorEmMemoria
) -> None:
    assert pedir(cliente, nome="Ana-Maria d'Ávila").status_code == 202
    assert [p.nome for p in pendentes(motor)] == ["Ana-Maria d'Ávila"]
