"""Semeia dados falsos numa base de dados de desenvolvimento (F3-07, Task 5).

Existe para o Lighthouse do CI medir a página inicial **real**, com menu,
eventos e galeria, em vez de uma página vazia. Vive em `tests/` de propósito:
o S-12 garante que `tests/` nunca entra no pacote de deploy, por isso o
script nunca chega ao servidor.

    AMBIENTE=desenvolvimento uv run python -m tests.semear_dados_falsos

Recusa, com estado diferente de zero e uma mensagem:

- qualquer `AMBIENTE` que não seja `desenvolvimento`, estado 3 (verificado
  **antes** de carregar a configuração, para a recusa não depender de segredos
  de produção bem formados, e outra vez sobre as definições carregadas);
- uma base de dados que já tem categorias, produtos, eventos, fotos ou
  definições, estado 4. Não é idempotente por acaso: diz que a base de dados
  não está vazia e não escreve nada;
- uma base de dados por migrar (sem as tabelas), estado 4.

Estados: 0 semeou; 1 falha (exceção, com traceback); 2 argumentos errados
(`argparse`); 3 e 4 recusas.

As tabelas são as da migração (`alembic upgrade head` corre antes); nada de
`create_all`. Os nomes das categorias e dos produtos vêm de
`tests/apoio_legado.py`, que já os usa nos testes do importador. Os valores de
contacto vêm de `tests/apoio_publico.py` (`912345678`, `exemplo.test`).

As imagens nascem de ruído suavizado, gerado com Pillow e passado pelo
`recodificar` (ADR 0028), por isso são WebP sem EXIF e pesam como fotos a
sério (~180 KB). As fotos têm o nome `<uuid4 hex>.webp`, e o cartaz do evento
`cartaz-<uuid4 hex>.webp`, o padrão que `app.services.cartazes` aceita. Cada
imagem leva ao lado as três versões pequenas da F3-12 (`<nome>-480.webp`,
`-640`, `-960`), como as que a app grava.
Os eventos são sempre relativos a "agora", porque o job corre em qualquer dia.
"""

from __future__ import annotations

import io
import json
import os
import random
import sys
import traceback
import uuid
from collections.abc import Sequence
from datetime import UTC, datetime, timedelta
from pathlib import Path

from PIL import Image
from sqlalchemy import func, inspect, select
from sqlalchemy.orm import Session

from app.linha_de_comandos import AnalisadorEmPortugues
from tests.apoio_legado import CATEGORIAS_ESPERADAS, PRODUTOS_ESPERADOS
from tests.apoio_publico import DEFINICOES_FALSAS

NUMERO_DE_FOTOS = 7
LADO_DAS_FOTOS = (1200, 800)
LADO_DO_CARTAZ = (900, 1200)

#: Fechado à segunda, aberto à noite de terça a sábado, à tarde ao domingo.
HORARIO_FALSO = [
    {"dia": "segunda", "periodos": []},
    *(
        {"dia": dia, "periodos": [{"abre": "18:00", "fecha": "02:00"}]}
        for dia in ("terca", "quarta", "quinta", "sexta", "sabado")
    ),
    {"dia": "domingo", "periodos": [{"abre": "15:00", "fecha": "23:00"}]},
]

#: Dias à frente de "agora" e título (claramente falso) de cada evento.
EVENTOS_FALSOS = (
    (3, "Noite de música de exemplo", "Música ao vivo de exemplo."),
    (7, "Karaoke de exemplo", None),
    (14, "Quiz de exemplo", "Perguntas de exemplo, prémios de exemplo."),
    (21, "Festa de exemplo", None),
)


#: Estados de saída reservados (regra 10): uma recusa nunca pode dar o mesmo
#: estado que uma falha. O 2 é do `argparse`; o 1 é de qualquer exceção.
FALHA = 1
RECUSA_AMBIENTE = 3
RECUSA_BD = 4


class Recusa(Exception):
    """Uma razão para não semear; a mensagem é o que se mostra."""


