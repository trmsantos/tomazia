"""O diagnóstico do passo `/api/health` de `saude.yml` não deixa o corpo injetar comandos.

## A falha que isto fecha

O passo antigo fazia `echo "::error::/api/health não devolveu um objeto
JSON válido: ${resposta}"` com o corpo INTEIRO da resposta. O corpo é texto
de fora (uma página do Apache, de um proxy, ou de quem controlar o que o
domínio devolve) e podia ter várias linhas: qualquer linha a começar por
`::` é lida pelo runner como comando de workflow (`::error::`,
`::add-mask::`, `::set-output`, ...). Além disso o log podia mostrar o URL
base, que vem de um secret.

## O que fica provado

- Nenhuma linha do log começa por `::` além dos nossos próprios
  `::warning::`/`::error::`.
- O texto do corpo só aparece atrás do prefixo `corpo> ` (ou `titulo> `),
  numa linha só, sem caracteres de controlo e com no máximo ~200 bytes.
- Nem o URL base nem o anfitrião sozinho aparecem no log, nem no excerto do
  corpo nem na mensagem de erro do curl.

Os helpers vêm de `tests/test_workflows.py`: correm o `run:` real do YAML.
"""

from __future__ import annotations

import re
from pathlib import Path

from tests.test_workflows import (
    _HTML,
    ANFITRIAO_FALSO,
    BASE_FALSA,
    _correr_passo_health,
)

_COMANDOS_PERMITIDOS = ("::warning::", "::error::")


def _verificar_log(saida: str) -> None:
    assert BASE_FALSA not in saida
    assert ANFITRIAO_FALSO not in saida
    assert not re.search(r"[\x00-\x08\x0b-\x1f\x7f]", saida), "caracteres de controlo"
    for linha in saida.splitlines():
        if linha.startswith("::"):
            assert linha.startswith(_COMANDOS_PERMITIDOS), linha
        if "injetado" in linha:
            assert linha.lstrip().startswith(("corpo> ", "titulo> ")), linha
    excertos = [ln for ln in saida.splitlines() if ln.lstrip().startswith("corpo> ")]
    assert all(len(ln) <= 220 for ln in excertos)


def test_corpo_html_com_comandos_de_workflow_nao_chega_ao_runner(
    tmp_path: Path,
) -> None:
    resultado, pedidos = _correr_passo_health(tmp_path, [_HTML, _HTML])
    saida = resultado.stdout + resultado.stderr

    assert resultado.returncode != 0
    assert pedidos == 2, "só uma repetição, nunca mais"
    assert "HTTP 200" in saida
    assert "text/html" in saida
    assert "A iniciar..." in saida
    assert "corpo> " in saida
    _verificar_log(saida)


def test_corpo_que_contem_o_url_base_e_o_anfitrião_vem_trocado(
    tmp_path: Path,
) -> None:
    corpo = (
        "<html><head><title>Erro em "
        + ANFITRIAO_FALSO
        + "</title></head><body>\n::add-mask::x\n"
        + BASE_FALSA
        + "/api/health e "
        + ANFITRIAO_FALSO
        + "</body></html>"
    )
    resposta = _HTML | {"corpo": corpo}
    resultado, _ = _correr_passo_health(tmp_path, [resposta, resposta])
    saida = resultado.stdout + resultado.stderr

    assert resultado.returncode != 0
    assert "<base>" in saida
    assert "<anfitriao>" in saida
    _verificar_log(saida)


def test_troca_acontece_antes_do_corte_aos_200_bytes(tmp_path: Path) -> None:
    """O anfitrião a cavalo no byte 200 não pode ficar meio escrito no log."""
    enchimento = "x" * (200 - len(ANFITRIAO_FALSO) // 2)
    resposta = _HTML | {"corpo": enchimento + ANFITRIAO_FALSO + " fim"}
    resultado, _ = _correr_passo_health(tmp_path, [resposta, resposta])
    saida = resultado.stdout + resultado.stderr

    assert ANFITRIAO_FALSO[:6] not in saida.replace("<anfitriao>", "")
    # Prova positiva de que a troca veio ANTES do corte.
    assert (enchimento + "<anfitriao>") in saida
    _verificar_log(saida)


def test_erro_do_curl_nao_mostra_a_base_nem_o_anfitrião(tmp_path: Path) -> None:
    resultado, pedidos = _correr_passo_health(
        tmp_path, [{"curl_sai": 28}, {"curl_sai": 28}]
    )
    saida = resultado.stdout + resultado.stderr

    assert resultado.returncode != 0
    assert pedidos == 2
    assert "saiu 28" in saida
    _verificar_log(saida)


# --- O mesmo tratamento em `deploy/esperar-versao.sh` -------------------------
#
# Durante a espera de um deploy, o servidor responde 200 com uma página HTML
# enquanto a app arranca. A observação que o script imprime (a cada "ainda
# não" e na mensagem final do prazo) leva um excerto desse corpo — texto de
# fora, que não pode injetar comandos de workflow nem mostrar o domínio.


def _correr_esperar_versao_com_corpo(corpo: bytes) -> str:
    from tests.test_esperar_versao import (
        SHA_ESPERADO,
        _agora_iso,
        _correr,
        _Passo,
        _servidor,
    )

    passos = [_Passo(status=200, content_type="text/html", corpo=corpo)]
    with _servidor(passos) as (base_url, _pedidos):  # type: ignore[arg-type]
        # O anfitrião e o URL base do servidor de teste vão dentro do corpo.
        passos[0].corpo = corpo.replace(b"@BASE@", base_url.encode()).replace(
            b"@HOST@", base_url.split("//")[1].encode()
        )
        resultado = _correr(base_url, SHA_ESPERADO, 2, 0.3, _agora_iso())
        saida = resultado.stdout + resultado.stderr
        for fragmento in (base_url, base_url.split("//")[1]):
            assert fragmento not in saida, fragmento
    assert resultado.returncode != 0
    return saida


def test_esperar_versao_diagnostico_sem_base_anfitriao_nem_comandos() -> None:
    corpo = (
        b"<html><head><title>Erro em @HOST@</title></head><body>\n"
        b"::add-mask::x\n::error::injetado\x07\n@BASE@/api/health e @HOST@"
        b"</body></html>"
    )
    saida = _correr_esperar_versao_com_corpo(corpo)

    assert "<base>" in saida and "<anfitriao>" in saida
    assert not re.search(r"[\x00-\x08\x0b-\x1f\x7f]", saida)
    for linha in saida.splitlines():
        assert not linha.startswith("::"), linha
        assert len(linha) <= 600, "o excerto tem de ser curto"
    assert "corpo> " in saida


def test_esperar_versao_troca_acontece_antes_do_corte_aos_200_bytes() -> None:
    """O anfitrião a cavalo no byte 200 não pode ficar meio escrito no log."""
    saida = _correr_esperar_versao_com_corpo(b"x" * 195 + b"@HOST@ fim")

    # Com o corte antes da troca ficava `127.` (ou mais) no log.
    assert "127." not in saida
    # Prova positiva de que a troca veio ANTES do corte: o marcador entra
    # (cortado só pelo limite dos 200 bytes) logo a seguir ao enchimento.
    assert ("x" * 195 + "<anfi") in saida
