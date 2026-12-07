"""Normalização e validação da entrada das novidades (P-02, desenho 7.6 e 7.7)."""

from __future__ import annotations

import pytest

from app.erros import ErroDaApi
from app.schemas.novidades import VERSAO_DOS_TERMOS, PedidoNovidades
from app.services.novidades_entrada import (
    MENSAGEM_EMAIL_INVALIDO,
    MENSAGEM_NOME_COM_CARACTERES_INVALIDOS,
    MENSAGEM_NOME_EM_FALTA,
    MENSAGEM_NOME_LONGO,
    MENSAGEM_SEM_CONSENTIMENTO,
    MENSAGEM_TELEMOVEL_INVALIDO,
    MENSAGEM_TERMOS_DESATUALIZADOS,
    Inscricao,
    normalizar_email,
    normalizar_nome,
    normalizar_telemovel,
    validar_pedido,
)


@pytest.mark.parametrize(
    "entrada,esperado",
    [
        ("ana@exemplo.pt", "ana@exemplo.pt"),
        ("  Ana@Exemplo.PT ", "ana@exemplo.pt"),
        ("joão@exemplo.pt", "joão@exemplo.pt"),  # NFD -> NFC
    ],
)
def test_email_normalizado(entrada: str, esperado: str) -> None:
    assert normalizar_email(entrada) == esperado


@pytest.mark.parametrize(
    "entrada",
    [
        "",
        "ana",
        "ana@",
        "@exemplo.pt",
        "ana@exemplo",
        "a@b@exemplo.pt",
        "ana @exemplo.pt",
        "ana@exemplo.pt\r\nBcc: x@y.pt",
        "ana@exem\u0000plo.pt",
        "a" * 65 + "@exemplo.pt",
        "a@" + "b" * 250 + ".pt",
        "a@x.pt,b.pt",
        "a@x.pt;v@y.pt",
        "a@x.pt<b",
        "a@x.pt>b",
        'a"b@x.pt',
        "a(b)@x.pt",
        "a[b]@x.pt",
        "g0:a@x.pt",
        "a@x.pt:",
        "=?utf-8?q?a?=@x.pt",
        "a\\@x.pt",
        "a@x.pt.",
        "a..b@x.pt",
    ],
)
def test_email_recusado(entrada: str) -> None:
    with pytest.raises(ErroDaApi) as e:
        normalizar_email(entrada)
    assert (e.value.estado, e.value.codigo, e.value.campo, e.value.mensagem) == (
        422,
        "dados_invalidos",
        "email",
        MENSAGEM_EMAIL_INVALIDO,
    )


@pytest.mark.parametrize(
    "entrada",
    [
        "912345678",
        "912 345 678",
        "91.234.5678",
        "912-345-678",
        "+351912345678",
        "00351 912 345 678",
    ],
)
def test_telemovel_normalizado(entrada: str) -> None:
    assert normalizar_telemovel(entrada) == "912345678"


@pytest.mark.parametrize("entrada", [None, "", "   "])
def test_telemovel_vazio_e_none(entrada: str | None) -> None:
    assert normalizar_telemovel(entrada) is None


@pytest.mark.parametrize(
    "entrada", ["952345678", "91234567", "9123456789", "+44912345678", "abc"]
)
def test_telemovel_recusado(entrada: str) -> None:
    with pytest.raises(ErroDaApi) as e:
        normalizar_telemovel(entrada)
    assert (e.value.estado, e.value.codigo, e.value.campo, e.value.mensagem) == (
        422,
        "dados_invalidos",
        "telemovel",
        MENSAGEM_TELEMOVEL_INVALIDO,
    )


def test_nome_aparado() -> None:
    assert normalizar_nome("  Ana  ") == "Ana"
    assert normalizar_nome("a" * 80) == "a" * 80


