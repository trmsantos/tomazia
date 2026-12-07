"""`POST /novidades/confirmar`: o código de seis dígitos (P-02, desenho 7.4)."""

from __future__ import annotations

import logging
from datetime import timedelta
from typing import TYPE_CHECKING

import pytest
from sqlalchemy import select
from sqlalchemy.orm import Session as SessaoOrm

from app.models.clientes import Cliente
from app.models.novidades import TIPO_BOAS_VINDAS, TIPO_CONFIRMACAO
from app.services.limites import hash_do_ip
from app.services.novidades import (
    ASSUNTO_DE_BOAS_VINDAS,
    CORPO_DE_BOAS_VINDAS,
    MENSAGEM_CODIGO_INVALIDO,
    MENSAGEM_LIMITE_DE_CONFIRMACOES,
    ligacao_de_cancelar,
)
from tests.apoio_novidades import (
    T0,
    codigo_do_ultimo_email,
    confirmar,
    contar,
    fixar_relogio_novidades,
    pedir_codigo,
    pendentes,
    semear_tentativas,
)

if TYPE_CHECKING:
    from fastapi.testclient import TestClient
    from sqlalchemy import Engine
    from sqlalchemy.orm import Session

    from tests.apoio_email import EnviadorEmMemoria
    from tests.apoio_publico import RelogioFixo


@pytest.fixture(autouse=True)
def relogio(monkeypatch: pytest.MonkeyPatch) -> RelogioFixo:
    return fixar_relogio_novidades(monkeypatch, T0)


def _clientes(motor: Engine) -> list[Cliente]:
    with SessaoOrm(motor) as sessao:
        return list(sessao.scalars(select(Cliente)))


def _tipos(motor: Engine) -> list[str]:
    from app.models.novidades import TentativaDeNovidades

    with SessaoOrm(motor) as sessao:
        return list(sessao.scalars(select(TentativaDeNovidades.tipo)))


def test_codigo_certo_inscreve_e_envia_as_boas_vindas(
    cliente: TestClient,
    motor: Engine,
    emails_enviados: EnviadorEmMemoria,
    relogio: RelogioFixo,
) -> None:
    pedir_codigo(cliente)
    codigo = codigo_do_ultimo_email(emails_enviados)
    relogio.instante = T0 + timedelta(minutes=5)

    resposta = confirmar(cliente, codigo=codigo)

    assert resposta.status_code == 200
    assert resposta.json() == {"estado": "inscrito"}
    assert resposta.headers["cache-control"] == "no-store"
    (inscrito,) = _clientes(motor)
    assert inscrito.email == "ana@exemplo.pt"
    assert inscrito.nome == "Ana de Exemplo"
    assert inscrito.telemovel == "912345678"
    assert inscrito.consentimento_em == T0
    assert inscrito.criado_em == T0 + timedelta(minutes=5)
    assert len(inscrito.token_cancelar) == 43
    assert pendentes(motor) == []
    mensagem = emails_enviados.mensagens[-1]
    assert mensagem.para == "ana@exemplo.pt"
    assert mensagem.assunto == ASSUNTO_DE_BOAS_VINDAS
    assert mensagem.corpo == CORPO_DE_BOAS_VINDAS.format(
        ligacao=ligacao_de_cancelar(inscrito.token_cancelar)
    )
    assert _tipos(motor).count(TIPO_BOAS_VINDAS) == 1


def test_email_do_confirmar_e_normalizado(
    cliente: TestClient, emails_enviados: EnviadorEmMemoria
) -> None:
    pedir_codigo(cliente)

    resposta = confirmar(
        cliente,
        email="  ANA@exemplo.pt",
        codigo=codigo_do_ultimo_email(emails_enviados),
    )

    assert resposta.status_code == 200


