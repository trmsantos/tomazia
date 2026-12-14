"""Auxiliares de leitura de `deploy/htaccess.exemplo`, partilhados pelos testes.

Vivem aqui, e não em `test_htaccess_exemplo.py`, porque o costume do projeto
é os testes importarem de módulos `apoio_*` e nunca uns dos outros.
"""

from __future__ import annotations

import re
from pathlib import Path

import pytest

RAIZ_REPO = Path(__file__).resolve().parents[2]
CAMINHO_HTACCESS = RAIZ_REPO / "deploy" / "htaccess.exemplo"


def ler_texto() -> str:
    if not CAMINHO_HTACCESS.is_file():
        pytest.fail(
            f"{CAMINHO_HTACCESS} ainda não existe (é o infra que o escreve, "
            "na F1-04). Este teste tem de falhar por isto, não por outra razão."
        )
    return CAMINHO_HTACCESS.read_text(encoding="utf-8")


def extrair_valor_csp(texto: str) -> str:
    """Devolve o valor completo da diretiva `Content-Security-Policy`.

    Apache permite continuar um `Header set` em várias linhas com `\\` no
    fim de cada uma; por isso juntamos as continuações antes de procurar a
    diretiva, em vez de olhar só para a primeira linha física.
    """
    sem_continuacoes = re.sub(r"\\\s*\n\s*", " ", texto)
    # O valor da CSP contém aspas simples por dentro (`'self'`,
    # `'unsafe-inline'`): o grupo de captura tem de parar só na aspa do
    # MESMO tipo que abriu o valor (referência `\1`), nunca excluir as
    # aspas simples da captura — isso cortaria o valor na primeira
    # ocorrência de `'self'` e mascarava qualquer teste sobre o resto da
    # diretiva (ex.: `script-src`, mais adiante no valor).
    padrao = re.compile(
        r'Content-Security-Policy["\']?\s+(["\'])(.*?)\1',
        re.IGNORECASE | re.DOTALL,
    )
    correspondencia = padrao.search(sem_continuacoes)
    assert correspondencia is not None, (
        "Não encontrei um valor entre aspas para Content-Security-Policy "
        "em deploy/htaccess.exemplo."
    )
    return correspondencia.group(2)


def diretivas_da_csp() -> dict[str, tuple[str, ...]]:
    valor = extrair_valor_csp(ler_texto())
    partes = [p.split() for p in valor.split(";") if p.strip()]
    assert partes, "Não consegui ler nenhuma diretiva da CSP: não verifiquei nada."
    nomes = [p[0].lower() for p in partes]
    assert len(nomes) == len(set(nomes)), f"diretiva repetida na CSP: {nomes}"
    return {p[0].lower(): tuple(p[1:]) for p in partes}
