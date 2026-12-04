"""Apoio dos testes da gestão da ementa (F2-05a).

Não é um ficheiro de testes (não começa por `test_`). É importado por
`tests/gestao/conftest.py` e por `tests/seguranca/conftest.py`, pela mesma
razão que `tests/apoio_http.py` e `tests/apoio_auth.py` o são: uma só
definição das fixtures e do cenário, para a pasta funcional e a de segurança
nunca divergirem.

## O cenário (`semear_ementa`)

Armadilhado de propósito, para que um teste de ordem não passe por
coincidência:

| Categoria | nome | slug | ordem | visível | produtos (por ordem de leitura) |
| --- | --- | --- | --- | --- | --- |
| 10 | Petiscos | petiscos | 1 | sim | 102 (ordem 0), 103 (ordem 1), 101 (ordem 2) |
| 20 | Sobremesas | sobremesas | 0 | **não** | 201 (indisponível) |
| 30 | Bebidas | bebidas | 1 | sim | nenhum |

- a ordem de leitura das categorias é **20, 10, 30**: nenhuma coincide com a
  ordem dos ids, e 10 e 30 empatam em `ordem` (desempata o `id`);
- há uma categoria invisível e um produto indisponível, porque a gestão
  mostra **tudo**, ao contrário da ementa pública;
- a categoria 30 está vazia (é a única que se pode eliminar sem 409).

## Dois pontos de extensão que estes testes pressupõem

1. Os módulos novos têm estes nomes: `app/schemas/erros.py` (`RespostaDeErro`),
   `app/schemas/gestao.py`, `app/slug.py` (`normalizar_slug`).
2. A forma do erro de um recurso inexistente é o `ErroDaApi` com os códigos
   `categoria_inexistente` e `produto_inexistente` (nunca `HTTPException`).
"""

from __future__ import annotations

import importlib
import re
import sys
from collections.abc import Iterator
from datetime import UTC, datetime
from typing import TYPE_CHECKING, Any

import pytest
from sqlalchemy import text

from tests.apoio_auth import PASSWORD_FALSA

if TYPE_CHECKING:  # pragma: no cover - só para anotações
    from fastapi.testclient import TestClient
    from sqlalchemy import Engine
    from sqlalchemy.orm import Session

    from app.models.admins import Admin

CABECALHO_MUTACAO: dict[str, str] = {"X-Tomazia": "1"}

#: O maior inteiro que o SQLite guarda. Acima disto o driver levanta
#: `OverflowError`, que sem limite na fronteira dava 500.
MAIOR_ID_DO_SQLITE = 2**63 - 1

ID_CAT_PETISCOS = 10
ID_CAT_SOBREMESAS = 20  # invisível
ID_CAT_BEBIDAS = 30  # vazia

ID_PROD_TREMOCOS = 101
ID_PROD_AZEITONAS = 102
ID_PROD_PICA_PAU = 103
ID_PROD_TARTE = 201  # indisponível, na categoria invisível

#: Os eventos do cenário (F2-05b), semeados por `semear_ementa` para que as
#: fixtures `gestao*` e `cliente_sem_sessao_com_ementa` cubram também as rotas
#: de eventos. Datas em 2099 de propósito: com o relógio real, o publicado
#: está sempre em "próximos".
ID_EVT_PUBLICADO = 301  # publicado, 2099-06-04 21:00Z, com imagem
ID_EVT_RASCUNHO_SEM_DATA = 302  # rascunho sem data
INICIO_DO_EVT_PUBLICADO = datetime(2099, 6, 4, 21, 0, tzinfo=UTC)

#: Os clientes do cenário (F2-05c), semeados por `semear_ementa` para que as
#: tabelas de segurança (S-04, S-06, `no-store`, ids) tenham o que apagar e o
#: que comparar. Datas **antigas** de propósito (2020): ficam fora da janela
#: de 7 dias do resumo, que os testes do resumo contam à mão.
ID_CLI_ANA = 401  # com telemóvel
ID_CLI_RUI = 402  # sem telemóvel
#: Um token que nenhum teste pode ver em lado nenhum da resposta.
TOKEN_DA_ANA = "token-secreto-da-ana-nunca-sai-0000000001"
TOKEN_DO_RUI = "token-secreto-do-rui-nunca-sai-0000000002"
CRIADO_EM_DA_ANA = datetime(2020, 3, 10, 12, 0, tzinfo=UTC)
CRIADO_EM_DO_RUI = datetime(2020, 5, 20, 12, 0, tzinfo=UTC)

