"""Apoio dos testes do cartaz do evento (F4-07, ADR 0028).

Não é um ficheiro de testes (não começa por `test_`). Funções simples, como
as de `tests/apoio_fotos.py`: nada aqui é uma fixture, por isso nenhum
`conftest.py` regista nada vindo daqui.

**Nada aqui importa `app.services.cartazes` nem `app.envio` ao nível do
módulo.** Enquanto a Task 4/5 não aterrar, esses módulos não existem; um
import aqui partia a recolha de todos os ficheiros que usam este apoio, e os
testes ficavam vermelhos por erro de importação em vez de pela razão certa.

Os valores do contrato estão escritos aqui **à letra**, tirados do ADR 0028 e
de `docs/ecras/F4-07.md` (11.7). Os testes que comparam estes valores com as
constantes da app (`test_cartaz.py::TestConstantes`) são o que impede os dois
lados de divergirem.
"""

from __future__ import annotations

import contextlib
import os
import re
import sqlite3
from collections.abc import Callable, Iterator
from pathlib import Path
from typing import TYPE_CHECKING, Any

from sqlalchemy import Engine, event, text

from tests import apoio_fotos
from tests.apoio_gestao import CABECALHO_MUTACAO

if TYPE_CHECKING:  # pragma: no cover - só para anotações
    import httpx
    import pytest
    from fastapi.testclient import TestClient

#: ADR 0028: `cartaz-<uuid4 hex>.webp`.
PADRAO_NOME_DO_CARTAZ = re.compile(r"^cartaz-[0-9a-f]{32}\.webp$")

#: ADR 0028, Tomás 2026-12-02.
LADO_MAIOR_DO_CARTAZ = 1600

#: Os números das fotos (plano, «Restrições globais»): 8 MiB no ficheiro,
#: 8 MiB + 64 KiB no corpo, igual ao `LimitRequestBody` do `htaccess.exemplo`.
LIMITE_DE_BYTES_DA_IMAGEM = 8 * 1024 * 1024
LIMITE_CONTENT_LENGTH_DA_IMAGEM = 8_454_144
LIMITE_DO_CORPO_DE_GESTAO = 64 * 1024

CAMPO_FICHEIRO = "ficheiro"

#: `docs/ecras/F4-07.md`, 11.7 (validados pelo dominio-bar).
MENSAGEM_CARTAZ_INVALIDO = "Não consegui usar esta imagem. Escolhe outra."
MENSAGEM_CARTAZ_DEMASIADO_GRANDE = (
    "Esta imagem é demasiado grande para o site. Escolhe outra."
)
MENSAGEM_CARTAZ_MUDOU = (
    "O cartaz deste evento mudou entretanto. Vê qual ficou e tenta outra vez."
)
MENSAGEM_CARTAZ_NAO_GUARDADO = (
    "Não consegui guardar o cartaz. Tenta outra vez daqui a pouco."
)
#: O `413` da rota do cartaz tem mensagem própria (não a das fotos).
MENSAGEM_CARTAZ_FICHEIRO_GRANDE_DEMAIS = (
    "O ficheiro é demasiado grande. O limite é de 8 MB. Escolhe outro."
)

#: Os bytes de um ficheiro que os testes põem no disco à mão (nome importado,
#: foto da galeria, cartaz antigo). Nunca uma imagem a sério: só se verifica
#: que fica, ou que desaparece.
BYTES_FALSOS = b"bytes-falsos-de-um-cartaz-de-exemplo"


def url_do_cartaz(id_evento: int | str) -> str:
    return f"/gestao/eventos/{id_evento}/cartaz"


def png_do_cartaz(
    largura: int = 300, altura: int = 200, cor: tuple[int, int, int] = (30, 60, 90)
) -> bytes:
    """Um PNG genuíno, pequeno por omissão (os testes de dimensão pedem 3000×2000)."""
    return apoio_fotos.png_valido(largura, altura, cor)