@pytest.mark.parametrize(
    "entrada,mensagem",
    [
        ("", MENSAGEM_NOME_EM_FALTA),
        ("   ", MENSAGEM_NOME_EM_FALTA),
        ("a" * 81, MENSAGEM_NOME_LONGO),
        ("Ana\u202eavlis", MENSAGEM_NOME_COM_CARACTERES_INVALIDOS),
        ("Ana\u200bSilva", MENSAGEM_NOME_COM_CARACTERES_INVALIDOS),
        ("Ana\x00Silva", MENSAGEM_NOME_COM_CARACTERES_INVALIDOS),
        ("Ana\tSilva", MENSAGEM_NOME_COM_CARACTERES_INVALIDOS),
        ("Ana\nSilva", MENSAGEM_NOME_COM_CARACTERES_INVALIDOS),
    ],
)
def test_nome_recusado(entrada: str, mensagem: str) -> None:
    with pytest.raises(ErroDaApi) as e:
        normalizar_nome(entrada)
    assert (e.value.estado, e.value.codigo, e.value.campo, e.value.mensagem) == (
        422,
        "dados_invalidos",
        "nome",
        mensagem,
    )


def test_nome_com_acentos_e_sinais_comuns_passa() -> None:
    assert normalizar_nome("Ana-Maria d'Ávila Jr.") == "Ana-Maria d'Ávila Jr."


def test_mensagem_do_nome_com_caracteres_invalidos() -> None:
    assert MENSAGEM_NOME_COM_CARACTERES_INVALIDOS == (
        "Escreve o teu nome só com letras, espaços e sinais comuns, sem caracteres escondidos."
    )


def test_mensagem_do_nome_longo_aprovada() -> None:
    assert MENSAGEM_NOME_LONGO == "O nome tem no máximo 80 caracteres."


def _pedido(**mudancas: object) -> PedidoNovidades:
    base: dict[str, object] = {
        "nome": "Ana",
        "email": "Ana@Exemplo.pt",
        "telemovel": "912 345 678",
        "consentimento": True,
        "versao_termos": VERSAO_DOS_TERMOS,
    }
    return PedidoNovidades.model_validate({**base, **mudancas})


def test_validar_pedido_devolve_inscricao_normalizada() -> None:
    assert validar_pedido(_pedido()) == Inscricao(
        nome="Ana",
        email="ana@exemplo.pt",
        telemovel="912345678",
        versao_termos=VERSAO_DOS_TERMOS,
    )


def test_ordem_dos_erros_nome_primeiro() -> None:
    with pytest.raises(ErroDaApi) as e:
        validar_pedido(_pedido(nome=" ", email="x", telemovel="1", consentimento=False))
    assert e.value.campo == "nome"


def test_ordem_dos_erros_email_antes_do_telemovel() -> None:
    with pytest.raises(ErroDaApi) as e:
        validar_pedido(_pedido(email="x", telemovel="1", consentimento=False))
    assert e.value.campo == "email"


def test_ordem_dos_erros_telemovel_antes_do_consentimento() -> None:
    with pytest.raises(ErroDaApi) as e:
        validar_pedido(_pedido(telemovel="1", consentimento=False))
    assert e.value.campo == "telemovel"


def test_sem_consentimento() -> None:
    with pytest.raises(ErroDaApi) as e:
        validar_pedido(_pedido(consentimento=False, versao_termos="2020-01-01"))
    assert (e.value.estado, e.value.codigo, e.value.campo, e.value.mensagem) == (
        422,
        "dados_invalidos",
        "consentimento",
        MENSAGEM_SEM_CONSENTIMENTO,
    )


def test_termos_desatualizados() -> None:
    with pytest.raises(ErroDaApi) as e:
        validar_pedido(_pedido(versao_termos="2020-01-01"))
    assert (e.value.estado, e.value.codigo, e.value.campo, e.value.mensagem) == (
        409,
        "termos_desatualizados",
        None,
        MENSAGEM_TERMOS_DESATUALIZADOS,
    )
