"""Configuração da aplicação, lida de variáveis de ambiente.

Os valores por omissão são seguros para desenvolvimento local: apontam
para pastas e ficheiros dentro de `./var`, nunca para a base de dados
antiga nem para segredos reais. Em produção, as variáveis de ambiente
reais (definidas no `.env` do servidor, nunca neste repositório)
sobrepõem-se a estes valores.
"""

from __future__ import annotations

import os
from functools import lru_cache
from pathlib import Path
from typing import Any, Literal
from urllib.parse import urlsplit

from pydantic import SecretStr, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

from app.caminhos import RAIZ_APP

SEGREDO_SESSAO_OMISSAO = "desenvolvimento-sem-segredo"
SEGREDO_SESSAO_PLACEHOLDER_ENV_EXAMPLE = "<gera-um-segredo-com-o-comando-acima>"
SEGREDO_SESSAO_TAMANHO_MINIMO = 32
SMTP_PASSWORD_PLACEHOLDER_ENV_EXAMPLE = "<password-da-caixa-newsletter>"

MENSAGEM_AMBIENTE_OBRIGATORIO = (
    "A variável de ambiente AMBIENTE é obrigatória; os valores aceites são "
    "'desenvolvimento' ou 'producao'. Define-a no ficheiro de ambiente "
    "(`.env` em desenvolvimento, o `.env` do servidor em produção) antes de "
    "voltar a correr este comando."
)


def caminho_ficheiro_de_ambiente() -> Path:
    """Resolve o ficheiro de ambiente a usar, sempre para um caminho absoluto.

    Se `TOMAZIA_ENV_FILE` estiver definida, usa-a; senão, usa `RAIZ_APP /
    ".env"` — a pasta que contém o pacote `app` (`backend/` em
    desenvolvimento, `tomazia_api/` em produção), não a pasta de trabalho
    do processo. Isto é o que permite ao `passenger_wsgi.py` fazer
    `os.chdir(BASE_DIR)` sem que `Definicoes` passe a procurar o `.env` na
    pasta de trabalho errada, e o que permite aos testes isolarem-se do
    `.env` real do repositório apontando `TOMAZIA_ENV_FILE` para um
    caminho inexistente, independentemente da pasta de trabalho.

    Um valor relativo em `TOMAZIA_ENV_FILE` continuaria relativo à pasta de
    trabalho do processo nesse preciso momento se não passasse por
    `.resolve()` aqui — é esta chamada que garante o caminho absoluto, não
    o facto de a variável "parecer" vir de outro lado.
    """
    variavel = os.environ.get("TOMAZIA_ENV_FILE")
    if variavel:
        return Path(variavel).resolve()
    return RAIZ_APP / ".env"


def _normalizar_segredo_para_comparacao(valor: str) -> str:
    """Normaliza um segredo só para o comparar com valores inseguros conhecidos.

    Tira espaços nas pontas, tira os sinais `<` e `>` que sobram de quem
    copiou o placeholder do `.env.example` e apagou só parte dele, e
    ignora maiúsculas/minúsculas. Usa-se apenas para decidir se o valor é
    o de omissão ou o placeholder; o `segredo_sessao` guardado nunca passa
    por esta normalização.
    """
    return valor.strip().strip("<>").strip().lower()


