"""As versões de um cartaz órfão só se apagam se forem ficheiros regulares (F3-12).

ADR 0030 e a guarda do ADR 0028: `apagar_se_orfao` nunca segue uma ligação
simbólica. Uma versão (`cartaz-<hex>-480.webp`) trocada por uma ligação para
um ficheiro fora de `MEDIA_DIR` fica, e o alvo também; as outras versões,
regulares, apagam-se. A função nunca levanta.

`app.services.cartazes` importa-se dentro de cada teste, como em
`test_cartaz_so_apaga_o_que_e_dele.py`.
"""

from __future__ import annotations

import os
from typing import TYPE_CHECKING

from tests import apoio_cartaz as ac
from tests.apoio_gestao import semear_evento

if TYPE_CHECKING:
    from pathlib import Path

    from sqlalchemy.orm import Session

NOME = ac.nome_de_cartaz_falso(0xC1)


def _versoes() -> dict[int, str]:
    from app.services import imagens

    versoes = imagens.nomes_das_versoes(NOME)
    assert len(versoes) == 3, versoes
    return versoes


def _semear_com_ligacao(tmp_path: Path, original: bool = True) -> tuple[Path, Path]:
    """As três versões em `media/`, a de 480 como ligação para fora; e o original.

    Devolve `(ligacao, alvo)`.
    """
    if original:
        ac.semear_ficheiro_em_media(NOME)
    alvo = tmp_path / "fora-do-media" / "alvo.webp"
    alvo.parent.mkdir(parents=True, exist_ok=True)
    alvo.write_bytes(ac.BYTES_FALSOS)
    versoes = _versoes()
    for largura, nome in versoes.items():
        if largura != 480:
            ac.semear_ficheiro_em_media(nome)
    ligacao = ac.pasta_media() / versoes[480]
    ligacao.symlink_to(alvo)
    assert ligacao.is_symlink()
    return ligacao, alvo


def test_uma_versao_ligacao_simbolica_nao_e_seguida(
    sessao: Session, tmp_path: Path
) -> None:
    from app.services import cartazes

    ligacao, alvo = _semear_com_ligacao(tmp_path)

    cartazes.apagar_se_orfao(sessao, NOME)

    assert alvo.read_bytes() == ac.BYTES_FALSOS, "o alvo da ligação foi tocado"
    assert os.path.lexists(ligacao), "a ligação simbólica foi apagada"
    # Controlo: o original e as versões regulares apagaram-se.
    assert not os.path.lexists(ac.pasta_media() / NOME)
    for largura, nome in _versoes().items():
        if largura != 480:
            assert not os.path.lexists(ac.pasta_media() / nome), nome


def test_sem_original_as_versoes_regulares_apagam_se_e_a_ligacao_fica(
    sessao: Session, tmp_path: Path
) -> None:
    """O original já não está (`FileNotFoundError`): as versões não ficam órfãs."""
    from app.services import cartazes

    ligacao, alvo = _semear_com_ligacao(tmp_path, original=False)

    cartazes.apagar_se_orfao(sessao, NOME)

    assert alvo.read_bytes() == ac.BYTES_FALSOS
    assert os.path.lexists(ligacao)
    for largura, nome in _versoes().items():
        if largura != 480:
            assert not os.path.lexists(ac.pasta_media() / nome), nome


def test_um_original_ligacao_simbolica_nao_poupa_as_versoes(
    sessao: Session, tmp_path: Path
) -> None:
    """O original fica por ser uma ligação; as versões regulares apagam-se.

    A decisão de órfão é sobre o nome (nenhum evento o usa), não sobre o
    original ser apagável: cada ficheiro passa pela sua guarda.
    """
    from app.services import cartazes

    alvo = tmp_path / "fora-do-media" / "original.webp"
    alvo.parent.mkdir(parents=True, exist_ok=True)
    alvo.write_bytes(ac.BYTES_FALSOS)
    ac.pasta_media().mkdir(parents=True, exist_ok=True)
    (ac.pasta_media() / NOME).symlink_to(alvo)
    for nome in _versoes().values():
        ac.semear_ficheiro_em_media(nome)

    cartazes.apagar_se_orfao(sessao, NOME)

    assert alvo.read_bytes() == ac.BYTES_FALSOS
    assert os.path.lexists(ac.pasta_media() / NOME)
    for nome in _versoes().values():
        assert not os.path.lexists(ac.pasta_media() / nome), nome


def test_versoes_de_um_cartaz_em_uso_ficam(sessao: Session) -> None:
    from app.services import cartazes

    ac.semear_ficheiro_em_media(NOME)
    for nome in _versoes().values():
        ac.semear_ficheiro_em_media(nome)
    semear_evento(sessao, 901, inicio=None, publicado=False, imagem=NOME)

    cartazes.apagar_se_orfao(sessao, NOME)

    for nome in [NOME, *_versoes().values()]:
        assert os.path.lexists(ac.pasta_media() / nome), nome
