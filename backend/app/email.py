"""Envio de email das novidades (ADR 0027).

Porque não há biblioteca: a `smtplib` e o `email` da biblioteca-padrão
chegam para texto simples por SMTP, e uma dependência nova só se justifica
quando a biblioteca-padrão não chega (regra 8 do `CLAUDE.md`).

Porque não há `BackgroundTasks`: a app corre no Passenger através do
a2wsgi, onde uma tarefa de fundo pode ser cortada com a resposta e a falha
perde-se sem ninguém a ver. O envio é feito dentro do pedido, e uma falha
sobe como `ErroDeEnvio` para o chamador a tratar (regra 10: "não enviei" e
"não consegui enviar" não podem dar o mesmo resultado).

Porque se levanta `from None`: uma exceção da `smtplib` pode trazer o
endereço do destinatário (`SMTPRecipientsRefused`). O `ErroDeEnvio` leva só
o nome da classe, e a causa original é descartada para o endereço não
chegar aos registos por `__cause__` nem por `__context__` suprimido.

O certificado do servidor é sempre verificado (`ssl.create_default_context()`).
"""

from __future__ import annotations

import smtplib
import ssl
import uuid
from datetime import UTC, datetime
from email.message import EmailMessage
from email.policy import SMTP as POLITICA_SMTP
from email.utils import format_datetime, make_msgid
from pathlib import Path
from typing import Literal, NamedTuple, Protocol

from pydantic import SecretStr

from app.config import Definicoes, obter_definicoes

TIMEOUT_SMTP_SEGUNDOS = 10


class Mensagem(NamedTuple):
    para: str
    assunto: str
    corpo: str  # texto simples


class ErroDeEnvio(Exception):
    """Falha de envio. `str()` nunca leva o endereço."""


class Enviador(Protocol):
    def enviar(self, mensagem: Mensagem) -> None:
        """Envia a mensagem. Levanta `ErroDeEnvio`."""
        ...


def construir_mensagem(mensagem: Mensagem, remetente: str) -> EmailMessage:
    """Levanta `ValueError` se um cabeçalho tiver CR ou LF."""
    resultado = EmailMessage(policy=POLITICA_SMTP)
    resultado["From"] = remetente
    resultado["To"] = mensagem.para
    resultado["Subject"] = mensagem.assunto
    resultado["Date"] = format_datetime(datetime.now(UTC))
    resultado["Message-ID"] = make_msgid(domain=remetente.rpartition("@")[2])
    resultado.set_content(mensagem.corpo)
    return resultado


class EnviadorSmtp:
    def __init__(
        self,
        *,
        servidor: str,
        porta: int,
        seguranca: Literal["ssl", "starttls"],
        utilizador: str,
        password: SecretStr,
        remetente: str,
    ) -> None:
        self._servidor = servidor
        self._porta = porta
        self._seguranca = seguranca
        self._utilizador = utilizador
        self._password = password
        self._remetente = remetente

    def enviar(self, mensagem: Mensagem) -> None:
        pronta = construir_mensagem(mensagem, self._remetente)
        contexto = ssl.create_default_context()
        try:
            if self._seguranca == "ssl":
                with smtplib.SMTP_SSL(
                    self._servidor,
                    self._porta,
                    timeout=TIMEOUT_SMTP_SEGUNDOS,
                    context=contexto,
                ) as ligacao:
                    ligacao.login(self._utilizador, self._password.get_secret_value())
                    ligacao.send_message(pronta)
            else:
                with smtplib.SMTP(
                    self._servidor, self._porta, timeout=TIMEOUT_SMTP_SEGUNDOS
                ) as ligacao:
                    ligacao.starttls(context=contexto)
                    ligacao.login(self._utilizador, self._password.get_secret_value())
                    ligacao.send_message(pronta)
        except (smtplib.SMTPException, OSError) as erro:
            raise ErroDeEnvio(type(erro).__name__) from None


class EnviadorParaPasta:
    """Desenvolvimento: escreve cada email num `.eml` em vez de o enviar."""

    def __init__(self, pasta: Path, remetente: str) -> None:
        self._pasta = pasta
        self._remetente = remetente

    def enviar(self, mensagem: Mensagem) -> None:
        pronta = construir_mensagem(mensagem, self._remetente)
        agora = datetime.now(UTC).strftime("%Y%m%dT%H%M%S")
        try:
            self._pasta.mkdir(parents=True, exist_ok=True)
            (self._pasta / f"{agora}-{uuid.uuid4()}.eml").write_bytes(pronta.as_bytes())
        except OSError as erro:
            raise ErroDeEnvio(type(erro).__name__) from None


def construir_enviador(definicoes: Definicoes) -> Enviador:
    if definicoes.email_envio == "pasta":
        return EnviadorParaPasta(definicoes.emails_dir, definicoes.email_remetente)
    return EnviadorSmtp(
        servidor=definicoes.smtp_servidor,
        porta=definicoes.smtp_porta,
        seguranca=definicoes.smtp_seguranca,
        utilizador=definicoes.smtp_utilizador,
        password=definicoes.smtp_password,
        remetente=definicoes.email_remetente,
    )


def obter_enviador() -> Enviador:
    return construir_enviador(obter_definicoes())
