"""`POST /novidades`, `/novidades/confirmar` e `/novidades/cancelar` (P-02)."""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, Request, Response

from app.dependencias import SessaoDaBD
from app.email import Enviador, obter_enviador
from app.models.tipos import agora_utc
from app.rede import ip_do_cliente
from app.schemas.erros import RespostaDeErro
from app.schemas.novidades import (
    PedidoCancelar,
    PedidoConfirmar,
    PedidoNovidades,
    RespostaConfirmar,
    RespostaNovidades,
)
from app.services import novidades as servico
from app.services.limites import hash_do_ip

router = APIRouter(tags=["novidades"])


@router.post(
    "/novidades",
    status_code=202,
    response_model=RespostaNovidades,
    responses={
        409: {"model": RespostaDeErro},
        429: {"model": RespostaDeErro},
        503: {"model": RespostaDeErro},
    },
)
def pedir_codigo(
    pedido: PedidoNovidades,
    request: Request,
    resposta: Response,
    sessao: SessaoDaBD,
    enviador: Annotated[Enviador, Depends(obter_enviador)],
) -> RespostaNovidades:
    resposta.headers["Cache-Control"] = "no-store"
    ip_hash = hash_do_ip(ip_do_cliente(request) or "")
    agora = agora_utc()
    servico.limpar_expirados(sessao, agora)
    return servico.pedir_codigo(sessao, pedido, ip_hash, enviador, agora)


@router.post(
    "/novidades/confirmar",
    response_model=RespostaConfirmar,
    responses={400: {"model": RespostaDeErro}, 429: {"model": RespostaDeErro}},
)
def confirmar(
    pedido: PedidoConfirmar,
    request: Request,
    resposta: Response,
    sessao: SessaoDaBD,
    enviador: Annotated[Enviador, Depends(obter_enviador)],
) -> RespostaConfirmar:
    resposta.headers["Cache-Control"] = "no-store"
    ip_hash = hash_do_ip(ip_do_cliente(request) or "")
    agora = agora_utc()
    servico.limpar_expirados(sessao, agora)
    return servico.confirmar(sessao, pedido, ip_hash, enviador, agora)


@router.post("/novidades/cancelar", status_code=204, response_class=Response)
def cancelar(pedido: PedidoCancelar, sessao: SessaoDaBD) -> Response:
    servico.limpar_expirados(sessao, agora_utc())
    servico.cancelar(sessao, pedido.token)
    return Response(status_code=204, headers={"Cache-Control": "no-store"})
