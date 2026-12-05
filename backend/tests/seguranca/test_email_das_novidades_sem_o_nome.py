"""O nome é texto livre de um anónimo: nunca entra num email do site."""

from __future__ import annotations

from typing import TYPE_CHECKING

from tests.apoio_novidades import pedir, semear_cliente_inscrito

if TYPE_CHECKING:
    from fastapi.testclient import TestClient
    from sqlalchemy.orm import Session

    from tests.apoio_email import EnviadorEmMemoria

NOME_DE_SPAM = "Ganha um iPhone em http://spam.exemplo"


def test_nem_o_codigo_nem_o_ja_inscrito_levam_o_nome(
    cliente: TestClient, sessao: Session, emails_enviados: EnviadorEmMemoria
) -> None:
    semear_cliente_inscrito(sessao, "rui@exemplo.pt", "T" * 43)

    assert pedir(cliente, nome=NOME_DE_SPAM).status_code == 202
    assert pedir(cliente, nome=NOME_DE_SPAM, email="rui@exemplo.pt").status_code == 202

    assert len(emails_enviados.mensagens) == 2
    for mensagem in emails_enviados.mensagens:
        texto = mensagem.assunto + "\n" + mensagem.corpo
        for proibido in (NOME_DE_SPAM, "http://spam", "iPhone"):
            assert proibido not in texto
