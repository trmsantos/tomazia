"""Apoio dos testes do email das novidades (ADR 0027).

Só valores falsos, com o domínio reservado `.invalid`.
"""

from __future__ import annotations

import base64
import smtplib
import socketserver
import threading
from types import TracebackType
from typing import Any

import app.email
from app.email import ErroDeEnvio, Mensagem

# Capturados à importação, antes de a fixture `_smtp_proibido` os trocar.
SMTP_ORIGINAL = smtplib.SMTP
construir_enviador_real = app.email.construir_enviador


class SmtpProibidoNosTestes(AssertionError):
    """Um teste tentou falar SMTP a sério.

    É um `AssertionError` de propósito: o `EnviadorSmtp` só apanha
    `SMTPException` e `OSError`, por isso não a engole.
    """


class EnviadorEmMemoria:
    """Guarda as mensagens em vez de as enviar. `falhar` simula uma falha."""

    def __init__(self) -> None:
        self.mensagens: list[Mensagem] = []
        self.falhar = False

    def enviar(self, mensagem: Mensagem) -> None:
        if self.falhar:
            raise ErroDeEnvio("falha simulada")
        self.mensagens.append(mensagem)


class _Manipulador(socketserver.StreamRequestHandler):
    server: Any

    def _responder(self, linha: str) -> None:
        self.wfile.write(linha.encode() + b"\r\n")
        self.wfile.flush()

    def handle(self) -> None:
        estado: ServidorSmtpFalso = self.server.estado
        self._responder("220 falso ESMTP")
        while True:
            bruto = self.rfile.readline()
            if not bruto:
                return
            linha = bruto.decode(errors="replace").rstrip("\r\n")
            comando = linha.split(" ", 1)[0].upper()
            if comando == "EHLO":
                self._responder("250-falso")
                self._responder("250-AUTH PLAIN")
                self._responder("250 STARTTLS")
            elif comando == "AUTH":
                partes = linha.split(" ")
                dados = base64.b64decode(partes[2]).split(b"\0")
                estado.logins.append((dados[1].decode(), dados[2].decode()))
                self._responder("235 2.7.0 autenticado")
            elif comando == "MAIL":
                estado.remetentes.append(linha.split(":", 1)[1].split()[0].strip("<>"))
                self._responder("250 ok")
            elif comando == "RCPT":
                if estado.recusar_destinatario:
                    self._responder("550 destinatario recusado")
                else:
                    estado.destinatarios.append(
                        linha.split(":", 1)[1].strip().strip("<>")
                    )
                    self._responder("250 ok")
            elif comando == "DATA":
                self._responder("354 envie")
                linhas: list[str] = []
                while True:
                    parte = self.rfile.readline().decode(errors="replace")
                    if parte in ("", ".\r\n"):
                        break
                    linhas.append(parte)
                estado.dados.append("".join(linhas))
                self._responder("250 aceite")
            elif comando == "RSET":
                self._responder("250 ok")
            elif comando == "QUIT":
                if estado.responder_mal_ao_quit:
                    self._responder("451 4.3.0 falha no fim")
                else:
                    self._responder("221 adeus")
                return
            else:
                self._responder("502 comando desconhecido")


class _Servidor(socketserver.ThreadingTCPServer):
    daemon_threads = True
    allow_reuse_address = True
    estado: ServidorSmtpFalso


class ServidorSmtpFalso:
    """Servidor SMTP falso em 127.0.0.1, porta escolhida pelo sistema."""

    def __init__(
        self,
        *,
        recusar_destinatario: bool = False,
        responder_mal_ao_quit: bool = False,
    ) -> None:
        self.recusar_destinatario = recusar_destinatario
        self.responder_mal_ao_quit = responder_mal_ao_quit
        self.logins: list[tuple[str, str]] = []
        self.remetentes: list[str] = []
        self.destinatarios: list[str] = []
        self.dados: list[str] = []
        self._servidor = _Servidor(("127.0.0.1", 0), _Manipulador)
        self._servidor.estado = self
        self._thread = threading.Thread(
            target=self._servidor.serve_forever, daemon=True
        )

    @property
    def porta(self) -> int:
        return int(self._servidor.server_address[1])

    def __enter__(self) -> ServidorSmtpFalso:
        self._thread.start()
        return self

    def __exit__(
        self,
        tipo: type[BaseException] | None,
        erro: BaseException | None,
        rasto: TracebackType | None,
    ) -> None:
        self._servidor.shutdown()
        self._servidor.server_close()
        self._thread.join(timeout=5)


AMBIENTE_DE_EMAIL_DE_PRODUCAO: dict[str, str] = {
    "EMAIL_ENVIO": "smtp",
    "SMTP_SERVIDOR": "mail.exemplo.invalid",
    "SMTP_PORTA": "465",
    "SMTP_SEGURANCA": "ssl",
    "SMTP_UTILIZADOR": "novidades@exemplo.invalid",
    "SMTP_PASSWORD": "password-de-teste-nunca-usada",
    "EMAIL_REMETENTE": "novidades@exemplo.invalid",
    "URL_PUBLICA": "https://exemplo.invalid",
}

# As mesmas variáveis, como linhas de um `.env` escrito à mão.
LINHAS_DE_EMAIL_DE_PRODUCAO: list[str] = [
    f"{chave}={valor}" for chave, valor in AMBIENTE_DE_EMAIL_DE_PRODUCAO.items()
]
