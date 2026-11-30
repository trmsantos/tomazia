"""Lint estrutural de `.github/workflows/deploy.yml` e `saude.yml` (F1-04, infra).

Usa `pyyaml`. **Dependência nova:** se `uv run pytest` falhar logo na
coleção deste ficheiro com `ModuleNotFoundError: No module named 'yaml'`,
é porque `pyyaml` ainda não está no grupo `dev` de `backend/pyproject.toml`
— o infra acrescenta-o (uma linha de justificação no PR, regra do
`CLAUDE.md`); se não acrescentar, avisa o Tomás. Não há `importorskip`
aqui de propósito: um `skip` silencioso deixaria passar despercebido que
este guarda nunca correu.

Quase todos estes testes são lint estrutural: fazem `yaml.safe_load` sobre o
texto e inspecionam a árvore resultante, sem saber nada sobre a
implementação de `deploy.sh`/`pedir-deploy.sh`/etc. — só sobre a forma do
YAML à volta deles.

A exceção, no fim do ficheiro, são os dois testes do guarda do job
`porteiro`: esses extraem o `run:` desse passo da árvore YAML e **correm-no
mesmo**, com `bash`, num ambiente fabricado e com `gh` e `jq` substituídos
por stubs. Um lint estrutural não servia ali: a verificação vive dentro de
um `if` em shell, e só exercitá-la prova que um `workflow_run` vindo de um
fork é mesmo recusado. Nada disso contacta o GitHub (ver o docstring de
`_correr_guarda_do_porteiro`).

Fixação por SHA: aceita-se `uses: dono/acao@<40 hex>`, com ou sem
comentário `# vX.Y.Z` à frente (o YAML já descarta o comentário ao fazer
parse) — exatamente o padrão já usado em `ci.yml` e `claude.yml`.
"""

from __future__ import annotations

import json
import re
import shutil
import stat
import subprocess
from pathlib import Path
from typing import Any

import pytest
import yaml

RAIZ_REPO = Path(__file__).resolve().parents[2]
CAMINHO_DEPLOY_YML = RAIZ_REPO / ".github" / "workflows" / "deploy.yml"
CAMINHO_SAUDE_YML = RAIZ_REPO / ".github" / "workflows" / "saude.yml"

_PADRAO_SHA40 = re.compile(r"^[^@\s]+@([0-9a-f]{40})$")


def _carregar(caminho: Path) -> dict[str, Any]:
    if not caminho.is_file():
        pytest.fail(f"{caminho} ainda não existe (é o infra que o escreve, na F1-04).")
    conteudo = yaml.safe_load(caminho.read_text(encoding="utf-8"))
    assert isinstance(conteudo, dict), f"{caminho} não é um mapeamento YAML válido."
    return conteudo


def _jobs(workflow: dict[str, Any]) -> dict[str, dict[str, Any]]:
    jobs = workflow.get("jobs")
    assert isinstance(jobs, dict) and jobs, "O workflow não tem nenhum job em 'jobs'."
    return jobs


def _passos(job: dict[str, Any]) -> list[dict[str, Any]]:
    passos = job.get("steps", [])
    assert isinstance(passos, list)
    return passos


def _usa_de_terceiros(uses: str) -> bool:
    """`True` para ações de terceiros (owner/repo@ref); `False` para ações locais (./caminho) ou docker://...`."""
    return not uses.startswith("./") and not uses.startswith("docker://")


def _todos_os_usos(workflow: dict[str, Any]) -> list[str]:
    usos: list[str] = []
    for job in _jobs(workflow).values():
        for passo in _passos(job):
            uses = passo.get("uses")
            if isinstance(uses, str):
                usos.append(uses)
    return usos


def _valores_recursivos(valor: Any) -> list[str]:
    """Todos os valores-folha de texto, em profundidade — para procurar `${{ secrets. ... }}` onde quer que esteja."""
    encontrados: list[str] = []
    if isinstance(valor, str):
        encontrados.append(valor)
    elif isinstance(valor, dict):
        for sub in valor.values():
            encontrados.extend(_valores_recursivos(sub))
    elif isinstance(valor, list):
        for sub in valor:
            encontrados.extend(_valores_recursivos(sub))
    return encontrados


def _chaves_recursivas(valor: Any) -> list[str]:
    encontradas: list[str] = []
    if isinstance(valor, dict):
        for chave, sub in valor.items():
            encontradas.append(str(chave))
            encontradas.extend(_chaves_recursivas(sub))
    elif isinstance(valor, list):
        for sub in valor:
            encontradas.extend(_chaves_recursivas(sub))
    return encontradas


def _usa_segredos(job: dict[str, Any]) -> bool:
    return any("secrets." in valor for valor in _valores_recursivos(job))


def _nome_do_environment(job: dict[str, Any]) -> str | None:
    ambiente = job.get("environment")
    if isinstance(ambiente, str):
        return ambiente
    if isinstance(ambiente, dict):
        nome = ambiente.get("name")
        return nome if isinstance(nome, str) else None
    return None


