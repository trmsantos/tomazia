"""`deploy/pedir-deploy.sh` mostra a resposta do servidor quando não presta.

No primeiro deploy automático, o pedido de pull falhou com "não é JSON
válido" sem dizer o que veio. Agora, com HTTP não-2xx ou corpo que não é JSON,
o script escreve em stderr o código HTTP, o Content-Type e os primeiros 400
bytes do corpo, numa linha `corpo>`, sem caracteres de controlo e com o token
redigido (mesmo que o servidor o devolva). Estes testes fixam:

- HTML no update: excerto visível, create nunca chamado, saída != 0;
- HTTP 502 mostra o código e o excerto;
- o token no corpo sai como `[REDIGIDO]`, também se cruzar o limite dos 400;
- corpo binário ou comprido é truncado e sem bytes de controlo.

Usa o script REAL com um `curl` de teste à frente no `PATH`. Nunca abre rede.
"""

from __future__ import annotations

import os
import stat
import subprocess
from pathlib import Path

import pytest

RAIZ_REPO = Path(__file__).resolve().parents[3]
CAMINHO_SCRIPT = RAIZ_REPO / "deploy" / "pedir-deploy.sh"

TOKEN = "cpanel-token-sentinela-NUNCA-DEVE-APARECER-f7a93c21"
BASE = "https://servidor.exemplo.test:2083"
URL_UPDATE = f"{BASE}/execute/VersionControl/update"

#: Regista o URL de cada chamada em `$LOG`; ao update responde com o corpo
#: de `$CORPO`, código `$CODIGO` e tipo `$TIPO`; ao create, com JSON válido.
STUB_CURL = """\
#!/usr/bin/env bash
set -u
url=""; destino=""; anterior=""
for a in "$@"; do
  if [ "$anterior" = "-o" ]; then destino="$a"; fi
  anterior="$a"; url="$a"
done
printf '%s\\n' "$url" >>"${TOMAZIA_TESTE_LOG}"
cat >/dev/null
case "$url" in
  */VersionControl/update)
    cp "${TOMAZIA_TESTE_CORPO}" "$destino"
    printf '%s\\n%s' "${TOMAZIA_TESTE_CODIGO}" "${TOMAZIA_TESTE_TIPO}" ;;
  *)
    printf '%s' '{"status":1}' >"$destino"
    printf '200\\napplication/json' ;;
esac
"""


def _correr(
    tmp_path: Path, corpo: bytes, *, codigo: str = "200", tipo: str = "text/html"
) -> tuple[subprocess.CompletedProcess[str], list[str]]:
    pasta = tmp_path / "bin"
    pasta.mkdir()
    stub = pasta / "curl"
    stub.write_text(STUB_CURL, encoding="utf-8")
    stub.chmod(stub.stat().st_mode | stat.S_IEXEC)
    ficheiro_corpo = tmp_path / "corpo.bin"
    ficheiro_corpo.write_bytes(corpo)
    log = tmp_path / "log.txt"
    log.write_text("", encoding="utf-8")

    ambiente = dict(os.environ)
    ambiente["PATH"] = f"{pasta}{os.pathsep}{ambiente.get('PATH', '')}"
    ambiente["TOMAZIA_CPANEL_BASE_URL"] = BASE
    ambiente["TOMAZIA_CPANEL_USER"] = "utilizador-exemplo-test"
    ambiente["TOMAZIA_CPANEL_TOKEN"] = TOKEN
    ambiente["TOMAZIA_TESTE_LOG"] = str(log)
    ambiente["TOMAZIA_TESTE_CORPO"] = str(ficheiro_corpo)
    ambiente["TOMAZIA_TESTE_CODIGO"] = codigo
    ambiente["TOMAZIA_TESTE_TIPO"] = tipo

    processo = subprocess.run(
        ["bash", str(CAMINHO_SCRIPT)],
        env=ambiente,
        capture_output=True,
        text=True,
        errors="replace",
        timeout=30,
    )
    return processo, log.read_text(encoding="utf-8").split()


def _linha_corpo(stderr: str) -> str:
    linhas = [ln for ln in stderr.splitlines() if "corpo> " in ln]
    assert len(linhas) == 1, stderr
    return linhas[0].split("corpo> ", 1)[1]


def test_html_mostra_excerto_e_nunca_chama_o_create(tmp_path: Path) -> None:
    html = b"<html><body>Sessao expirada\n<a href='/login'>entrar</a></body></html>"
    p, urls = _correr(tmp_path, html)
    assert p.returncode != 0
    assert urls == [URL_UPDATE], urls
    assert "não é JSON válido" in p.stderr
    assert "HTTP 200" in p.stderr
    assert "Content-Type: text/html" in p.stderr
    assert "Sessao expirada" in _linha_corpo(p.stderr)


