"""`POST /novidades`: pedir o código por email (P-02, desenho 7.3)."""

from __future__ import annotations

from datetime import timedelta
from typing import TYPE_CHECKING, Any

import pytest
from sqlalchemy import delete
from sqlalchemy.orm import Session as SessaoOrm

from app.email import ErroDeEnvio, Mensagem
from app.models.novidades import InscricaoPendente
from app.services.novidades import (
    ASSUNTO_DO_CODIGO,
    ASSUNTO_JA_INSCRITO,
    CORPO_DO_CODIGO,
    MENSAGEM_ENVIO_FALHOU,
    hash_do_codigo,
    ligacao_de_cancelar,
)
from app.services.novidades_entrada import (
    MENSAGEM_EMAIL_INVALIDO,
    MENSAGEM_NOME_EM_FALTA,
    MENSAGEM_SEM_CONSENTIMENTO,
    MENSAGEM_TELEMOVEL_INVALIDO,
    MENSAGEM_TERMOS_DESATUALIZADOS,
)
from tests.apoio_auth import CABECALHO_MUTACAO
from tests.apoio_novidades import (
    T0,
    codigo_do_corpo,
    corpo_de_pedido,
    fixar_relogio_novidades,
    pedir,
    pendentes,
    semear_cliente_inscrito,
)

if TYPE_CHECKING:
    from fastapi.testclient import TestClient
    from sqlalchemy import Engine
    from sqlalchemy.orm import Session

    from tests.apoio_email import EnviadorEmMemoria


@pytest.fixture(autouse=True)
def _relogio(monkeypatch: pytest.MonkeyPatch) -> None:
    fixar_relogio_novidades(monkeypatch, T0)


def test_email_novo_202_guarda_o_pendente_e_envia_o_codigo(
    cliente: TestClient, motor: Engine, emails_enviados: EnviadorEmMemoria
) -> None:
    resposta = pedir(cliente, email=" Ana@Exemplo.PT ")

    assert resposta.status_code == 202
    assert resposta.json() == {"estado": "codigo_enviado"}
    assert resposta.headers["cache-control"] == "no-store"
    (pendente,) = pendentes(motor)
    assert pendente.email == "ana@exemplo.pt"
    assert pendente.telemovel == "912345678"
    assert pendente.expira_em == T0 + timedelta(minutes=15)
    assert pendente.consentimento_em == T0
    assert pendente.tentativas_falhadas == 0
    (mensagem,) = emails_enviados.mensagens
    assert mensagem.para == "ana@exemplo.pt"
    codigo = codigo_do_corpo(mensagem.corpo)
    assert mensagem.assunto == ASSUNTO_DO_CODIGO.format(codigo=codigo)
    assert mensagem.corpo == CORPO_DO_CODIGO.format(codigo=codigo)
    assert pendente.codigo_hash == hash_do_codigo(codigo)
    assert pendente.codigo_hash != codigo


def test_segundo_pedido_substitui_o_pendente_e_o_codigo_antigo(
    cliente: TestClient, motor: Engine
) -> None:
    pedir(cliente)
    (antes,) = pendentes(motor)
    antes_hash = antes.codigo_hash
    with SessaoOrm(motor) as outra:
        outra.get(InscricaoPendente, antes.id).tentativas_falhadas = 3  # type: ignore[union-attr]
        outra.commit()

    resposta = pedir(cliente, nome="Ana Nova")

    assert resposta.status_code == 202
    (depois,) = pendentes(motor)
    assert depois.nome == "Ana Nova"
    assert depois.codigo_hash != antes_hash
    assert depois.tentativas_falhadas == 0


def test_email_ja_inscrito_recebe_o_aviso_sem_pendente(
    cliente: TestClient,
    motor: Engine,
    sessao: Session,
    emails_enviados: EnviadorEmMemoria,
) -> None:
    token = "T" * 43
    semear_cliente_inscrito(sessao, "ana@exemplo.pt", token)
    novo = pedir(cliente, email="rui@exemplo.pt")
    emails_enviados.mensagens.clear()

    resposta = pedir(cliente)

    assert resposta.status_code == 202
    assert resposta.content == novo.content
    assert [p.email for p in pendentes(motor)] == ["rui@exemplo.pt"]
    (mensagem,) = emails_enviados.mensagens
    assert mensagem.assunto == ASSUNTO_JA_INSCRITO
    assert ligacao_de_cancelar(token) in mensagem.corpo


def test_isco_preenchido_202_igual_sem_guardar_nem_enviar(
    cliente: TestClient, motor: Engine, emails_enviados: EnviadorEmMemoria
) -> None:
    resposta = pedir(cliente, website="http://spam.exemplo")

    assert resposta.status_code == 202
    assert pendentes(motor) == []
    assert emails_enviados.mensagens == []

    controlo = pedir(cliente)
    assert controlo.content == resposta.content
    assert len(pendentes(motor)) == 1
    assert len(emails_enviados.mensagens) == 1


@pytest.mark.parametrize(
    "campos,frase,campo",
    [
        ({"nome": "   "}, MENSAGEM_NOME_EM_FALTA, "nome"),
        ({"email": "ana"}, MENSAGEM_EMAIL_INVALIDO, "email"),
        ({"telemovel": "123"}, MENSAGEM_TELEMOVEL_INVALIDO, "telemovel"),
        ({"consentimento": False}, MENSAGEM_SEM_CONSENTIMENTO, "consentimento"),
    ],
)
def test_campo_invalido_422_com_a_frase_e_nada_feito(
    cliente: TestClient,
    motor: Engine,
    emails_enviados: EnviadorEmMemoria,
    campos: dict[str, Any],
    frase: str,
    campo: str,
) -> None:
    resposta = pedir(cliente, **campos)

    assert resposta.status_code == 422
    assert resposta.json() == {
        "erro": "dados_invalidos",
        "mensagem": frase,
        "campo": campo,
    }
    assert pendentes(motor) == []
    assert emails_enviados.mensagens == []


