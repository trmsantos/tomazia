"""F3-12: as versões pequenas acompanham a foto, da fila à galeria (ADR 0030).

Cada foto enviada ganha três versões (`<nome>-480.webp`, `-640`, `-960`),
na mesma pasta que o original. O ciclo de vida é o do original, com uma
diferença que o S-03 impõe: na aprovação, as versões só vão para
`MEDIA_DIR` depois do `commit` (o lado de segurança está em
`tests/seguranca/test_versoes_de_pendente_nunca_ficam_em_media.py`).

Uma versão que falta nunca pode estragar o resto: o envio continua a
aceitar, a aprovação continua a aprovar — o frontend usa o original.
"""

from __future__ import annotations

import logging
import os
import pathlib
from typing import TYPE_CHECKING, Any

import pytest
from sqlalchemy import select, text

from tests import apoio_fotos
from tests.apoio_auth import CABECALHO_MUTACAO

if TYPE_CHECKING:
    from fastapi.testclient import TestClient
    from sqlalchemy import Engine
    from sqlalchemy.orm import Session


def _enviar(cliente: TestClient, sessao: Session) -> tuple[int, str]:
    """Um envio real; devolve `(id, nome do ficheiro)`."""
    from app.models.fotos import Foto

    resposta = apoio_fotos.enviar_foto(cliente, apoio_fotos.jpeg_valido(800, 600))
    assert resposta.status_code == 202, resposta.text
    linha = sessao.scalars(select(Foto)).one()
    return linha.id, linha.ficheiro


def _versoes(nome: str) -> list[str]:
    from app.services import imagens

    nomes = sorted(imagens.nomes_das_versoes(nome).values())
    assert len(nomes) == 3, f"{nome!r} devia ter três versões, tem {nomes}"
    return nomes


def _existentes(pasta: pathlib.Path, nomes: list[str]) -> list[str]:
    return [nome for nome in nomes if (pasta / nome).exists()]


def _aprovar(sessao_de_admin: TestClient, id_foto: int) -> Any:
    return sessao_de_admin.post(
        f"/gestao/fotos/{id_foto}/aprovar", headers=CABECALHO_MUTACAO
    )


def test_envio_grava_as_versoes_em_pendentes(
    cliente: TestClient, sessao: Session
) -> None:
    from app.config import obter_definicoes

    _, nome = _enviar(cliente, sessao)
    versoes = _versoes(nome)
    definicoes = obter_definicoes()

    assert _existentes(definicoes.pendentes_dir, versoes) == versoes
    assert _existentes(definicoes.media_dir, versoes) == [], (
        "uma versão de uma pendente nunca pode estar em MEDIA_DIR (S-03)"
    )


def test_aprovar_move_as_versoes_para_media(
    cliente: TestClient, sessao_de_admin: TestClient, sessao: Session
) -> None:
    from app.config import obter_definicoes

    id_foto, nome = _enviar(cliente, sessao)
    versoes = _versoes(nome)

    resposta = _aprovar(sessao_de_admin, id_foto)
    assert resposta.status_code == 200, resposta.text

    definicoes = obter_definicoes()
    assert _existentes(definicoes.media_dir, versoes) == versoes
    assert _existentes(definicoes.pendentes_dir, versoes) == []


def test_aprovar_sem_versoes_continua_a_aprovar(
    cliente: TestClient, sessao_de_admin: TestClient, sessao: Session
) -> None:
    from app.config import obter_definicoes
    from app.models.fotos import EstadoFoto, Foto

    id_foto, nome = _enviar(cliente, sessao)
    definicoes = obter_definicoes()
    for versao in _versoes(nome):
        (definicoes.pendentes_dir / versao).unlink()

    resposta = _aprovar(sessao_de_admin, id_foto)
    assert resposta.status_code == 200, resposta.text

    sessao.expire_all()
    linha = sessao.get(Foto, id_foto)
    assert linha is not None
    assert linha.estado == EstadoFoto.APROVADA
    assert (definicoes.media_dir / nome).exists()


def test_rejeitar_apaga_as_versoes(
    cliente: TestClient, sessao_de_admin: TestClient, sessao: Session
) -> None:
    from app.config import obter_definicoes

    id_foto, nome = _enviar(cliente, sessao)
    versoes = _versoes(nome)
    definicoes = obter_definicoes()
    assert _existentes(definicoes.pendentes_dir, versoes) == versoes

    resposta = sessao_de_admin.post(
        f"/gestao/fotos/{id_foto}/rejeitar", headers=CABECALHO_MUTACAO
    )
    assert resposta.status_code == 200, resposta.text

    assert _existentes(definicoes.pendentes_dir, versoes) == []
    assert _existentes(definicoes.media_dir, versoes) == []


