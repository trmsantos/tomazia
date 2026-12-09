"""Lint estrutural dos jobs `e2e` e `lighthouse` de `.github/workflows/ci.yml` (F3-07).

O `ci.yml` não está no `WORKFLOWS` de `test_workflows.py`; este ficheiro cobre
só o que a F3-07 acrescenta (ADR 0029). O YAML é lido como DADOS
(`yaml.safe_load`), nunca com `grep` sobre texto.

## O que estes testes deixam passar

- Não correm o workflow. Um passo que falhe sempre, ou que passe sempre,
  continua a passar aqui desde que tenha a forma certa. O comportamento do
  laço de espera e do resumo do LCP verifica-se à mão (relatório da Task 9).
- A prova de que `&& true`, `set +e` ou um `if` em volta engolem o estado de
  saída de um passo não está aqui: só se recusam `|| true` e
  `continue-on-error`, as duas formas que já apareceram.
"""

from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
from pathlib import Path
from typing import Any

import pytest
import yaml

RAIZ_REPO = Path(__file__).resolve().parents[2]
CAMINHO_CI_YML = RAIZ_REPO / ".github" / "workflows" / "ci.yml"

_SHA40 = re.compile(r"^[^@\s]+@[0-9a-f]{40}$")
JOBS_ANTIGOS = ["backend", "frontend", "contrato", "seguranca", "resumo"]


def _jobs() -> dict[str, dict[str, Any]]:
    if not CAMINHO_CI_YML.is_file():
        pytest.fail(f"{CAMINHO_CI_YML} não existe.")
    conteudo = yaml.safe_load(CAMINHO_CI_YML.read_text(encoding="utf-8"))
    assert isinstance(conteudo, dict)
    jobs = conteudo.get("jobs")
    assert isinstance(jobs, dict) and jobs
    return jobs


def _job(nome: str) -> dict[str, Any]:
    jobs = _jobs()
    assert nome in jobs, f"O job `{nome}` não existe no ci.yml."
    return jobs[nome]


def _passos(nome: str) -> list[dict[str, Any]]:
    passos = _job(nome).get("steps")
    assert isinstance(passos, list) and passos
    return passos


def _runs(nome: str) -> str:
    return "\n".join(str(p["run"]) for p in _passos(nome) if "run" in p)


def _passo_que_usa(nome: str, acao: str, **with_: object) -> dict[str, Any]:
    for passo in _passos(nome):
        if str(passo.get("uses", "")).startswith(acao + "@") and all(
            (passo.get("with") or {}).get(k) == v for k, v in with_.items()
        ):
            return passo
    pytest.fail(f"O job `{nome}` não tem um passo `{acao}` com {with_}.")


@pytest.mark.parametrize("nome", ["e2e", "lighthouse"])
class TestJobsNovos:
    def test_tempo_limite_e_sem_continue_on_error(self, nome: str) -> None:
        job = _job(nome)
        assert isinstance(job.get("timeout-minutes"), int)
        assert job["timeout-minutes"] <= 15
        assert "continue-on-error" not in job
        for passo in _passos(nome):
            assert "continue-on-error" not in passo, passo.get("name")

    def test_actions_fixadas_por_sha(self, nome: str) -> None:
        usos = [p["uses"] for p in _passos(nome) if "uses" in p]
        assert usos
        for uso in usos:
            assert _SHA40.match(uso), f"`{uso}` não está fixado por SHA de 40 hex."

    def test_checkout_sem_credenciais(self, nome: str) -> None:
        passo = _passo_que_usa(nome, "actions/checkout")
        assert passo["with"]["persist-credentials"] is False

    def test_nenhum_passo_engole_o_estado_de_saida(self, nome: str) -> None:
        assert "|| true" not in _runs(nome)


def test_jobs_antigos_continuam() -> None:
    assert set(JOBS_ANTIGOS) <= set(_jobs())


def test_resumo_depende_dos_sete_e_mostra_os_dois_novos() -> None:
    resumo = _job("resumo")
    assert set(resumo["needs"]) == {
        "backend",
        "frontend",
        "contrato",
        "seguranca",
        "e2e",
        "lighthouse",
    }
    assert resumo["if"] == "always()"
    corpo = _runs("resumo")
    env = next(p for p in _passos("resumo") if "run" in p)["env"]
    for variavel, job in (
        ("RESULTADO_E2E", "e2e"),
        ("RESULTADO_LIGHTHOUSE", "lighthouse"),
    ):
        assert env[variavel] == "${{ needs." + job + ".result }}"
        # Na tabela e no `for`: pelo menos duas ocorrências de `${VAR}`.
        assert corpo.count("${" + variavel + "}") >= 2, variavel
        assert f"| {job} |" in corpo


