"""O script que semeia dados falsos para o Lighthouse (F3-07, Task 5).

`tests/semear_dados_falsos.py` nunca chega ao servidor: o S-12 deixa `tests/`
fora do pacote. Corre-se com `AMBIENTE=desenvolvimento uv run python -m
tests.semear_dados_falsos`, sobre uma base de dados já migrada.
"""

from __future__ import annotations

import io
import os
import re
import subprocess
import sys
from collections.abc import Iterator
from datetime import UTC, datetime
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from PIL import Image
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from tests.apoio_legado import CATEGORIAS_ESPERADAS

RAIZ_BACKEND = Path(__file__).resolve().parent.parent
FICHEIRO_DE_FOTO = re.compile(r"^[0-9a-f]{32}\.webp$")
FICHEIRO_DE_CARTAZ = re.compile(r"^cartaz-[0-9a-f]{32}\.webp$")


def _limpar_caches() -> None:
    import app.db
    from app.config import obter_definicoes

    app.db.obter_engine.cache_clear()
    obter_definicoes.cache_clear()


@pytest.fixture
def destino(
    bd_em_head: Path, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> Iterator[Path]:
    """A BD migrada e vazia, e uma `MEDIA_DIR` que ainda não existe."""
    media = tmp_path / "media-falsa"
    monkeypatch.setenv("BASE_DADOS_URL", f"sqlite:///{bd_em_head}")
    monkeypatch.setenv("MEDIA_DIR", str(media))
    _limpar_caches()
    yield media
    _limpar_caches()


def _semear(capsys: pytest.CaptureFixture[str]) -> int:
    from tests.semear_dados_falsos import main

    estado = main([])
    capsys.readouterr()
    return estado


class TestRecusas:
    def test_recusa_se_o_ambiente_nao_e_desenvolvimento(
        self,
        destino: Path,
        monkeypatch: pytest.MonkeyPatch,
        capsys: pytest.CaptureFixture[str],
    ) -> None:
        from tests.semear_dados_falsos import main

        monkeypatch.setenv("AMBIENTE", "producao")
        estado = main([])
        saida = capsys.readouterr()

        assert estado != 0
        assert "desenvolvimento" in saida.err
        assert not destino.exists(), "recusou, mas escreveu em MEDIA_DIR"

    def test_recusa_sem_ambiente_nenhum(
        self,
        destino: Path,
        monkeypatch: pytest.MonkeyPatch,
        capsys: pytest.CaptureFixture[str],
    ) -> None:
        from tests.semear_dados_falsos import main

        monkeypatch.delenv("AMBIENTE")
        estado = main([])

        assert estado != 0
        assert "desenvolvimento" in capsys.readouterr().err

    def test_recusa_em_producao_pela_linha_de_comandos(
        self, destino: Path, tmp_path: Path
    ) -> None:
        ambiente = {
            "PATH": os.environ["PATH"],
            "AMBIENTE": "producao",
            "MEDIA_DIR": str(destino),
            "TOMAZIA_ENV_FILE": str(tmp_path / "nao-existe" / ".env"),
        }
        resultado = subprocess.run(
            [sys.executable, "-I", "-m", "tests.semear_dados_falsos"],
            cwd=RAIZ_BACKEND,
            env=ambiente,
            capture_output=True,
            text=True,
            timeout=60,
        )
        # `-I` tira o diretório de trabalho do `sys.path`; o `-m` precisa dele.
        if "No module named" in resultado.stderr:
            resultado = subprocess.run(
                [sys.executable, "-m", "tests.semear_dados_falsos"],
                cwd=RAIZ_BACKEND,
                env=ambiente,
                capture_output=True,
                text=True,
                timeout=60,
            )
        assert resultado.returncode != 0, resultado.stderr
        assert "desenvolvimento" in resultado.stderr
        assert not destino.exists()

    def test_recusa_uma_bd_que_ja_tem_produtos(
        self, destino: Path, capsys: pytest.CaptureFixture[str]
    ) -> None:
        from tests.semear_dados_falsos import main

        assert _semear(capsys) == 0
        ficheiros_antes = sorted(p.name for p in destino.iterdir())

        estado = main([])
        saida = capsys.readouterr()

        assert estado != 0
        assert "não está vazia" in saida.err
        assert sorted(p.name for p in destino.iterdir()) == ficheiros_antes, (
            "a segunda corrida escreveu ficheiros"
        )

    def test_a_recusa_da_bd_com_produtos_nao_toca_na_bd(
        self, destino: Path, capsys: pytest.CaptureFixture[str]
    ) -> None:
        from app.db import obter_engine
        from app.models.ementa import Produto

        assert _semear(capsys) == 0
        with Session(obter_engine()) as sessao:
            antes = sessao.scalar(select(func.count()).select_from(Produto))

        from tests.semear_dados_falsos import main

        assert main([]) != 0
        capsys.readouterr()
        with Session(obter_engine()) as sessao:
            depois = sessao.scalar(select(func.count()).select_from(Produto))
        assert antes == depois


class TestDepoisDeSemear:
    @pytest.fixture
    def cliente(
        self, destino: Path, capsys: pytest.CaptureFixture[str]
    ) -> Iterator[TestClient]:
        assert _semear(capsys) == 0
        from app.main import criar_app

        with TestClient(criar_app()) as c:
            yield c

    def test_info_tem_horario_e_contactos(self, cliente: TestClient) -> None:
        corpo = cliente.get("/info").json()

        assert corpo["telefone"]
        assert corpo["morada"]
        assert corpo["wifi"]["rede"]
        assert [d["dia"] for d in corpo["horario"]] == [
            "segunda",
            "terca",
            "quarta",
            "quinta",
            "sexta",
            "sabado",
            "domingo",
        ]
        assert any(d["periodos"] for d in corpo["horario"])

    def test_ementa_tem_as_onze_categorias_e_as_marcas(
        self, cliente: TestClient
    ) -> None:
        categorias = cliente.get("/ementa").json()["categorias"]

        assert [c["nome"] for c in categorias] == [c.nome for c in CATEGORIAS_ESPERADAS]
        assert [c["slug"] for c in categorias] == [c.slug for c in CATEGORIAS_ESPERADAS]
        assert all(c["produtos"] for c in categorias)
        nomes = {p["nome"] for c in categorias for p in c["produtos"]}
        assert {"J&B", "Ballantine's", "Chivas 12 anos"} <= nomes

    def test_eventos_tem_pelo_menos_tres_futuros_e_um_com_cartaz(
        self, cliente: TestClient
    ) -> None:
        eventos = cliente.get("/eventos").json()["eventos"]

        assert len(eventos) >= 3
        agora = datetime.now(UTC)
        for evento in eventos:
            inicio = datetime.fromisoformat(evento["inicio"].replace("Z", "+00:00"))
            if inicio.tzinfo is None:
                inicio = inicio.replace(tzinfo=UTC)
            assert inicio > agora, evento
        com_cartaz = [e for e in eventos if e["imagem"]]
        assert len(com_cartaz) >= 1

    def test_galeria_tem_sete_fotos_aprovadas(self, cliente: TestClient) -> None:
        fotos = cliente.get("/galeria").json()["fotos"]

        assert len(fotos) == 7

    def test_cada_ficheiro_referido_existe_em_media_dir(
        self, cliente: TestClient, destino: Path
    ) -> None:
        referidos = {f["ficheiro"] for f in cliente.get("/galeria").json()["fotos"]}
        referidos |= {
            e["imagem"]
            for e in cliente.get("/eventos").json()["eventos"]
            if e["imagem"]
        }

        assert referidos
        assert referidos <= {p.name for p in destino.iterdir()}


class TestOsFicheiros:
    def test_so_ha_webp_com_nome_aleatorio_e_sem_exif(
        self, destino: Path, capsys: pytest.CaptureFixture[str]
    ) -> None:
        assert _semear(capsys) == 0

        ficheiros = sorted(destino.iterdir())
        assert len(ficheiros) == 8  # 7 fotos + 1 cartaz
        fotos = [f for f in ficheiros if FICHEIRO_DE_FOTO.match(f.name)]
        cartazes = [f for f in ficheiros if FICHEIRO_DE_CARTAZ.match(f.name)]
        assert len(fotos) == 7
        assert len(cartazes) == 1
        for ficheiro in ficheiros:
            conteudo = ficheiro.read_bytes()
            with Image.open(io.BytesIO(conteudo)) as imagem:
                assert imagem.format == "WEBP"
                imagem.load()
                assert not imagem.info.get("exif")

    def test_os_bytes_vem_do_recodificar(
        self,
        destino: Path,
        monkeypatch: pytest.MonkeyPatch,
        capsys: pytest.CaptureFixture[str],
    ) -> None:
        """Nada é escrito à mão: cada ficheiro é o resultado exato do `recodificar`."""
        from app.services import imagens

        saidas: list[bytes] = []
        original = imagens.recodificar

        def espiao(origem: bytes, **opcoes: int) -> bytes:
            resultado = original(origem, **opcoes)
            saidas.append(resultado)
            return resultado

        monkeypatch.setattr(imagens, "recodificar", espiao)
        assert _semear(capsys) == 0

        escritos = sorted(p.read_bytes() for p in destino.iterdir())
        assert escritos == sorted(saidas)

    def test_o_peso_e_realista(
        self, destino: Path, capsys: pytest.CaptureFixture[str]
    ) -> None:
        """Ruído suavizado não comprime a quase nada: cada foto passa de 20 KB."""
        assert _semear(capsys) == 0

        for ficheiro in destino.iterdir():
            assert ficheiro.stat().st_size > 20_000, ficheiro.name

    def test_os_eventos_estao_no_futuro_seja_qual_for_o_dia(
        self, destino: Path, capsys: pytest.CaptureFixture[str]
    ) -> None:
        from app.db import obter_engine
        from app.models.eventos import Evento

        antes = datetime.now(UTC)
        assert _semear(capsys) == 0
        with Session(obter_engine()) as sessao:
            inicios = list(sessao.scalars(select(Evento.inicio)))

        assert len(inicios) >= 3
        assert all(i is not None and i > antes for i in inicios)
