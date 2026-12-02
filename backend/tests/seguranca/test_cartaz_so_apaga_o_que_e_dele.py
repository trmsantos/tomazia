"""O código do cartaz só apaga `^cartaz-[0-9a-f]{32}\\.webp$`, e nunca uma ligação simbólica (F4-07).

ADR 0028: os nomes importados do site antigo (`fados.jpg`) ficam; uma foto da
galeria (`<32 hex>.webp`) posta na coluna por SQL fica; um `cartaz-…` que é
uma ligação simbólica fica (e o alvo também). Só um `cartaz-…` regular, que
mais nenhum evento usa, desaparece.

Duas camadas:

- **por HTTP**, trocar (`PUT`) e retirar (`DELETE`) com o nome posto na
  coluna por SQL;
- **pelo serviço**, `apagar_se_orfao(sessao, nome)`, que nunca levanta.
  `app.services.cartazes` importa-se dentro de cada teste: enquanto o módulo
  não existir, cada teste fica vermelho por si, e a recolha não parte.
"""

from __future__ import annotations

import os
from typing import TYPE_CHECKING

import pytest

from tests import apoio_cartaz as ac
from tests import apoio_fotos
from tests.apoio_gestao import ID_EVT_PUBLICADO, semear_evento

if TYPE_CHECKING:
    from pathlib import Path

    from fastapi.testclient import TestClient
    from sqlalchemy import Engine
    from sqlalchemy.orm import Session

NOME_IMPORTADO = "fados.jpg"
NOME_DA_GALERIA = apoio_fotos.nome_de_ficheiro_no_padrao(0xF07)
NOME_LIGACAO = ac.nome_de_cartaz_falso(0x5E)
NOME_REGULAR = ac.nome_de_cartaz_falso(0xC0)


def _ligacao_simbolica(tmp_path: Path) -> tuple[Path, Path]:
    """`media/cartaz-…5e.webp` → um ficheiro fora de `media/`."""
    alvo = tmp_path / "fora-do-media" / "alvo.webp"
    alvo.parent.mkdir(parents=True, exist_ok=True)
    alvo.write_bytes(ac.BYTES_FALSOS)
    pasta = ac.pasta_media()
    pasta.mkdir(parents=True, exist_ok=True)
    ligacao = pasta / NOME_LIGACAO
    ligacao.symlink_to(alvo)
    assert ligacao.is_symlink()
    return ligacao, alvo


def _preparar(nome: str, tmp_path: Path, sessao: Session) -> list[Path]:
    """Põe `nome` no disco e devolve os caminhos que têm de sobreviver."""
    if nome == NOME_LIGACAO:
        return list(_ligacao_simbolica(tmp_path))
    if nome == NOME_DA_GALERIA:
        apoio_fotos.semear_foto(
            sessao, id_foto=0xF07, estado="aprovada", ficheiro=NOME_DA_GALERIA
        )
        return [ac.pasta_media() / NOME_DA_GALERIA]
    return [ac.semear_ficheiro_em_media(nome)]


def _existe(caminho: Path) -> bool:
    """`lexists`: uma ligação simbólica conta como existente mesmo sem alvo."""
    return os.path.lexists(caminho)


NOMES_QUE_FICAM = [
    pytest.param(NOME_IMPORTADO, id="importado"),
    pytest.param(NOME_DA_GALERIA, id="foto-da-galeria"),
    pytest.param(NOME_LIGACAO, id="cartaz-ligacao-simbolica"),
]


class TestPorHttp:
    @pytest.mark.parametrize("nome", NOMES_QUE_FICAM)
    def test_trocar_nao_apaga(
        self,
        gestao: TestClient,
        motor: Engine,
        sessao: Session,
        tmp_path: Path,
        nome: str,
    ) -> None:
        ficam = _preparar(nome, tmp_path, sessao)
        ac.definir_imagem(motor, ID_EVT_PUBLICADO, nome)

        resposta = ac.enviar_cartaz(gestao, ID_EVT_PUBLICADO, ac.png_do_cartaz())

        assert resposta.status_code == 200, resposta.text
        novo = resposta.json()["imagem"]
        assert novo != nome
        for caminho in ficam:
            assert _existe(caminho), f"{caminho} foi apagado"
        assert ac.imagem_na_bd(motor, ID_EVT_PUBLICADO) == novo

    @pytest.mark.parametrize("nome", NOMES_QUE_FICAM)
    def test_retirar_nao_apaga(
        self,
        gestao: TestClient,
        motor: Engine,
        sessao: Session,
        tmp_path: Path,
        nome: str,
    ) -> None:
        ficam = _preparar(nome, tmp_path, sessao)
        ac.definir_imagem(motor, ID_EVT_PUBLICADO, nome)

        resposta = ac.retirar_cartaz(gestao, ID_EVT_PUBLICADO)

        assert resposta.status_code == 200, resposta.text
        assert resposta.json()["imagem"] is None
        for caminho in ficam:
            assert _existe(caminho), f"{caminho} foi apagado"
        assert ac.imagem_na_bd(motor, ID_EVT_PUBLICADO) is None

    def test_controlo_um_cartaz_regular_que_a_app_nao_criou_neste_processo_desaparece(
        self, gestao: TestClient, motor: Engine
    ) -> None:
        """Sem isto, "nunca apaga nada" passava todos os testes de cima.

        O ficheiro é semeado à mão: o critério é o nome e o tipo de ficheiro,
        não "fui eu que o escrevi agora".
        """
        caminho = ac.semear_ficheiro_em_media(NOME_REGULAR)
        ac.definir_imagem(motor, ID_EVT_PUBLICADO, NOME_REGULAR)

        resposta = ac.retirar_cartaz(gestao, ID_EVT_PUBLICADO)

        assert resposta.status_code == 200, resposta.text
        assert not _existe(caminho)