WORKFLOWS = pytest.mark.parametrize(
    "caminho",
    [CAMINHO_DEPLOY_YML, CAMINHO_SAUDE_YML],
    ids=["deploy.yml", "saude.yml"],
)


@WORKFLOWS
def test_ficheiro_existe_e_e_yaml_valido(caminho: Path) -> None:
    _carregar(caminho)


@WORKFLOWS
def test_acoes_de_terceiros_fixadas_por_sha40(caminho: Path) -> None:
    """Toda ação de terceiros (`uses:`) fixada por SHA de 40 hex.

    Não exige que exista pelo menos uma: um job que só corre `curl` (como
    `saude.yml` bem pode fazer) não usa nenhuma ação — não há nada a
    prender aqui, e exigir uma seria inventar um requisito novo.
    """
    workflow = _carregar(caminho)
    usos = [uso for uso in _todos_os_usos(workflow) if _usa_de_terceiros(uso)]
    for uso in usos:
        assert _PADRAO_SHA40.match(uso), (
            f"{uso!r} em {caminho.name} não está fixado por um SHA de 40 "
            "hexadecimais (owner/repo@<40 hex>)."
        )


@WORKFLOWS
def test_permissions_declaradas_em_todos_os_jobs(caminho: Path) -> None:
    workflow = _carregar(caminho)
    for nome_job, job in _jobs(workflow).items():
        assert "permissions" in job, (
            f"O job {nome_job!r} de {caminho.name} não declara 'permissions' próprias."
        )


@WORKFLOWS
def test_timeout_minutes_em_todos_os_jobs(caminho: Path) -> None:
    workflow = _carregar(caminho)
    for nome_job, job in _jobs(workflow).items():
        assert "timeout-minutes" in job, (
            f"O job {nome_job!r} de {caminho.name} não declara 'timeout-minutes'."
        )


@WORKFLOWS
def test_concurrency_cancel_in_progress_false(caminho: Path) -> None:
    workflow = _carregar(caminho)
    concorrencia = workflow.get("concurrency")
    assert isinstance(concorrencia, dict), (
        f"{caminho.name} não declara 'concurrency' ao nível do workflow."
    )
    assert concorrencia.get("cancel-in-progress") is False, (
        f"{caminho.name}: 'concurrency.cancel-in-progress' tem de ser "
        "explicitamente 'false' — um deploy ou uma verificação de saúde a "
        "meio nunca pode ser cancelado por uma corrida seguinte."
    )


@WORKFLOWS
def test_environment_production_nos_jobs_com_segredos(caminho: Path) -> None:
    workflow = _carregar(caminho)
    jobs_com_segredos = {
        nome: job for nome, job in _jobs(workflow).items() if _usa_segredos(job)
    }
    assert jobs_com_segredos, (
        f"Nenhum job de {caminho.name} usa segredos (${{{{ secrets.* }}}}) — "
        "inesperado para um workflow de deploy ou de verificação de saúde."
    )
    for nome_job, job in jobs_com_segredos.items():
        assert _nome_do_environment(job) == "production", (
            f"O job {nome_job!r} de {caminho.name} usa segredos mas não tem "
            "'environment: production'."
        )


@WORKFLOWS
def test_sem_pull_request_target(caminho: Path) -> None:
    workflow = _carregar(caminho)
    chaves = _chaves_recursivas(workflow.get("on", {}))
    assert "pull_request_target" not in chaves, (
        f"{caminho.name} reage a pull_request_target — nunca com checkout "
        "do código de um PR de fora."
    )


def test_job_publicar_e_o_unico_com_contents_write() -> None:
    workflow = _carregar(CAMINHO_DEPLOY_YML)
    jobs = _jobs(workflow)
    jobs_com_escrita = [
        nome
        for nome, job in jobs.items()
        if isinstance(job.get("permissions"), dict)
        and job["permissions"].get("contents") == "write"
    ]
    assert jobs_com_escrita == ["publicar"], (
        "O único job com 'permissions.contents: write' em deploy.yml tem de "
        f"se chamar 'publicar'. Encontrados: {jobs_com_escrita!r}."
    )


def test_saude_yml_nao_tem_nenhum_job_com_contents_write() -> None:
    workflow = _carregar(CAMINHO_SAUDE_YML)
    for nome_job, job in _jobs(workflow).items():
        permissoes = job.get("permissions")
        if isinstance(permissoes, dict):
            assert permissoes.get("contents") != "write", (
                f"O job {nome_job!r} de saude.yml não precisa de escrever no "
                "repositório — é só uma verificação de /api/health."
            )


_PADRAO_GESTOR_DE_PACOTES = re.compile(
    r"(?<![\w./-])(npm|npx|pip3?|uv|uvx|yarn|pnpm)(?![\w./-])"
)