#: A password nova que os testes da mudança de password usam. Diferente de
#: `PASSWORD_FALSA` e de `PASSWORD_ERRADA_DE_EXEMPLO`.
PASSWORD_NOVA_FALSA = "palavra-passe-nova-de-exemplo-0002"

#: A ordem em que a gestão lê o cenário.
ORDEM_DAS_CATEGORIAS = [ID_CAT_SOBREMESAS, ID_CAT_PETISCOS, ID_CAT_BEBIDAS]
ORDEM_DOS_PETISCOS = [ID_PROD_AZEITONAS, ID_PROD_PICA_PAU, ID_PROD_TREMOCOS]

CAMPOS_DA_CATEGORIA = {"id", "nome", "slug", "visivel", "produtos"}
CAMPOS_DO_EVENTO = {"id", "titulo", "inicio", "descricao", "imagem", "publicado"}
CAMPOS_DO_PRODUTO = {
    "id",
    "categoria_id",
    "nome",
    "descricao",
    "preco_cent",
    "disponivel",
}

#: Corpos válidos de cada mutação com corpo, por (método, caminho com `{id}`).
#: Usados pelos testes de segurança, que precisam de um pedido **bem formado**
#: para provar que é a sessão, o limite ou o campo a mais — e não um 422
#: qualquer — que decide o resultado.
CORPOS_VALIDOS: dict[tuple[str, str], dict[str, Any]] = {
    ("POST", "/gestao/categorias"): {"nome": "Vinhos"},
    ("PATCH", "/gestao/categorias/{id}"): {"nome": "Novo nome"},
    ("PUT", "/gestao/categorias/ordem"): {
        "ids": [ID_CAT_BEBIDAS, ID_CAT_PETISCOS, ID_CAT_SOBREMESAS]
    },
    ("POST", "/gestao/produtos"): {
        "categoria_id": ID_CAT_PETISCOS,
        "nome": "Moelas",
        "preco_cent": 600,
    },
    ("PATCH", "/gestao/produtos/{id}"): {"preco_cent": 999},
    ("PUT", "/gestao/categorias/{id}/produtos/ordem"): {
        "ids": [ID_PROD_PICA_PAU, ID_PROD_AZEITONAS, ID_PROD_TREMOCOS]
    },
    # F2-05b
    ("POST", "/gestao/eventos"): {
        "titulo": "Noite de fados",
        "inicio": "2099-07-02T21:00:00Z",
    },
    ("PATCH", "/gestao/eventos/{id}"): {"titulo": "Novo título"},
    # F2-05c
    ("PUT", "/gestao/definicoes"): {
        "wifi_rede": "Tomazia-Clientes",
        "wifi_password": "wifi-de-exemplo-123",
        "morada": "Rua de Exemplo 1, Estarreja",
        "telefone": "234000000",
        "instagram": "https://www.instagram.com/exemplo.test",
        "maps_url": "https://maps.example.test/place/tomazia",
        "maps_embed_url": "https://www.google.com/maps/embed?pb=!1m2!1s0x0%3A0x0!2sbar-de-exemplo",
        "horario": [
            {"dia": "segunda", "periodos": []},
            {"dia": "terca", "periodos": [{"abre": "17:00", "fecha": "02:00"}]},
            {"dia": "quarta", "periodos": [{"abre": "17:00", "fecha": "02:00"}]},
            {"dia": "quinta", "periodos": [{"abre": "17:00", "fecha": "02:00"}]},
            {"dia": "sexta", "periodos": [{"abre": "17:00", "fecha": "04:00"}]},
            {"dia": "sabado", "periodos": [{"abre": "17:00", "fecha": "04:00"}]},
            {"dia": "domingo", "periodos": []},
        ],
    },
    ("POST", "/gestao/conta/password"): {
        "password_atual": PASSWORD_FALSA,
        "password_nova": PASSWORD_NOVA_FALSA,
    },
}

