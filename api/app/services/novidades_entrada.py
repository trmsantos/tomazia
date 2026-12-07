"""Normalização e validação da entrada das novidades (P-02, desenho 7.6 e 7.7).

Sem `email-validator`: a única prova de que um email serve é o código
chegar lá. Aqui só se recusa o que não pode ser um endereço, ou o que
poderia virar dois destinatários.
"""

from __future__ import annotations

import re
import unicodedata
from dataclasses import dataclass

from app.email import endereco_sobrevive_ao_cabecalho
from app.erros import ErroDaApi
from app.schemas.novidades import VERSAO_DOS_TERMOS, PedidoNovidades

MENSAGEM_NOME_EM_FALTA = "Escreve o teu nome."
MENSAGEM_NOME_LONGO = "O nome tem no máximo 80 caracteres."
MENSAGEM_NOME_COM_CARACTERES_INVALIDOS = "Escreve o teu nome só com letras, espaços e sinais comuns, sem caracteres escondidos."
MENSAGEM_EMAIL_INVALIDO = (
    "Este email não parece completo. Confirma se está bem escrito."
)
MENSAGEM_TELEMOVEL_INVALIDO = (
    "O telemóvel tem de ter 9 dígitos e começar por 91, 92, 93 ou 96."
)
MENSAGEM_SEM_CONSENTIMENTO = "Para te inscreveres, marca a caixa do consentimento."
MENSAGEM_TERMOS_DESATUALIZADOS = (
    "Os termos mudaram entretanto. Recarrega a página e tenta outra vez."
)

_NOME_MAXIMO = 80
_EMAIL_MAXIMO = 254
_LOCAL_MAXIMO = 64
# Separam destinatários ou abrem formas "Nome <a@b>" / comentários; o «:»
# abre um grupo e o «\\» escapa (S1 da revisão final da P-02).
_EMAIL_PROIBIDOS = frozenset(',;<>"()[]:\\')
# Abre uma encoded-word, que o `getaddresses` descodifica noutro endereço.
_EMAIL_SEQUENCIAS_PROIBIDAS = ("=?",)
_TELEMOVEL = re.compile(r"^9[1236][0-9]{7}$")


@dataclass(frozen=True)
class Inscricao:
    nome: str
    email: str
    telemovel: str | None
    versao_termos: str


def _invalido(campo: str, mensagem: str) -> ErroDaApi:
    return ErroDaApi(422, "dados_invalidos", mensagem, campo=campo)


def normalizar_nome(valor: str) -> str:
    nome = unicodedata.normalize("NFC", valor).strip()
    if not nome:
        raise _invalido("nome", MENSAGEM_NOME_EM_FALTA)
    if len(nome) > _NOME_MAXIMO:
        raise _invalido("nome", MENSAGEM_NOME_LONGO)
    # Controlo, formatação (bidi como U+202E), privados e por atribuir: o nome
    # aparece na gestão e no CSV, onde estes viram o texto ou partem a linha.
    if any(unicodedata.category(c).startswith("C") for c in nome):
        raise _invalido("nome", MENSAGEM_NOME_COM_CARACTERES_INVALIDOS)
    return nome


def normalizar_email(valor: str) -> str:
    email = unicodedata.normalize("NFC", valor).strip().lower()
    if len(email) > _EMAIL_MAXIMO:
        raise _invalido("email", MENSAGEM_EMAIL_INVALIDO)
    for c in email:
        if (
            c.isspace()
            or unicodedata.category(c).startswith("C")
            or c in _EMAIL_PROIBIDOS
        ):
            raise _invalido("email", MENSAGEM_EMAIL_INVALIDO)
    if email.count("@") != 1:
        raise _invalido("email", MENSAGEM_EMAIL_INVALIDO)
    if any(sequencia in email for sequencia in _EMAIL_SEQUENCIAS_PROIBIDAS):
        raise _invalido("email", MENSAGEM_EMAIL_INVALIDO)
    local, dominio = email.split("@")
    if not local or len(local) > _LOCAL_MAXIMO or not dominio or "." not in dominio:
        raise _invalido("email", MENSAGEM_EMAIL_INVALIDO)
    # O mesmo endereço que o `smtplib` leria no `To`: um só, igual, sem
    # defeitos (fora o do local não-ASCII, ver `app.email`).
    if not endereco_sobrevive_ao_cabecalho(email):
        raise _invalido("email", MENSAGEM_EMAIL_INVALIDO)
    return email


def normalizar_telemovel(valor: str | None) -> str | None:
    if valor is None:
        return None
    limpo = "".join(c for c in valor if not (c.isspace() or c in ".-"))
    if not limpo:
        return None
    for prefixo in ("+351", "00351"):
        if limpo.startswith(prefixo):
            limpo = limpo[len(prefixo) :]
            break
    if not _TELEMOVEL.fullmatch(limpo):
        raise _invalido("telemovel", MENSAGEM_TELEMOVEL_INVALIDO)
    return limpo


def validar_pedido(pedido: PedidoNovidades) -> Inscricao:
    """Ordem dos erros: nome, email, telemóvel, consentimento (422), termos (409)."""
    nome = normalizar_nome(pedido.nome)
    email = normalizar_email(pedido.email)
    telemovel = normalizar_telemovel(pedido.telemovel)
    if pedido.consentimento is not True:
        raise _invalido("consentimento", MENSAGEM_SEM_CONSENTIMENTO)
    if pedido.versao_termos != VERSAO_DOS_TERMOS:
        raise ErroDaApi(409, "termos_desatualizados", MENSAGEM_TERMOS_DESATUALIZADOS)
    return Inscricao(
        nome=nome,
        email=email,
        telemovel=telemovel,
        versao_termos=pedido.versao_termos,
    )