def test_job_publicar_nao_corre_gestor_de_pacotes_nenhum() -> None:
    """O job publicar é o único com contents: write — a mesma ameaça do claude.yml: um postinstall malicioso a ler o token do .git/config."""
    workflow = _carregar(CAMINHO_DEPLOY_YML)
    jobs = _jobs(workflow)
    assert "publicar" in jobs, "deploy.yml não tem um job chamado 'publicar'."
    job_publicar = jobs["publicar"]
    for passo in _passos(job_publicar):
        comando = passo.get("run")
        if not isinstance(comando, str):
            continue
        correspondencia = _PADRAO_GESTOR_DE_PACOTES.search(comando)
        assert correspondencia is None, (
            "O job 'publicar' (o único com contents: write) corre "
            f"{correspondencia.group(0) if correspondencia else '?'!r} num "
            f"passo: {passo.get('name', '(sem nome)')!r}. Isso abre a porta "
            "a um postinstall malicioso a ler o token do .git/config, tal "
            "como no claude.yml."
        )


# --- O guarda do job `porteiro` contra um workflow_run de um fork ---------
#
# `on: workflow_run: branches: [main]` filtra pelo NOME da branch que
# terminou, não pelo repositório onde ela vive. Um PR de um fork cuja branch
# se chame `main` faz o `ci.yml` correr e, ao terminar, dispara este
# `deploy.yml` — e um `workflow_run` corre sempre no contexto do repositório
# BASE, com os segredos dele. A única coisa que separa esse cenário de um
# deploy a sério é a comparação de `head_repository.full_name` com
# `GITHUB_REPOSITORY`, dentro do passo do `porteiro`. Até esta ronda não
# tinha teste nenhum.
#
# Dois testes, e os dois fazem falta: o do fork prova que recusa, e o do
# próprio repositório é o controlo — sem ele, um erro no arnês (um stub
# partido, um `${{ ... }}` que o bash não sabe ler) daria "recusou" por
# razão nenhuma e passaria por prova.

#: Um SHA sintaticamente válido, de commit nenhum: o guarda do `porteiro`
#: só exige `^[0-9a-f]{40}$`, e a confirmação contra a API é feita por um
#: stub aqui.
SHA_FALSO = "0" * 39 + "a"

#: O repositório real, tal como o Actions o põe em `GITHUB_REPOSITORY`.
REPOSITORIO_BASE = "trmsantos/tomazia"

_EXPRESSAO_REPOSITORIO_DE_ORIGEM = (
    "${{ github.event.workflow_run.head_repository.full_name }}"
)


def _passo_do_guarda_do_porteiro() -> tuple[str, dict[str, Any]]:
    """O `run:` do passo do `porteiro` que valida o `workflow_run`, e o `env:` dele.

    O passo é localizado pelo que importa — ser ele a receber
    `head_repository.full_name` — e nunca pela posição ou pelo nome. Se essa
    ligação desaparecer do `env:`, isto falha aqui mesmo: sem ela, o shell
    lá dentro estaria a comparar uma variável vazia com o repositório, e o
    `if` nunca dispararia.
    """
    workflow = _carregar(CAMINHO_DEPLOY_YML)
    jobs = _jobs(workflow)
    assert "porteiro" in jobs, "deploy.yml não tem um job chamado 'porteiro'."

    candidatos = [
        passo
        for passo in _passos(jobs["porteiro"])
        if isinstance(passo, dict)
        and isinstance(passo.get("run"), str)
        and isinstance(passo.get("env"), dict)
        and _EXPRESSAO_REPOSITORIO_DE_ORIGEM in passo["env"].values()
    ]
    assert len(candidatos) == 1, (
        "Esperava exatamente um passo do job 'porteiro' a receber "
        f"{_EXPRESSAO_REPOSITORIO_DE_ORIGEM!r} no seu 'env:' (encontrei "
        f"{len(candidatos)}). É a única coisa que distingue um workflow_run "
        "deste repositório de um workflow_run de um fork cuja branch também "
        "se chame 'main' — e o 'run:' desse passo tem de o comparar com "
        "GITHUB_REPOSITORY."
    )
    passo = candidatos[0]
    return passo["run"], passo["env"]


def _nome_da_variavel_do_repositorio_de_origem(ambiente: dict[str, Any]) -> str:
    nomes = [
        nome
        for nome, valor in ambiente.items()
        if valor == _EXPRESSAO_REPOSITORIO_DE_ORIGEM
    ]
    assert len(nomes) == 1, (
        f"Esperava uma variável de ambiente ligada a "
        f"{_EXPRESSAO_REPOSITORIO_DE_ORIGEM!r} (vi {nomes!r})."
    )
    return str(nomes[0])