class TestPeloServico:
    @pytest.mark.parametrize("nome", NOMES_QUE_FICAM)
    def test_apagar_se_orfao_nao_apaga(
        self, sessao: Session, tmp_path: Path, nome: str
    ) -> None:
        from app.services import cartazes

        ficam = _preparar(nome, tmp_path, sessao)

        cartazes.apagar_se_orfao(sessao, nome)

        for caminho in ficam:
            assert _existe(caminho), f"{caminho} foi apagado"

    def test_apagar_se_orfao_apaga_o_regular_que_ninguem_usa(
        self, sessao: Session
    ) -> None:
        from app.services import cartazes

        caminho = ac.semear_ficheiro_em_media(NOME_REGULAR)

        cartazes.apagar_se_orfao(sessao, NOME_REGULAR)

        assert not _existe(caminho)

    def test_apagar_se_orfao_nao_apaga_o_que_um_evento_usa(
        self, sessao: Session
    ) -> None:
        from app.services import cartazes

        caminho = ac.semear_ficheiro_em_media(NOME_REGULAR)
        semear_evento(sessao, 900, inicio=None, publicado=False, imagem=NOME_REGULAR)

        cartazes.apagar_se_orfao(sessao, NOME_REGULAR)

        assert _existe(caminho)

    def test_apagar_se_orfao_com_none_nao_faz_nada(self, sessao: Session) -> None:
        from app.services import cartazes

        caminho = ac.semear_ficheiro_em_media(NOME_REGULAR)
        antes = ac.listar_media()

        cartazes.apagar_se_orfao(sessao, None)

        assert _existe(caminho)
        assert ac.listar_media() == antes

    @pytest.mark.parametrize(
        "nome",
        [
            f"../{NOME_REGULAR}",
            f"sub/{NOME_REGULAR}",
            f"{NOME_REGULAR}\n",
            NOME_REGULAR.upper(),
            NOME_REGULAR.replace(".webp", ".WEBP"),
            "cartaz-.webp",
        ],
    )
    def test_nomes_fora_do_padrao_nunca_saem_do_media(
        self, sessao: Session, tmp_path: Path, nome: str
    ) -> None:
        """Um nome com caminho ou fora do padrão não apaga nada, dentro ou fora."""
        from app.services import cartazes

        dentro = ac.semear_ficheiro_em_media(NOME_REGULAR)
        fora = ac.pasta_media().parent / NOME_REGULAR
        fora.write_bytes(ac.BYTES_FALSOS)
        antes = ac.listar_media()

        cartazes.apagar_se_orfao(sessao, nome)

        assert _existe(dentro)
        assert _existe(fora)
        assert ac.listar_media() == antes

    def test_um_ficheiro_com_o_n_final_no_nome_fica_no_disco(
        self, sessao: Session
    ) -> None:
        """Com `match` e `$`, `...webp\\n` passava o padrão e o `unlink` apagava-o.

        O ficheiro existe mesmo (o nome tem o `\\n`), por isso só o `fullmatch`
        o salva; sem ele o teste fica vermelho.
        """
        from app.services import cartazes

        nome = f"{NOME_REGULAR}\n"
        caminho = ac.semear_ficheiro_em_media(nome)
        assert _existe(caminho)

        cartazes.apagar_se_orfao(sessao, nome)

        assert _existe(caminho)


@pytest.mark.parametrize(
    "nome",
    [f"{NOME_REGULAR}\n", NOME_REGULAR.upper(), "cartaz-.webp"],
)
def test_o_padrao_do_cartaz_recusa_com_fullmatch(nome: str) -> None:
    from app.services import cartazes

    assert cartazes.PADRAO_NOME_DO_CARTAZ.fullmatch(nome) is None


def test_o_padrao_do_cartaz_aceita_o_nome_regular() -> None:
    from app.services import cartazes

    assert cartazes.PADRAO_NOME_DO_CARTAZ.fullmatch(NOME_REGULAR) is not None