def test_http_nao_2xx_mostra_codigo_e_excerto(tmp_path: Path) -> None:
    p, urls = _correr(
        tmp_path, b"Bad Gateway do proxy", codigo="502", tipo="text/plain"
    )
    assert p.returncode != 0
    assert urls == [URL_UPDATE], urls
    assert "HTTP 502" in p.stderr
    assert "Content-Type: text/plain" in p.stderr
    assert "Bad Gateway do proxy" in _linha_corpo(p.stderr)


def test_token_no_corpo_sai_redigido(tmp_path: Path) -> None:
    corpo = f"<html>erro, o cabecalho era cpanel u:{TOKEN} fim</html>".encode()
    p, _ = _correr(tmp_path, corpo)
    assert p.returncode != 0
    assert TOKEN not in p.stdout
    assert TOKEN not in p.stderr
    assert "[REDIGIDO]" in _linha_corpo(p.stderr)


def test_token_no_corpo_cortado_pelo_limite_sai_redigido(tmp_path: Path) -> None:
    # O token começa antes do byte 400 e acabaria depois: redige-se antes de cortar.
    corpo = ("x" * 380 + TOKEN + "y" * 50).encode()
    p, _ = _correr(tmp_path, corpo)
    assert TOKEN not in p.stderr
    assert TOKEN[:10] not in p.stderr
    assert "[REDIGIDO]" in _linha_corpo(p.stderr)


def test_token_no_content_type_sai_redigido(tmp_path: Path) -> None:
    p, _ = _correr(tmp_path, b"<html></html>", tipo=f"text/html; x={TOKEN}")
    assert TOKEN not in p.stderr
    assert "[REDIGIDO]" in p.stderr


def test_corpo_binario_sai_sem_caracteres_de_controlo(tmp_path: Path) -> None:
    corpo = bytes(range(256)) * 8 + b"<html>"
    p, _ = _correr(tmp_path, corpo)
    assert p.returncode != 0
    excerto = _linha_corpo(p.stderr)
    assert all(c.isprintable() for c in excerto), repr(excerto)
    assert "\x1b" not in p.stderr
    assert "\x00" not in p.stderr
    assert len(excerto) <= 400


def test_corpo_muito_comprido_e_truncado_a_400_bytes(tmp_path: Path) -> None:
    corpo = b"<html>" + b"a" * 100_000 + b"FIM-NUNCA-VISTO</html>"
    p, _ = _correr(tmp_path, corpo)
    assert p.returncode != 0
    excerto = _linha_corpo(p.stderr)
    assert len(excerto) == 400
    assert "FIM-NUNCA-VISTO" not in p.stderr
    assert len(p.stderr) < 1500


def test_corpo_vazio_com_http_200_e_resposta_invalida(tmp_path: Path) -> None:
    p, urls = _correr(tmp_path, b"")
    assert p.returncode != 0
    assert urls == [URL_UPDATE], urls
    assert "veio vazia" in p.stderr
    assert "HTTP 200" in p.stderr
    assert "status=ausente" not in p.stderr


def test_corpo_so_com_espacos_tambem_e_vazio(tmp_path: Path) -> None:
    p, urls = _correr(tmp_path, b" \n\t\r\n ")
    assert p.returncode != 0
    assert urls == [URL_UPDATE], urls
    assert "veio vazia" in p.stderr
    assert "status=ausente" not in p.stderr


def test_token_na_fronteira_dos_64_kib_nao_deixa_prefixo(tmp_path: Path) -> None:
    corpo = b"\x01" * 65526 + TOKEN.encode() + b"<html>"
    p, _ = _correr(tmp_path, corpo)
    assert p.returncode != 0
    assert TOKEN not in p.stderr
    assert TOKEN[:6] not in p.stderr


def test_sem_content_type_diz_desconhecido(tmp_path: Path) -> None:
    p, _ = _correr(tmp_path, b"<html></html>", tipo="")
    assert p.returncode != 0
    assert "HTTP 200" in p.stderr
    assert "Content-Type: desconhecido" in p.stderr


@pytest.mark.parametrize("k", [3, len(TOKEN) - 1])
def test_token_inteiro_perto_do_fim_da_janela_sai_redigido(
    tmp_path: Path, k: int
) -> None:
    # O token cabe inteiro na janela de 64 KiB, mas fica a menos de len(TOKEN)
    # caracteres do fim: aparar antes de redigir deixava-lhe um prefixo.
    corpo = b"\x01" * 65000 + TOKEN.encode() + b"z" * k + b"\x01" * 2000
    p, _ = _correr(tmp_path, corpo)
    assert p.returncode != 0
    assert TOKEN not in p.stderr
    assert TOKEN[:3] not in p.stderr