#: Mutações que não levam corpo. Uma mutação de `/gestao` que não esteja nem
#: aqui nem em `CORPOS_VALIDOS` faz `corpo_valido` rebentar: rota nova obriga
#: a decidir, em vez de ser saltada em silêncio (regra 10).
MUTACOES_SEM_CORPO: frozenset[tuple[str, str]] = frozenset(
    {
        ("DELETE", "/gestao/categorias/{id}"),
        ("DELETE", "/gestao/produtos/{id}"),
        ("DELETE", "/gestao/eventos/{id}"),
        ("DELETE", "/gestao/clientes/{id}"),
        ("DELETE", "/gestao/fotos/{id}"),
        ("POST", "/gestao/eventos/{id}/duplicar"),
        # F4-07 (ADR 0028): retirar o cartaz.
        ("DELETE", "/gestao/eventos/{id}/cartaz"),
        ("POST", "/gestao/fotos/{id}/aprovar"),
        ("POST", "/gestao/fotos/{id}/rejeitar"),
    }
)

#: F4-07 (ADR 0028): pôr ou trocar o cartaz, a primeira mutação de gestão com
#: corpo `multipart/form-data`.
PUT_DO_CARTAZ: tuple[str, str] = ("PUT", "/gestao/eventos/{id}/cartaz")

#: Mutações com corpo multipart, não JSON. Ficam fora de `CORPOS_VALIDOS` e de
#: `MUTACOES_SEM_CORPO`: `corpo_valido` rebenta com elas, para que cada teste
#: que manda JSON a todas as mutações tenha de as tratar **por nome** (saltar
#: com a razão escrita, ou mandar `ficheiro_multipart_valido`), nunca por
#: omissão.
MUTACOES_MULTIPART: frozenset[tuple[str, str]] = frozenset({PUT_DO_CARTAZ})

#: Um id que existe no cenário e que a mutação consegue alterar. `DELETE` de
#: categoria usa a vazia: se vazasse, a contagem mudava.
_ID_CONCRETO: dict[tuple[str, str], int] = {
    ("DELETE", "/gestao/categorias/{id}"): ID_CAT_BEBIDAS,
    ("DELETE", "/gestao/produtos/{id}"): ID_PROD_TREMOCOS,
    ("DELETE", "/gestao/eventos/{id}"): ID_EVT_RASCUNHO_SEM_DATA,
    ("DELETE", "/gestao/clientes/{id}"): ID_CLI_ANA,
}


def corpo_valido(metodo: str, caminho: str) -> dict[str, Any] | None:
    """O corpo JSON válido de `(metodo, caminho)`, `None` se a rota não leva corpo."""
    chave = (metodo.upper(), caminho)
    if chave in CORPOS_VALIDOS:
        return CORPOS_VALIDOS[chave]
    if chave in MUTACOES_MULTIPART:
        raise AssertionError(
            f"{metodo} {caminho} leva um corpo multipart, não JSON (está em "
            "`MUTACOES_MULTIPART` de `tests/apoio_gestao.py`). O teste tem de a "
            "tratar por nome: mandar `ficheiro_multipart_valido(...)` em "
            "`files=`, ou saltá-la com a razão escrita."
        )
    if chave in MUTACOES_SEM_CORPO or chave[0] in ("GET", "HEAD"):
        return None
    raise AssertionError(
        f"{metodo} {caminho} não está em `CORPOS_VALIDOS` nem em "
        "`MUTACOES_SEM_CORPO` de `tests/apoio_gestao.py`. Uma rota de gestão "
        "nova tem de ser classificada ali: saltá-la daria o mesmo resultado a "
        "'esta rota não precisa de teste' e 'ninguém reparou nela'."
    )


