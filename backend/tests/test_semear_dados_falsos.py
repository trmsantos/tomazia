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
from tests.semear_dados_falsos import FALHA, RECUSA_AMBIENTE, RECUSA_BD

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


def _originais(media: Path) -> list[Path]:
    """As fotos e o cartaz semeados, sem as versões pequenas (F3-12)."""
    return sorted(
        p
        for p in media.iterdir()
        if FICHEIRO_DE_FOTO.match(p.name) or FICHEIRO_DE_CARTAZ.match(p.name)
    )


class TestRecusas:
    @pytest.mark.parametrize("valor", ["", "Desenvolvimento", "producao"])
    def test_recusa_se_o_ambiente_nao_e_desenvolvimento(
        self,
        valor: str,
        destino: Path,
        monkeypatch: pytest.MonkeyPatch,
        capsys: pytest.CaptureFixture[str],
    ) -> None:
        from tests.semear_dados_falsos import main

        monkeypatch.setenv("AMBIENTE", valor)
        estado = main([])
        saida = capsys.readouterr()

        assert estado == RECUSA_AMBIENTE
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

        assert estado == RECUSA_AMBIENTE
        assert "desenvolvimento" in capsys.readouterr().err
        assert not destino.exists()

    def test_recusa_se_a_configuracao_carregada_nao_e_desenvolvimento(
        self,
        destino: Path,
        monkeypatch: pytest.MonkeyPatch,
        capsys: pytest.CaptureFixture[str],
    ) -> None:
        """A variável diz desenvolvimento, mas as definições carregadas dizem outra coisa."""
        import app.config
        from tests.semear_dados_falsos import main

        class DefinicoesDeProducao:
            ambiente = "producao"
            media_dir = destino

        class ObterDefinicoesFalso:
            # A fixture `destino` limpa a cache no fim, com isto ainda ligado.
            def __call__(self) -> DefinicoesDeProducao:
                return DefinicoesDeProducao()

            def cache_clear(self) -> None:
                return None

        monkeypatch.setattr(app.config, "obter_definicoes", ObterDefinicoesFalso())
        estado = main([])

        assert estado == RECUSA_AMBIENTE
        assert "desenvolvimento" in capsys.readouterr().err
        assert not destino.exists()

    def test_o_processo_ganha_ao_ficheiro_de_ambiente(
        self,
        destino: Path,
        tmp_path: Path,
        monkeypatch: pytest.MonkeyPatch,
        capsys: pytest.CaptureFixture[str],
    ) -> None:
        """Precedência medida: a variável do processo vence o ficheiro.

        Um ficheiro temporário (nunca um `.env` real) a dizer `producao` não
        muda o `ambiente` carregado enquanto a variável disser
        `desenvolvimento`; por isso a guarda sobre as definições carregadas é
        defensiva, e o teste anterior é o que a exercita.
        """
        from app.config import obter_definicoes

        ficheiro = tmp_path / "ambiente-falso"
        ficheiro.write_text("AMBIENTE=producao\n", encoding="utf-8")
        monkeypatch.setenv("TOMAZIA_ENV_FILE", str(ficheiro))
        _limpar_caches()

        assert obter_definicoes().ambiente == "desenvolvimento"
        assert _semear(capsys) == 0

    def test_recusa_em_producao_pela_linha_de_comandos(
        self, destino: Path, tmp_path: Path
    ) -> None:
        ambiente = {
            "PATH": os.environ["PATH"],
            "PYTHONPATH": str(RAIZ_BACKEND),
            "AMBIENTE": "producao",
            "MEDIA_DIR": str(destino),
            "TOMAZIA_ENV_FILE": str(tmp_path / "nao-existe" / ".env"),
        }
        resultado = subprocess.run(
            [sys.executable, "-m", "tests.semear_dados_falsos"],
            cwd=RAIZ_BACKEND,
            env=ambiente,
            capture_output=True,
            text=True,
            timeout=60,
        )
        assert resultado.returncode == RECUSA_AMBIENTE, resultado.stderr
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

        assert estado == RECUSA_BD
        assert "não está vazia" in saida.err
        assert sorted(p.name for p in destino.iterdir()) == ficheiros_antes, (
            "a segunda corrida escreveu ficheiros"
        )

    def test_recusa_uma_bd_sem_tabelas(
        self,
        tmp_path: Path,
        monkeypatch: pytest.MonkeyPatch,
        capsys: pytest.CaptureFixture[str],
    ) -> None:
        from tests.semear_dados_falsos import main

        monkeypatch.setenv("AMBIENTE", "desenvolvimento")
        monkeypatch.setenv("BASE_DADOS_URL", f"sqlite:///{tmp_path / 'sem-alembic.db'}")
        monkeypatch.setenv("MEDIA_DIR", str(tmp_path / "media-falsa"))
        _limpar_caches()
        try:
            estado = main([])
        finally:
            _limpar_caches()
        saida = capsys.readouterr()

        assert estado == RECUSA_BD
        assert "não tem as tabelas" in saida.err
        assert not (tmp_path / "media-falsa").exists()

    def test_a_recusa_da_bd_com_produtos_nao_toca_na_bd(
        self, destino: Path, capsys: pytest.CaptureFixture[str]
    ) -> None:
        from app.db import obter_engine
        from app.models.ementa import Produto

        assert _semear(capsys) == 0
        with Session(obter_engine()) as sessao:
            antes = sessao.scalar(select(func.count()).select_from(Produto))

        from tests.semear_dados_falsos import main

        assert main([]) == RECUSA_BD
        capsys.readouterr()
        with Session(obter_engine()) as sessao:
            depois = sessao.scalar(select(func.count()).select_from(Produto))
        assert antes == depois


