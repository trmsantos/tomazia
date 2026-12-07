"""Limites do `POST /novidades` (P-02, desenho 7.3, ADR 0018)."""

from __future__ import annotations

from datetime import timedelta
from typing import TYPE_CHECKING, Any

import pytest

from app.models.novidades import TIPO_BOAS_VINDAS, TIPO_CODIGO, TIPO_CONFIRMACAO
from app.services.limites import hash_do_ip
from app.services.novidades import (
    CODIGOS_POR_EMAIL_POR_HORA,
    CONFIRMACOES_POR_IP_POR_HORA,
    MENSAGEM_LIMITE_DE_CONFIRMACOES,
    MENSAGEM_LIMITE_DO_EMAIL,
    MENSAGEM_LIMITE_DO_IP,
    MENSAGEM_LIMITE_TOTAL,
    hash_do_email,
)
from tests.apoio_novidades import (
    T0,
    confirmar,
    contar,
    fixar_relogio_novidades,
    pedir,
    semear_cliente_inscrito,
    semear_tentativas,
)

if TYPE_CHECKING:
    from fastapi.testclient import TestClient
    from sqlalchemy import Engine
    from sqlalchemy.orm import Session

    from tests.apoio_email import EnviadorEmMemoria


@pytest.fixture
def ip() -> str:
    return hash_do_ip("testclient")


@pytest.fixture
def outro_ip() -> str:
    return hash_do_ip("203.0.113.9")


@pytest.fixture(autouse=True)
def _relogio(monkeypatch: pytest.MonkeyPatch) -> None:
    fixar_relogio_novidades(monkeypatch, T0)


def test_vinte_e_um_pedido_do_mesmo_ip_e_429(
    cliente: TestClient, sessao: Session, ip
) -> None:
    semear_tentativas(
        sessao, TIPO_CODIGO, [T0 - timedelta(minutes=10)] * 20, ip_hash=ip
    )

    resposta = pedir(cliente)

    assert resposta.status_code == 429
    assert resposta.json() == {
        "erro": "limite_de_codigos_excedido",
        "mensagem": MENSAGEM_LIMITE_DO_IP,
        "segundos_em_falta": 3000,
    }
    assert resposta.headers["retry-after"] == "3000"