def ficheiro_multipart_valido(metodo: str, caminho: str) -> dict[str, Any]:
    """O `files=` de um pedido válido a uma rota de `MUTACOES_MULTIPART`.

    Um PNG pequeno e genuíno no campo `ficheiro`: o pedido passa a sessão, o
    `X-Tomazia` e o Pillow, para ser a guarda em teste a decidir o resultado.
    """
    chave = (metodo.upper(), caminho)
    if chave not in MUTACOES_MULTIPART:
        raise AssertionError(f"{metodo} {caminho} não está em `MUTACOES_MULTIPART`.")
    from tests import apoio_fotos

    return {"ficheiro": ("cartaz.png", apoio_fotos.png_valido(), "image/png")}


def caminho_concreto(metodo: str, caminho: str) -> str:
    """O caminho com um id que existe no cenário (ou `1`, nas fotos)."""
    chave = (metodo.upper(), caminho)
    if chave in _ID_CONCRETO:
        return caminho.replace("{id}", str(_ID_CONCRETO[chave]))
    if caminho.startswith("/gestao/eventos"):
        identificador = ID_EVT_PUBLICADO
    elif caminho.startswith("/gestao/clientes"):
        identificador = ID_CLI_ANA
    elif caminho.startswith("/gestao/produtos"):
        identificador = ID_PROD_TREMOCOS
    elif caminho.startswith("/gestao/categorias"):
        identificador = ID_CAT_PETISCOS
    else:
        identificador = 1
    return re.sub(r"\{[^}]+\}", str(identificador), caminho)


def semear_ementa(sessao: Session) -> None:
    """Semeia o cenário da tabela do docstring do módulo."""
    from app.models.ementa import Categoria, Produto

    sessao.add_all(
        [
            Categoria(
                id=ID_CAT_PETISCOS,
                nome="Petiscos",
                slug="petiscos",
                ordem=1,
                visivel=True,
            ),
            Categoria(
                id=ID_CAT_SOBREMESAS,
                nome="Sobremesas",
                slug="sobremesas",
                ordem=0,
                visivel=False,
            ),
            Categoria(
                id=ID_CAT_BEBIDAS,
                nome="Bebidas",
                slug="bebidas",
                ordem=1,
                visivel=True,
            ),
        ]
    )
    sessao.flush()
    sessao.add_all(
        [
            Produto(
                id=ID_PROD_TREMOCOS,
                categoria_id=ID_CAT_PETISCOS,
                nome="Tremoços",
                descricao="Com sal",
                preco_cent=150,
                disponivel=True,
                ordem=2,
            ),
            Produto(
                id=ID_PROD_AZEITONAS,
                categoria_id=ID_CAT_PETISCOS,
                nome="Azeitonas",
                descricao=None,
                preco_cent=250,
                disponivel=True,
                ordem=0,
            ),
            Produto(
                id=ID_PROD_PICA_PAU,
                categoria_id=ID_CAT_PETISCOS,
                nome="Pica-pau",
                descricao="De porco",
                preco_cent=900,
                disponivel=True,
                ordem=1,
            ),
            Produto(
                id=ID_PROD_TARTE,
                categoria_id=ID_CAT_SOBREMESAS,
                nome="Tarte da casa",
                descricao=None,
                preco_cent=350,
                disponivel=False,
                ordem=0,
            ),
        ]
    )
    sessao.commit()
    semear_eventos_do_cenario(sessao)
    semear_clientes_do_cenario(sessao)


def semear_clientes_do_cenario(sessao: Session) -> None:
    """Dois clientes de 2020, com `token_cancelar` reconhecíveis (F2-05c)."""
    from app.models.clientes import Cliente

    sessao.add_all(
        [
            Cliente(
                id=ID_CLI_ANA,
                nome="Ana Exemplo",
                email="ana@exemplo.test",
                telemovel="912345678",
                consentimento_em=CRIADO_EM_DA_ANA,
                versao_termos="1",
                token_cancelar=TOKEN_DA_ANA,
                criado_em=CRIADO_EM_DA_ANA,
            ),
            Cliente(
                id=ID_CLI_RUI,
                nome="Rui Exemplo",
                email="rui@exemplo.test",
                telemovel=None,
                consentimento_em=CRIADO_EM_DO_RUI,
                versao_termos="1",
                token_cancelar=TOKEN_DO_RUI,
                criado_em=CRIADO_EM_DO_RUI,
            ),
        ]
    )
    sessao.commit()


