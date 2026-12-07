"""Corpos dos pedidos e respostas das novidades (P-02, desenho 7.2).

`consentimento` e `versao_termos` são validados à mão em
`app/services/novidades_entrada.py` (para dar o erro certo e a ordem certa),
mas o OpenAPI diz o valor exato, para o `npm run gerar-api` dar ao frontend
o tipo literal e um ecrã com a versão antiga não compilar.
"""

from __future__ import annotations

from typing import Annotated, Literal

from pydantic import (
    BaseModel,
    ConfigDict,
    StrictBool,
    StringConstraints,
    WithJsonSchema,
)

VERSAO_DOS_TERMOS = "2026-12-04"


class PedidoNovidades(BaseModel):
    model_config = ConfigDict(extra="forbid")

    nome: str
    email: str
    telemovel: str | None = None
    consentimento: Annotated[
        StrictBool, WithJsonSchema({"type": "boolean", "enum": [True]})
    ]
    versao_termos: Annotated[
        str, WithJsonSchema({"type": "string", "enum": [VERSAO_DOS_TERMOS]})
    ]
    website: str = ""


class RespostaNovidades(BaseModel):
    estado: Literal["codigo_enviado"]


class PedidoConfirmar(BaseModel):
    model_config = ConfigDict(extra="forbid")

    email: str
    codigo: Annotated[str, StringConstraints(pattern=r"^[0-9]{6}$")]


class RespostaConfirmar(BaseModel):
    estado: Literal["inscrito"]


class PedidoCancelar(BaseModel):
    model_config = ConfigDict(extra="forbid")

    token: Annotated[str, StringConstraints(min_length=32, max_length=64)]