class TestRecusaDaBdComQualquerCoisa:
    @pytest.mark.parametrize("tabela", ["eventos", "fotos", "definicoes", "categorias"])
    def test_recusa_com_o_codigo_da_bd(
        self,
        tabela: str,
        destino: Path,
        capsys: pytest.CaptureFixture[str],
    ) -> None:
        from datetime import UTC, datetime

        from app.db import obter_engine
        from app.models.definicoes import Definicao
        from app.models.ementa import Categoria
        from app.models.eventos import Evento
        from app.models.fotos import EstadoFoto, Foto
        from tests.semear_dados_falsos import main

        linhas = {
            "eventos": Evento(titulo="x", inicio=datetime.now(UTC), publicado=True),
            "fotos": Foto(ficheiro="a.webp", estado=EstadoFoto.APROVADA, ip_hash="h"),
            "definicoes": Definicao(chave="morada", valor="x"),
            "categorias": Categoria(nome="x", slug="x", ordem=1),
        }
        with Session(obter_engine()) as sessao:
            sessao.add(linhas[tabela])
            sessao.commit()

        estado = main([])
        saida = capsys.readouterr()

        assert estado == RECUSA_BD
        assert "não está vazia" in saida.err
        assert not destino.exists()


class TestFalha:
    def test_uma_excecao_dentro_do_semear_nao_se_confunde_com_uma_recusa(
        self,
        destino: Path,
        monkeypatch: pytest.MonkeyPatch,
        capsys: pytest.CaptureFixture[str],
    ) -> None:
        import tests.semear_dados_falsos as modulo

        def rebenta(*args: object, **opcoes: object) -> None:
            raise RuntimeError("falha forçada")

        monkeypatch.setattr(modulo, "semear", rebenta)
        estado = modulo.main([])
        saida = capsys.readouterr()

        assert estado == FALHA
        assert estado not in (RECUSA_AMBIENTE, RECUSA_BD)
        assert "falha forçada" in saida.err

    def test_versoes_que_falham_sao_falha_e_nada_fica(
        self,
        destino: Path,
        monkeypatch: pytest.MonkeyPatch,
        capsys: pytest.CaptureFixture[str],
    ) -> None:
        """F3-12: o seeder não engole a falha das versões, ao contrário da app.

        Semear sem versões punha o Lighthouse a medir o caso errado. A falha
        sobe, o estado é `FALHA` e o que já estava escrito (originais e
        versões) apaga-se.
        """
        import tests.semear_dados_falsos as modulo
        from app.services import imagens

        chamadas: list[int] = []
        original = imagens.gerar_versoes

        def falha_na_segunda(webp: bytes) -> dict[int, bytes]:
            chamadas.append(1)
            if len(chamadas) == 2:
                raise imagens.ImagemInvalida("falha forçada nas versões")
            return original(webp)

        monkeypatch.setattr(imagens, "gerar_versoes", falha_na_segunda)
        estado = modulo.main([])
        saida = capsys.readouterr()

        assert len(chamadas) == 2
        assert estado == FALHA
        assert "falha forçada nas versões" in saida.err
        assert list(destino.iterdir()) == []

    def test_os_codigos_sao_todos_diferentes(self) -> None:
        assert len({0, FALHA, 2, RECUSA_AMBIENTE, RECUSA_BD}) == 5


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
        fotos = [f for f in ficheiros if FICHEIRO_DE_FOTO.match(f.name)]
        cartazes = [f for f in ficheiros if FICHEIRO_DE_CARTAZ.match(f.name)]
        assert len(fotos) == 7
        assert len(cartazes) == 1
        # 7 fotos + 1 cartaz, cada um com as três versões da F3-12.
        assert len(ficheiros) == 8 * 4, [f.name for f in ficheiros]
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
        """Nada é escrito à mão: cada original é o resultado exato do `recodificar`."""
        from app.services import imagens

        saidas: list[bytes] = []
        original = imagens.recodificar

        def espiao(origem: bytes, **opcoes: int) -> bytes:
            resultado = original(origem, **opcoes)
            saidas.append(resultado)
            return resultado

        monkeypatch.setattr(imagens, "recodificar", espiao)
        assert _semear(capsys) == 0

        escritos = sorted(p.read_bytes() for p in _originais(destino))
        assert escritos == sorted(saidas)

    def test_cada_imagem_tem_as_tres_versoes(
        self, destino: Path, capsys: pytest.CaptureFixture[str]
    ) -> None:
        """F3-12: o Lighthouse mede o `srcset`, por isso as versões têm de existir.

        E têm de ser as do `gerar_versoes` sobre o original, não outra coisa.
        """
        from app.services import imagens

        assert _semear(capsys) == 0

        originais = _originais(destino)
        assert len(originais) == 8
        esperados = {p.name for p in originais}
        for caminho in originais:
            nomes = imagens.nomes_das_versoes(caminho.name)
            assert len(nomes) == 3, caminho.name
            gerados = imagens.gerar_versoes(caminho.read_bytes())
            for largura, nome in nomes.items():
                versao = destino / nome
                assert versao.is_file(), f"falta {nome}"
                assert versao.read_bytes() == gerados[largura], nome
                esperados.add(nome)
        assert {p.name for p in destino.iterdir()} == esperados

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