def semear_eventos_do_cenario(sessao: Session) -> None:
    """Um evento publicado (com imagem) e um rascunho sem data."""
    from app.models.eventos import Evento

    sessao.add_all(
        [
            Evento(
                id=ID_EVT_PUBLICADO,
                titulo="Noite de jazz",
                inicio=INICIO_DO_EVT_PUBLICADO,
                descricao="Entrada livre",
                imagem="cartaz.webp",
                publicado=True,
            ),
            Evento(
                id=ID_EVT_RASCUNHO_SEM_DATA,
                titulo="Festa por marcar",
                inicio=None,
                descricao=None,
                imagem=None,
                publicado=False,
            ),
        ]
    )
    sessao.commit()


def semear_evento(
    sessao: Session,
    identificador: int,
    *,
    inicio: datetime | None,
    publicado: bool,
    titulo: str | None = None,
    descricao: str | None = None,
    imagem: str | None = None,
) -> None:
    """Um evento à medida (para os testes das listas e do duplicar)."""
    from app.models.eventos import Evento

    sessao.add(
        Evento(
            id=identificador,
            titulo=titulo or f"Evento {identificador} de exemplo",
            inicio=inicio,
            descricao=descricao,
            imagem=imagem,
            publicado=publicado,
        )
    )
    sessao.commit()


def semear_cliente(sessao: Session, identificador: int, *, criado_em: datetime) -> None:
    """Um cliente falso; só o `criado_em` importa para o resumo."""
    from app.models.clientes import Cliente

    sessao.add(
        Cliente(
            id=identificador,
            nome=f"Cliente {identificador}",
            email=f"cliente{identificador}@exemplo.test",
            telemovel="912345678",
            consentimento_em=criado_em,
            versao_termos="1",
            token_cancelar=f"{identificador:0>40}",
            criado_em=criado_em,
        )
    )
    sessao.commit()


# --------------------------------------------------------------------------
# F2-05c: definições, clientes e CSV
# --------------------------------------------------------------------------

#: O cabeçalho do CSV de clientes, na ordem das colunas.
CABECALHO_DO_CSV = [
    "Nome",
    "Email",
    "Telemóvel",
    "Data do consentimento",
    "Versão dos termos",
    "Data de inscrição",
]

#: Os campos da resposta de `GET /gestao/definicoes`.
CAMPOS_DAS_DEFINICOES = {
    "wifi_rede",
    "wifi_password",
    "morada",
    "telefone",
    "instagram",
    "maps_url",
    "maps_embed_url",
    "horario",
    "horario_estado",
}
CAMPOS_DO_PEDIDO_DE_DEFINICOES = CAMPOS_DAS_DEFINICOES - {"horario_estado"}
CAMPOS_DO_CLIENTE = {
    "id",
    "nome",
    "email",
    "telemovel",
    "consentimento_em",
    "versao_termos",
    "criado_em",
}

DIAS_DA_SEMANA = ("segunda", "terca", "quarta", "quinta", "sexta", "sabado", "domingo")


def semana(**periodos: list[tuple[str, str]]) -> list[dict[str, Any]]:
    """Os sete dias, por ordem, com os períodos dados (`terca=[("17:00", "02:00")]`)."""
    return [
        {
            "dia": dia,
            "periodos": [
                {"abre": abre, "fecha": fecha} for abre, fecha in periodos.get(dia, [])
            ],
        }
        for dia in DIAS_DA_SEMANA
    ]


def semear_cliente_com(sessao: Session, identificador: int, **campos: Any) -> None:
    """Um cliente falso com os campos dados (nome, email, telemovel, ...).

    Para os testes do CSV, que precisam de texto hostil em cada coluna.
    """
    from app.models.clientes import Cliente

    base: dict[str, Any] = {
        "id": identificador,
        "nome": f"Cliente {identificador}",
        "email": f"cliente{identificador}@exemplo.test",
        "telemovel": "912345678",
        "consentimento_em": CRIADO_EM_DA_ANA,
        "versao_termos": "1",
        "token_cancelar": f"{identificador:0>40}",
        "criado_em": CRIADO_EM_DA_ANA,
    }
    sessao.add(Cliente(**{**base, **campos}))
    sessao.commit()


