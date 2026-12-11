"""Cria as versões pequenas (480, 640 e 960 px) das imagens que já existem.

Corre-se assim, com as pastas a virem das definições (`MEDIA_DIR` e
`DATA_DIR`):

    AMBIENTE=producao python scripts/gerar_versoes.py

Corre-se uma vez, depois do deploy da F3-12: as fotos e os cartazes novos
já ganham as versões ao serem guardados, mas os que existiam antes não.
Pode repetir-se sem estragar nada: só cria o que falta, e nunca reescreve
uma versão que já lá está.

Percorre o `MEDIA_DIR` e também o `pendentes_dir`: o `aprovar` só move as
versões que encontra (`versoes.mover_versoes`), nunca as gera, e uma foto
que estava por moderar no deploy ficava sem versões para sempre. As versões
de uma pendente ficam ao lado dela, em `pendentes/`, privadas como ela
(S-03). Um `pendentes_dir` que não existe é "nada para fazer": a pasta só
é criada no primeiro envio de uma foto.

Só olha para `<hex>.webp` e `cartaz-<hex>.webp` (`PADRAO_NOME_COM_VERSOES`,
com `fullmatch`). Qualquer outro nome, incluindo as próprias versões e os
`.tmp-*`, fica como está e não é contado. Ligações simbólicas e
diretorias com esses nomes não são seguidas: contam como falha.

Corrida com a app (ADR 0030). Se o original desaparecer enquanto o script
trata dele (um `eliminar_aprovada`, ou um `aprovar` que falha e devolve o
original a `pendentes/`), o script não deixa versões órfãs: depois de as
escrever, volta a fazer `lstat` ao original e, se já lá não está, apaga as
que acabou de escrever. Um original que desapareceu (antes de ser lido ou
depois) não é falha: conta em "desapareceram". Fica uma janela pequena
entre essa verificação e o fim, por isso corre-se fora das horas em que o
dono modera.

Estado de saída:

- `0`: tudo em dia;
- `1`: houve falhas (o nome vai para o `stderr`; as outras imagens são
  tratadas na mesma). "falharam", no resumo, conta versões e não imagens:
  um original que não se lê soma as versões que lhe faltavam;
- `2`: não consegui ler o `MEDIA_DIR`, ou o `pendentes_dir` existe e não
  o consegui ler;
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
    desapareceram: int = 0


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
        original = _ler_original(pasta, nome)
    except FileNotFoundError:
        # Listado, mas eliminado ou movido pela app antes de ser lido.
        contagem.desapareceram += 1
        return
    except OSError as erro:
        _falhar_original(contagem, nome, len(em_falta), erro)
        return
    try:
        versoes = gerar_versoes(original)
    except Exception as erro:  # noqa: BLE001 - qualquer falha é contada, não interrompe
        _falhar_original(contagem, nome, len(em_falta), erro)
        return

    escritas: list[str] = []
    for largura, nome_da_versao in em_falta.items():
        try:
            _escrever_atomico(pasta, nome_da_versao, versoes[largura])
            escritas.append(nome_da_versao)
        except OSError as erro:
            _falhar(contagem, f"{nome_da_versao}: não consegui escrever ({erro}).")

    try:
        os.lstat(pasta / nome)
    except FileNotFoundError:
        # A app levou o original enquanto escrevíamos: as versões ficavam órfãs.
        contagem.desapareceram += 1
        for nome_da_versao in escritas:
            try:
                (pasta / nome_da_versao).unlink(missing_ok=True)
            except OSError as erro:
                _falhar(
                    contagem,
                    f"{nome_da_versao}: o original desapareceu e não consegui "
                    f"apagar a versão ({erro}).",
                )
        return
    except OSError as erro:
        # Não sei se o original ainda lá está: as versões ficam, mas conta.
        _falhar(contagem, f"{nome}: não consegui voltar a verificar ({erro}).")
    contagem.criadas += len(escritas)


def _falhar_original(
    contagem: Contagem, nome: str, em_falta: int, erro: Exception
) -> None:
    contagem.falharam += em_falta
    print(
        f"{nome}: não consegui gerar as versões ({type(erro).__name__}: {erro}).",
        file=sys.stderr,
    )


def _listar(pasta: Path) -> list[str]:
    return sorted(
        entrada.name
        for entrada in os.scandir(pasta)
        if PADRAO_NOME_COM_VERSOES.fullmatch(entrada.name)
    )


def construir_analisador() -> argparse.ArgumentParser:
    return AnalisadorEmPortugues(
        prog="gerar_versoes.py",
        description=(
            "Cria as versões pequenas (480, 640 e 960 px) das fotos e dos "
            "cartazes que já existem em MEDIA_DIR e das fotos por moderar em "
            "DATA_DIR/pendentes. Pode repetir-se."
        ),
        epilog=(
            "As pastas vêm da configuração e a variável AMBIENTE é obrigatória. "
            "Exemplo:\n  AMBIENTE=producao python scripts/gerar_versoes.py"
        ),
    )


def principal(argv: list[str] | None = None) -> int:
    construir_analisador().parse_args(argv)
    try:
        definicoes = obter_definicoes()
    except ValidationError as erro:
        print(
            "Recusei correr: a configuração não carrega. "
            + descrever_erro_de_configuracao(erro),
            file=sys.stderr,
        )
        return 3

    # As duas pastas são lidas antes de se escrever o que quer que seja: um
    # estado 2 nunca deixa metade do trabalho feito.
    trabalho: list[tuple[Path, list[str]]] = []
    for pasta, obrigatoria in (
        (definicoes.media_dir, True),
        (definicoes.pendentes_dir, False),
    ):
        try:
            trabalho.append((pasta, _listar(pasta)))
        except FileNotFoundError as erro:
            if obrigatoria:
                return _nao_consegui_ler(pasta, erro)
            # `pendentes/` só é criada no primeiro envio: nada para fazer.
        except OSError as erro:
            return _nao_consegui_ler(pasta, erro)

    contagem = Contagem()
    for pasta, nomes in trabalho:
        for nome in nomes:
            _tratar_imagem(pasta, nome, contagem)

    print(
        f"{contagem.criadas} criadas, {contagem.existiam} já existiam, "
        f"{contagem.falharam} falharam, {contagem.desapareceram} desapareceram."
    )
    return 1 if contagem.falharam else 0


def _nao_consegui_ler(pasta: Path, erro: OSError) -> int:
    print(
        f"Não consegui ler a pasta das imagens {pasta} ({erro}). "
        "Confirma o MEDIA_DIR, o DATA_DIR e o AMBIENTE.",
        file=sys.stderr,
    )
    return 2


if __name__ == "__main__":
    raise SystemExit(principal())
