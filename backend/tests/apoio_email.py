"""Apoio dos testes do email das novidades (ADR 0027).

Só valores falsos, com o domínio reservado `.invalid`.
"""

from __future__ import annotations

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