def semear_definicoes(sessao: Session, valores: dict[str, str]) -> None:
    """Escreve linhas de `definicoes` tal e qual, sem passar pela API."""
    from app.models.definicoes import Definicao

    sessao.add_all([Definicao(chave=k, valor=v) for k, v in valores.items()])
    sessao.commit()


def definicoes_na_bd(motor: Engine) -> dict[str, str]:
    """Todas as linhas de `definicoes`, lidas por uma ligação nova."""
    with motor.connect() as ligacao:
        linhas = ligacao.execute(text("SELECT chave, valor FROM definicoes")).all()
    return {linha[0]: linha[1] for linha in linhas}


def linhas_do_csv(resposta: Any) -> list[list[str]]:
    """Lê o corpo de uma resposta CSV como o Excel em português o leria.

    `utf-8-sig` (tira a BOM) e `;`, com `newline=""` para o módulo `csv`
    ver as quebras de linha **dentro** de uma célula tal como vieram.
    """
    import csv
    import io

    texto = resposta.content.decode("utf-8-sig")
    return list(csv.reader(io.StringIO(texto, newline=""), delimiter=";"))


#: Módulos onde o relógio **não** se substitui: a validade da sessão. O login
#: faz-se com o relógio real; se o relógio de um teste de eventos andasse para
#: julho, o cookie ficava "do futuro" e o pedido dava 401 em vez de testar o
#: que queria.
_SEM_RELOGIO_FIXO = ("app.services.auth", "app.routers.auth")


def fixar_relogio_gestao(monkeypatch: pytest.MonkeyPatch, instante: datetime) -> Any:
    """Fixa `agora_utc` em **todos** os módulos de serviço e de router.

    **Ponto de extensão, para quem implementar:** o serviço de eventos e o do
    resumo têm de chamar `agora_utc()` pelo nome do módulo (`from
    app.models.tipos import agora_utc`), vivam onde viverem, dentro de
    `app.services.*` ou `app.routers.*` — nunca `datetime.now(UTC)` inline. O
    nome do módulo novo não se fixa aqui: varre-se `sys.modules`. Os
    modelos (o `default=` da coluna) e a autenticação ficam de fora.

    Rebenta se nada for substituído e, nos testes, `exigir_relogio_lido`
    rebenta se o relógio nunca foi lido (regra 10).
    """
    from tests.apoio_publico import RelogioFixo

    importlib.import_module("app.main")
    relogio = RelogioFixo(instante)
    encontrados: list[str] = []
    for nome, modulo in sorted(sys.modules.items()):
        if modulo is None or not nome.startswith(("app.services.", "app.routers.")):
            continue
        if nome in _SEM_RELOGIO_FIXO or not hasattr(modulo, "agora_utc"):
            continue
        monkeypatch.setattr(modulo, "agora_utc", relogio)
        encontrados.append(nome)
    if not encontrados:
        raise AssertionError(
            "nenhum módulo de `app.services` ou `app.routers` tem o nome "
            "`agora_utc` para substituir: sem relógio injetável, um teste de "
            "fronteira de dia não distingue um corte errado de um relógio "
            "que nunca foi lido."
        )
    return relogio


def fotografia(motor: Engine) -> dict[str, list[tuple[Any, ...]]]:
    """Todas as linhas das tabelas que a gestão escreve, lidas por uma ligação nova.

    `categorias`, `produtos`, `eventos`, `fotos` (desde a F4-04b) e, desde a F2-05c, `clientes`,
    `definicoes` e `admins` (o hash e o bloqueio: é o que prova que uma
    mudança de password recusada não mudou nada).

    Ligação nova de propósito: a `sessao` de semear fica com uma transação de
    leitura aberta e, em WAL, não veria o que a app escreveu depois.
    """
    instantaneo: dict[str, list[tuple[Any, ...]]] = {}
    with motor.connect() as ligacao:
        for tabela, chave in (
            ("categorias", "id"),
            ("produtos", "id"),
            ("eventos", "id"),
            ("clientes", "id"),
            ("fotos", "id"),
            ("admins", "id"),
            ("definicoes", "chave"),
        ):
            linhas = ligacao.execute(
                text(f"SELECT * FROM {tabela} ORDER BY {chave}")  # noqa: S608
            ).all()
            instantaneo[tabela] = [tuple(linha) for linha in linhas]
    return instantaneo


