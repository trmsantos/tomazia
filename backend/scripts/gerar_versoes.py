"""Cria as versões pequenas (480, 640 e 960 px) das imagens que já existem.

Corre-se assim, com a pasta das imagens a vir do `MEDIA_DIR`:

    AMBIENTE=producao python scripts/gerar_versoes.py

Corre-se uma vez, depois do deploy da F3-12: as fotos e os cartazes novos
já ganham as versões ao serem guardados, mas os que existiam antes não.
Pode repetir-se sem estragar nada: só cria o que falta, e nunca reescreve
uma versão que já lá está.

Só olha para `<hex>.webp` e `cartaz-<hex>.webp` (`PADRAO_NOME_COM_VERSOES`,
com `fullmatch`). Qualquer outro nome, incluindo as próprias versões e os
`.tmp-*`, fica como está e não é contado. Ligações simbólicas e
diretorias com esses nomes não são seguidas: contam como falha.

Estado de saída:

- `0`: tudo em dia;
- `1`: algumas imagens falharam (o nome vai para o `stderr`; as outras
  são tratadas na mesma);
- `2`: não consegui ler o `MEDIA_DIR`;
- `3`: recusou correr, porque falta o `AMBIENTE` ou a configuração não
  carrega.

"Não encontrei nada para fazer" e "não consegui procurar" nunca dão o
mesmo estado (regra 10 do `CLAUDE.md`). Por isso não usa
`versoes.escrever_versoes`, que engole os erros: aqui cada um é contado.
A escrita é atómica (`.tmp-<uuid>` na mesma pasta e `os.replace`), para
uma corrida interrompida nunca deixar uma versão truncada com o nome certo.
"""

from __future__ import annotations

import argparse
import os
import stat
import sys
import uuid
from dataclasses import dataclass
from pathlib import Path

# O `sys.path` antes de qualquer coisa que toque no pacote `app`: corrido
# como `python scripts/gerar_versoes.py`, o `sys.path[0]` é a pasta
# `scripts/` (mesma razão que em `scripts/backup.py`).
RAIZ_INSTALACAO = Path(__file__).resolve().parent.parent
if str(RAIZ_INSTALACAO) not in sys.path:
    sys.path.insert(0, str(RAIZ_INSTALACAO))

from pydantic import ValidationError  # noqa: E402

from app.config import obter_definicoes  # noqa: E402
from app.linha_de_comandos import (  # noqa: E402
    AnalisadorEmPortugues,
    descrever_erro_de_configuracao,
)
from app.services.imagens import (  # noqa: E402
    PADRAO_NOME_COM_VERSOES,
    gerar_versoes,
    nomes_das_versoes,
)


@dataclass
class Contagem:
    criadas: int = 0
    existiam: int = 0
    falharam: int = 0


def _falhar(contagem: Contagem, mensagem: str) -> None:
    contagem.falharam += 1
    print(mensagem, file=sys.stderr)


def _e_ficheiro_regular(pasta: Path, nome: str) -> bool:
    return stat.S_ISREG(os.lstat(pasta / nome).st_mode)


def _ler_original(pasta: Path, nome: str) -> bytes:
    """Lê o original sem seguir ligações simbólicas (nem entre o `lstat` e o `open`)."""
    descritor = os.open(pasta / nome, os.O_RDONLY | os.O_NOFOLLOW)
    with os.fdopen(descritor, "rb") as ficheiro:
        return ficheiro.read()


def _escrever_atomico(pasta: Path, nome: str, dados: bytes) -> None:
    temporario = pasta / f".tmp-{uuid.uuid4().hex}"
    try:
        with open(temporario, "xb") as ficheiro:
            ficheiro.write(dados)
        os.replace(temporario, pasta / nome)
    except BaseException:
        temporario.unlink(missing_ok=True)
        raise


def _tratar_imagem(pasta: Path, nome: str, contagem: Contagem) -> None:
    em_falta: dict[int, str] = {}
    for largura, nome_da_versao in nomes_das_versoes(nome).items():
        try:
            regular = _e_ficheiro_regular(pasta, nome_da_versao)
        except FileNotFoundError:
            em_falta[largura] = nome_da_versao
            continue
        except OSError as erro:
            _falhar(contagem, f"{nome_da_versao}: não consegui verificar ({erro}).")
            continue
        if regular:
            contagem.existiam += 1
        else:
            _falhar(
                contagem,
                f"{nome_da_versao}: existe mas não é um ficheiro normal. Não lhe toco.",
            )
    if not em_falta:
        return

    try:
        if not _e_ficheiro_regular(pasta, nome):
            raise OSError("não é um ficheiro normal (ligação simbólica?)")
        versoes = gerar_versoes(_ler_original(pasta, nome))
    except Exception as erro:  # noqa: BLE001 - qualquer falha é contada, não interrompe
        contagem.falharam += len(em_falta)
        print(
            f"{nome}: não consegui gerar as versões ({type(erro).__name__}: {erro}).",
            file=sys.stderr,
        )
        return

    for largura, nome_da_versao in em_falta.items():
        try:
            _escrever_atomico(pasta, nome_da_versao, versoes[largura])
            contagem.criadas += 1
        except OSError as erro:
            _falhar(contagem, f"{nome_da_versao}: não consegui escrever ({erro}).")


def construir_analisador() -> argparse.ArgumentParser:
    return AnalisadorEmPortugues(
        prog="gerar_versoes.py",
        description=(
            "Cria as versões pequenas (480, 640 e 960 px) das fotos e dos "
            "cartazes que já existem em MEDIA_DIR. Pode repetir-se."
        ),
        epilog=(
            "A pasta vem da configuração e a variável AMBIENTE é obrigatória. "
            "Exemplo:\n  AMBIENTE=producao python scripts/gerar_versoes.py"
        ),
    )


def principal(argv: list[str] | None = None) -> int:
    construir_analisador().parse_args(argv)
    try:
        pasta = obter_definicoes().media_dir
    except ValidationError as erro:
        print(
            "Recusei correr: a configuração não carrega. "
            + descrever_erro_de_configuracao(erro),
            file=sys.stderr,
        )
        return 3

    try:
        entradas = sorted(
            entrada.name
            for entrada in os.scandir(pasta)
            if PADRAO_NOME_COM_VERSOES.fullmatch(entrada.name)
        )
    except OSError as erro:
        print(
            f"Não consegui ler a pasta das imagens {pasta} ({erro}). "
            "Confirma o MEDIA_DIR e o AMBIENTE.",
            file=sys.stderr,
        )
        return 2

    contagem = Contagem()
    for nome in entradas:
        _tratar_imagem(pasta, nome, contagem)

    print(
        f"{contagem.criadas} criadas, {contagem.existiam} já existiam, "
        f"{contagem.falharam} falharam."
    )
    return 1 if contagem.falharam else 0


if __name__ == "__main__":
    raise SystemExit(principal())
