"""Pendentes de confirmação e contador de pedidos de novidades (P-02)."""

from __future__ import annotations

from typing import Any

import pytest
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from tests.modelos.apoio import (
    EMAIL_FALSO,
    INSTANTE_FALSO,
    IP_HASH_FALSO,
    VERSAO_TERMOS_FALSA,
)

HASH_FALSO = "0" * 64


def _pendente(**campos: Any) -> Any:
    from app.models.novidades import InscricaoPendente

    valores: dict[str, Any] = {
        "email": EMAIL_FALSO,
        "nome": "Pessoa de Exemplo",
        "telemovel": None,
        "versao_termos": VERSAO_TERMOS_FALSA,
        "consentimento_em": INSTANTE_FALSO,
        "codigo_hash": HASH_FALSO,
        "expira_em": INSTANTE_FALSO,
    }
    valores.update(campos)
    return InscricaoPendente(**valores)


def _tentativa(**campos: Any) -> Any:
    from app.models.novidades import TIPO_CODIGO, TentativaDeNovidades

    valores: dict[str, Any] = {"tipo": TIPO_CODIGO, "ip_hash": IP_HASH_FALSO}
    valores.update(campos)
    return TentativaDeNovidades(**valores)


def test_pendente_valido_fica_com_zero_tentativas(sessao: Session) -> None:
    sessao.add(_pendente())
    sessao.commit()
    guardado = sessao.query(type(_pendente())).one()
    assert guardado.tentativas_falhadas == 0
    assert guardado.criada_em is not None


def test_tentativas_falhadas_negativas_sao_rejeitadas(sessao: Session) -> None:
    sessao.add(_pendente(tentativas_falhadas=-1))
    with pytest.raises(IntegrityError):
        sessao.commit()
    sessao.rollback()


def test_dois_pendentes_com_o_mesmo_email_sao_rejeitados(sessao: Session) -> None:
    sessao.add(_pendente())
    sessao.commit()
    sessao.add(_pendente(nome="Outra Pessoa de Exemplo"))
    with pytest.raises(IntegrityError):
        sessao.commit()
    sessao.rollback()


def test_tipo_desconhecido_e_rejeitado(sessao: Session) -> None:
    sessao.add(_tentativa(tipo="outro"))
    with pytest.raises(IntegrityError):
        sessao.commit()
    sessao.rollback()


@pytest.mark.parametrize("tipo", ["codigo", "confirmacao", "boas_vindas"])
def test_os_tres_tipos_sao_aceites(sessao: Session, tipo: str) -> None:
    sessao.add(_tentativa(tipo=tipo, email_hash=None))
    sessao.commit()


def test_as_constantes_tem_os_valores_do_desenho() -> None:
    from app.models import novidades

    assert novidades.TIPO_CODIGO == "codigo"
    assert novidades.TIPO_CONFIRMACAO == "confirmacao"
    assert novidades.TIPO_BOAS_VINDAS == "boas_vindas"