def enviar_cartaz(
    cliente: TestClient,
    id_evento: int | str,
    conteudo: bytes,
    *,
    nome_ficheiro: str = "cartaz.png",
    tipo_mime: str = "image/png",
    cabecalhos: dict[str, str] | None = None,
) -> httpx.Response:
    """`PUT /gestao/eventos/{id}/cartaz` com o campo `ficheiro`, e o `X-Tomazia`."""
    return cliente.put(
        url_do_cartaz(id_evento),
        files={CAMPO_FICHEIRO: (nome_ficheiro, conteudo, tipo_mime)},
        headers=CABECALHO_MUTACAO if cabecalhos is None else cabecalhos,
    )


def retirar_cartaz(cliente: TestClient, id_evento: int | str) -> httpx.Response:
    return cliente.delete(url_do_cartaz(id_evento), headers=CABECALHO_MUTACAO)


def pasta_media() -> Path:
    from app.config import obter_definicoes

    return Path(obter_definicoes().media_dir)


def listar_media() -> list[str]:
    """Todos os nomes em `MEDIA_DIR`, escondidos (`.tmp-*`) incluídos, por ordem.

    Regra 10: a pasta não existir é um estado legítimo (nada escrito ainda) e
    dá `[]`; qualquer outro `OSError` (não consegui ler) sobe, nunca vira `[]`.
    """
    try:
        return sorted(caminho.name for caminho in pasta_media().iterdir())
    except FileNotFoundError:
        return []


def cartazes_em_media() -> list[str]:
    return [nome for nome in listar_media() if PADRAO_NOME_DO_CARTAZ.match(nome)]


def temporarios_em_media() -> list[str]:
    return [nome for nome in listar_media() if nome.startswith(".tmp-")]


def semear_ficheiro_em_media(nome: str, conteudo: bytes = BYTES_FALSOS) -> Path:
    pasta = pasta_media()
    pasta.mkdir(parents=True, exist_ok=True)
    caminho = pasta / nome
    caminho.write_bytes(conteudo)
    return caminho


def nome_de_cartaz_falso(numero: int) -> str:
    """Um nome que bate com o padrão, mas que não foi a app que o criou."""
    return f"cartaz-{numero:032x}.webp"


def imagem_na_bd(motor: Engine, id_evento: int) -> str | None:
    """`eventos.imagem`, lida por uma ligação nova.

    Rebenta se o evento não existir: "a coluna é NULL" e "não há linha" nunca
    podem dar o mesmo `None` (regra 10).
    """
    with motor.connect() as ligacao:
        linhas = ligacao.execute(
            text("SELECT imagem FROM eventos WHERE id = :id"), {"id": id_evento}
        ).all()
    assert len(linhas) == 1, f"o evento {id_evento} não existe na BD: {linhas}"
    valor: str | None = linhas[0][0]
    return valor


def definir_imagem(motor: Engine, id_evento: int, nome: str | None) -> None:
    """Põe `nome` na coluna por SQL, como o importador ou um engano o poriam."""
    with motor.begin() as ligacao:
        resultado = ligacao.execute(
            text("UPDATE eventos SET imagem = :nome WHERE id = :id"),
            {"nome": nome, "id": id_evento},
        )
    assert resultado.rowcount == 1, f"o evento {id_evento} não existe"


def e_webp(conteudo: bytes) -> bool:
    return conteudo[:4] == b"RIFF" and conteudo[8:12] == b"WEBP"


def caminho_da_bd(motor: Engine) -> str:
    caminho = motor.url.database
    assert caminho, f"o motor não aponta para um ficheiro: {motor.url}"
    return caminho


