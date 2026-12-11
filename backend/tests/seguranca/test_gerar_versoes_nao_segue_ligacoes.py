"""`scripts/gerar_versoes.py` (F3-12) não segue ligações simbólicas.

Uma ligação com o nome de uma foto (`<hex>.webp`) a apontar para fora do
`MEDIA_DIR` não é lida: conta como falha, o nome vai para o `stderr`, e as
outras imagens são tratadas na mesma (ADR 0030). Veio de
`tests/test_gerar_versoes.py` na vaga final de revisões da F3-12 (regra 5
do `CLAUDE.md`).
"""

from __future__ import annotations

import os
from pathlib import Path
from typing import Any

import pytest

from app.config import obter_definicoes
from app.services.imagens import nomes_das_versoes
from tests.apoio_fotos import webp_valido
from tests.apoio_scripts_de_admin import RAIZ_BACKEND, carregar_script

CAMINHO = RAIZ_BACKEND / "scripts" / "gerar_versoes.py"
FOTO = "a" * 32 + ".webp"
CARTAZ = "cartaz-" + "b" * 32 + ".webp"


def test_ligacao_simbolica_nao_e_seguida(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    media = tmp_path / "media"
    media.mkdir()
    monkeypatch.setenv("MEDIA_DIR", str(media))
    obter_definicoes.cache_clear()

    fora = tmp_path / "fora.webp"
    fora.write_bytes(webp_valido(1200, 800))
    os.symlink(fora, media / FOTO)
    (media / CARTAZ).write_bytes(webp_valido(1200, 800))

    modulo: Any = carregar_script(CAMINHO)
    assert int(modulo.principal([])) == 1

    assert FOTO in capsys.readouterr().err
    for versao in nomes_das_versoes(FOTO).values():
        assert not (media / versao).exists()
    for versao in nomes_das_versoes(CARTAZ).values():
        assert (media / versao).is_file()
