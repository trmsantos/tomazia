"""F3-12: as versões pequenas acompanham o cartaz do evento (ADR 0030).

Cada cartaz guardado ganha três versões (`cartaz-<hex>-480.webp`, `-640`,
`-960`), em `MEDIA_DIR`, ao lado do original. Apagam-se quando o original
se apaga: ao trocar, ao retirar e ao eliminar o evento — e só quando o
original é órfão, porque o «Duplicar» partilha o nome. O lado de segurança
(nunca apagar uma ligação simbólica) está em
`tests/seguranca/test_cartaz_versoes_so_apaga_o_que_e_dele.py`.
"""

from __future__ import annotations

from typing import TYPE_CHECKING

from tests import apoio_cartaz as ac
from tests.apoio_gestao import CABECALHO_MUTACAO, ID_EVT_PUBLICADO, exigir_erro

if TYPE_CHECKING:
    import pytest
    from fastapi.testclient import TestClient
    from sqlalchemy import Engine


def _versoes(nome: str) -> list[str]:
    from app.services import imagens

    nomes = sorted(imagens.nomes_das_versoes(nome).values())
    assert len(nomes) == 3, f"{nome!r} devia ter três versões, tem {nomes}"
    return nomes


def _existentes(nomes: list[str]) -> list[str]:
    return [nome for nome in nomes if (ac.pasta_media() / nome).exists()]


def _enviar(cliente: TestClient, id_evento: int = ID_EVT_PUBLICADO) -> str:
    resposta = ac.enviar_cartaz(cliente, id_evento, ac.png_do_cartaz())
    assert resposta.status_code == 200, resposta.text
    nome: str = resposta.json()["imagem"]
    return nome


def test_guardar_cartaz_grava_as_versoes(gestao: TestClient) -> None:
    nome = _enviar(gestao)
    versoes = _versoes(nome)

    assert _existentes(versoes) == versoes
    for versao in versoes:
        assert ac.e_webp((ac.pasta_media() / versao).read_bytes()), versao
    assert ac.temporarios_em_media() == []


def test_trocar_o_cartaz_apaga_as_versoes_do_antigo(gestao: TestClient) -> None:
    antigo = _enviar(gestao)
    assert _existentes(_versoes(antigo)) == _versoes(antigo)
    novo = _enviar(gestao)

    assert novo != antigo
    assert _existentes(_versoes(antigo)) == []
    assert _existentes(_versoes(novo)) == _versoes(novo)


def test_retirar_o_cartaz_apaga_as_versoes(gestao: TestClient) -> None:
    nome = _enviar(gestao)
    assert _existentes(_versoes(nome)) == _versoes(nome)

    resposta = ac.retirar_cartaz(gestao, ID_EVT_PUBLICADO)

    assert resposta.status_code == 200, resposta.text
    assert _existentes(_versoes(nome)) == []


def test_eliminar_o_evento_apaga_as_versoes(gestao: TestClient) -> None:
    nome = _enviar(gestao)
    assert _existentes(_versoes(nome)) == _versoes(nome)

    resposta = gestao.delete(
        f"/gestao/eventos/{ID_EVT_PUBLICADO}", headers=CABECALHO_MUTACAO
    )

    assert resposta.status_code == 204, resposta.text
    assert _existentes(_versoes(nome)) == []


def test_cartaz_partilhado_mantem_as_versoes(gestao: TestClient) -> None:
    """«Duplicar» partilha o nome: trocar o do original não apaga as versões."""
    partilhado = _enviar(gestao)
    resposta = gestao.post(
        f"/gestao/eventos/{ID_EVT_PUBLICADO}/duplicar", headers=CABECALHO_MUTACAO
    )
    assert resposta.status_code == 201, resposta.text
    assert resposta.json()["imagem"] == partilhado

    _enviar(gestao)

    assert (ac.pasta_media() / partilhado).is_file()
    assert _existentes(_versoes(partilhado)) == _versoes(partilhado), (
        "o rascunho duplicado ainda usa o cartaz; as versões tinham de ficar"
    )


def test_cartaz_que_falha_no_update_nao_deixa_versoes(
    gestao: TestClient, motor: Engine, monkeypatch: pytest.MonkeyPatch
) -> None:
    """O `409` de `_mudar_imagem`: nem o novo nem as versões dele ficam."""

    def outro_pedido() -> None:
        ac.executar_sql_a_parte(
            motor,
            "UPDATE eventos SET imagem = :nome WHERE id = :id",
            nome="outro.webp",
            id=ID_EVT_PUBLICADO,
        )

    chamadas = ac.substituir_os_replace(monkeypatch, depois=outro_pedido)
    resposta = ac.enviar_cartaz(gestao, ID_EVT_PUBLICADO, ac.png_do_cartaz())

    assert chamadas, (
        "o ficheiro novo não foi escrito com `os.replace`: "
        f"{resposta.status_code} {resposta.text}"
    )
    exigir_erro(resposta, 409, "cartaz_mudou")
    # Sem isto, "nunca escreve versões" passava: elas chegaram ao disco.
    assert any(destino.endswith("-480.webp") for _, destino in chamadas), chamadas
    # Uma versão chama-se `cartaz-<hex>-480.webp`: nenhum ficheiro começado
    # por `cartaz-` pode ter ficado, nem o original nem as versões.
    assert [n for n in ac.listar_media() if n.startswith("cartaz-")] == []
    assert ac.temporarios_em_media() == []
