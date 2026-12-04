"""Rede de segurança: nenhum teste fala SMTP a sério."""

from __future__ import annotations

import smtplib

import pytest
from pydantic import SecretStr

import app.email
from app.email import EnviadorSmtp, Mensagem
from tests.apoio_email import EnviadorEmMemoria, SmtpProibidoNosTestes


def test_smtp_e_smtp_ssl_estao_proibidos() -> None:
    with pytest.raises(SmtpProibidoNosTestes):
        smtplib.SMTP("127.0.0.1", 25)
    with pytest.raises(SmtpProibidoNosTestes):
        smtplib.SMTP_SSL("127.0.0.1", 465)


@pytest.mark.parametrize("seguranca", ["ssl", "starttls"])
def test_enviador_smtp_nao_engole_a_proibicao(seguranca: str) -> None:
    enviador = EnviadorSmtp(
        servidor="127.0.0.1",
        porta=25,
        seguranca=seguranca,  # type: ignore[arg-type]
        utilizador="u",
        password=SecretStr("p"),
        remetente="novidades@exemplo.invalid",
    )
    with pytest.raises(SmtpProibidoNosTestes):
        enviador.enviar(Mensagem("ana@exemplo.pt", "a", "b"))


def test_controlo_positivo_obter_enviador_e_o_de_memoria(
    emails_enviados: EnviadorEmMemoria,
) -> None:
    assert app.email.obter_enviador() is emails_enviados