def test_eliminar_aprovada_apaga_as_versoes(
    cliente: TestClient, sessao_de_admin: TestClient, sessao: Session
) -> None:
    from app.config import obter_definicoes

    id_foto, nome = _enviar(cliente, sessao)
    versoes = _versoes(nome)
    assert _aprovar(sessao_de_admin, id_foto).status_code == 200
    definicoes = obter_definicoes()
    assert _existentes(definicoes.media_dir, versoes) == versoes

    resposta = sessao_de_admin.delete(
        f"/gestao/fotos/{id_foto}", headers=CABECALHO_MUTACAO
    )
    assert resposta.status_code == 204, resposta.text

    assert _existentes(definicoes.media_dir, versoes) == []
    assert not (definicoes.media_dir / nome).exists()


def test_eliminar_aprovada_apaga_tambem_versoes_que_ficaram_em_pendentes(
    cliente: TestClient, sessao_de_admin: TestClient, sessao: Session
) -> None:
    """Uma versão que o `mover_versoes` não conseguiu mover fica em `pendentes/`.

    Sem linha que a lembre depois de eliminar, ficava lá para sempre.
    Simula-se deixando uma versão à mão em `pendentes/` depois de aprovar.
    """
    from app.config import obter_definicoes

    id_foto, nome = _enviar(cliente, sessao)
    versoes = _versoes(nome)
    assert _aprovar(sessao_de_admin, id_foto).status_code == 200
    definicoes = obter_definicoes()
    (definicoes.pendentes_dir / versoes[0]).write_bytes(b"versao-que-nao-se-moveu")

    resposta = sessao_de_admin.delete(
        f"/gestao/fotos/{id_foto}", headers=CABECALHO_MUTACAO
    )
    assert resposta.status_code == 204, resposta.text

    assert _existentes(definicoes.pendentes_dir, versoes) == []
    assert _existentes(definicoes.media_dir, versoes) == []


def test_eliminar_aprovada_com_versao_que_nao_se_apaga_falha_e_mantem_a_linha(
    monkeypatch: pytest.MonkeyPatch,
    cliente: TestClient,
    sessao_de_admin: TestClient,
    sessao: Session,
    motor: Engine,
) -> None:
    """Regra 10: "não consegui apagar a versão" não é "já não estava lá".

    Se a linha fosse na mesma, a versão ficava em `MEDIA_DIR` — pública —
    sem nada na base de dados que a lembre.
    """
    from app.config import obter_definicoes

    id_foto, nome = _enviar(cliente, sessao)
    assert _aprovar(sessao_de_admin, id_foto).status_code == 200
    definicoes = obter_definicoes()
    versao_480 = nome.removesuffix(".webp") + "-480.webp"
    assert (definicoes.media_dir / versao_480).exists()

    original_path_unlink = pathlib.Path.unlink

    def falso_path_unlink(self: pathlib.Path, *args: Any, **kwargs: Any) -> None:
        if os.path.basename(self).endswith("-480.webp"):
            raise PermissionError("simulado: sem permissões para apagar a versão")
        original_path_unlink(self, *args, **kwargs)

    monkeypatch.setattr(pathlib.Path, "unlink", falso_path_unlink)

    resposta = sessao_de_admin.delete(
        f"/gestao/fotos/{id_foto}", headers=CABECALHO_MUTACAO
    )

    assert resposta.status_code == 500, resposta.text
    assert resposta.json()["erro"] == "foto_nao_eliminada"
    with motor.connect() as ligacao:
        estado = ligacao.execute(
            text("SELECT estado FROM fotos WHERE id = :i"), {"i": id_foto}
        ).scalar_one_or_none()
    assert estado == "aprovada", "a linha tem de continuar quando a versão fica"
    assert (definicoes.media_dir / nome).exists(), (
        "o original não se apaga se a versão não se apagou"
    )


def test_envio_com_versoes_que_falham_continua_a_aceitar(
    monkeypatch: pytest.MonkeyPatch,
    caplog: pytest.LogCaptureFixture,
    cliente: TestClient,
    sessao: Session,
) -> None:
    from app.config import obter_definicoes
    from app.services import imagens

    def gerar_com_falha(webp: bytes) -> dict[int, bytes]:
        raise imagens.ImagemInvalida("simulado: não consegui gerar as versões")

    monkeypatch.setattr(imagens, "gerar_versoes", gerar_com_falha)

    with caplog.at_level(logging.ERROR):
        resposta = apoio_fotos.enviar_foto(cliente, apoio_fotos.jpeg_valido())

    assert resposta.status_code == 202, resposta.text
    assert resposta.json() == {"estado": "pendente"}

    definicoes = obter_definicoes()
    nomes = sorted(p.name for p in definicoes.pendentes_dir.iterdir())
    assert len(nomes) == 1, f"só o original devia estar em pendentes/: {nomes}"
    assert any(
        registo.levelno == logging.ERROR
        and registo.name == "app.services.versoes"
        and nomes[0] in registo.getMessage()
        for registo in caplog.records
    ), (
        "uma falha a gerar as versões tem de ficar no registo de "
        f"`app.services.versoes`, com o nome do ficheiro: {caplog.records}"
    )
    assert not definicoes.media_dir.exists() or not list(definicoes.media_dir.iterdir())
