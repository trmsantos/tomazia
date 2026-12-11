"""S-03 (F3-12): uma versão pequena de uma foto por aprovar nunca chega a `MEDIA_DIR`.

`MEDIA_DIR` é a pasta que o Apache serve sem perguntar nada a ninguém. O
original já tinha esta garantia (`aprovar` move-o de volta se o `UPDATE`
ou o `commit` falharem, ver `test_aprovar_nao_engole_erros_de_ficheiro.py`).
As versões não a ganham por desfazer: ganham-na por só se moverem
**depois** do `commit` com sucesso. Estes três testes falham se o
`mover_versoes` subir para antes do `UPDATE` ou do `commit`:

- (a) o `UPDATE` rebenta;
- (b) a aprovação perde a corrida (`409`);
- (c) o `commit` rebenta.

Nos três, as versões continuam todas em `pendentes/` e nenhuma em
`MEDIA_DIR`.
"""

from __future__ import annotations

from typing import TYPE_CHECKING

import pytest
from sqlalchemy import select
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import Session as SessaoOrm

from tests import apoio_fotos

if TYPE_CHECKING:
    from fastapi.testclient import TestClient
    from sqlalchemy.orm import Session


def _enviar(cliente: TestClient, sessao: Session) -> tuple[int, list[str]]:
    """Um envio real; devolve o id e os nomes das três versões."""
    from app.config import obter_definicoes
    from app.models.fotos import Foto
    from app.services import imagens

    resposta = apoio_fotos.enviar_foto(cliente, apoio_fotos.jpeg_valido(800, 600))
    assert resposta.status_code == 202, resposta.text
    linha = sessao.scalars(select(Foto)).one()
    versoes = sorted(imagens.nomes_das_versoes(linha.ficheiro).values())
    pendentes = obter_definicoes().pendentes_dir
    assert len(versoes) == 3
    assert all((pendentes / v).exists() for v in versoes), (
        "o teste não provava nada sem as versões em pendentes/"
    )
    return linha.id, versoes


def _exigir_versoes_so_em_pendentes(
    sessao: Session, id_foto: int, versoes: list[str]
) -> None:
    from app.config import obter_definicoes
    from app.models.fotos import EstadoFoto, Foto

    definicoes = obter_definicoes()
    em_media = [v for v in versoes if (definicoes.media_dir / v).exists()]
    assert em_media == [], (
        f"versões de uma foto por aprovar ficaram em MEDIA_DIR (S-03): {em_media}"
    )
    em_pendentes = [v for v in versoes if (definicoes.pendentes_dir / v).exists()]
    assert em_pendentes == versoes

    sessao.rollback()
    sessao.expire_all()
    linha = sessao.get(Foto, id_foto)
    assert linha is not None
    assert linha.estado == EstadoFoto.PENDENTE


def test_a_update_que_rebenta_deixa_as_versoes_em_pendentes(
    monkeypatch: pytest.MonkeyPatch, cliente: TestClient, sessao: Session
) -> None:
    from app.services import fotos as servico

    id_foto, versoes = _enviar(cliente, sessao)

    def update_com_falha(sessao_: object, instrucao: object) -> int:
        raise OperationalError("UPDATE fotos", {}, Exception("database is locked"))

    monkeypatch.setattr(servico, "_rowcount_de", update_com_falha)

    with pytest.raises(OperationalError):
        servico.aprovar(sessao, id_foto)

    _exigir_versoes_so_em_pendentes(sessao, id_foto, versoes)


def test_b_corrida_perdida_deixa_as_versoes_em_pendentes(
    monkeypatch: pytest.MonkeyPatch, cliente: TestClient, sessao: Session
) -> None:
    from app.erros import ErroDaApi
    from app.services import fotos as servico

    id_foto, versoes = _enviar(cliente, sessao)
    monkeypatch.setattr(servico, "_rowcount_de", lambda sessao_, instrucao: 0)

    with pytest.raises(ErroDaApi) as excinfo:
        servico.aprovar(sessao, id_foto)
    assert excinfo.value.estado == 409

    _exigir_versoes_so_em_pendentes(sessao, id_foto, versoes)


def test_c_commit_que_rebenta_deixa_as_versoes_em_pendentes(
    monkeypatch: pytest.MonkeyPatch, cliente: TestClient, sessao: Session
) -> None:
    from app.services import fotos as servico

    id_foto, versoes = _enviar(cliente, sessao)

    def commit_com_falha(self: SessaoOrm) -> None:
        raise OperationalError("COMMIT", {}, Exception("database is locked"))

    monkeypatch.setattr(SessaoOrm, "commit", commit_com_falha)

    with pytest.raises(OperationalError):
        servico.aprovar(sessao, id_foto)

    monkeypatch.undo()
    _exigir_versoes_so_em_pendentes(sessao, id_foto, versoes)