def executar_sql_a_parte(motor: Engine, instrucao: str, **parametros: Any) -> int:
    """Corre uma escrita numa ligação `sqlite3` própria, aberta e fechada aqui.

    Para simular "outro pedido" a meio do pedido da app: corre na thread
    do servidor do `TestClient`, por isso não pode reutilizar uma ligação
    criada na thread do teste.
    """
    ligacao = sqlite3.connect(caminho_da_bd(motor), timeout=5)
    try:
        cursor = ligacao.execute(instrucao, parametros)
        ligacao.commit()
        return cursor.rowcount
    finally:
        ligacao.close()


def substituir_os_replace(
    monkeypatch: pytest.MonkeyPatch,
    depois: Callable[[], None] | None = None,
    *,
    falha: BaseException | None = None,
) -> list[tuple[str, str]]:
    """Espia o `os.replace` (o `Path.replace` também passa por ele).

    Com `falha`, levanta-a em vez de mover. Com `depois`, move e corre
    `depois()` logo a seguir (a "corrida": outro pedido escreve entre o
    ficheiro novo no disco e o `UPDATE` deste). Devolve a lista das chamadas,
    para o teste provar que o gancho correu mesmo (regra 10).
    """
    original = os.replace
    chamadas: list[tuple[str, str]] = []

    def espiao(origem: Any, destino: Any, *args: Any, **kwargs: Any) -> None:
        chamadas.append((str(origem), str(destino)))
        if falha is not None:
            raise falha
        original(origem, destino, *args, **kwargs)
        if depois is not None:
            depois()

    monkeypatch.setattr(os, "replace", espiao)
    return chamadas


def substituir_unlink(
    monkeypatch: pytest.MonkeyPatch, nome: str, falha: BaseException
) -> list[str]:
    """`os.unlink`/`os.remove` levantam `falha` só para o ficheiro `nome`."""
    original_unlink = os.unlink
    original_remove = os.remove
    chamadas: list[str] = []

    def _fabricar(original: Callable[..., None]) -> Callable[..., None]:
        def espiao(caminho: Any, *args: Any, **kwargs: Any) -> None:
            if Path(os.fsdecode(caminho)).name == nome:
                chamadas.append(str(caminho))
                raise falha
            original(caminho, *args, **kwargs)

        return espiao

    monkeypatch.setattr(os, "unlink", _fabricar(original_unlink))
    monkeypatch.setattr(os, "remove", _fabricar(original_remove))
    return chamadas


@contextlib.contextmanager
def antes_do_update_da_imagem(acao: Callable[[], None]) -> Iterator[list[str]]:
    """Corre `acao()` uma só vez, imediatamente antes do `UPDATE eventos … imagem …` da app.

    Para a corrida do retirar, que não tem `os.replace` onde enganchar. Escuta
    `before_cursor_execute` em **todos** os `Engine` (não depende de como o
    serviço escreve o `UPDATE`) e dispara no primeiro `UPDATE` à tabela
    `eventos` que mexa em `imagem`. A `acao` escreve por uma ligação `sqlite3`
    à parte (`executar_sql_a_parte`), que não passa por aqui. Em WAL e com o
    pysqlite em modo legado, essa escrita entra antes do `BEGIN` implícito do
    DML da app, e o `UPDATE` condicional vê `rowcount == 0`.

    Devolve a lista das instruções apanhadas: vazia quer dizer que o gancho
    nunca disparou, que é diferente de "disparou e a app ignorou" (regra 10).
    """
    apanhadas: list[str] = []

    def ouvinte(
        _ligacao: Any,
        _cursor: Any,
        instrucao: str,
        _parametros: Any,
        _contexto: Any,
        _varias: bool,
    ) -> None:
        normalizada = " ".join(instrucao.split()).lower()
        if apanhadas or not normalizada.startswith("update eventos"):
            return
        if "imagem" not in normalizada:
            return
        apanhadas.append(instrucao)
        acao()

    event.listen(Engine, "before_cursor_execute", ouvinte)
    try:
        yield apanhadas
    finally:
        event.remove(Engine, "before_cursor_execute", ouvinte)