def _imagem_de_ruido(largura: int, altura: int, semente: int) -> bytes:
    """PNG de ruído suavizado: não comprime a quase nada, como uma foto."""
    gerador = random.Random(semente)
    lado = 8
    pequena = Image.frombytes(
        "RGB",
        (largura // lado, altura // lado),
        gerador.randbytes((largura // lado) * (altura // lado) * 3),
    )
    grande = pequena.resize((largura, altura), Image.Resampling.BICUBIC)
    buffer = io.BytesIO()
    grande.save(buffer, format="PNG")
    return buffer.getvalue()


def _exigir_destino_vazio(sessao: Session) -> None:
    from app.models.definicoes import Definicao
    from app.models.ementa import Categoria, Produto
    from app.models.eventos import Evento
    from app.models.fotos import Foto

    tabelas = {
        "categorias": Categoria,
        "produtos": Produto,
        "eventos": Evento,
        "fotos": Foto,
        "definicoes": Definicao,
    }
    existentes = set(inspect(sessao.get_bind()).get_table_names())
    em_falta = sorted(set(tabelas) - existentes)
    if em_falta:
        raise Recusa(
            f"A base de dados não tem as tabelas {', '.join(em_falta)}: "
            "corre `alembic upgrade head` primeiro."
        )
    cheias = []
    for nome, modelo in tabelas.items():
        linhas = sessao.scalar(select(func.count()).select_from(modelo))
        if linhas:
            cheias.append(f"{nome}: {linhas}")
    if cheias:
        raise Recusa(
            f"A base de dados não está vazia ({', '.join(cheias)}). "
            "Este script só semeia uma base de dados acabada de migrar."
        )


def _semear_ementa(sessao: Session) -> None:
    from app.models.ementa import Categoria, Produto

    por_nome: dict[str, Categoria] = {}
    for categoria in CATEGORIAS_ESPERADAS:
        linha = Categoria(
            nome=categoria.nome, slug=categoria.slug, ordem=categoria.ordem
        )
        sessao.add(linha)
        por_nome[categoria.nome] = linha
    sessao.flush()
    for ordem, produto in enumerate(PRODUTOS_ESPERADOS):
        sessao.add(
            Produto(
                categoria_id=por_nome[produto.categoria].id,
                nome=produto.nome,
                preco_cent=produto.preco_cent,
                disponivel=True,
                ordem=ordem,
            )
        )


def _semear_definicoes(sessao: Session) -> None:
    from app.models.definicoes import Definicao

    valores = {**DEFINICOES_FALSAS, "horario": json.dumps(HORARIO_FALSO)}
    for chave, valor in valores.items():
        sessao.add(Definicao(chave=chave, valor=valor))


def _escrever_imagem(
    media: Path,
    escritos: list[Path],
    prefixo: str,
    tamanho: tuple[int, int],
    semente: int,
    **opcoes: int,
) -> str:
    """Escreve o original e as três versões (F3-12) e junta-os a `escritos`.

    Não usa `app.services.versoes.escrever_versoes`, que regista e engole as
    falhas: um seeder que semeasse sem versões em silêncio punha o
    Lighthouse a medir o caso errado. Aqui uma falha sobe e o estado de
    saída é `FALHA`.
    """
    # Pelo módulo e não por `from ... import`: assim há um só `recodificar`.
    from app.services import imagens

    bruto = _imagem_de_ruido(*tamanho, semente)
    nome = f"{prefixo}{uuid.uuid4().hex}.webp"
    webp = imagens.recodificar(bruto, **opcoes)
    escritos.append(media / nome)
    (media / nome).write_bytes(webp)
    versoes = imagens.gerar_versoes(webp)
    for largura, nome_da_versao in imagens.nomes_das_versoes(nome).items():
        escritos.append(media / nome_da_versao)
        (media / nome_da_versao).write_bytes(versoes[largura])
    return nome


def semear(sessao: Session, media: Path, agora: datetime) -> list[Path]:
    """Semeia tudo e devolve os ficheiros escritos (para limpar se algo falhar)."""
    from app.models.eventos import Evento
    from app.models.fotos import EstadoFoto, Foto
    from app.services.cartazes import LADO_MAIOR_DO_CARTAZ

    media.mkdir(parents=True, exist_ok=True)
    escritos: list[Path] = []
    try:
        _semear_ementa(sessao)
        _semear_definicoes(sessao)

        cartaz = _escrever_imagem(
            media,
            escritos,
            "cartaz-",
            LADO_DO_CARTAZ,
            100,
            lado_maior=LADO_MAIOR_DO_CARTAZ,
        )
        for posicao, (dias, titulo, descricao) in enumerate(EVENTOS_FALSOS):
            sessao.add(
                Evento(
                    titulo=titulo,
                    inicio=(agora + timedelta(days=dias)).replace(
                        hour=21, minute=0, second=0, microsecond=0
                    ),
                    descricao=descricao,
                    imagem=cartaz if posicao == 0 else None,
                    publicado=True,
                )
            )

        for numero in range(NUMERO_DE_FOTOS):
            nome = _escrever_imagem(media, escritos, "", LADO_DAS_FOTOS, numero)
            sessao.add(
                Foto(
                    ficheiro=nome,
                    estado=EstadoFoto.APROVADA,
                    descricao=f"Foto de exemplo {numero + 1}",
                    ip_hash=f"hash-falso-de-ip-{numero:016d}",
                    criada_em=agora - timedelta(hours=numero + 1),
                    moderada_em=agora - timedelta(hours=numero),
                )
            )
        sessao.commit()
    except BaseException:
        sessao.rollback()
        for ficheiro in escritos:
            ficheiro.unlink(missing_ok=True)
        raise
    return escritos


def main(argv: Sequence[str] | None = None) -> int:
    AnalisadorEmPortugues(
        prog="python -m tests.semear_dados_falsos",
        description=(__doc__ or "").split("\n\n")[0],
    ).parse_args(argv)

    ambiente = os.environ.get("AMBIENTE")
    if ambiente != "desenvolvimento":
        print(
            "Recusado: este script só corre com AMBIENTE=desenvolvimento "
            f"(AMBIENTE={ambiente!r}).",
            file=sys.stderr,
        )
        return RECUSA_AMBIENTE

    try:
        from app.config import obter_definicoes
        from app.db import obter_engine

        definicoes = obter_definicoes()
        if definicoes.ambiente != "desenvolvimento":
            print(
                "Recusado: a configuração carregada diz "
                f"AMBIENTE={definicoes.ambiente!r}; este script só corre com "
                "AMBIENTE=desenvolvimento.",
                file=sys.stderr,
            )
            return RECUSA_AMBIENTE
        with Session(obter_engine()) as sessao:
            _exigir_destino_vazio(sessao)
            semear(sessao, definicoes.media_dir, datetime.now(UTC))
    except Recusa as recusa:
        print(f"Recusado: {recusa}", file=sys.stderr)
        return RECUSA_BD
    except Exception:
        print("Falhou ao semear:", file=sys.stderr)
        traceback.print_exc()
        return FALHA
    print(
        f"Dados falsos semeados: {len(CATEGORIAS_ESPERADAS)} categorias, "
        f"{len(PRODUTOS_ESPERADOS)} produtos, {len(EVENTOS_FALSOS)} eventos, "
        f"{NUMERO_DE_FOTOS} fotos em {definicoes.media_dir}."
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
