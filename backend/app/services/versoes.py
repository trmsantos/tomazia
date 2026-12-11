"""As versões pequenas de uma imagem em disco: escrever, mover e apagar (F3-12, ADR 0030).

As versões (`<nome sem .webp>-<largura>.webp`, ver
`app.services.imagens.nomes_das_versoes`) vivem ao lado do original, na
mesma pasta. São um extra: uma versão que falta faz o frontend usar o
original, nunca faz a imagem desaparecer. Por isso escrever e mover
**não levantam por `ImagemInvalida` nem por `OSError`** — uma falha dessas
fica no registo e o caso de uso continua.
Apagar é diferente: uma versão que não se apagou pode ficar pública depois
de o original sair, e quem chama tem de decidir (regra 10).

`imagens` importa-se como módulo, não `from ... import gerar_versoes`: é o
que deixa os testes substituir `imagens.gerar_versoes`.
"""

from __future__ import annotations

import contextlib
import logging
import os
import uuid
from typing import TYPE_CHECKING

from app.services import imagens

if TYPE_CHECKING:
    from pathlib import Path

registo = logging.getLogger(__name__)


def escrever_versoes(pasta: Path, nome: str, webp: bytes) -> None:
    """Grava as versões de `nome` em `pasta`, cada uma de forma atómica.

    Como em `app.services.fotos._escrever_em_pendentes`: um temporário
    `.tmp-<uuid>` na mesma pasta e `os.replace` para o nome final. Não
    levanta por `ImagemInvalida` nem por `OSError`: vão para o registo, e as
    versões já escritas são apagadas, para não ficar um conjunto a meio.
    """
    nomes = imagens.nomes_das_versoes(nome)
    if not nomes:
        return
    try:
        versoes = imagens.gerar_versoes(webp)
    except imagens.ImagemInvalida as erro:
        registo.error("não consegui gerar as versões de %s: %s", nome, erro)
        return

    try:
        for largura, nome_da_versao in nomes.items():
            temporario = pasta / f".tmp-{uuid.uuid4().hex}"
            try:
                temporario.write_bytes(versoes[largura])
                os.replace(temporario, pasta / nome_da_versao)
            except OSError:
                # O erro que sai é o da escrita, não o de limpar o temporário.
                with contextlib.suppress(OSError):
                    temporario.unlink(missing_ok=True)
                raise
    except OSError as erro:
        registo.error("não consegui gravar as versões de %s: %s", nome, erro)
        for erro_ao_apagar in apagar_versoes(pasta, nome):
            registo.error("ficou uma versão a meio de %s: %s", nome, erro_ao_apagar)


def mover_versoes(origem: Path, destino: Path, nome: str) -> None:
    """`os.replace` de cada versão de `nome`, de `origem` para `destino`.

    Nunca levanta. `FileNotFoundError` é silêncio — uma foto sem versões
    (semeada, importada, ou cujas versões falharam no envio) não é um
    erro. Qualquer outro `OSError` vai para o registo: a versão fica onde
    estava e o frontend usa o original.
    """
    for nome_da_versao in imagens.nomes_das_versoes(nome).values():
        try:
            os.replace(origem / nome_da_versao, destino / nome_da_versao)
        except FileNotFoundError:
            pass
        except OSError as erro:
            registo.error("não consegui mover a versão %s: %s", nome_da_versao, erro)


def apagar_versoes(pasta: Path, nome: str) -> list[OSError]:
    """`unlink` de cada versão de `nome` em `pasta`; devolve os erros.

    `FileNotFoundError` não é erro (já não estava lá). Qualquer outro
    `OSError` é devolvido, não levantado nem engolido: quem chama decide
    se isso trava a operação (eliminar uma aprovada) ou só fica no
    registo (rejeitar). Tenta sempre as três, mesmo depois de uma falhar.
    """
    erros: list[OSError] = []
    for nome_da_versao in imagens.nomes_das_versoes(nome).values():
        try:
            (pasta / nome_da_versao).unlink()
        except FileNotFoundError:
            pass
        except OSError as erro:
            erros.append(erro)
    return erros
