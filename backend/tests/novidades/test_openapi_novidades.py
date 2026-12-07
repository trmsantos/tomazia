"""O contrato OpenAPI das três rotas das novidades (P-02), que a P-04 consome."""

from __future__ import annotations

from typing import Any

import pytest

from app.schemas.novidades import VERSAO_DOS_TERMOS

CODIGOS = {
    "/novidades": {"202", "409", "422", "429", "503"},
    "/novidades/confirmar": {"200", "400", "422", "429"},
    "/novidades/cancelar": {"204", "422"},
}


@pytest.fixture
def esquema() -> dict[str, Any]:
    from app.main import criar_app

    return criar_app().openapi()


@pytest.mark.parametrize("caminho", sorted(CODIGOS))
def test_codigos_de_resposta_exatos(esquema: dict[str, Any], caminho: str) -> None:
    respostas = esquema["paths"][caminho]["post"]["responses"]
    assert set(respostas) == CODIGOS[caminho]


@pytest.mark.parametrize("caminho", sorted(CODIGOS))
def test_erros_usam_resposta_de_erro(esquema: dict[str, Any], caminho: str) -> None:
    respostas = esquema["paths"][caminho]["post"]["responses"]
    for codigo, resposta in respostas.items():
        if codigo.startswith(("4", "5")):
            ref = resposta["content"]["application/json"]["schema"]["$ref"]
            assert ref == "#/components/schemas/RespostaDeErro", codigo


def test_pedido_novidades(esquema: dict[str, Any]) -> None:
    pedido = esquema["components"]["schemas"]["PedidoNovidades"]
    props = pedido["properties"]
    assert props["consentimento"]["type"] == "boolean"
    assert props["consentimento"]["enum"] == [True]
    assert props["versao_termos"]["enum"] == [VERSAO_DOS_TERMOS]
    assert set(pedido["required"]) == {
        "nome",
        "email",
        "consentimento",
        "versao_termos",
    }
    assert pedido["additionalProperties"] is False


def test_pedido_confirmar_e_cancelar(esquema: dict[str, Any]) -> None:
    esquemas = esquema["components"]["schemas"]
    assert esquemas["PedidoConfirmar"]["properties"]["codigo"]["pattern"] == (
        "^[0-9]{6}$"
    )
    token = esquemas["PedidoCancelar"]["properties"]["token"]
    assert token["minLength"] == 32
    assert token["maxLength"] == 64


def test_resposta_de_erro_tem_segundos_em_falta(esquema: dict[str, Any]) -> None:
    assert (
        "segundos_em_falta"
        in esquema["components"]["schemas"]["RespostaDeErro"]["properties"]
    )
