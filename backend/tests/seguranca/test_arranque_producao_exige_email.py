"""Em produção a app recusa arrancar sem o email das novidades (ADR 0027).

Cada caso parte de uma produção completa e muda uma coisa só.
"""

from __future__ import annotations

import importlib
import sys
from collections.abc import Iterator

import pydantic
import pytest

from tests.apoio_email import AMBIENTE_DE_EMAIL_DE_PRODUCAO

SEGREDO = "s" * 48
PASSWORD_DE_TESTE = AMBIENTE_DE_EMAIL_DE_PRODUCAO["SMTP_PASSWORD"]


@pytest.fixture(autouse=True)
def _isolar_app_main() -> Iterator[None]:
    sys.modules.pop("app.main", None)
    yield
    sys.modules.pop("app.main", None)


def _producao(monkeypatch: pytest.MonkeyPatch, **alteracoes: str | None) -> None:
    """Põe a produção completa; `None` apaga a variável."""
    monkeypatch.setenv("AMBIENTE", "producao")
    monkeypatch.setenv("SEGREDO_SESSAO", SEGREDO)
    for chave, valor in AMBIENTE_DE_EMAIL_DE_PRODUCAO.items():
        monkeypatch.setenv(chave, valor)
    for chave, valor in alteracoes.items():
        if valor is None:
            monkeypatch.delenv(chave, raising=False)
        else:
            monkeypatch.setenv(chave, valor)
    from app.config import obter_definicoes

    obter_definicoes.cache_clear()


def test_com_tudo_arranca(monkeypatch: pytest.MonkeyPatch) -> None:
    _producao(monkeypatch)
    from app.config import obter_definicoes

    obter_definicoes()


@pytest.mark.parametrize("valor", ["", None])
@pytest.mark.parametrize(
    "variavel",
    [
        "SMTP_SERVIDOR",
        "SMTP_UTILIZADOR",
        "SMTP_PASSWORD",
        "EMAIL_REMETENTE",
        "URL_PUBLICA",
    ],
)
def test_falta_uma_obrigatoria_rebenta_e_diz_qual(
    monkeypatch: pytest.MonkeyPatch, variavel: str, valor: str | None
) -> None:
    _producao(monkeypatch, **{variavel: valor})
    from app.config import obter_definicoes

    with pytest.raises(pydantic.ValidationError) as erro:
        obter_definicoes()
    assert variavel in str(erro.value)


def test_obrigatoria_so_com_espacos_rebenta_e_diz_qual(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _producao(monkeypatch, SMTP_SERVIDOR="   ")
    from app.config import obter_definicoes

    with pytest.raises(pydantic.ValidationError) as erro:
        obter_definicoes()
    assert "SMTP_SERVIDOR" in str(erro.value)


def test_url_publica_com_espacos_fica_sem_espacos_e_arranca(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _producao(monkeypatch, URL_PUBLICA=" https://exemplo.invalid ")
    from app.config import obter_definicoes

    assert obter_definicoes().url_publica == "https://exemplo.invalid"


def test_duas_falhas_juntas_aparecem_na_mesma_mensagem(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _producao(monkeypatch, SMTP_SERVIDOR="", EMAIL_ENVIO="pasta")
    from app.config import obter_definicoes

    with pytest.raises(pydantic.ValidationError) as erro:
        obter_definicoes()
    assert len(erro.value.errors()) == 1
    assert "SMTP_SERVIDOR" in str(erro.value)
    assert "EMAIL_ENVIO" in str(erro.value)


def test_email_envio_pasta_rebenta(monkeypatch: pytest.MonkeyPatch) -> None:
    _producao(monkeypatch, EMAIL_ENVIO="pasta")
    from app.config import obter_definicoes

    with pytest.raises(pydantic.ValidationError) as erro:
        obter_definicoes()
    assert "EMAIL_ENVIO" in str(erro.value)


@pytest.mark.parametrize(
    "url",
    [
        "http://exemplo.invalid",
        "https://exemplo.invalid/",
        "https://exemplo.invalid/caminho",
        "exemplo.invalid",
    ],
)
def test_url_publica_tem_de_ser_https_sem_barra(
    monkeypatch: pytest.MonkeyPatch, url: str
) -> None:
    _producao(monkeypatch, URL_PUBLICA=url)
    from app.config import obter_definicoes

    with pytest.raises(pydantic.ValidationError) as erro:
        obter_definicoes()
    assert "URL_PUBLICA" in str(erro.value)


@pytest.mark.parametrize(
    "password", ["<password-da-caixa-newsletter>", "password-da-caixa-newsletter"]
)
def test_password_igual_ao_marcador_do_env_example_rebenta(
    monkeypatch: pytest.MonkeyPatch, password: str
) -> None:
    _producao(monkeypatch, SMTP_PASSWORD=password)
    from app.config import obter_definicoes

    with pytest.raises(pydantic.ValidationError) as erro:
        obter_definicoes()
    assert "SMTP_PASSWORD" in str(erro.value)


def test_segredo_mau_continua_a_ser_o_primeiro_erro(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _producao(
        monkeypatch,
        SEGREDO_SESSAO="curto",
        SMTP_SERVIDOR=None,
        SMTP_UTILIZADOR=None,
        SMTP_PASSWORD=None,
        EMAIL_REMETENTE=None,
        URL_PUBLICA=None,
    )
    from app.config import obter_definicoes

    with pytest.raises(pydantic.ValidationError) as erro:
        obter_definicoes()
    assert "SEGREDO_SESSAO" in str(erro.value)


def test_a_password_nao_aparece_no_repr(monkeypatch: pytest.MonkeyPatch) -> None:
    _producao(monkeypatch)
    from app.config import obter_definicoes

    assert PASSWORD_DE_TESTE not in repr(obter_definicoes())


def test_criar_app_rebenta_sem_smtp_em_producao(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _producao(monkeypatch, SMTP_SERVIDOR=None, SMTP_PASSWORD=None)
    with pytest.raises(pydantic.ValidationError):
        importlib.import_module("app.main")