def _preparar_stubs(tmp_path: Path, resposta_da_api: str) -> Path:
    """`gh` e `jq` falsos, numa pasta própria para pôr à frente no `PATH`.

    O `gh` devolve a resposta que o teste lhe mandar devolver e NUNCA toca
    numa rede (regra 3 do `CLAUDE.md`: os agentes vivem só no repositório).
    O `jq` falso só sabe o que o guarda lhe pede: ler uma chave de topo
    (`.head_sha`, `.conclusion`, `.status`) de um objeto JSON vindo do
    stdin, com a semântica de `-r` para texto.
    """
    pasta = tmp_path / "bin"
    pasta.mkdir()

    (pasta / "gh").write_text(
        '#!/usr/bin/env bash\nprintf %s "${TOMAZIA_TESTE_RESPOSTA_GH}"\n',
        encoding="utf-8",
    )
    (pasta / "jq").write_text(
        "#!/usr/bin/env bash\n"
        'filtro=""\n'
        'for argumento in "$@"; do filtro="$argumento"; done\n'
        "python3 -c '\n"
        "import json, sys\n"
        'valor = json.load(sys.stdin).get(sys.argv[1].lstrip("."))\n'
        "print(valor if isinstance(valor, str) else json.dumps(valor))\n"
        '\' "$filtro"\n',
        encoding="utf-8",
    )
    for nome in ("gh", "jq"):
        caminho = pasta / nome
        caminho.chmod(
            caminho.stat().st_mode | stat.S_IXUSR | stat.S_IXGRP | stat.S_IXOTH
        )

    _ = resposta_da_api  # entregue por variável de ambiente, nunca por argumento
    return pasta


def _correr_guarda_do_porteiro(
    tmp_path: Path, *, repositorio_de_origem: str
) -> subprocess.CompletedProcess[str]:
    """Corre, com `bash`, o `run:` do guarda do `porteiro`, num mundo fabricado.

    Nada aqui fala com o GitHub: `gh` e `jq` são stubs no `PATH`, e a
    resposta "da API" é a que este arnês escreve. O cenário é sempre o mais
    favorável possível a um atacante — CI com sucesso, numa branch chamada
    `main`, SHA bem formado, e a API a confirmar tudo — para que a ÚNICA
    coisa que decide o resultado seja o repositório de onde o
    `workflow_run` veio.
    """
    comando, ambiente_do_passo = _passo_do_guarda_do_porteiro()
    assert "${{" not in comando, (
        "O 'run:' do guarda do porteiro tem expressões ${{ ... }} do Actions "
        "lá dentro; o bash não as sabe ler, e este teste deixaria de provar "
        "o que diz provar. Os valores têm de entrar por 'env:'."
    )
    nome_variavel = _nome_da_variavel_do_repositorio_de_origem(ambiente_do_passo)

    resposta = json.dumps(
        {"head_sha": SHA_FALSO, "conclusion": "success", "status": "completed"}
    )
    pasta_stubs = _preparar_stubs(tmp_path, resposta)

    guiao = tmp_path / "passo-do-porteiro.sh"
    guiao.write_text(comando, encoding="utf-8")

    return subprocess.run(
        ["bash", str(guiao)],
        cwd=str(tmp_path),
        env={
            "PATH": f"{pasta_stubs}:/usr/bin:/bin",
            "HOME": str(tmp_path),
            "GH_TOKEN": "token-falso-de-teste-nunca-usado",
            "GITHUB_REPOSITORY": REPOSITORIO_BASE,
            "GITHUB_OUTPUT": str(tmp_path / "github-output"),
            "NOME_WORKFLOW": "CI",
            "CONCLUSAO": "success",
            "RAMO": "main",
            "SHA": SHA_FALSO,
            "RUN_ID": "1234567890",
            nome_variavel: repositorio_de_origem,
            "TOMAZIA_TESTE_RESPOSTA_GH": resposta,
        },
        capture_output=True,
        text=True,
        timeout=30,
    )


def test_porteiro_recusa_um_workflow_run_de_um_fork(tmp_path: Path) -> None:
    """Um PR de um fork cuja branch se chame `main` dispara este workflow com o contexto (e os segredos) do repositório base."""
    fork = "atacante/tomazia"
    resultado = _correr_guarda_do_porteiro(tmp_path, repositorio_de_origem=fork)

    assert resultado.returncode != 0, (
        f"O guarda do 'porteiro' aceitou um workflow_run vindo de {fork!r}. "
        "Tudo o resto bate certo de propósito neste cenário (CI com sucesso, "
        "branch 'main', SHA válido, API a confirmar): a comparação de "
        "head_repository.full_name com GITHUB_REPOSITORY é a única coisa que "
        "separa isto de um deploy a sério, com o token do cPanel pelo "
        f"caminho.\nstdout:\n{resultado.stdout}\nstderr:\n{resultado.stderr}"
    )
    saida = resultado.stdout + resultado.stderr
    assert fork in saida, (
        "A recusa não nomeia o repositório de onde veio o workflow_run — "
        "sem isso não se distingue esta recusa de qualquer outra do mesmo "
        f"passo:\n{saida}"
    )


