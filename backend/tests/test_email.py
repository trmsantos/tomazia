"""Testes de `app/email.py` (ADR 0027). Só 127.0.0.1 e domínios `.invalid`."""

from __future__ import annotations

import email as biblioteca_email
import email.policy
import logging
import smtplib
import socket
import ssl
from pathlib import Path

import pytest
from pydantic import SecretStr

from app.config import Definicoes
from app.email import (
    EnviadorParaPasta,
    EnviadorSmtp,
    ErroDeEnvio,
    Mensagem,
    construir_mensagem,
)
from tests.apoio_email import (
    SMTP_ORIGINAL,
    ServidorSmtpFalso,
    construir_enviador_real,
)

REMETENTE = "novidades@exemplo.invalid"
MENSAGEM = Mensagem("ana@exemplo.pt", "Olá, código", "O seu código é 123456.")


def _smtp(porta: int, seguranca: str = "starttls") -> EnviadorSmtp:
    return EnviadorSmtp(
        servidor="127.0.0.1",
        porta=porta,
        seguranca=seguranca,  # type: ignore[arg-type]
        utilizador="utilizador-falso",
        password=SecretStr("password-falsa"),
        remetente=REMETENTE,
    )


def test_construir_mensagem_so_tem_os_cinco_cabecalhos() -> None:
    m = construir_mensagem(MENSAGEM, REMETENTE)
    # `set_content` acrescenta sempre os três cabeçalhos MIME do corpo; os
    # que a app escolhe são os cinco, e nenhum outro (Bcc, Cc, Reply-To…).
    mime = {"MIME-Version", "Content-Type", "Content-Transfer-Encoding"}
    assert sorted(set(m.keys()) - mime) == [
        "Date",
        "From",
        "Message-ID",
        "Subject",
        "To",
    ]
    assert set(m.keys()) <= mime | {"Date", "From", "Message-ID", "Subject", "To"}
    assert m.get_content_type() == "text/plain"
    voltou = biblioteca_email.message_from_bytes(
        m.as_bytes(), policy=biblioteca_email.policy.default
    )
    assert voltou["Subject"] == "Olá, código"


def test_message_id_usa_o_dominio_do_remetente() -> None:
    m = construir_mensagem(MENSAGEM, REMETENTE)
    assert str(m["Message-ID"]).endswith("@exemplo.invalid>")


def test_pasta_escreve_um_eml_legivel(tmp_path: Path) -> None:
    pasta = tmp_path / "emails"
    EnviadorParaPasta(pasta, REMETENTE).enviar(MENSAGEM)
    ficheiros = list(pasta.glob("*.eml"))
    assert len(ficheiros) == 1
    lido = biblioteca_email.message_from_bytes(
        ficheiros[0].read_bytes(), policy=biblioteca_email.policy.default
    )
    assert lido["To"] == "ana@exemplo.pt"
    assert lido.get_content().strip() == MENSAGEM.corpo


def test_pasta_sem_permissao_e_erro_de_envio(tmp_path: Path) -> None:
    ficheiro = tmp_path / "ocupado"
    ficheiro.write_text("não é uma pasta")
    with pytest.raises(ErroDeEnvio):
        EnviadorParaPasta(ficheiro / "emails", REMETENTE).enviar(MENSAGEM)


def test_construir_enviador_pasta_e_smtp(tmp_path: Path) -> None:
    pasta = Definicoes(
        ambiente="desenvolvimento", data_dir=tmp_path, email_envio="pasta"
    )
    enviador = construir_enviador_real(pasta)
    assert isinstance(enviador, EnviadorParaPasta)
    smtp = Definicoes(
        ambiente="desenvolvimento",
        data_dir=tmp_path,
        email_envio="smtp",
        smtp_servidor="mail.exemplo.invalid",
        smtp_utilizador="u",
        smtp_password=SecretStr("p"),
        email_remetente=REMETENTE,
    )
    assert isinstance(construir_enviador_real(smtp), EnviadorSmtp)


def test_smtp_starttls_fala_com_o_servidor_falso(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(smtplib, "SMTP", SMTP_ORIGINAL)
    gravado: dict[str, object] = {}

    def gravador(
        self: smtplib.SMTP, *, context: ssl.SSLContext | None = None, **_: object
    ) -> tuple[int, bytes]:
        gravado["context"] = context
        gravado["timeout"] = self.timeout
        return (220, b"pronto")

    monkeypatch.setattr(smtplib.SMTP, "starttls", gravador)
    with ServidorSmtpFalso() as servidor:
        _smtp(servidor.porta).enviar(MENSAGEM)
    assert servidor.logins == [("utilizador-falso", "password-falsa")]
    assert servidor.remetentes == [REMETENTE]
    assert servidor.destinatarios == ["ana@exemplo.pt"]
    assert "Subject:" in servidor.dados[0]
    assert gravado["timeout"] == 10
    contexto = gravado["context"]
    assert isinstance(contexto, ssl.SSLContext)
    assert contexto.check_hostname is True
    assert contexto.verify_mode == ssl.CERT_REQUIRED


def test_destinatario_recusado_e_erro_de_envio_sem_o_endereco(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(smtplib, "SMTP", SMTP_ORIGINAL)
    monkeypatch.setattr(smtplib.SMTP, "starttls", lambda self, **_: (220, b""))
    with (
        ServidorSmtpFalso(recusar_destinatario=True) as servidor,
        pytest.raises(ErroDeEnvio) as info,
    ):
        _smtp(servidor.porta).enviar(MENSAGEM)
    assert "ana@exemplo.pt" not in str(info.value)
    assert info.value.__cause__ is None
    assert info.value.__suppress_context__ is True


def test_ligacao_recusada_e_erro_de_envio(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(smtplib, "SMTP", SMTP_ORIGINAL)
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        porta = s.getsockname()[1]
    with pytest.raises(ErroDeEnvio):
        _smtp(porta).enviar(MENSAGEM)


def test_quit_falhado_depois_do_envio_nao_e_erro_de_envio(
    monkeypatch: pytest.MonkeyPatch, caplog: pytest.LogCaptureFixture
) -> None:
    """F6: o email já foi aceite; um `QUIT` sem 221 não pode virar 503."""
    monkeypatch.setattr(smtplib, "SMTP", SMTP_ORIGINAL)
    monkeypatch.setattr(smtplib.SMTP, "starttls", lambda self, **_: (220, b""))
    with (
        caplog.at_level(logging.WARNING, logger="app.email"),
        ServidorSmtpFalso(responder_mal_ao_quit=True) as servidor,
    ):
        _smtp(servidor.porta).enviar(MENSAGEM)

    assert servidor.destinatarios == ["ana@exemplo.pt"]
    avisos = [r for r in caplog.records if r.levelno == logging.WARNING]
    assert len(avisos) == 1
    assert "ana@exemplo.pt" not in caplog.text
    assert "utilizador-falso" not in caplog.text


def test_falha_antes_do_envio_continua_erro_de_envio(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Controlo do F6: sem `send_message` aceite, a falha sobe."""
    monkeypatch.setattr(smtplib, "SMTP", SMTP_ORIGINAL)
    monkeypatch.setattr(smtplib.SMTP, "starttls", lambda self, **_: (220, b""))
    with (
        ServidorSmtpFalso(
            recusar_destinatario=True, responder_mal_ao_quit=True
        ) as servidor,
        pytest.raises(ErroDeEnvio),
    ):
        _smtp(servidor.porta).enviar(MENSAGEM)
