"""`scripts/gerar_versoes.py` (F3-12): cria as versões pequenas das imagens que já existem.

Corre em processo, com o `MEDIA_DIR` em `tmp_path` pelas definições (como
`tests/test_criar_admin.py`). Estados: 0 tudo em dia, 1 houve falhas, 2 não
leu o `MEDIA_DIR`, 3 recusou correr (configuração).
"""

from __future__ import annotations

import os
from pathlib import Path
from typing import Any

import pytest

from app.config import obter_definicoes
from app.services.imagens import nomes_das_versoes
from tests.apoio_fotos import png_valido, webp_valido
from tests.apoio_scripts_de_admin import RAIZ_BACKEND, carregar_script

CAMINHO = RAIZ_BACKEND / "scripts" / "gerar_versoes.py"
FOTO = "a" * 32 + ".webp"
CARTAZ = "cartaz-" + "b" * 32 + ".webp"


@pytest.fixture
def media(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    pasta = tmp_path / "media"
    pasta.mkdir()
    monkeypatch.setenv("MEDIA_DIR", str(pasta))
    obter_definicoes.cache_clear()
    return pasta


def _correr() -> int:
    modulo: Any = carregar_script(CAMINHO)
    return int(modulo.principal([]))


def _semear(pasta: Path, *nomes: str) -> None:
    for nome in nomes:
        (pasta / nome).write_bytes(webp_valido(1200, 800))


def test_cria_as_versoes_que_faltam(
    media: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    _semear(media, FOTO, CARTAZ)
    assert _correr() == 0
    for nome in (FOTO, CARTAZ):
        for versao in nomes_das_versoes(nome).values():
            assert (media / versao).is_file()
    assert "6 criadas" in capsys.readouterr().out
    assert not [p for p in media.iterdir() if p.name.startswith(".tmp-")]


def test_segunda_corrida_nao_reescreve(
    media: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    _semear(media, FOTO, CARTAZ)
    assert _correr() == 0
    antes = {
        v: (media / v).stat().st_mtime_ns
        for n in (FOTO, CARTAZ)
        for v in nomes_das_versoes(n).values()
    }
    capsys.readouterr()
    assert _correr() == 0
    assert "0 criadas" in capsys.readouterr().out
    depois = {v: (media / v).stat().st_mtime_ns for v in antes}
    assert antes == depois


def test_ignora_nomes_fora_do_padrao(media: Path) -> None:
    (media / "fados.jpg").write_bytes(b"x")
    versao = "c" * 32 + "-480.webp"
    _semear(media, versao)
    (media / ".tmp-x").write_bytes(b"x")
    antes = sorted(p.name for p in media.iterdir())
    assert _correr() == 0
    assert sorted(p.name for p in media.iterdir()) == antes


def test_ficheiro_que_nao_e_webp_conta_como_falha(
    media: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    mau = "d" * 32 + ".webp"
    (media / mau).write_bytes(png_valido())
    _semear(media, FOTO)
    assert _correr() == 1
    assert mau in capsys.readouterr().err
    for versao in nomes_das_versoes(FOTO).values():
        assert (media / versao).is_file()
    for versao in nomes_das_versoes(mau).values():
        assert not (media / versao).exists()


def test_ligacao_simbolica_nao_e_seguida(media: Path, tmp_path: Path) -> None:
    fora = tmp_path / "fora.webp"
    fora.write_bytes(webp_valido(1200, 800))
    os.symlink(fora, media / FOTO)
    assert _correr() == 1
    for versao in nomes_das_versoes(FOTO).values():
        assert not (media / versao).exists()


def test_pasta_que_nao_se_le(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    monkeypatch.setenv("MEDIA_DIR", str(tmp_path / "nao-existe"))
    obter_definicoes.cache_clear()
    assert _correr() == 2
    assert "Não consegui ler" in capsys.readouterr().err


def test_sem_ambiente_recusa_com_estado_3(
    monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    monkeypatch.delenv("AMBIENTE", raising=False)
    obter_definicoes.cache_clear()
    assert _correr() == 3
    assert "AMBIENTE" in capsys.readouterr().err


def test_versao_que_existe_mas_nao_e_regular(media: Path) -> None:
    _semear(media, FOTO)
    versoes = nomes_das_versoes(FOTO)
    (media / versoes[480]).mkdir()
    assert _correr() == 1
    assert (media / versoes[640]).is_file()
    assert (media / versoes[960]).is_file()
    assert (media / versoes[480]).is_dir()
