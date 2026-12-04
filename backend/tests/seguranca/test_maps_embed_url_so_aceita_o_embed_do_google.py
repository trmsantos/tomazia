"""`maps_embed_url` só aceita o endereço de incorporação do Google Maps (P-05).

A P-05 põe este valor no `src` de uma `<iframe>` **pública**, só depois de o
cliente tocar em "Mostrar o mapa". Um endereço qualquer ali era uma página alheia
dentro do site do bar (ou um `javascript:`/`data:`). A defesa é recusar tudo o
que não seja o embed do Google **na escrita**, porque a leitura pública
devolve o texto tal como está (S-09).

A regra, prendida pelo Tomás, é uma só expressão:

    ^https://www\\.google\\.com/maps/embed\\?pb=[\\x21\\x22\\x24\\x25\\x27-\\x7e]+$

- esquema `https://` em minúsculas, anfitrião `www.google.com` exato (sem
  utilizador, porta nem subdomínio), caminho `/maps/embed`, e um único
  parâmetro `pb` não vazio, sem mais nada;
- liga-se à CSP: o `frame-src` abre **uma** origem, `https://www.google.com`.
  Aceitar menos do que isso é seguro; aceitar mais era um endereço que o
  browser bloquearia, ou um que a CSP deixaria passar com outro caminho;
- o valor do `pb` é ASCII imprimível **explícito** (`0x21` a `0x7e`) sem
  espaço, `#` nem `&`: nada de `\\s`, que não é igual em Python e em
  JavaScript (o JS conta `\\ufeff` como espaço e o Python não), e a validação
  do servidor e a do formulário têm de concordar. O código de "Incorporar um
  mapa" vem codificado com percentagens, por isso não-ASCII cru é recusado;
- `""` é aceite (vazio = "não há mapa") e o `/info` público dá `null`.

Sempre 422 `dados_invalidos` com `campo="maps_embed_url"`, e **nada muda** na
base de dados. O `maps_url` mantém a regra antiga, mais larga.
"""

from __future__ import annotations

from typing import TYPE_CHECKING, Any

import pytest

from tests.apoio_gestao import (
    CABECALHO_MUTACAO,
    CORPOS_VALIDOS,
    definicoes_na_bd,
    exigir_erro,
    fotografia,
)

if TYPE_CHECKING:
    from fastapi.testclient import TestClient
    from sqlalchemy import Engine

BASE: dict[str, Any] = CORPOS_VALIDOS[("PUT", "/gestao/definicoes")]
CAMPO = "maps_embed_url"

ACEITES = [
    "https://www.google.com/maps/embed?pb=!1m2!1s0x0%3A0x0!2sbar-de-exemplo",
    "https://www.google.com/maps/embed?pb=x",
]
RECUSADOS = [
    "http://www.google.com/maps/embed?pb=x",
    "HTTPS://www.google.com/maps/embed?pb=x",
    "https://WWW.GOOGLE.COM/maps/embed?pb=x",
    "https://www.google.com.evil.pt/maps/embed?pb=x",
    "https://evil.pt/www.google.com/maps/embed?pb=x",
    "https://evil.pt/?u=https://www.google.com/maps/embed?pb=x",
    "https://maps.google.com/maps/embed?pb=x",
    "https://google.com/maps/embed?pb=x",
    "https://utilizador@www.google.com/maps/embed?pb=x",
    "https://www.google.com@evil.pt/maps/embed?pb=x",
    "https://www.google.com:443/maps/embed?pb=x",
    "https://www.google.com/maps/embed/v1/place?pb=x",
    "https://www.google.com/maps?pb=x",
    "https://www.google.com/maps/embed?q=Estarreja",
    "https://www.google.com/maps/embed?pb=",
    "https://www.google.com/maps/embed?pb=x&output=embed",
    "https://www.google.com/maps/embed?pb=x#y",
    "https://www.google.com/maps/embed?pb=a b",
    "https://www.google.com/maps/embed?pb=a\tb",
    "https://www.google.com/maps/embed?pb=a b",
    "https://www.google.com/maps/embed?pb=a﻿b",
    "https://www.google.com/maps/embed?pb=café",
    " https://www.google.com/maps/embed?pb=x",
    "https://www.google.com/maps/embed?pb=x\n",
    "javascript:alert(1)",
    "data:text/html,<script>alert(1)</script>",
    '<iframe src="https://www.google.com/maps/embed?pb=x"></iframe>',
]


def _pedir(cliente: TestClient, valor: str, campo: str = CAMPO) -> Any:
    return cliente.put(
        "/gestao/definicoes", json={**BASE, campo: valor}, headers=CABECALHO_MUTACAO
    )


@pytest.mark.parametrize("valor", RECUSADOS, ids=[repr(v)[:50] for v in RECUSADOS])
def test_recusado_e_422_e_nada_muda(
    gestao: TestClient, motor: Engine, valor: str
) -> None:
    antes = fotografia(motor)
    resposta = _pedir(gestao, valor)
    exigir_erro(resposta, 422, "dados_invalidos", campo=CAMPO)
    assert fotografia(motor) == antes
    assert definicoes_na_bd(motor) == {}


def test_o_valor_recusado_nunca_volta_na_resposta(gestao: TestClient) -> None:
    resposta = _pedir(gestao, "javascript:MARCADOR_DE_TESTE")
    assert resposta.status_code == 422
    assert "MARCADOR_DE_TESTE" not in resposta.text


@pytest.mark.parametrize("valor", ACEITES)
def test_aceite_e_guardado_tal_e_qual(
    gestao: TestClient, motor: Engine, valor: str
) -> None:
    """Sem isto, os 422 acima podiam ser de um corpo que nunca foi válido."""
    resposta = _pedir(gestao, valor)
    assert resposta.status_code == 200, resposta.text
    assert resposta.json()[CAMPO] == valor
    assert definicoes_na_bd(motor)[CAMPO] == valor


def test_vazio_e_aceite_e_o_info_da_null(gestao: TestClient) -> None:
    resposta = _pedir(gestao, "")
    assert resposta.status_code == 200, resposta.text
    assert resposta.json()[CAMPO] == ""
    assert gestao.get("/info").json()[CAMPO] is None


def test_o_maps_url_nao_ganhou_a_regra_nova(gestao: TestClient) -> None:
    resposta = _pedir(gestao, "https://maps.app.goo.gl/exemplo", "maps_url")
    assert resposta.status_code == 200, resposta.text