def test_porteiro_aceita_um_workflow_run_do_proprio_repositorio(
    tmp_path: Path,
) -> None:
    """Controlo do arnês: no cenário idêntico, mas vindo do repositório base, o guarda tem de deixar passar.

    Sem este controlo, `test_porteiro_recusa_um_workflow_run_de_um_fork`
    passava por acidente — um stub partido, uma variável em falta ou um
    `set -u` a disparar davam "recusou" sem a verificação do repositório
    existir sequer.
    """
    resultado = _correr_guarda_do_porteiro(
        tmp_path, repositorio_de_origem=REPOSITORIO_BASE
    )

    assert resultado.returncode == 0, (
        "O guarda do 'porteiro' recusou um workflow_run legítimo (mesmo "
        "repositório, branch 'main', CI com sucesso, API a confirmar). Ou "
        "regrediu, ou o arnês deste teste deixou de reproduzir o ambiente do "
        f"passo.\nstdout:\n{resultado.stdout}\nstderr:\n{resultado.stderr}"
    )


# --- Passo do `/api/health` de saude.yml: arranque a frio do Passenger -------
#
# A lógica está inline no YAML (e não num script de `deploy/`) porque o job
# `saude` não faz checkout: é só `curl`, `jq` e `gh`. Acrescentar um checkout
# só para isto traria uma ação de terceiros a fixar e código do repositório
# a correr com o secret ao lado. Por isso, tal como no guarda do porteiro,
# corre-se o `run:` real com `bash`, com `curl` e `gh` falsos no `PATH`.

ANFITRIAO_FALSO = "segredo-de-teste.invalid"
BASE_FALSA = f"https://{ANFITRIAO_FALSO}"
SHA_DEPLOY = "a" * 40

_CURL_FALSO = r"""#!/usr/bin/env python3
import json, os, sys
pasta = os.environ["TESTE_PASTA"]
with open(pasta + "/passos.json") as f:
    passos = json.load(f)
with open(pasta + "/contador", "a+") as f:
    f.seek(0)
    n = len(f.read())
    f.write("x")
passo = passos[min(n, len(passos) - 1)]
args = sys.argv[1:]
if passo.get("curl_sai"):
    host = args[-1].split("//")[1].split("/")[0]
    sys.stderr.write("curl: (6) Could not resolve host: " + host + " " + args[-1] + "\n")
    sys.exit(passo["curl_sai"])
saida = args[args.index("--output") + 1]
with open(saida, "w") as f:
    f.write(passo["corpo"])
sys.stdout.write("%s %s" % (passo["http"], passo["tipo"]))
"""


def _correr_passo_health(
    tmp_path: Path,
    passos: list[dict[str, Any]],
    *,
    jq_sai_com: int | None = None,
) -> tuple[subprocess.CompletedProcess[str], int]:
    workflow = _carregar(CAMINHO_SAUDE_YML)
    passo = next(
        p
        for p in _passos(_jobs(workflow)["saude"])
        if isinstance(p.get("run"), str) and "/api/health" in p["run"]
    )
    comando: str = passo["run"]
    assert "${{" not in comando

    pasta = tmp_path / "bin"
    pasta.mkdir()
    (tmp_path / "passos.json").write_text(json.dumps(passos), encoding="utf-8")
    (pasta / "curl").write_text(_CURL_FALSO, encoding="utf-8")
    (pasta / "gh").write_text(
        f"#!/usr/bin/env bash\nprintf 'Deploy\\n\\nSha-Origem: {SHA_DEPLOY}\\n'\n",
        encoding="utf-8",
    )
    if jq_sai_com is not None:
        # Um jq que nem consegue correr (ou que sai com erro de sistema).
        (pasta / "jq").write_text(
            f"#!/usr/bin/env bash\nexit {jq_sai_com}\n", encoding="utf-8"
        )
    for ficheiro in pasta.iterdir():
        ficheiro.chmod(0o755)
    guiao = tmp_path / "passo.sh"
    guiao.write_text(comando, encoding="utf-8")

    resultado = subprocess.run(
        ["bash", str(guiao)],
        cwd=str(tmp_path),
        env={
            "PATH": f"{pasta}:{Path(shutil.which('jq') or '/usr/bin/jq').parent}:/usr/bin:/bin",
            "HOME": str(tmp_path),
            "TMPDIR": str(tmp_path),
            "TESTE_PASTA": str(tmp_path),
            "GH_TOKEN": "falso",
            "GITHUB_REPOSITORY": "o/r",
            "TOMAZIA_API_BASE_URL": BASE_FALSA,
            "ESPERA_NOVA_TENTATIVA": "0",
        },
        capture_output=True,
        text=True,
        timeout=30,
    )
    contador = tmp_path / "contador"
    return resultado, len(contador.read_text()) if contador.exists() else 0


def _bom(**campos: str) -> dict[str, Any]:
    corpo = {"estado": "ok", "versao": SHA_DEPLOY, **campos}
    return {"http": 200, "tipo": "application/json", "corpo": json.dumps(corpo)}