def test_e2e_corre_so_os_testes_ci_e_guarda_as_capturas() -> None:
    comandos = [p for p in _passos("e2e") if "playwright test" in str(p.get("run", ""))]
    assert len(comandos) == 1
    assert "--grep @ci" in comandos[0]["run"]
    assert "--forbid-only" in comandos[0]["run"]
    assert "|| true" not in comandos[0]["run"]

    capturas = _passo_que_usa("e2e", "actions/upload-artifact", name="capturas-390x844")
    assert capturas["if"] == "${{ !cancelled() }}"
    assert capturas["with"]["if-no-files-found"] == "error"
    assert capturas["with"]["retention-days"] == 14
    assert capturas["with"]["path"] == "frontend/test-results/capturas/Q-390-*.png"

    falhas = _passo_que_usa(
        "e2e", "actions/upload-artifact", path="frontend/test-results/artefactos"
    )
    assert falhas["if"] == "failure()"


def test_e2e_instala_o_chromium_depois_do_npm_ci() -> None:
    runs = [str(p["run"]) for p in _passos("e2e") if "run" in p]
    posicao_ci = next(i for i, r in enumerate(runs) if r.strip() == "npm ci")
    posicao_pw = next(
        i for i, r in enumerate(runs) if "playwright install --with-deps chromium" in r
    )
    assert posicao_ci < posicao_pw


def test_lighthouse_corre_o_lhci_sem_engolir_o_estado() -> None:
    comandos = [
        r
        for r in (str(p["run"]) for p in _passos("lighthouse") if "run" in p)
        if "npm run lighthouse" in r or "lhci autorun" in r
    ]
    assert len(comandos) == 1
    assert "|| true" not in comandos[0]


def test_lighthouse_faz_upload_dos_relatorios_e_falha_se_faltarem() -> None:
    passo = _passo_que_usa("lighthouse", "actions/upload-artifact")
    assert passo["if"] == "${{ !cancelled() }}"
    assert passo["with"]["if-no-files-found"] == "error"
    assert passo["with"]["path"] == "frontend/.lighthouseci/"
    # A pasta é oculta: sem isto o upload exclui-a em silêncio.
    assert passo["with"]["include-hidden-files"] is True


def test_lighthouse_espera_pelo_backend_e_semeia() -> None:
    corpo = _runs("lighthouse")
    assert "alembic upgrade head" in corpo
    assert "tests.semear_dados_falsos" in corpo
    assert "uvicorn" in corpo
    assert "/health" in corpo
    env = _job("lighthouse").get("env", {})
    assert env.get("AMBIENTE") == "desenvolvimento"
    assert "TOMAZIA_ENV_FILE" in env


def test_lighthouse_constroi_com_a_url_publica_so_no_passo_do_build() -> None:
    assert "VITE_URL_PUBLICA" not in _job("lighthouse").get("env", {})
    build = [
        p
        for p in _passos("lighthouse")
        if str(p.get("run", "")).strip() == "npm run build"
    ]
    assert len(build) == 1
    assert "VITE_URL_PUBLICA" in build[0]["env"]


def test_lighthouse_resume_a_mediana_do_lcp_e_o_passo_nao_a_esconde() -> None:
    """ADR 0029, ponto 9: o LCP só avisa, mas o resumo tem de conseguir ler a mediana."""
    candidatos = [
        p
        for p in _passos("lighthouse")
        if "GITHUB_STEP_SUMMARY" in str(p.get("run", ""))
    ]
    assert len(candidatos) == 1, (
        "tem de haver um passo que escreve no $GITHUB_STEP_SUMMARY"
    )
    passo = candidatos[0]
    run = str(passo["run"])
    assert ".lighthouseci" in run
    assert "largest-contentful-paint" in run
    assert "jq" in run
    assert "|| true" not in run
    assert "continue-on-error" not in passo
    # Corre depois do lhci: só há relatórios para ler depois dele.
    nomes = [p.get("name") for p in _passos("lighthouse")]
    lhci = next(
        i
        for i, p in enumerate(_passos("lighthouse"))
        if "npm run lighthouse" in str(p.get("run", ""))
    )
    assert nomes.index(passo["name"]) > lhci


def _passo_da_mediana() -> str:
    return str(
        next(
            p
            for p in _passos("lighthouse")
            if "GITHUB_STEP_SUMMARY" in str(p.get("run", ""))
        )["run"]
    )


def test_lighthouse_exige_que_a_pagina_tenha_sido_medida_com_dados() -> None:
    """Sem isto, um backend morto ou um proxy partido mede o ecrã de erro e fica verde."""
    run = _passo_da_mediana()
    assert "network-requests" in run
    assert "/api/" in run
    assert "statusCode // 0" in run
    assert run.count("error(") >= 3  # LCP, sem pedido 200 à API, pedido 4xx/5xx


def test_lighthouse_guardas_de_presenca() -> None:
    assert "-ne 3" in _passo_da_mediana()
    espera = next(
        str(p["run"])
        for p in _passos("lighthouse")
        if "kill -0" in str(p.get("run", ""))
    )
    assert "curl --silent --fail" in espera
    assert "seq 1 60" in espera


@pytest.mark.parametrize("nome", ["e2e", "lighthouse"])
def test_run_de_varias_linhas_tem_set_euo_pipefail(nome: str) -> None:
    for passo in _passos(nome):
        run = str(passo.get("run", "")).strip()
        if "\n" in run:
            assert "set -euo pipefail" in run, passo.get("name")