def ids_das_categorias(corpo: dict[str, Any]) -> list[int]:
    return [categoria["id"] for categoria in corpo["categorias"]]


def ids_dos_produtos(corpo: dict[str, Any], categoria_id: int) -> list[int]:
    for categoria in corpo["categorias"]:
        if categoria["id"] == categoria_id:
            return [produto["id"] for produto in categoria["produtos"]]
    raise AssertionError(f"a categoria {categoria_id} não está na resposta")


def ler_ementa_de_gestao(cliente: TestClient) -> dict[str, Any]:
    resposta = cliente.get("/gestao/categorias")
    assert resposta.status_code == 200, resposta.text
    corpo: dict[str, Any] = resposta.json()
    return corpo


def ordens_na_bd(motor: Engine, tabela: str, **filtro: int) -> dict[int, int]:
    """`{id: ordem}` lido da própria coluna, com um filtro opcional."""
    assert tabela in ("categorias", "produtos")
    condicao = " AND ".join(f"{coluna} = :{coluna}" for coluna in filtro) or "1 = 1"
    with motor.connect() as ligacao:
        linhas = ligacao.execute(
            text(f"SELECT id, ordem FROM {tabela} WHERE {condicao}"),  # noqa: S608
            filtro,
        ).all()
    return {linha[0]: linha[1] for linha in linhas}


def exigir_erro(
    resposta: Any, estado: int, codigo: str, *, campo: str | None = None
) -> dict[str, Any]:
    """Afirma o envelope `{erro, mensagem[, campo]}` e devolve o corpo."""
    assert resposta.status_code == estado, (
        f"esperava {estado}, veio {resposta.status_code}: {resposta.text}"
    )
    corpo: dict[str, Any] = resposta.json()
    assert "detail" not in corpo, f"saiu o `detail` por omissão do FastAPI: {corpo}"
    assert corpo.get("erro") == codigo, f"esperava erro={codigo!r}: {corpo}"
    assert isinstance(corpo.get("mensagem"), str)
    assert corpo["mensagem"].strip(), f"mensagem vazia: {corpo}"
    assert set(corpo) <= {"erro", "mensagem", "campo", "segundos_em_falta"}, (
        f"chaves a mais no envelope: {sorted(corpo)}"
    )
    if campo is not None:
        assert corpo.get("campo") == campo, f"esperava campo={campo!r}: {corpo}"
    return corpo


@pytest.fixture
def gestao(sessao_de_admin: TestClient, sessao: Session) -> TestClient:
    """`sessao_de_admin` com o cenário semeado."""
    semear_ementa(sessao)
    return sessao_de_admin


@pytest.fixture
def cliente_sem_sessao_com_ementa(cliente: TestClient, sessao: Session) -> TestClient:
    """O cliente **sem** sessão, com o cenário semeado."""
    semear_ementa(sessao)
    return cliente


@pytest.fixture
def gestao_sem_excecoes(motor: Engine, sessao: Session, admin: Admin) -> Iterator[Any]:
    """Como `gestao`, mas um erro do servidor sai como 500 em vez de rebentar o teste.

    O `TestClient` por omissão volta a levantar a exceção do servidor, o que
    esconde a diferença entre "500" e "o teste caiu": para provar que um id
    enorme **não** é um 500 é preciso ver o estado.
    """
    from fastapi.testclient import TestClient

    from app.main import criar_app
    from tests.apoio_auth import CREDENCIAIS_FALSAS

    semear_ementa(sessao)
    with TestClient(
        criar_app(),
        base_url="https://testserver",
        raise_server_exceptions=False,
    ) as cliente_de_teste:
        resposta = cliente_de_teste.post(
            "/auth/login", json=CREDENCIAIS_FALSAS, headers=CABECALHO_MUTACAO
        )
        assert resposta.status_code == 200, resposta.text
        yield cliente_de_teste
