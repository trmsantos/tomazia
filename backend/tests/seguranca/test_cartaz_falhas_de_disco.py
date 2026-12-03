"""O cartaz e o disco a falhar (F4-07, ADR 0028; regra 10).

- `os.replace` a falhar (permissões, disco cheio): `500 cartaz_nao_guardado`
  **no envelope**, nunca um 500 em inglês; nem `.tmp-*` nem `imagem` mudada.
- `commit` a falhar: o ficheiro novo apaga-se e o erro sobe.
- `unlink` do antigo, depois do `commit`, com `PermissionError` ("não
  consegui"): `200` (o site já mostra o novo), registo `error`, o antigo fica.
- O antigo já não estava (`FileNotFoundError`, "não havia nada"): `200` sem
  registo de erro. Os dois casos **distinguem-se no registo** (regra 10).

O teste do `commit` chama o serviço: `app.services.cartazes` importa-se dentro
do teste, para a recolha não partir enquanto o módulo não existir.
"""

from __future__ import annotations

import errno
import logging
from typing import TYPE_CHECKING

import pytest

from tests import apoio_cartaz as ac
from tests.apoio_gestao import ID_EVT_PUBLICADO, exigir_erro, fotografia

if TYPE_CHECKING:
    from fastapi.testclient import TestClient
    from sqlalchemy import Engine
    from sqlalchemy.orm import Session


def _erros_da_app(caplog: pytest.LogCaptureFixture) -> list[logging.LogRecord]:
    return [
        registo
        for registo in caplog.records
        if registo.levelno >= logging.ERROR and registo.name.startswith("app")
    ]


class TestEscritaDoNovo:
    @pytest.mark.parametrize(
        "falha",
        [
            pytest.param(
                PermissionError(errno.EACCES, "simulado: sem permissões"),
                id="permissoes",
            ),
            pytest.param(
                OSError(errno.ENOSPC, "simulado: disco cheio"), id="disco-cheio"
            ),
        ],
    )
    def test_replace_a_falhar_e_500_no_envelope_e_nada_muda(
        self,
        gestao_sem_excecoes: TestClient,
        motor: Engine,
        monkeypatch: pytest.MonkeyPatch,
        falha: OSError,
    ) -> None:
        ac.semear_ficheiro_em_media("cartaz.webp")
        antes_disco = ac.listar_media()
        antes_bd = fotografia(motor)
        chamadas = ac.substituir_os_replace(monkeypatch, falha=falha)

        resposta = ac.enviar_cartaz(
            gestao_sem_excecoes, ID_EVT_PUBLICADO, ac.png_do_cartaz()
        )

        assert chamadas, (
            "o ficheiro novo não foi escrito com `os.replace`: "
            f"{resposta.status_code} {resposta.text}"
        )
        corpo = exigir_erro(resposta, 500, "cartaz_nao_guardado")
        assert corpo["mensagem"] == ac.MENSAGEM_CARTAZ_NAO_GUARDADO
        assert ac.listar_media() == antes_disco, "ficou um `.tmp-*` ou um cartaz"
        assert ac.imagem_na_bd(motor, ID_EVT_PUBLICADO) == "cartaz.webp"
        assert fotografia(motor) == antes_bd


