"""S1 da revisão final da P-02: um email disfarçado não contorna o limite.

O `smtplib` tira os destinatários do cabeçalho `To` com o `getaddresses`,
que lê grupos («g0:vitima@…»), larga um «:» do fim e descodifica
encoded-words («=?utf-8?q?vitima?=@…»). Cada uma destas formas tinha um
`email_hash` diferente e entregava na mesma caixa: três códigos por hora
viravam doze. Agora a normalização recusa-as (422), o `construir_mensagem`
recusa-as outra vez (`ErroDeEnvio`), e o SMTP recebe sempre
`to_addrs=[para]`, nunca o que o cabeçalho diz.
"""

from __future__ import annotations

import smtplib
from email.message import EmailMessage
from typing import TYPE_CHECKING, Any

import pytest
from pydantic import SecretStr

from app.email import EnviadorParaPasta, EnviadorSmtp, ErroDeEnvio, Mensagem
from tests.apoio_novidades import pedir, pendentes

if TYPE_CHECKING:
    from pathlib import Path

    from fastapi.testclient import TestClient
    from sqlalchemy import Engine

    from tests.apoio_email import EnviadorEmMemoria

VITIMA = "vitima@exemplo.pt"
DISFARCES = [
    "g0:vitima@exemplo.pt",
    "vitima@exemplo.pt:",
    "=?utf-8?q?vitima?=@exemplo.pt",
    "vitima\\@exemplo.pt",
]
REMETENTE = "novidades@exemplo.invalid"


@pytest.mark.parametrize("email", DISFARCES)
def test_email_disfarcado_e_422_sem_pendente_nem_email(
    cliente: TestClient,
    motor: Engine,
    emails_enviados: EnviadorEmMemoria,
    email: str,
) -> None:
    resposta = pedir(cliente, email=email)

    assert resposta.status_code == 422, resposta.text
    assert resposta.json()["campo"] == "email"
    assert pendentes(motor) == []
    assert emails_enviados.mensagens == []


def test_controlo_o_endereco_limpo_e_202(
    cliente: TestClient, motor: Engine, emails_enviados: EnviadorEmMemoria
) -> None:
    assert pedir(cliente, email=VITIMA).status_code == 202
    assert len(pendentes(motor)) == 1
    assert [m.para for m in emails_enviados.mensagens] == [VITIMA]


def test_variantes_do_mesmo_endereco_nao_enviam_um_quarto_email(
    cliente: TestClient, emails_enviados: EnviadorEmMemoria
) -> None:
    for variante in ("vitima@exemplo.pt", "VITIMA@exemplo.pt", " Vitima@Exemplo.PT"):
        assert pedir(cliente, email=variante).status_code == 202

    for disfarce in DISFARCES:
        assert pedir(cliente, email=disfarce).status_code in (422, 429)

    assert [m.para for m in emails_enviados.mensagens] == [VITIMA] * 3


class _GravadorSmtp:
    """Faz de `smtplib.SMTP` e de `smtplib.SMTP_SSL`; grava o `send_message`."""

    envios: list[tuple[EmailMessage, dict[str, Any]]]

    def __init__(self, *args: object, **kwargs: object) -> None:
        pass

    def __enter__(self) -> _GravadorSmtp:
        return self

    def __exit__(self, *args: object) -> None:
        return None

    def starttls(self, **kwargs: object) -> None:
        return None

    def login(self, utilizador: str, password: str) -> None:
        return None

    def send_message(self, mensagem: EmailMessage, **kwargs: Any) -> None:
        self.envios.append((mensagem, kwargs))


def _enviador(seguranca: str) -> EnviadorSmtp:
    return EnviadorSmtp(
        servidor="127.0.0.1",
        porta=1,
        seguranca=seguranca,  # type: ignore[arg-type]
        utilizador="utilizador-falso",
        password=SecretStr("password-falsa"),
        remetente=REMETENTE,
    )


@pytest.fixture
def gravador(monkeypatch: pytest.MonkeyPatch) -> type[_GravadorSmtp]:
    _GravadorSmtp.envios = []
    monkeypatch.setattr(smtplib, "SMTP", _GravadorSmtp)
    monkeypatch.setattr(smtplib, "SMTP_SSL", _GravadorSmtp)
    return _GravadorSmtp


@pytest.mark.parametrize("seguranca", ["ssl", "starttls"])
def test_smtp_recebe_to_addrs_exatamente_para(
    gravador: type[_GravadorSmtp], seguranca: str
) -> None:
    _enviador(seguranca).enviar(Mensagem(VITIMA, "a", "b"))

    assert len(gravador.envios) == 1
    _, argumentos = gravador.envios[0]
    assert argumentos.get("to_addrs") == [VITIMA]


@pytest.mark.parametrize("seguranca", ["ssl", "starttls"])
@pytest.mark.parametrize("para", DISFARCES)
def test_smtp_recusa_destinatario_disfarcado_sem_enviar(
    gravador: type[_GravadorSmtp], seguranca: str, para: str
) -> None:
    with pytest.raises(ErroDeEnvio) as info:
        _enviador(seguranca).enviar(Mensagem(para, "a", "b"))

    assert "vitima" not in str(info.value)
    assert gravador.envios == []


@pytest.mark.parametrize("para", DISFARCES)
def test_pasta_recusa_destinatario_disfarcado_sem_escrever(
    tmp_path: Path, para: str
) -> None:
    pasta = tmp_path / "emails"
    with pytest.raises(ErroDeEnvio):
        EnviadorParaPasta(pasta, REMETENTE).enviar(Mensagem(para, "a", "b"))
    assert not pasta.exists() or list(pasta.iterdir()) == []


def test_quebra_de_linha_no_assunto_e_erro_de_envio_e_nao_500(
    gravador: type[_GravadorSmtp],
) -> None:
    with pytest.raises(ErroDeEnvio):
        _enviador("ssl").enviar(Mensagem(VITIMA, "a\nBcc: x@exemplo.pt", "b"))
    assert gravador.envios == []