def test_quarto_codigo_do_mesmo_email_na_hora_e_429(
    cliente: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    for _ in range(3):
        assert pedir(cliente).status_code == 202

    quarto = pedir(cliente)

    assert quarto.status_code == 429
    assert quarto.json()["mensagem"] == MENSAGEM_LIMITE_DO_EMAIL
    fixar_relogio_novidades(monkeypatch, T0 + timedelta(hours=1, seconds=1))
    assert pedir(cliente).status_code == 202


def test_setimo_codigo_do_mesmo_email_em_24h_e_429(
    cliente: TestClient, sessao: Session, outro_ip
) -> None:
    quandos = [T0 - timedelta(hours=h) for h in (20, 17, 14, 11, 8, 5)]
    semear_tentativas(
        sessao,
        TIPO_CODIGO,
        quandos,
        ip_hash=outro_ip,
        email_hashes=[hash_do_email("ana@exemplo.pt")] * 6,
    )

    resposta = pedir(cliente)

    assert resposta.status_code == 429
    corpo = resposta.json()
    assert corpo["mensagem"] == MENSAGEM_LIMITE_DO_EMAIL
    # A mais antiga (há 20 h) sai da janela de 24 h daqui a 4 h.
    assert corpo["segundos_em_falta"] == 4 * 3600
    assert resposta.headers["retry-after"] == str(4 * 3600)


def test_total_conta_boas_vindas_e_codigos_com_email(
    cliente: TestClient, sessao: Session, outro_ip
) -> None:
    semear_tentativas(
        sessao,
        TIPO_BOAS_VINDAS,
        [T0 - timedelta(minutes=5)] * 49,
        ip_hash=outro_ip,
    )

    assert pedir(cliente).status_code == 202
    seguinte = pedir(cliente, email="rui@exemplo.pt")

    assert seguinte.status_code == 429
    assert seguinte.json()["mensagem"] == MENSAGEM_LIMITE_TOTAL


def test_isco_conta_para_o_ip_mas_nao_para_o_total(
    cliente: TestClient, sessao: Session, outro_ip
) -> None:
    semear_tentativas(
        sessao,
        TIPO_CODIGO,
        [T0 - timedelta(minutes=5)] * 50,
        ip_hash=outro_ip,
        email_hashes=[None] * 50,
    )
    assert pedir(cliente).status_code == 202

    # O pedido legítimo já gastou 1 do IP: sobram 19 iscos.
    for _ in range(19):
        assert pedir(cliente, website="http://spam.exemplo").status_code == 202
    isco_a_mais = pedir(cliente, website="http://spam.exemplo")

    assert isco_a_mais.status_code == 429
    assert isco_a_mais.json()["mensagem"] == MENSAGEM_LIMITE_DO_IP


def test_ja_inscrito_conta_para_o_email_e_o_429_e_igual(
    cliente: TestClient, sessao: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    semear_cliente_inscrito(sessao, "ana@exemplo.pt", "T" * 43)
    for _ in range(3):
        assert pedir(cliente).status_code == 202
    quarto_inscrito = pedir(cliente)

    fixar_relogio_novidades(monkeypatch, T0 + timedelta(days=2))
    for _ in range(3):
        assert pedir(cliente, email="rui@exemplo.pt").status_code == 202
    quarto_novo = pedir(cliente, email="rui@exemplo.pt")

    assert quarto_inscrito.status_code == 429
    assert quarto_inscrito.json() == quarto_novo.json()


def test_espera_maior_ganha(
    cliente: TestClient, sessao: Session, ip: str, outro_ip: str
) -> None:
    email_hash = hash_do_email("ana@exemplo.pt")
    # Email cheio, com a mais antiga há 50 min: espera 10 min.
    semear_tentativas(
        sessao,
        TIPO_CODIGO,
        [T0 - timedelta(minutes=50)] * 3,
        ip_hash=outro_ip,
        email_hashes=[email_hash] * 3,
    )
    # IP cheio, com a mais antiga há 10 min: espera 50 min.
    semear_tentativas(
        sessao, TIPO_CODIGO, [T0 - timedelta(minutes=10)] * 20, ip_hash=ip
    )

    resposta = pedir(cliente)

    assert resposta.status_code == 429
    assert resposta.json() == {
        "erro": "limite_de_codigos_excedido",
        "mensagem": MENSAGEM_LIMITE_DO_IP,
        "segundos_em_falta": 3000,
    }


def test_tentativas_com_mais_de_24h_sao_apagadas(
    cliente: TestClient, sessao: Session, motor: Engine, outro_ip
) -> None:
    semear_tentativas(
        sessao,
        TIPO_CODIGO,
        [T0 - timedelta(hours=25), T0 - timedelta(hours=23)],
        ip_hash=outro_ip,
    )

    assert pedir(cliente).status_code == 202

    # A de há 23 h fica, a de há 25 h vai-se embora; mais a deste pedido.
    assert contar(motor) == 2


def _concorrentes_depois_da_leitura(
    monkeypatch: pytest.MonkeyPatch,
    motor: Engine,
    tipo: str,
    quantas: int,
    *,
    ip_hash: str,
    email_hash: str | None,
) -> None:
    """Faz `_exigir_vaga(depois=False)` passar e só depois grava `quantas` linhas.

    São os pedidos concorrentes que entram entre a leitura barata e o
    `INSERT` deste pedido: só a recontagem (`depois=True`) os apanha.
    """
    from sqlalchemy.orm import Session as SessaoOrm

    import app.services.novidades as servico

    original = servico._exigir_vaga
    feito = False

    def espiao(sessao: Session, baldes: Any, agora: Any, *, depois: bool) -> None:
        nonlocal feito
        original(sessao, baldes, agora, depois=depois)
        if not depois and not feito:
            feito = True
            with SessaoOrm(motor) as outra:
                semear_tentativas(
                    outra,
                    tipo,
                    [T0] * quantas,
                    ip_hash=ip_hash,
                    email_hashes=[email_hash] * quantas,
                )

    monkeypatch.setattr(servico, "_exigir_vaga", espiao)


def test_recontagem_do_codigo_apanha_os_concorrentes(
    cliente: TestClient,
    motor: Engine,
    monkeypatch: pytest.MonkeyPatch,
    emails_enviados: EnviadorEmMemoria,
    outro_ip: str,
) -> None:
    email_hash = hash_do_email("ana@exemplo.pt")
    _concorrentes_depois_da_leitura(
        monkeypatch,
        motor,
        TIPO_CODIGO,
        CODIGOS_POR_EMAIL_POR_HORA,
        ip_hash=outro_ip,
        email_hash=email_hash,
    )

    resposta = pedir(cliente)

    assert resposta.status_code == 429, resposta.text
    assert resposta.json()["mensagem"] == MENSAGEM_LIMITE_DO_EMAIL
    assert resposta.json()["segundos_em_falta"] == 3600
    # As três concorrentes e a deste pedido, que fica gravada.
    assert contar(motor) == CODIGOS_POR_EMAIL_POR_HORA + 1
    assert emails_enviados.mensagens == []


def test_recontagem_das_confirmacoes_apanha_os_concorrentes(
    cliente: TestClient,
    motor: Engine,
    monkeypatch: pytest.MonkeyPatch,
    emails_enviados: EnviadorEmMemoria,
    ip: str,
) -> None:
    _concorrentes_depois_da_leitura(
        monkeypatch,
        motor,
        TIPO_CONFIRMACAO,
        CONFIRMACOES_POR_IP_POR_HORA,
        ip_hash=ip,
        email_hash=None,
    )

    resposta = confirmar(cliente)

    assert resposta.status_code == 429, resposta.text
    assert resposta.json()["mensagem"] == MENSAGEM_LIMITE_DE_CONFIRMACOES
    assert resposta.json()["segundos_em_falta"] == 3600
    assert contar(motor) == CONFIRMACOES_POR_IP_POR_HORA + 1
    assert emails_enviados.mensagens == []


def _semear_pendentes(sessao: Session, quantos: int, expira_em: Any) -> None:
    from app.models.novidades import InscricaoPendente

    for n in range(quantos):
        sessao.add(
            InscricaoPendente(
                email=f"pendente-{n}@exemplo.pt",
                nome="Pendente de Exemplo",
                telemovel=None,
                versao_termos="v-teste",
                consentimento_em=T0 - timedelta(minutes=5),
                codigo_hash=f"hash-{n}",
                tentativas_falhadas=0,
                expira_em=expira_em,
            )
        )
    sessao.commit()


@pytest.mark.parametrize(
    "pendentes_vivos,codigos,estado",
    [(20, 30, 429), (20, 29, 202), (0, 49, 202), (50, 0, 429)],
)
def test_total_reserva_as_boas_vindas_dos_pendentes_vivos(
    cliente: TestClient,
    sessao: Session,
    emails_enviados: EnviadorEmMemoria,
    outro_ip: str,
    pendentes_vivos: int,
    codigos: int,
    estado: int,
) -> None:
    """Cada pendente vivo pode ainda dar umas boas-vindas: conta já no total."""
    _semear_pendentes(sessao, pendentes_vivos, T0 + timedelta(minutes=10))
    semear_tentativas(
        sessao, TIPO_CODIGO, [T0 - timedelta(minutes=5)] * codigos, ip_hash=outro_ip
    )

    resposta = pedir(cliente, email="rui@exemplo.pt")

    assert resposta.status_code == estado, resposta.text
    if estado == 429:
        assert resposta.json()["mensagem"] == MENSAGEM_LIMITE_TOTAL
        assert emails_enviados.mensagens == []


def test_pendentes_expirados_nao_reservam(
    cliente: TestClient, sessao: Session, outro_ip: str
) -> None:
    _semear_pendentes(sessao, 20, T0)
    semear_tentativas(
        sessao, TIPO_CODIGO, [T0 - timedelta(minutes=5)] * 30, ip_hash=outro_ip
    )

    assert pedir(cliente, email="rui@exemplo.pt").status_code == 202
