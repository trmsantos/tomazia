"""S-06 sobre as rotas das novidades (P-02): sem `X-Tomazia` é 403 e nada muda.

Cada rota tem um controlo positivo: o mesmo pedido, com o cabeçalho, produz o
efeito. Sem ele, o teste de confirmar e o de cancelar passariam a verde mesmo
sem o guarda, porque partiam de uma base de dados vazia.
"""

from __future__ import annotations

from datetime import timedelta
from typing import TYPE_CHECKING, Any

import pytest
from sqlalchemy import text

from app.models.novidades import InscricaoPendente
from app.models.tipos import agora_utc
from app.services.novidades import hash_do_codigo
from tests.apoio_auth import CABECALHO_MUTACAO
from tests.apoio_gestao import fotografia, semear_cliente_com
from tests.apoio_novidades import corpo_de_pedido
from tests.apoio_rotas import rotas_declaradas

if TYPE_CHECKING:
    from fastapi.testclient import TestClient
    from sqlalchemy import Engine
    from sqlalchemy.orm import Session

    from tests.apoio_email import EnviadorEmMemoria

TOKEN = "x" * 43
EMAIL = "ana@exemplo.pt"

CORPOS: dict[str, dict[str, Any]] = {
    "/novidades": corpo_de_pedido(),
    "/novidades/confirmar": {"email": EMAIL, "codigo": "123456"},
    "/novidades/cancelar": {"token": TOKEN},
}


def _fotografia_completa(motor: Engine) -> dict[str, list[tuple[Any, ...]]]:
    """`fotografia` mais as duas tabelas das novidades."""
    instantaneo = fotografia(motor)
    with motor.connect() as ligacao:
        for tabela in ("inscricoes_pendentes", "tentativas_de_novidades"):
            linhas = ligacao.execute(
                text(f"SELECT * FROM {tabela} ORDER BY id")  # noqa: S608
            ).all()
            instantaneo[tabela] = [tuple(linha) for linha in linhas]
    return instantaneo


def _semear_pedir(sessao: Session) -> None:
    return None


def _semear_confirmar(sessao: Session) -> None:
    agora = agora_utc()
    sessao.add(
        InscricaoPendente(
            email=EMAIL,
            nome="Ana de Exemplo",
            telemovel="912345678",
            versao_termos="1",
            consentimento_em=agora,
            codigo_hash=hash_do_codigo("123456"),
            tentativas_falhadas=0,
            expira_em=agora + timedelta(minutes=10),
        )
    )
    sessao.commit()


def _semear_cancelar(sessao: Session) -> None:
    semear_cliente_com(sessao, 1, email=EMAIL, token_cancelar=TOKEN)


def _contar_clientes(motor: Engine) -> int:
    with motor.connect() as ligacao:
        return int(ligacao.execute(text("SELECT COUNT(*) FROM clientes")).scalar_one())


ROTAS = (
    ("/novidades", _semear_pedir, 202),
    ("/novidades/confirmar", _semear_confirmar, 200),
    ("/novidades/cancelar", _semear_cancelar, 204),
)


def test_a_app_real_declara_as_tres_rotas() -> None:
    from app.main import criar_app

    declaradas = rotas_declaradas(criar_app())
    em_falta = [c for c in CORPOS if "POST" not in declaradas.get(c, frozenset())]
    assert em_falta == [], f"a app não declara: {em_falta}"


@pytest.mark.parametrize(
    "caminho,semear,estado_com_cabecalho", ROTAS, ids=[r[0] for r in ROTAS]
)
def test_sem_x_tomazia_e_403_e_nada_muda_e_com_ele_funciona(
    cliente: TestClient,
    motor: Engine,
    sessao: Session,
    emails_enviados: EnviadorEmMemoria,
    caminho: str,
    semear: Any,
    estado_com_cabecalho: int,
) -> None:
    semear(sessao)
    antes = _fotografia_completa(motor)
    clientes_antes = _contar_clientes(motor)

    sem = cliente.post(caminho, json=CORPOS[caminho])

    assert sem.status_code == 403, sem.text
    assert sem.json()["erro"] == "cabecalho_x_tomazia_em_falta"
    assert _fotografia_completa(motor) == antes
    assert _contar_clientes(motor) == clientes_antes
    assert emails_enviados.mensagens == []

    # Controlo positivo: o mesmo pedido, com o cabeçalho, tem efeito.
    com = cliente.post(caminho, json=CORPOS[caminho], headers=CABECALHO_MUTACAO)

    assert com.status_code == estado_com_cabecalho, com.text
    assert _fotografia_completa(motor) != antes
    if caminho == "/novidades":
        assert len(emails_enviados.mensagens) == 1
    elif caminho == "/novidades/confirmar":
        assert _contar_clientes(motor) == 1
    else:
        assert _contar_clientes(motor) == 0
