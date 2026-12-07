"""Fixtures dos testes das novidades (P-02).

Vêm de `tests/apoio_http.py`, como em `tests/publico/conftest.py`.
"""

from __future__ import annotations

from tests.apoio_http import (  # noqa: F401 - o import é o registo da fixture
    _bd_modelo_em_head,
    cliente,
    contador_de_sql,
    motor,
    origem_do_esquema,
    sessao,
)