def test_codigo_errado_400_e_conta(
    cliente: TestClient, motor: Engine, emails_enviados: EnviadorEmMemoria
) -> None:
    pedir_codigo(cliente)
    certo = codigo_do_ultimo_email(emails_enviados)
    errado = "000000" if certo != "000000" else "000001"

    resposta = confirmar(cliente, codigo=errado)

    assert resposta.status_code == 400
    assert resposta.json() == {
        "erro": "codigo_invalido",
        "mensagem": MENSAGEM_CODIGO_INVALIDO,
    }
    (pendente,) = pendentes(motor)
    assert pendente.tentativas_falhadas == 1


def test_segunda_confirmacao_com_o_mesmo_codigo_e_400_e_ha_um_cliente(
    cliente: TestClient, motor: Engine, emails_enviados: EnviadorEmMemoria
) -> None:
    pedir_codigo(cliente)
    codigo = codigo_do_ultimo_email(emails_enviados)

    primeira = confirmar(cliente, codigo=codigo)
    segunda = confirmar(cliente, codigo=codigo)

    assert primeira.status_code == 200
    assert segunda.status_code == 400
    assert segunda.json()["erro"] == "codigo_invalido"
    assert len(_clientes(motor)) == 1
    assert _tipos(motor).count(TIPO_BOAS_VINDAS) == 1


def test_codigo_anterior_deixa_de_servir_depois_de_pedir_outro(
    cliente: TestClient, emails_enviados: EnviadorEmMemoria
) -> None:
    pedir_codigo(cliente)
    antigo = codigo_do_ultimo_email(emails_enviados)
    pedir_codigo(cliente)
    novo = codigo_do_ultimo_email(emails_enviados)
    # 1 em 10^6: dois códigos iguais por acaso não provam nada.
    assert antigo != novo
    assert confirmar(cliente, codigo=antigo).status_code == 400
    assert confirmar(cliente, codigo=novo).status_code == 200


@pytest.mark.parametrize("codigo", ["12345", "12345a", "1234567"])
def test_codigo_que_nao_tem_seis_digitos_e_422(
    cliente: TestClient, motor: Engine, codigo: str
) -> None:
    pedir_codigo(cliente)

    resposta = confirmar(cliente, codigo=codigo)

    assert resposta.status_code == 422
    assert resposta.json()["campo"] == "codigo"
    (pendente,) = pendentes(motor)
    assert pendente.tentativas_falhadas == 0


def test_falha_das_boas_vindas_200_e_inscrito(
    cliente: TestClient,
    motor: Engine,
    emails_enviados: EnviadorEmMemoria,
    caplog: pytest.LogCaptureFixture,
) -> None:
    pedir_codigo(cliente)
    codigo = codigo_do_ultimo_email(emails_enviados)
    emails_enviados.falhar = True

    with caplog.at_level(logging.DEBUG):
        resposta = confirmar(cliente, codigo=codigo)

    assert resposta.status_code == 200
    assert resposta.json() == {"estado": "inscrito"}
    (inscrito,) = _clientes(motor)
    avisos = [r for r in caplog.records if r.levelno == logging.WARNING]
    assert avisos
    texto = caplog.text
    assert "ana@exemplo.pt" not in texto
    assert inscrito.token_cancelar not in texto


def test_trigesima_primeira_confirmacao_do_ip_e_429(
    cliente: TestClient, motor: Engine, sessao: Session
) -> None:
    pedir_codigo(cliente)
    semear_tentativas(
        sessao,
        TIPO_CONFIRMACAO,
        [T0 - timedelta(minutes=10)] * 30,
        ip_hash=hash_do_ip("testclient"),
    )

    resposta = confirmar(cliente)

    assert resposta.status_code == 429
    assert resposta.json()["erro"] == "limite_de_codigos_excedido"
    assert resposta.json()["mensagem"] == MENSAGEM_LIMITE_DE_CONFIRMACOES
    assert "retry-after" in resposta.headers
    (pendente,) = pendentes(motor)
    assert pendente.tentativas_falhadas == 0


def test_cada_confirmacao_regista_uma_linha_do_ip(
    cliente: TestClient, motor: Engine
) -> None:
    antes = contar(motor)

    confirmar(cliente)

    assert contar(motor) == antes + 1
    assert _tipos(motor)[-1] == TIPO_CONFIRMACAO
