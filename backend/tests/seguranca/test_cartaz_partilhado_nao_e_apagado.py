"""Um cartaz partilhado só se apaga quando nenhum evento o usa (F4-07, ADR 0028).

O «Duplicar» copia o **nome** do cartaz (F2-05b, não muda): o original e o
rascunho apontam para o mesmo ficheiro. Retirar, trocar ou eliminar num deles
não pode partir o cartaz do outro. A contagem
(`SELECT count(*) FROM eventos WHERE imagem = :antigo`, depois do `commit`) é
o que o protege.

Os três caminhos que apagam (retirar, trocar, eliminar o evento) aparecem em
cada uma das duas posições: primeiro (o ficheiro fica) e último (o ficheiro
vai).
"""

from __future__ import annotations

from collections.abc import Callable
from typing import TYPE_CHECKING

import pytest

from tests import apoio_cartaz as ac
from tests.apoio_gestao import CABECALHO_MUTACAO, ID_EVT_PUBLICADO, semear_evento

if TYPE_CHECKING:
    from fastapi.testclient import TestClient
    from sqlalchemy.orm import Session


def _cartaz_partilhado(gestao: TestClient) -> tuple[str, int]:
    """Envia um cartaz ao evento publicado e duplica-o. Devolve o nome e o id da cópia."""
    resposta = ac.enviar_cartaz(gestao, ID_EVT_PUBLICADO, ac.png_do_cartaz())
    assert resposta.status_code == 200, resposta.text
    nome: str = resposta.json()["imagem"]

    copia = gestao.post(
        f"/gestao/eventos/{ID_EVT_PUBLICADO}/duplicar", headers=CABECALHO_MUTACAO
    )
    assert copia.status_code == 201, copia.text
    assert copia.json()["imagem"] == nome
    id_copia: int = copia.json()["id"]
    return nome, id_copia


def _retirar(gestao: TestClient, id_evento: int) -> None:
    resposta = ac.retirar_cartaz(gestao, id_evento)
    assert resposta.status_code == 200, resposta.text


def _trocar(gestao: TestClient, id_evento: int) -> None:
    resposta = ac.enviar_cartaz(gestao, id_evento, ac.png_do_cartaz(cor=(1, 2, 3)))
    assert resposta.status_code == 200, resposta.text


def _eliminar(gestao: TestClient, id_evento: int) -> None:
    resposta = gestao.delete(f"/gestao/eventos/{id_evento}", headers=CABECALHO_MUTACAO)
    assert resposta.status_code == 204, resposta.text


ACOES: dict[str, Callable[[TestClient, int], None]] = {
    "retirar": _retirar,
    "trocar": _trocar,
    "eliminar": _eliminar,
}


@pytest.mark.parametrize(
    ("primeira", "segunda", "no_original_primeiro"),
    [
        # O cenário do brief: retirar de um, trocar no outro.
        pytest.param("retirar", "trocar", True, id="retirar-original-trocar-copia"),
        # Trocar num, eliminar o outro (o primeiro).
        pytest.param("trocar", "eliminar", False, id="trocar-copia-eliminar-original"),
        pytest.param(
            "eliminar", "retirar", False, id="eliminar-copia-retirar-original"
        ),
        pytest.param("retirar", "eliminar", True, id="retirar-original-eliminar-copia"),
        pytest.param("trocar", "retirar", True, id="trocar-original-retirar-copia"),
        pytest.param("eliminar", "trocar", True, id="eliminar-original-trocar-copia"),
    ],
)
def test_so_desaparece_quando_nenhum_o_usa(
    gestao: TestClient, primeira: str, segunda: str, no_original_primeiro: bool
) -> None:
    nome, id_copia = _cartaz_partilhado(gestao)
    caminho = ac.pasta_media() / nome
    primeiro, segundo = (
        (ID_EVT_PUBLICADO, id_copia)
        if no_original_primeiro
        else (id_copia, ID_EVT_PUBLICADO)
    )

    ACOES[primeira](gestao, primeiro)
    assert caminho.is_file(), (
        f"«{primeira}» no evento {primeiro} apagou o cartaz que o evento "
        f"{segundo} ainda usa"
    )

    ACOES[segunda](gestao, segundo)
    assert not caminho.exists(), (
        f"depois de «{segunda}» no evento {segundo}, mais nenhum evento usa "
        f"{nome}, e o ficheiro ficou"
    )


def test_tres_eventos_com_o_mesmo_cartaz(gestao: TestClient) -> None:
    nome, id_copia = _cartaz_partilhado(gestao)
    segunda = gestao.post(
        f"/gestao/eventos/{ID_EVT_PUBLICADO}/duplicar", headers=CABECALHO_MUTACAO
    )
    assert segunda.status_code == 201, segunda.text
    id_segunda = segunda.json()["id"]
    caminho = ac.pasta_media() / nome

    _retirar(gestao, ID_EVT_PUBLICADO)
    assert caminho.is_file()
    _eliminar(gestao, id_copia)
    assert caminho.is_file()
    _trocar(gestao, id_segunda)
    assert not caminho.exists()


def test_pelo_servico_a_contagem_ve_os_outros_eventos(sessao: Session) -> None:
    """`apagar_se_orfao` não apaga um nome que outro evento ainda tem."""
    from app.services import cartazes

    nome = ac.nome_de_cartaz_falso(0xD0)
    caminho = ac.semear_ficheiro_em_media(nome)
    semear_evento(sessao, 910, inicio=None, publicado=False, imagem=nome)
    semear_evento(sessao, 911, inicio=None, publicado=False, imagem=nome)

    cartazes.apagar_se_orfao(sessao, nome)
    assert caminho.is_file()