class TestCommit:
    def test_commit_a_falhar_apaga_o_novo_e_o_erro_sobe(
        self, sessao: Session, motor: Engine, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        from app.services import cartazes
        from tests.apoio_gestao import semear_ementa

        semear_ementa(sessao)
        antigo = ac.nome_de_cartaz_falso(0xA0)
        ac.semear_ficheiro_em_media(antigo)
        ac.definir_imagem(motor, ID_EVT_PUBLICADO, antigo)
        antes_disco = ac.listar_media()

        class FalhaDoCommit(Exception):
            pass

        def commit_a_falhar() -> None:
            raise FalhaDoCommit("simulado: o commit falhou")

        monkeypatch.setattr(sessao, "commit", commit_a_falhar)

        with pytest.raises(FalhaDoCommit):
            cartazes.guardar_cartaz(sessao, ID_EVT_PUBLICADO, ac.png_do_cartaz())

        sessao.rollback()
        assert ac.listar_media() == antes_disco, (
            "falhado o commit, o ficheiro novo tinha de ser apagado e o antigo "
            "tinha de ficar"
        )
        assert ac.imagem_na_bd(motor, ID_EVT_PUBLICADO) == antigo


class TestApagarOAntigo:
    def _com_cartaz(self, gestao: TestClient) -> str:
        resposta = ac.enviar_cartaz(gestao, ID_EVT_PUBLICADO, ac.png_do_cartaz())
        assert resposta.status_code == 200, resposta.text
        nome: str = resposta.json()["imagem"]
        return nome

    def test_trocar_com_unlink_sem_permissao_e_200_regista_erro_e_o_antigo_fica(
        self,
        gestao: TestClient,
        motor: Engine,
        monkeypatch: pytest.MonkeyPatch,
        caplog: pytest.LogCaptureFixture,
    ) -> None:
        antigo = self._com_cartaz(gestao)
        chamadas = ac.substituir_unlink(
            monkeypatch, antigo, PermissionError(errno.EACCES, "simulado")
        )

        with caplog.at_level(logging.ERROR):
            resposta = ac.enviar_cartaz(
                gestao, ID_EVT_PUBLICADO, ac.png_do_cartaz(cor=(9, 9, 9))
            )

        assert resposta.status_code == 200, resposta.text
        novo = resposta.json()["imagem"]
        assert novo != antigo
        assert ac.imagem_na_bd(motor, ID_EVT_PUBLICADO) == novo
        assert chamadas, "a app nem tentou apagar o antigo"
        assert (ac.pasta_media() / antigo).is_file()
        assert _erros_da_app(caplog), (
            "um `unlink` recusado tem de ficar registado como erro"
        )

    def test_retirar_com_unlink_sem_permissao_e_200_regista_erro_e_o_antigo_fica(
        self,
        gestao: TestClient,
        motor: Engine,
        monkeypatch: pytest.MonkeyPatch,
        caplog: pytest.LogCaptureFixture,
    ) -> None:
        antigo = self._com_cartaz(gestao)
        chamadas = ac.substituir_unlink(
            monkeypatch, antigo, PermissionError(errno.EACCES, "simulado")
        )

        with caplog.at_level(logging.ERROR):
            resposta = ac.retirar_cartaz(gestao, ID_EVT_PUBLICADO)

        assert resposta.status_code == 200, resposta.text
        assert resposta.json()["imagem"] is None
        assert ac.imagem_na_bd(motor, ID_EVT_PUBLICADO) is None
        assert chamadas, "a app nem tentou apagar o antigo"
        assert (ac.pasta_media() / antigo).is_file()
        assert _erros_da_app(caplog)

    def test_o_antigo_ja_nao_estava_e_200_sem_registo_de_erro(
        self,
        gestao: TestClient,
        motor: Engine,
        caplog: pytest.LogCaptureFixture,
    ) -> None:
        antigo = self._com_cartaz(gestao)
        (ac.pasta_media() / antigo).unlink()

        with caplog.at_level(logging.DEBUG):
            resposta = ac.enviar_cartaz(
                gestao, ID_EVT_PUBLICADO, ac.png_do_cartaz(cor=(9, 9, 9))
            )

        assert resposta.status_code == 200, resposta.text
        novo = resposta.json()["imagem"]
        assert ac.imagem_na_bd(motor, ID_EVT_PUBLICADO) == novo
        assert ac.cartazes_em_media() == [novo]
        assert _erros_da_app(caplog) == [], (
            "«já não estava» não é uma falha: não pode dar o mesmo registo que "
            "«não consegui apagar»"
        )

    def test_unlink_com_filenotfound_e_200_sem_registo_de_erro(
        self,
        gestao: TestClient,
        motor: Engine,
        monkeypatch: pytest.MonkeyPatch,
        caplog: pytest.LogCaptureFixture,
    ) -> None:
        """O mesmo, com o `FileNotFoundError` a sair do próprio `unlink` (a corrida)."""
        antigo = self._com_cartaz(gestao)
        chamadas = ac.substituir_unlink(
            monkeypatch, antigo, FileNotFoundError(errno.ENOENT, "simulado")
        )

        with caplog.at_level(logging.DEBUG):
            resposta = ac.retirar_cartaz(gestao, ID_EVT_PUBLICADO)

        assert resposta.status_code == 200, resposta.text
        assert resposta.json()["imagem"] is None
        assert chamadas, "a app nem tentou apagar o antigo"
        assert _erros_da_app(caplog) == []