def test_upload_dos_relatorios_nao_tapa_a_causa() -> None:
    passo = _passo_que_usa("lighthouse", "actions/upload-artifact")
    assert passo["if"] == "${{ !cancelled() }}"


def _filtro_jq_dos_dados() -> str:
    """O filtro jq da guarda "medida com dados", tal como está no YAML."""
    run = _passo_da_mediana()
    achado = re.search(
        r"jq -e --arg r \"\$\{relatorio\}\" '(.*?)' \"\$\{relatorio\}\"", run, re.DOTALL
    )
    assert achado, "não encontrei o filtro jq da guarda dos dados no passo da mediana"
    return achado.group(1)


def _correr_filtro(pedidos: list[dict[str, Any]]) -> int:
    if shutil.which("jq") is None:
        mensagem = "jq não está instalado aqui (o ubuntu-24.04 do GitHub traz jq)"
        if os.environ.get("GITHUB_ACTIONS") == "true":
            # No CI, "não consegui correr" nunca pode parecer "passou" (regra 10).
            pytest.fail(mensagem)
        pytest.skip(mensagem)
    relatorio = {"audits": {"network-requests": {"details": {"items": pedidos}}}}
    resultado = subprocess.run(
        ["jq", "-e", "--arg", "r", "relatorio.json", _filtro_jq_dos_dados()],
        input=json.dumps(relatorio),
        text=True,
        capture_output=True,
        check=False,
    )
    # 0 = guarda satisfeita; qualquer outro valor = recusa (ou jq avariado).
    assert resultado.returncode in (0, 5), resultado.stderr
    return resultado.returncode


_API = "http://127.0.0.1:8077/api/"
_MEDIA = "http://127.0.0.1:8077/media/"
_M200 = {"url": _MEDIA + "a.webp", "statusCode": 200}


@pytest.mark.parametrize(
    ("nome", "pedidos", "esperado"),
    [
        ("so um 200", [{"url": _API + "info", "statusCode": 200}, _M200], 0),
        (
            "200 e 304",
            [
                {"url": _API + "info", "statusCode": 304},
                {"url": _API + "menu", "statusCode": 200},
                _M200,
            ],
            0,
        ),
        (
            "media 200 e 304",
            [
                {"url": _API + "info", "statusCode": 200},
                {"url": _MEDIA + "b.webp", "statusCode": 304},
                _M200,
            ],
            0,
        ),
        (
            "200 e 400",
            [
                {"url": _API + "info", "statusCode": 200},
                {"url": _API + "menu", "statusCode": 400},
                _M200,
            ],
            5,
        ),
        (
            "api 200 sem nenhum pedido a /media/",
            [{"url": _API + "info", "statusCode": 200}],
            5,
        ),
        (
            "api 200 e /media/ com 404",
            [
                {"url": _API + "info", "statusCode": 200},
                {"url": _MEDIA + "a.webp", "statusCode": 404},
            ],
            5,
        ),
        (
            "api 200, media 200 e outro /media/ com 404",
            [
                {"url": _API + "info", "statusCode": 200},
                _M200,
                {"url": _MEDIA + "b.webp", "statusCode": 404},
            ],
            5,
        ),
        (
            "api 200, media 200 e outro /media/ sem statusCode",
            [
                {"url": _API + "info", "statusCode": 200},
                _M200,
                {"url": _MEDIA + "b.webp"},
            ],
            5,
        ),
        (
            "so /x/media/ conta como media",
            [
                {"url": _API + "info", "statusCode": 200},
                {"url": "http://127.0.0.1:8077/x/media/a.webp", "statusCode": 200},
            ],
            5,
        ),
        (
            "200 e um sem statusCode",
            [{"url": _API + "info", "statusCode": 200}, {"url": _API + "menu"}],
            5,
        ),
        (
            "200 e um com statusCode null",
            [
                {"url": _API + "info", "statusCode": 200},
                {"url": _API + "menu", "statusCode": None},
            ],
            5,
        ),
        (
            "200 e um com 0",
            [
                {"url": _API + "info", "statusCode": 200},
                {"url": _API + "menu", "statusCode": 0},
            ],
            5,
        ),
        (
            "200 e um com -1",
            [
                {"url": _API + "info", "statusCode": 200},
                {"url": _API + "menu", "statusCode": -1},
            ],
            5,
        ),
        ("um 500", [{"url": _API + "info", "statusCode": 500}], 5),
        (
            "so /media/api/ com 200",
            [{"url": "http://127.0.0.1:8077/media/api/x.webp", "statusCode": 200}],
            5,
        ),
        (
            "/api/ so na query string",
            [{"url": "http://127.0.0.1:8077/x?u=/api/y", "statusCode": 200}],
            5,
        ),
        ("sem pedidos", [], 5),
    ],
)
def test_filtro_jq_dos_dados_corre_de_verdade(
    nome: str, pedidos: list[dict[str, Any]], esperado: int
) -> None:
    assert _correr_filtro(pedidos) == esperado, nome