_HTML = {
    "http": 200,
    "tipo": "text/html; charset=UTF-8",
    "corpo": "<!DOCTYPE html>\n<html><head><title>A iniciar...</title></head>"
    "<body>::error::injetado\n\x07 espera</body></html>",
}


def test_saude_health_html_e_depois_json_bom_passa_com_duas_tentativas(
    tmp_path: Path,
) -> None:
    resultado, pedidos = _correr_passo_health(tmp_path, [_HTML, _bom()])
    assert resultado.returncode == 0, resultado.stdout + resultado.stderr
    assert pedidos == 2


def test_saude_health_curl_a_falhar_e_depois_json_bom_passa(tmp_path: Path) -> None:
    resultado, pedidos = _correr_passo_health(tmp_path, [{"curl_sai": 28}, _bom()])
    assert resultado.returncode == 0, resultado.stdout + resultado.stderr
    assert pedidos == 2


def test_saude_health_json_bom_a_primeira_nao_repete(tmp_path: Path) -> None:
    resultado, pedidos = _correr_passo_health(tmp_path, [_bom()])
    assert resultado.returncode == 0, resultado.stdout + resultado.stderr
    assert pedidos == 1


def test_saude_health_503_com_corpo_json_repete(tmp_path: Path) -> None:
    resposta_503 = _bom() | {"http": 503}
    resultado, pedidos = _correr_passo_health(tmp_path, [resposta_503, _bom()])
    assert resultado.returncode == 0, resultado.stdout + resultado.stderr
    assert pedidos == 2


def test_saude_health_content_type_vazio_aparece_como_traco(tmp_path: Path) -> None:
    html_sem_tipo = _HTML | {"tipo": ""}
    resultado, _ = _correr_passo_health(tmp_path, [html_sem_tipo, html_sem_tipo])
    assert resultado.returncode != 0
    assert "Content-Type: -;" in resultado.stdout


@pytest.mark.parametrize("estado_jq", [2, 3, 126, 127])
def test_saude_health_jq_que_nao_corre_aborta_sem_repetir(
    tmp_path: Path, estado_jq: int
) -> None:
    resultado, pedidos = _correr_passo_health(
        tmp_path, [_bom(), _bom()], jq_sai_com=estado_jq
    )
    assert resultado.returncode != 0
    assert pedidos == 1, "um jq avariado não é 'resposta má': não se repete"
    assert "o jq saiu" in resultado.stdout


@pytest.mark.parametrize(
    "resposta",
    [
        _bom(estado="degradado") | {"corpo": '{"estado":"degradado","versao":"x"}'},
        _bom() | {"corpo": json.dumps({"estado": "ok", "versao": "dev"})},
        _bom() | {"corpo": json.dumps({"estado": "ok", "versao": "b" * 40})},
    ],
    ids=["estado-errado", "versao-dev", "versao-diferente"],
)
def test_saude_health_json_com_falha_real_nao_repete(
    tmp_path: Path, resposta: dict[str, Any]
) -> None:
    resultado, pedidos = _correr_passo_health(tmp_path, [resposta, _bom()])
    assert resultado.returncode != 0
    assert pedidos == 1, "uma falha real nunca se repete"


# --- Porteiro: CI cancelado porque uma corrida mais recente o substituiu -----
#
# Corre-se o `run:` real do guarda, com `jq` verdadeiro e um `gh` falso que
# responde por URL. Nada toca na rede.

_SHA_ANTIGO = "1" * 40
_SHA_NOVO = "2" * 40


def _gh_falso_da_api(*, propria: str | None, lista: str | None) -> str:
    """Um `gh` que responde `propria` ao URL da corrida e `lista` ao da lista.

    `None` numa das duas = `gh` sai com 1 (a API falhou).
    """
    return (
        "#!/usr/bin/env python3\n"
        "import sys\n"
        f"propria = {propria!r}\n"
        f"lista = {lista!r}\n"
        "url = sys.argv[-1]\n"
        "import os\n"
        "with open(os.path.dirname(os.path.abspath(__file__)) + '/chamadas', 'a') as f:\n"
        "    f.write(url + '\\n')\n"
        "resposta = lista if '/workflows/ci.yml/runs' in url else propria\n"
        "if resposta is None:\n"
        "    sys.stderr.write('HTTP 500\\n')\n"
        "    sys.exit(1)\n"
        "sys.stdout.write(resposta)\n"
    )