class Definicoes(BaseSettings):
    """Definições da aplicação, lidas de variáveis de ambiente."""

    model_config = SettingsConfigDict(env_file_encoding="utf-8", extra="ignore")

    # Sem valor por omissão, de propósito (achado da quarta ronda de
    # correções da F1-02): com um valor por omissão qualquer, um ficheiro de
    # ambiente vazio, só com comentários, sem a linha AMBIENTE, ou com uma
    # gralha na chave (que `extra="ignore"` engole em silêncio) arrancava
    # sempre em desenvolvimento — com o segredo de desenvolvimento publicado
    # no repositório e a documentação toda aberta, mesmo com um ficheiro de
    # ambiente que existe e passa as guardas de `passenger_wsgi.py`. Tornar o
    # campo obrigatório fecha isto em `Definicoes`, não só no Passenger: também
    # protege o SSH, `python -m app.openapi`, o Alembic e scripts futuros que
    # importem `app.config` diretamente.
    ambiente: Literal["desenvolvimento", "producao"]
    data_dir: Path = Path("./var")
    media_dir: Path = Path("./var/media")
    base_dados_url: str = "sqlite:///./var/dev.db"
    segredo_sessao: str = SEGREDO_SESSAO_OMISSAO
    # ADR 0017: vazio por omissão = nunca confiar no `X-Forwarded-For` = o
    # lado seguro. Só passa a ter um valor com uma linha no `.env` do
    # servidor, depois de medido se há proxy à frente da app (F1-05). Uma
    # string só, não uma lista: `pydantic-settings` leria uma lista a
    # partir de uma variável de ambiente como JSON, e `.env` não é JSON.
    # `app/rede.py` é quem a separa por vírgulas.
    proxies_de_confianca: str = ""
    # ADR 0027: email das novidades. Em desenvolvimento, "pasta" escreve os
    # emails em `emails_dir` em vez de os enviar; em produção só "smtp".
    email_envio: Literal["smtp", "pasta"] = "pasta"
    smtp_servidor: str = ""
    smtp_porta: int = 465
    smtp_seguranca: Literal["ssl", "starttls"] = "ssl"
    smtp_utilizador: str = ""
    smtp_password: SecretStr = SecretStr("")
    email_remetente: str = ""
    url_publica: str = ""

    @property
    def pendentes_dir(self) -> Path:
        return self.data_dir / "pendentes"

    @property
    def backups_dir(self) -> Path:
        return self.data_dir / "backups"

    @field_validator("url_publica")
    @classmethod
    def _tirar_espacos_ao_url_publica(cls, valor: str) -> str:
        return valor.strip()

    @property
    def emails_dir(self) -> Path:
        return self.data_dir / "emails"

    @model_validator(mode="before")
    @classmethod
    def _exigir_ambiente(cls, dados: Any) -> Any:
        """Troca o "Field required" genérico do pydantic por uma mensagem em PT-PT.

        Corre antes da validação de campos, sobre o dicionário já composto
        pelas fontes de `pydantic-settings` (ficheiro de ambiente e
        variáveis de processo); por isso `dados.get("ambiente")` aqui reflete
        exatamente o que `Literal["desenvolvimento", "producao"]` veria a
        seguir — incluindo os casos em que `ambiente` nunca chega a existir
        no dicionário (ficheiro vazio, só com comentários, sem a linha
        AMBIENTE, ou com uma gralha na chave que `extra="ignore"` engoliu).
        """
        if isinstance(dados, dict) and not dados.get("ambiente"):
            raise ValueError(MENSAGEM_AMBIENTE_OBRIGATORIO)
        return dados

    @model_validator(mode="after")
    def _impedir_segredo_omissao_em_producao(self) -> Definicoes:
        if self.ambiente != "producao":
            return self

        segredo = self.segredo_sessao.strip()
        segredo_normalizado = _normalizar_segredo_para_comparacao(self.segredo_sessao)
        omissao_normalizada = _normalizar_segredo_para_comparacao(
            SEGREDO_SESSAO_OMISSAO
        )
        placeholder_normalizado = _normalizar_segredo_para_comparacao(
            SEGREDO_SESSAO_PLACEHOLDER_ENV_EXAMPLE
        )
        invalido = (
            not segredo_normalizado
            or segredo_normalizado in (omissao_normalizada, placeholder_normalizado)
            or len(segredo) < SEGREDO_SESSAO_TAMANHO_MINIMO
        )
        if invalido:
            raise ValueError(
                "Em produção é obrigatório definir SEGREDO_SESSAO com um "
                "valor próprio, com pelo menos "
                f"{SEGREDO_SESSAO_TAMANHO_MINIMO} caracteres; o valor de "
                "omissão de desenvolvimento e o placeholder do "
                "`.env.example` não são seguros. Gera um valor próprio com "
                "o comando descrito em `backend/.env.example`: "
                'python -c "import secrets; '
                'print(secrets.token_urlsafe(48))"'
            )
        return self

    @model_validator(mode="after")
    def _exigir_email_em_producao(self) -> Definicoes:
        if self.ambiente != "producao":
            return self

        falhas: list[str] = []
        if self.email_envio != "smtp":
            falhas.append("EMAIL_ENVIO tem de ser 'smtp'")
        obrigatorias = {
            "SMTP_SERVIDOR": self.smtp_servidor,
            "SMTP_UTILIZADOR": self.smtp_utilizador,
            "SMTP_PASSWORD": self.smtp_password.get_secret_value(),
            "EMAIL_REMETENTE": self.email_remetente,
            "URL_PUBLICA": self.url_publica,
        }
        for nome, valor in obrigatorias.items():
            if not valor.strip():
                falhas.append(f"{nome} está vazio")

        password = self.smtp_password.get_secret_value()
        if password.strip() and _normalizar_segredo_para_comparacao(
            password
        ) == _normalizar_segredo_para_comparacao(SMTP_PASSWORD_PLACEHOLDER_ENV_EXAMPLE):
            falhas.append(
                "SMTP_PASSWORD ainda é o marcador do `.env.example`; "
                "usa a password da caixa criada no cPanel"
            )

        url = self.url_publica.strip()
        if url:
            partes = urlsplit(url)
            if (
                partes.scheme != "https"
                or not partes.netloc
                or partes.path
                or partes.query
                or partes.fragment
            ):
                falhas.append(
                    "URL_PUBLICA tem de ser https, sem barra final nem caminho "
                    "(por exemplo https://bardatomazia.pt)"
                )

        if falhas:
            raise ValueError(
                "Em produção o email das novidades tem de estar configurado: "
                + "; ".join(falhas)
                + ". Vê o modelo em `backend/.env.example`."
            )
        return self


@lru_cache
def obter_definicoes() -> Definicoes:
    # O mypy sintetiza o `__init__` de `Definicoes` a partir dos campos
    # (PEP 681) e por isso não vê `_env_file`, uma chave privada que o
    # `BaseSettings` aceita em runtime para escolher o ficheiro de
    # ambiente a carregar.
    return Definicoes(_env_file=caminho_ficheiro_de_ambiente())  # type: ignore[call-arg]