@pytest.mark.parametrize(
    "valor", ["true", 1, None], ids=["texto", "inteiro", "ausente"]
)
def test_consentimento_que_nao_e_booleano_verdadeiro_e_422(
    cliente: TestClient, motor: Engine, valor: object
) -> None:
    corpo = corpo_de_pedido()
    if valor is None:
        del corpo["consentimento"]
    else:
        corpo["consentimento"] = valor

    resposta = cliente.post("/novidades", json=corpo, headers=CABECALHO_MUTACAO)

    assert resposta.status_code == 422
    assert resposta.json()["campo"] == "consentimento"
    assert pendentes(motor) == []


def test_termos_antigos_409(
    cliente: TestClient, motor: Engine, emails_enviados: EnviadorEmMemoria
) -> None:
    resposta = pedir(cliente, versao_termos="1999-01-01")

    assert resposta.status_code == 409
    assert resposta.json() == {
        "erro": "termos_desatualizados",
        "mensagem": MENSAGEM_TERMOS_DESATUALIZADOS,
    }
    assert pendentes(motor) == []
    assert emails_enviados.mensagens == []


def test_campo_desconhecido_422(cliente: TestClient) -> None:
    resposta = cliente.post(
        "/novidades",
        json={**corpo_de_pedido(), "apelido": "x"},
        headers=CABECALHO_MUTACAO,
    )

    assert resposta.status_code == 422
    assert resposta.json()["campo"] == "apelido"


def test_falha_do_envio_503_sem_pendente_e_sem_o_email_no_registo(
    cliente: TestClient,
    motor: Engine,
    emails_enviados: EnviadorEmMemoria,
    caplog: pytest.LogCaptureFixture,
) -> None:
    vistos: list[str] = []
    original = emails_enviados.enviar

    def gravar_e_falhar(mensagem: Mensagem) -> None:
        vistos.append(mensagem.corpo)
        raise ErroDeEnvio("falha simulada")

    emails_enviados.enviar = gravar_e_falhar  # type: ignore[method-assign]

    with caplog.at_level("DEBUG"):
        resposta = pedir(cliente)

    emails_enviados.enviar = original  # type: ignore[method-assign]
    assert resposta.status_code == 503
    assert resposta.json() == {
        "erro": "envio_de_email_falhou",
        "mensagem": MENSAGEM_ENVIO_FALHOU,
    }
    assert pendentes(motor) == []
    assert "ana@exemplo.pt" not in caplog.text
    (corpo,) = vistos
    assert codigo_do_corpo(corpo) not in caplog.text
    assert any(r.levelname == "WARNING" for r in caplog.records)
    avisos = [r.getMessage() for r in caplog.records if r.levelname == "WARNING"]
    assert avisos == ["envio do código falhou: falha simulada"]


def test_falha_do_envio_do_ja_inscrito_503(
    cliente: TestClient,
    motor: Engine,
    sessao: Session,
    emails_enviados: EnviadorEmMemoria,
    caplog: pytest.LogCaptureFixture,
) -> None:
    semear_cliente_inscrito(sessao, "ana@exemplo.pt", "T" * 43)
    emails_enviados.falhar = True

    with caplog.at_level("DEBUG"):
        resposta = pedir(cliente)

    assert resposta.status_code == 503
    assert resposta.json()["erro"] == "envio_de_email_falhou"
    assert pendentes(motor) == []
    avisos = [r.getMessage() for r in caplog.records if r.levelname == "WARNING"]
    assert avisos == ["envio do «já inscrito» falhou: falha simulada"]


def test_limpeza_apos_falha_do_envio_so_apaga_a_linha_com_o_mesmo_hash(
    cliente: TestClient, motor: Engine, emails_enviados: EnviadorEmMemoria
) -> None:
    def substituir_e_falhar(mensagem: Mensagem) -> None:
        # Um pedido mais recente chega antes de este envio falhar.
        with SessaoOrm(motor) as outra:
            outra.execute(delete(InscricaoPendente))
            outra.add(
                InscricaoPendente(
                    email="ana@exemplo.pt",
                    nome="Mais Recente",
                    telemovel=None,
                    versao_termos="x",
                    consentimento_em=T0,
                    codigo_hash="0" * 64,
                    tentativas_falhadas=0,
                    expira_em=T0 + timedelta(minutes=15),
                )
            )
            outra.commit()
        raise ErroDeEnvio("falha simulada")

    emails_enviados.enviar = substituir_e_falhar  # type: ignore[method-assign]

    resposta = pedir(cliente)

    assert resposta.status_code == 503
    (sobrevivente,) = pendentes(motor)
    assert sobrevivente.codigo_hash == "0" * 64


def test_pendente_expirado_e_apagado_no_pedido_seguinte(
    cliente: TestClient, motor: Engine, monkeypatch: pytest.MonkeyPatch
) -> None:
    pedir(cliente)
    fixar_relogio_novidades(monkeypatch, T0 + timedelta(minutes=16))

    pedir(cliente, email="rui@exemplo.pt")

    assert [p.email for p in pendentes(motor)] == ["rui@exemplo.pt"]