def _correr_porteiro(
    tmp_path: Path,
    *,
    conclusao: str,
    propria: str | None,
    lista: str | None,
) -> tuple[subprocess.CompletedProcess[str], str]:
    comando, ambiente_do_passo = _passo_do_guarda_do_porteiro()
    nome_variavel = _nome_da_variavel_do_repositorio_de_origem(ambiente_do_passo)

    pasta = tmp_path / "bin"
    pasta.mkdir()
    (pasta / "gh").write_text(
        _gh_falso_da_api(propria=propria, lista=lista), encoding="utf-8"
    )
    (pasta / "gh").chmod(0o755)
    guiao = tmp_path / "porteiro.sh"
    guiao.write_text(comando, encoding="utf-8")
    saida_gh = tmp_path / "github-output"
    saida_gh.write_text("", encoding="utf-8")

    resultado = subprocess.run(
        ["bash", str(guiao)],
        cwd=str(tmp_path),
        env={
            "PATH": f"{pasta}:{Path(shutil.which('jq') or '/usr/bin/jq').parent}:/usr/bin:/bin",
            "HOME": str(tmp_path),
            "GH_TOKEN": "falso",
            "GITHUB_REPOSITORY": REPOSITORIO_BASE,
            "GITHUB_OUTPUT": str(saida_gh),
            "NOME_WORKFLOW": "CI",
            "CONCLUSAO": conclusao,
            "RAMO": "main",
            "SHA": _SHA_ANTIGO,
            "RUN_ID": "100",
            nome_variavel: REPOSITORIO_BASE,
        },
        capture_output=True,
        text=True,
        timeout=30,
    )
    return resultado, saida_gh.read_text(encoding="utf-8")


def _corrida(
    run_number: int, sha: str, conclusao: str | None = "cancelled"
) -> dict[str, Any]:
    return {
        "id": 1000 + run_number,
        "run_number": run_number,
        "head_sha": sha,
        "head_branch": "main",
        "head_repository": {"full_name": REPOSITORIO_BASE},
        "status": "completed",
        "conclusion": conclusao,
    }


def _propria_cancelada() -> str:
    return json.dumps(_corrida(10, _SHA_ANTIGO) | {"id": 100})


def _chamadas_ao_gh(tmp_path: Path) -> list[str]:
    registo = tmp_path / "bin" / "chamadas"
    return registo.read_text(encoding="utf-8").splitlines() if registo.exists() else []


def _lista(*corridas: dict[str, Any]) -> str:
    return json.dumps({"workflow_runs": list(corridas)})


def test_porteiro_cancelado_e_substituido_da_notice_e_manda_saltar(
    tmp_path: Path,
) -> None:
    resultado, saida = _correr_porteiro(
        tmp_path,
        conclusao="cancelled",
        propria=_propria_cancelada(),
        lista=_lista(
            _corrida(12, _SHA_NOVO, None),
            _corrida(11, "3" * 40),
            _corrida(10, _SHA_ANTIGO),
        ),
    )
    texto = resultado.stdout + resultado.stderr
    assert resultado.returncode == 0, texto
    assert "::notice::" in texto
    assert _SHA_NOVO in texto
    assert "1012" in texto, "devia nomear a corrida MAIS recente"
    assert "publicar=false" in saida
    assert "publicar=true" not in saida


@pytest.mark.parametrize(
    "lista",
    [
        _lista(_corrida(10, _SHA_ANTIGO)),
        _lista(_corrida(9, _SHA_NOVO), _corrida(10, _SHA_ANTIGO)),
        _lista(_corrida(11, _SHA_ANTIGO), _corrida(10, _SHA_ANTIGO)),
        _lista(),
        _lista(  # mais recente, mas de outra branch ou de um fork
            _corrida(12, _SHA_NOVO) | {"head_branch": "outra"},
            _corrida(11, _SHA_NOVO) | {"head_repository": {"full_name": "x/y"}},
        ),
    ],
    ids=[
        "so-esta",
        "so-mais-antiga",
        "mais-recente-mesmo-sha",
        "lista-vazia",
        "outra-branch-ou-fork",
    ],
)
def test_porteiro_cancelado_sem_substituta_falha(tmp_path: Path, lista: str) -> None:
    resultado, saida = _correr_porteiro(
        tmp_path,
        conclusao="cancelled",
        propria=_propria_cancelada(),
        lista=lista,
    )
    assert resultado.returncode != 0, resultado.stdout
    assert "publicar=" not in saida


@pytest.mark.parametrize("falha", ["propria", "lista", "lista-lixo"])
def test_porteiro_cancelado_com_a_api_a_falhar_falha(
    tmp_path: Path, falha: str
) -> None:
    resultado, saida = _correr_porteiro(
        tmp_path,
        conclusao="cancelled",
        propria=None if falha == "propria" else _propria_cancelada(),
        lista=(
            None
            if falha == "lista"
            else "<html>não é JSON</html>"
            if falha == "lista-lixo"
            else _lista()
        ),
    )
    assert resultado.returncode != 0, resultado.stdout
    assert "::notice::" not in resultado.stdout
    assert "publicar=" not in saida


