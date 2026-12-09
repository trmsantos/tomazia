"""O `filterwarnings` do pytest: avisos são erros, salvo exceções de terceiros.

Sem isto, um `DeprecationWarning` novo passa despercebido até a dependência
deixar de funcionar. A ordem importa: o pytest aplica as entradas por ordem e
a última ganha, por isso `"error"` tem de ser a primeira.
"""

from __future__ import annotations

import tomllib
import warnings
from pathlib import Path

import pytest

PYPROJECT = Path(__file__).resolve().parent.parent / "pyproject.toml"

# Categorias genéricas: nunca valem como exceção, porque calavam também os
# avisos do nosso código.
CATEGORIAS_GENERICAS = {
    "",
    "Warning",
    "DeprecationWarning",
    "PendingDeprecationWarning",
    "UserWarning",
    "FutureWarning",
    "RuntimeWarning",
    "ResourceWarning",
}


def _filtros() -> list[str]:
    with PYPROJECT.open("rb") as ficheiro:
        dados = tomllib.load(ficheiro)
    filtros = dados["tool"]["pytest"]["ini_options"]["filterwarnings"]
    assert isinstance(filtros, list)
    return [str(filtro) for filtro in filtros]


def test_error_e_a_primeira_entrada() -> None:
    filtros = _filtros()
    assert filtros, "`filterwarnings` está vazio ou em falta no pyproject.toml"
    assert filtros[0] == "error", (
        f"a primeira entrada tem de ser 'error' (a última ganha): {filtros[0]!r}"
    )


def test_cada_excecao_e_ignore_com_mensagem_e_categoria_de_terceiros() -> None:
    for filtro in _filtros()[1:]:
        # `ignore:mensagem:categoria[:módulo[:linha]]`; a mensagem pode ter
        # `:` escapado, mas as nossas não têm.
        partes = filtro.split(":")
        assert partes[0] == "ignore", f"só se aceita `ignore:`: {filtro!r}"
        assert len(partes) >= 3, f"faltam mensagem e categoria: {filtro!r}"
        assert partes[1].strip(), f"a mensagem não pode ser vazia: {filtro!r}"
        categoria = partes[2].strip()
        assert categoria not in CATEGORIAS_GENERICAS, (
            f"categoria genérica não é exceção: {filtro!r}"
        )
        assert "." in categoria, (
            f"a categoria tem de ser própria de uma biblioteca, com módulo: {filtro!r}"
        )


def test_controlo_positivo_um_aviso_levanta() -> None:
    with pytest.raises(DeprecationWarning):
        warnings.warn("x", DeprecationWarning, stacklevel=1)