@pytest.mark.parametrize("conclusao", ["failure", "timed_out", "skipped", ""])
def test_porteiro_outras_conclusoes_falham_sem_perguntar_pela_substituta(
    tmp_path: Path, conclusao: str
) -> None:
    # Nenhuma destas conclusões é "cancelled": a lista de corridas nunca
    # chega a ser pedida (o gh falso regista cada chamada).
    resultado, saida = _correr_porteiro(
        tmp_path,
        conclusao=conclusao,
        propria=_propria_cancelada(),
        lista=_lista(_corrida(12, _SHA_NOVO)),
    )
    assert resultado.returncode != 0
    assert "publicar=" not in saida
    assert not any("workflows/ci.yml/runs" in c for c in _chamadas_ao_gh(tmp_path))


@pytest.mark.parametrize(
    "contradicao",
    [
        {"conclusion": "success"},
        {"status": "in_progress"},
        {"head_sha": "9" * 40},
        {"head_branch": "outra"},
    ],
    ids=["conclusao", "estado", "sha", "branch"],
)
def test_porteiro_cancelado_com_a_api_a_contradizer_o_evento_falha(
    tmp_path: Path, contradicao: dict[str, Any]
) -> None:
    propria = json.dumps(_corrida(10, _SHA_ANTIGO) | {"id": 100} | contradicao)
    resultado, saida = _correr_porteiro(
        tmp_path,
        conclusao="cancelled",
        propria=propria,
        lista=_lista(_corrida(12, _SHA_NOVO)),
    )
    assert resultado.returncode != 0
    assert "::notice::" not in resultado.stdout
    assert "publicar=" not in saida
    assert not any("workflows/ci.yml/runs" in c for c in _chamadas_ao_gh(tmp_path))


def test_porteiro_success_continua_a_publicar(tmp_path: Path) -> None:
    resultado, saida = _correr_porteiro(
        tmp_path,
        conclusao="success",
        propria=json.dumps(
            {"head_sha": _SHA_ANTIGO, "conclusion": "success", "status": "completed"}
        ),
        lista=_lista(_corrida(12, _SHA_NOVO)),
    )
    assert resultado.returncode == 0, resultado.stdout + resultado.stderr
    assert "publicar=true" in saida
    assert "publicar=false" not in saida


def test_jobs_seguintes_ao_porteiro_so_correm_se_publicar_for_true() -> None:
    jobs = _jobs(_carregar(CAMINHO_DEPLOY_YML))
    assert "if" not in jobs["porteiro"], "o porteiro corre sempre"
    for nome in ("montar", "publicar", "pedir", "verificar"):
        assert jobs[nome].get("if") == "needs.porteiro.outputs.publicar == 'true'", nome
        necessidades = jobs[nome]["needs"]
        necessidades = [necessidades] if isinstance(necessidades, str) else necessidades
        assert "porteiro" in necessidades, f"{nome} precisa de `porteiro` em needs"


def test_output_publicar_do_porteiro_vem_do_passo_do_guarda() -> None:
    """Sem esta ligação o output ficava vazio e os 4 jobs seguintes saltavam sempre."""
    _, _ = _passo_do_guarda_do_porteiro()
    jobs = _jobs(_carregar(CAMINHO_DEPLOY_YML))
    guarda = next(
        p
        for p in _passos(jobs["porteiro"])
        if _EXPRESSAO_REPOSITORIO_DE_ORIGEM in (p.get("env") or {}).values()
    )
    id_guarda = guarda.get("id")
    assert isinstance(id_guarda, str) and id_guarda, "o guarda precisa de `id:`"
    assert (
        jobs["porteiro"]["outputs"]["publicar"]
        == f"${{{{ steps.{id_guarda}.outputs.publicar }}}}"
    )


def _passo_final_do_porteiro() -> dict[str, Any]:
    passos = _passos(_jobs(_carregar(CAMINHO_DEPLOY_YML))["porteiro"])
    return passos[-1]


@pytest.mark.parametrize(
    ("valor", "passa"),
    [("true", True), ("false", True), ("", False), ("talvez", False), ("True", False)],
)
def test_ultimo_passo_do_porteiro_exige_publicar_true_ou_false(
    tmp_path: Path, valor: str, passa: bool
) -> None:
    passo = _passo_final_do_porteiro()
    id_guarda = next(
        p["id"]
        for p in _passos(_jobs(_carregar(CAMINHO_DEPLOY_YML))["porteiro"])
        if _EXPRESSAO_REPOSITORIO_DE_ORIGEM in (p.get("env") or {}).values()
    )
    assert list(passo["env"].values()) == [
        f"${{{{ steps.{id_guarda}.outputs.publicar }}}}"
    ], "o último passo tem de ler o output do guarda"
    nome = next(iter(passo["env"]))
    guiao = tmp_path / "final.sh"
    guiao.write_text(passo["run"], encoding="utf-8")
    resultado = subprocess.run(
        ["bash", str(guiao)],
        env={"PATH": "/usr/bin:/bin", nome: valor},
        capture_output=True,
        text=True,
        timeout=30,
    )
    assert (resultado.returncode == 0) is passa, resultado.stdout
